#!/usr/bin/env node
/**
 * One-time local MongoDB setup for a downloaded copy of REWORN.
 *
 *   node scripts/setup-mongo.mjs
 *
 * Downloads the official mongod binary into .mongodb/bin and starts it on
 * 127.0.0.1:27017 with data in .mongodb/data (matching .env defaults).
 * The app also auto-starts this binary on demand, so running this script is
 * optional — but it lets you verify the database before `npm run dev`.
 *
 * Prefer a hosted database? Skip this script and set MONGODB_URI in .env to
 * your MongoDB Atlas connection string instead.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const binDir = path.join(root, ".mongodb", "bin");
const dataDir = path.join(root, ".mongodb", "data");
const logDir = path.join(root, ".mongodb", "log");
const bin = path.join(binDir, process.platform === "win32" ? "mongod.exe" : "mongod");

const VERSION = "8.0.4";
const URLS = {
  linux: `https://fastdl.mongodb.org/linux/mongodb-linux-x86_64-debian12-${VERSION}.tgz`,
  darwin: `https://fastdl.mongodb.org/osx/mongodb-macos-arm64-${VERSION}.tgz`,
};

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
}

async function main() {
  if (process.platform === "win32") {
    console.log("Windows: install MongoDB Community Server from mongodb.com/try/download/community,");
    console.log("or set MONGODB_URI in .env to a MongoDB Atlas connection string. Then npm run dev.");
    return;
  }
  mkdirSync(binDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(logDir, { recursive: true });

  if (!existsSync(bin)) {
    const url = URLS[process.platform];
    if (!url) throw new Error(`Unsupported platform ${process.platform}; use MONGODB_URI (Atlas).`);
    const tgz = path.join(root, ".mongodb", "mongo.tgz");
    console.log(`Downloading MongoDB ${VERSION}…`);
    run("curl", ["-fL", "--retry", "2", "-o", tgz, url]);
    run("tar", ["-xzf", tgz, "-C", path.join(root, ".mongodb")]);
    const extracted = readdirSync(path.join(root, ".mongodb")).find((d) => d.startsWith("mongodb-"));
    if (!extracted) throw new Error("Extraction failed.");
    renameSync(path.join(root, ".mongodb", extracted, "bin", "mongod"), bin);
    rmSync(path.join(root, ".mongodb", extracted), { recursive: true, force: true });
    rmSync(tgz, { force: true });
    console.log("mongod installed at", bin);
  } else {
    console.log("mongod already present:", bin);
  }

  const probe = spawnSync(bin, ["--version"], { encoding: "utf8" });
  console.log(probe.stdout?.split("\n")[0] ?? "");

  console.log("Starting mongod on 127.0.0.1:27017…");
  const start = spawnSync(
    bin,
    ["--dbpath", dataDir, "--logpath", path.join(logDir, "mongod.log"), "--port", "27017", "--bind_ip", "127.0.0.1", "--fork"],
    { encoding: "utf8" },
  );
  if (start.status === 0) {
    console.log("MongoDB is running. Next: npm install (if needed), then npm run dev.");
  } else {
    console.log("mongod may already be running (or see .mongodb/log/mongod.log). The app will connect anyway.");
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
