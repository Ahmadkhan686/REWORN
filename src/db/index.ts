import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { Db, MongoClient } from "mongodb";
import { serverConfig } from "@/lib/config";

/**
 * MongoDB connection singleton with self-healing.
 * The mongod binary lives at `.mongodb/bin/mongod` with data in `.mongodb/data`.
 * If the server is unreachable (e.g. after an environment restart) we start it
 * automatically, and stale cached clients are reset + recreated.
 */

const globalForMongo = globalThis as typeof globalThis & {
  __rewornMongoClient?: MongoClient;
  __rewornMongoDb?: Db;
  __rewornMongoIndexes?: Promise<void>;
  __rewornMongoConnecting?: Promise<Db>;
  __rewornMongoLastOk?: number;
};

const LIVENESS_WINDOW_MS = 5000;

function portOpen(host: string, port: number, timeout = 400): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeout);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

function canAutoStartLocalMongo(uri: string) {
  if (process.env.VERCEL) return false;
  const isLocal = uri.includes("127.0.0.1") || uri.includes("localhost");
  if (!isLocal) return false;
  const root = process.cwd();
  const projectBin = path.join(root, ".mongodb", "bin", process.platform === "win32" ? "mongod.exe" : "mongod");
  // Only auto-start when the project-local binary exists (installed by scripts/setup-mongo.mjs).
  // Avoid spawning an arbitrary system mongod in hosted/serverless environments.
  return existsSync(projectBin);
}

function ensureLocalServer() {
  try {
    const root = process.cwd();
    const projectBin = path.join(root, ".mongodb", "bin", process.platform === "win32" ? "mongod.exe" : "mongod");
    if (!existsSync(projectBin)) return;
    const data = path.join(root, ".mongodb", "data");
    const log = path.join(root, ".mongodb", "log", "mongod.log");
    mkdirSync(data, { recursive: true });
    mkdirSync(path.dirname(log), { recursive: true });
    spawnSync(
      projectBin,
      ["--dbpath", data, "--logpath", log, "--port", "27017", "--bind_ip", "127.0.0.1", "--fork"],
      { timeout: 25_000, stdio: "ignore" },
    );
  } catch {
    // If spawning fails, the connect attempt below surfaces the error.
  }
}

function resetMongo() {
  const old = globalForMongo.__rewornMongoClient;
  if (old) old.close().catch(() => {});
  globalForMongo.__rewornMongoClient = undefined;
  globalForMongo.__rewornMongoDb = undefined;
  globalForMongo.__rewornMongoIndexes = undefined;
  globalForMongo.__rewornMongoConnecting = undefined;
  globalForMongo.__rewornMongoLastOk = 0;
}

async function createDb(): Promise<Db> {
  const uri = serverConfig.mongodbUri;
  const isLocal = uri.includes("127.0.0.1") || uri.includes("localhost");
  const allowLocalAutostart = canAutoStartLocalMongo(uri);

  if (allowLocalAutostart && !(await portOpen("127.0.0.1", 27017))) {
    ensureLocalServer();
    // Give the forked server a moment, then wait for the port.
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 400));
      if (await portOpen("127.0.0.1", 27017)) break;
    }
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 6000,
    directConnection: isLocal && allowLocalAutostart,
  });

  try {
    await client.connect();
  } catch (err) {
    if (isLocal && process.env.VERCEL) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Database unavailable on Vercel. Set MONGODB_URI to a hosted MongoDB (e.g. MongoDB Atlas) in your Vercel project env vars. Original error: ${message}`,
      );
    }
    throw err;
  }

  const db = client.db(serverConfig.mongodbDb);
  globalForMongo.__rewornMongoClient = client;
  globalForMongo.__rewornMongoDb = db;

  if (!globalForMongo.__rewornMongoIndexes) {
    globalForMongo.__rewornMongoIndexes = (async () => {
      await Promise.all([
        db.collection("users").createIndexes([{ key: { id: 1 }, unique: true }, { key: { email: 1 }, unique: true }]),
        db.collection("products").createIndexes([{ key: { id: 1 }, unique: true }, { key: { slug: 1 }, unique: true }]),
        db.collection("looks").createIndexes([{ key: { id: 1 }, unique: true }, { key: { slug: 1 }, unique: true }]),
        db.collection("orders").createIndex({ id: 1 }, { unique: true }),
        db.collection("subscribers").createIndexes([{ key: { id: 1 }, unique: true }, { key: { email: 1 }, unique: true }]),
        db.collection("cart_items").createIndexes([
          { key: { id: 1 }, unique: true },
          { key: { userId: 1, productId: 1 }, unique: true },
        ]),
        db.collection("saved_items").createIndexes([
          { key: { id: 1 }, unique: true },
          { key: { userId: 1, productId: 1 }, unique: true },
        ]),
      ]);
    })().catch((err) => {
      globalForMongo.__rewornMongoIndexes = undefined;
      throw err;
    });
  }
  await globalForMongo.__rewornMongoIndexes;
  globalForMongo.__rewornMongoLastOk = Date.now();
  return db;
}

async function connectFresh(): Promise<Db> {
  if (!globalForMongo.__rewornMongoConnecting) {
    globalForMongo.__rewornMongoConnecting = createDb()
      .then((db) => {
        globalForMongo.__rewornMongoConnecting = undefined;
        return db;
      })
      .catch((err) => {
        globalForMongo.__rewornMongoConnecting = undefined;
        throw err;
      });
  }
  return globalForMongo.__rewornMongoConnecting;
}

export async function getDb(): Promise<Db> {
  const cached = globalForMongo.__rewornMongoDb;
  if (cached) {
    if (Date.now() - (globalForMongo.__rewornMongoLastOk ?? 0) < LIVENESS_WINDOW_MS) {
      return cached;
    }
    try {
      await cached.command({ ping: 1 });
      globalForMongo.__rewornMongoLastOk = Date.now();
      return cached;
    } catch {
      resetMongo();
    }
  }
  try {
    return await connectFresh();
  } catch {
    // The local server may still have been shutting down; retry once.
    await new Promise((r) => setTimeout(r, 900));
    resetMongo();
    return connectFresh();
  }
}

/** Auto-increment numeric id per collection (keeps API ids stable integers). */
export async function nextId(name: string): Promise<number> {
  const db = await getDb();
  const doc = await db
    .collection("counters")
    .findOneAndUpdate(
      { _id: name as unknown as import("mongodb").ObjectId },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return Number(doc?.seq ?? 1);
}

export async function pingDb(): Promise<boolean> {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
  } catch {
    // Server went away (e.g. environment restart): reset, respawn, reconnect.
    resetMongo();
    const db = await getDb();
    await db.command({ ping: 1 });
  }
  globalForMongo.__rewornMongoLastOk = Date.now();
  return true;
}
