import { getDb, nextId } from "@/db";
import type { LookDoc, ProductDoc } from "@/db/schema";
import { ensureDemoUsers } from "@/lib/auth";
import { getPublicSettings, serverConfig } from "@/lib/config";
import { ensurePublicAssets } from "@/lib/restore-assets";
import {
  FEATURED_SAMPLE_ORDER,
  LOOK_TYPES,
  type LookPin,
  type LookType,
  type PublicLook,
  type PublicProduct,
} from "@/lib/catalog";

type SeedProduct = Partial<ProductDoc> &
  Pick<ProductDoc, "slug" | "name" | "category" | "priceCents" | "size" | "condition" | "description">;

const FEATURED_SET = new Set<string>(FEATURED_SAMPLE_ORDER);

const SEED_PRODUCTS: SeedProduct[] = [
  // Look 01 — 90s Workwear (3 pieces)
  {
    slug: "90s-leather-bomber",
    name: "90s Leather Jacket",
    category: "Jackets",
    priceCents: 7800,
    size: "L",
    condition: "Excellent",
    era: "1990s",
    brand: "Unbranded Vintage",
    measurements: 'Pit-to-pit 24" · Length 26.5" · Sleeve 25"',
    fitNote: "Relaxed boxy cut · Fits M–L",
    stylingNote: "Wear unzipped over a plain charcoal or white tee with straight-leg jeans and retro runners.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "Rare",
    description:
      "Supple espresso-brown leather jacket with a classic pointed leather collar, angled welt hand pockets, ribbed cuffs and hem, and a smooth brass zip. Authentic marbled patina with clean lining.",
    imageUrl: "/images/items/leather-bomber.webp",
    likesCount: 24,
    isSample: true,
    isSold: false,
  },
  {
    slug: "washed-straight-denim",
    name: "Washed Straight Denim",
    category: "Denim",
    priceCents: 4400,
    size: "W32 L30",
    condition: "Good",
    era: "1990s",
    brand: "Archive Denim",
    measurements: 'Waist 32" · Inseam 30" · Rise 11.5" · Leg 8.5"',
    fitNote: "True W32 · Classic mid-high rise",
    stylingNote: "Works solo with any oversized hoodie, tucked graphic tee, or cropped leather jacket.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "100% rigid cotton 90s straight-leg jeans with natural thigh fading and classic five-pocket styling. Softened nicely over decades of wear with intact hems.",
    imageUrl: "/images/items/washed-straight-denim.webp",
    likesCount: 15,
    isSample: true,
    isSold: false,
  },
  {
    slug: "suede-retro-runners",
    name: "Suede Retro Runners",
    category: "Shoes",
    priceCents: 5600,
    size: "US 10",
    condition: "Good",
    era: "Y2K",
    brand: "Archive Footwear",
    measurements: "Insole 28 cm · Fits true to size",
    fitNote: "True to size · Standard width",
    stylingNote: "Neutral grey-and-cream suede tones anchor washed blue denim, cargos, or relaxed sweatpants.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Neutral stone-grey suede and cream mesh low-profile runners. Professionally cleaned and sanitized, with plenty of tread left and subtle vintage midsole warmth.",
    imageUrl: "/images/items/suede-retro-runners.webp",
    likesCount: 19,
    isSample: true,
    isSold: false,
  },

  // Look 02 — Sunday Tee (1-piece solo find; trousers & high-tops already sold)
  {
    slug: "faded-sun-graphic-tee",
    name: "Faded Sun Graphic Tee",
    category: "T-Shirts",
    priceCents: 2800,
    size: "M",
    condition: "Good",
    era: "1990s",
    brand: "Single-Stitch Find",
    measurements: 'Pit-to-pit 21.5" · Length 27" · Boxy fit',
    fitNote: "Relaxed unisex M · Slightly boxy",
    stylingNote: "Half-tuck into your own wide-leg trousers or wear loose under an open denim jacket.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "New",
    description:
      "Sun-washed slate-blue heavyweight cotton tee featuring a softly cracked cream sun-and-botanical chest print. Relaxed drape that tucks easily into high-rise trousers.",
    imageUrl: "/images/items/faded-sun-tee.webp",
    likesCount: 31,
    isSample: true,
    isSold: false,
  },
  {
    slug: "olive-pleated-trousers",
    name: "Olive Pleated Trousers",
    category: "Pants",
    priceCents: 4200,
    size: "W28 L30",
    condition: "Excellent",
    era: "1990s",
    brand: "Vintage Tailored",
    measurements: 'Waist 28" · Inseam 29.5" · Rise 12.5"',
    fitNote: "High-rise wide leg",
    stylingNote: "Pair with a tucked vintage graphic tee or a cropped knit cardigan.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Double-pleated wide-leg cotton twill trousers in muted moss olive. Deep side pockets, crisp drape, and an easy everyday silhouette from sneakers to loafers.",
    imageUrl: "/images/items/olive-pleated-trousers.webp",
    likesCount: 18,
    isSample: true,
    isSold: true,
  },
  {
    slug: "canvas-high-tops",
    name: "Canvas High-Tops",
    category: "Shoes",
    priceCents: 3800,
    size: "US 7.5",
    condition: "Well loved",
    era: "2000s",
    brand: "Classic Canvas",
    measurements: "Insole 24.5 cm · Unisex US W9 / M7.5",
    fitNote: "Runs slightly roomy",
    stylingNote: "Easy everyday beater with wide trousers, midi skirts, or cuffed straight jeans.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Washed black canvas high-tops with off-white rubber foxing and fresh cotton laces. Light scuffing along the toe cap gives them that effortless lived-in look.",
    imageUrl: "/images/items/canvas-high-tops.webp",
    likesCount: 12,
    isSample: true,
    isSold: true,
  },

  // Look 03 — Campus Fleece (3 pieces)
  {
    slug: "forest-heavyweight-hoodie",
    name: "Forest Heavyweight Hoodie",
    category: "Hoodies",
    priceCents: 4600,
    size: "XL",
    condition: "Excellent",
    era: "1990s",
    brand: "Blank Archive",
    measurements: 'Pit-to-pit 25.5" · Length 27.5" · Drop shoulder',
    fitNote: "Oversized boxy fit · Works for L–XL",
    stylingNote: "Wear solo with baggy charcoal or light-wash jeans, or layer the hood under a chore coat.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "New",
    description:
      "Thick, structured deep forest-green fleece pullover with a subtle sun-faded wash, double-lined hood, and boxy cropped-waist fit. Zero pilling, freshly steamed.",
    imageUrl: "/images/items/forest-hoodie.webp",
    likesCount: 29,
    isSample: true,
    isSold: false,
  },
  {
    slug: "charcoal-baggy-jeans",
    name: "Charcoal Baggy Jeans",
    category: "Denim",
    priceCents: 4800,
    size: "W34 L31",
    condition: "Good",
    era: "Y2K",
    brand: "Archive Denim",
    measurements: 'Waist 34" · Inseam 31" · Leg opening 9.5"',
    fitNote: "Relaxed baggy cut · Stacks at hem",
    stylingNote: "Balance the wide leg with a boxy hoodie, fitted tee, or cropped workwear jacket.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Relaxed wide-cut faded black denim with subtle charcoal whiskering through the thighs. Stacks cleanly over low-top sneakers and boots alike.",
    imageUrl: "/images/items/charcoal-baggy-jeans.webp",
    likesCount: 22,
    isSample: true,
    isSold: false,
  },
  {
    slug: "gum-sole-court-sneakers",
    name: "Gum-Sole Court Sneakers",
    category: "Shoes",
    priceCents: 5400,
    size: "US 10.5",
    condition: "Excellent",
    era: "2000s",
    brand: "Archive Footwear",
    measurements: "Insole 28.5 cm · Fits true to size",
    fitNote: "True to size · Low-top leather",
    stylingNote: "Adds a subtle burgundy pop under faded black jeans, navy hoodies, or oatmeal fleece.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Vintage-styled burgundy and cream leather court lows anchored on a classic honey gum sole. Minimal toe creasing, crisp insoles, and bold retro color-blocking.",
    imageUrl: "/images/items/gum-sole-sneakers.webp",
    likesCount: 17,
    isSample: true,
    isSold: false,
  },

  // Look 04 — Indigo Layer (3 pieces + model's own top & boots)
  {
    slug: "oversized-trucker-jacket",
    name: "Oversized Trucker Jacket",
    category: "Jackets",
    priceCents: 5800,
    size: "M",
    condition: "Excellent",
    era: "1980s",
    brand: "Heritage Denim",
    measurements: 'Pit-to-pit 22.5" · Length 24.5" · Relaxed fit',
    fitNote: "Roomy vintage M · Easy over knits",
    stylingNote: "Leave unbuttoned over a ribbed knit or graphic tee with brown corduroy or black pants.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "Rare",
    description:
      "Classic late-80s faded indigo denim trucker jacket with copper shank buttons, dual flap chest pockets, and soft broken-in drape ideal for layering over knits.",
    imageUrl: "/images/items/indigo-trucker-jacket.webp",
    likesCount: 26,
    isSample: true,
    isSold: false,
  },
  {
    slug: "saddle-leather-crossbody",
    name: "Saddle Leather Crossbody",
    category: "Accessories",
    priceCents: 3600,
    size: "One size",
    condition: "Excellent",
    era: "1990s",
    brand: "Unbranded Leather",
    measurements: '9.5" W × 7" H × 2.8" D · Adjustable strap',
    fitNote: "Sits neatly at the hip crossbody",
    stylingNote: "Warms up faded indigo denim, chunky knits, or an all-black everyday outfit.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Compact rounded cognac leather saddle bag with a curved front flap, antique-brass round snap-stud tab, and slim crossbody strap. Conditioned with beeswax balm; fits phone, wallet, and keys.",
    imageUrl: "/images/items/saddle-crossbody.webp",
    likesCount: 21,
    isSample: true,
    isSold: false,
  },
  {
    slug: "brown-corduroy-pants",
    name: "Brown Corduroy Pants",
    category: "Pants",
    priceCents: 4000,
    size: "W27 L30",
    condition: "Like new",
    era: "1990s",
    brand: "Vintage Goods",
    measurements: 'Waist 27" · Inseam 30" · Rise 11"',
    fitNote: "High-rise straight leg",
    stylingNote: "Pairs effortlessly with cream or olive knitwear, denim jackets, and leather boots.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Rich dark-chocolate fine-wale corduroy trousers in a crisp high-rise straight cut. Plush pile throughout with no thinning at the knees or cuffs.",
    imageUrl: "/images/items/brown-corduroy-pants.webp",
    likesCount: 14,
    isSample: true,
    isSold: false,
  },

  // Look 05 — Late Record (3 pieces + model's own indigo jeans)
  {
    slug: "caramel-canvas-chore-coat",
    name: "Caramel Canvas Chore Coat",
    category: "Jackets",
    priceCents: 6400,
    size: "L",
    condition: "Good",
    era: "1990s",
    brand: "Workwear Archive",
    measurements: 'Pit-to-pit 24" · Length 28" · Boxy fit',
    fitNote: "Boxy L · Layers over hoodies",
    stylingNote: "Throw over a washed-black tee or grey hoodie with your own dark jeans and boots or derbies.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "Rare",
    description:
      "Heavy duck-canvas workwear chore coat in faded caramel tan with a contrasting dark-brown corduroy collar and three utility patch pockets. Built to outlast another 30 years.",
    imageUrl: "/images/items/caramel-chore-coat.webp",
    likesCount: 34,
    isSample: true,
    isSold: false,
  },
  {
    slug: "washed-black-tour-tee",
    name: "Washed Black Tour Tee",
    category: "T-Shirts",
    priceCents: 3200,
    size: "L",
    condition: "Good",
    era: "Y2K",
    brand: "Indie Print",
    measurements: 'Pit-to-pit 22.5" · Length 28"',
    fitNote: "Classic relaxed L",
    stylingNote: "Layer beneath a tan chore coat or zip hoodie so the ochre eclipse print peeks through.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Charcoal-faded black cotton crewneck with an abstract ochre-and-cream eclipse print inspired by early-2000s record sleeves. Soft hand-feel with zero pinholes.",
    imageUrl: "/images/items/washed-black-tee.webp",
    likesCount: 20,
    isSample: true,
    isSold: false,
  },
  {
    slug: "chunky-leather-derbies",
    name: "Chunky Leather Derbies",
    category: "Shoes",
    priceCents: 6200,
    size: "US 9.5",
    condition: "Excellent",
    era: "1990s",
    brand: "Euro Cobbler",
    measurements: "Insole 27.5 cm · Stitched lug sole",
    fitNote: "True to size · Sturdy lug sole",
    stylingNote: "Dresses up straight-leg denim, baggy charcoal jeans, or relaxed workwear in seconds.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Polished black smooth-leather derby shoes with contrast welt stitching and a sturdy lugged outsole. Freshly buffed with light, natural vamp wear.",
    imageUrl: "/images/items/chunky-leather-derbies.webp",
    likesCount: 16,
    isSample: true,
    isSold: false,
  },

  // Look 06 — Cozy Archive (2-piece drop; denim midi skirt already sold)
  {
    slug: "burgundy-cable-knit",
    name: "Burgundy Cable-Knit",
    category: "Knitwear",
    priceCents: 4800,
    size: "M",
    condition: "Excellent",
    era: "1990s",
    brand: "Heritage Wool",
    measurements: 'Pit-to-pit 22" · Length 24.5" · Slightly slouchy',
    fitNote: "Cozy relaxed M · Fits S–M",
    stylingNote: "Front-tuck into mid-wash jeans or a midi skirt; finish with loafers or clean sneakers.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "New",
    description:
      "Chunky deep-wine wool-blend cable-knit crewneck with sculpted diamond braids and cozy ribbed trim. Hand-washed and dried flat with no pulls or snags.",
    imageUrl: "/images/items/burgundy-cable-knit.webp",
    likesCount: 27,
    isSample: true,
    isSold: false,
  },
  {
    slug: "90s-denim-midi-skirt",
    name: "90s Denim Midi Skirt",
    category: "Denim",
    priceCents: 3800,
    size: "W27 (S/M)",
    condition: "Good",
    era: "1990s",
    brand: "Archive Denim",
    measurements: 'Waist 27" · Length 31" · A-line cut',
    fitNote: "High-rise A-line midi",
    stylingNote: "Pair with chunky sweaters in autumn or a tucked baby tee in warmer weather.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Mid-wash 100% cotton A-line midi skirt with a clean center-front seam and classic slant pockets. Easy movement and timeless pairing with boots or loafers.",
    imageUrl: "/images/items/denim-midi-skirt.webp",
    likesCount: 13,
    isSample: true,
    isSold: true,
  },
  {
    slug: "canvas-archive-tote",
    name: "Canvas Archive Tote",
    category: "Accessories",
    priceCents: 2600,
    size: "One size",
    condition: "Like new",
    era: "2000s",
    brand: "Field Goods",
    measurements: '16" W × 13" H × 5.5" D · Fits 15" laptop',
    fitNote: "Stands upright · Shoulder carry",
    stylingNote: "Adds a utilitarian olive-and-tan touch to knitwear, hoodies, and weekend errands.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Structured heavyweight olive-and-tan two-tone canvas tote with reinforced webbed straps, double-layer bottom, and an exterior slip pocket for daily hauls.",
    imageUrl: "/images/items/canvas-archive-tote.webp",
    likesCount: 19,
    isSample: true,
    isSold: false,
  },

  // 6 Standalone Solo-Rack Pieces (no model photo needed!)
  {
    slug: "oatmeal-boxy-zip-hoodie",
    name: "Oatmeal Boxy Zip Hoodie",
    category: "Hoodies",
    priceCents: 4200,
    size: "L",
    condition: "Excellent",
    era: "Y2K",
    brand: "Blank Archive",
    measurements: 'Pit-to-pit 24.5" · Length 26"',
    fitNote: "Slightly cropped boxy L",
    stylingNote: "Wear open over a white tank or graphic tee with baggy charcoal jeans.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Heather-oatmeal heavyweight zip-up hoodie with a smooth metal zipper, wide kangaroo pockets, and a slightly cropped boxy silhouette made for layering.",
    imageUrl: "/images/items/oatmeal-zip-hoodie.webp",
    likesCount: 18,
    isSample: true,
    isSold: false,
  },
  {
    slug: "rust-ridge-graphic-tee",
    name: "Rust Ridge Graphic Tee",
    category: "T-Shirts",
    priceCents: 2600,
    size: "M",
    condition: "Good",
    era: "1990s",
    brand: "Trail Vintage",
    measurements: 'Pit-to-pit 21" · Length 26.5"',
    fitNote: "True relaxed M · Soft 100% cotton",
    stylingNote: "Solo standout with washed blue jeans, brown corduroys, or layered under an open denim jacket.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "New",
    description:
      "Pigment-dyed terracotta-rust tee with a faded cream mountain-ridge screenprint across the chest. Soft, breathable 100% cotton with authentic collar fade.",
    imageUrl: "/images/items/rust-mountain-tee.webp",
    likesCount: 23,
    isSample: true,
    isSold: false,
  },
  {
    slug: "suede-shearling-jacket",
    name: "Suede Shearling Jacket",
    category: "Jackets",
    priceCents: 8400,
    size: "M",
    condition: "Excellent",
    era: "1980s",
    brand: "Ranch Archive",
    measurements: 'Pit-to-pit 23" · Length 25.5"',
    fitNote: "Structured vintage M · Fits S–M",
    stylingNote: "Let the sherpa collar be the hero — keep the rest simple with a plain tee and straight denim.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: "Rare",
    description:
      "Dark-espresso brushed suede zip jacket crowned with a plush cream sherpa collar. Warm, structured, and loaded with authentic vintage patina.",
    imageUrl: "/images/items/suede-shearling-jacket.webp",
    likesCount: 38,
    isSample: true,
    isSold: false,
  },
  {
    slug: "washed-navy-hoodie",
    name: "Washed Navy Hoodie",
    category: "Hoodies",
    priceCents: 3900,
    size: "L",
    condition: "Good",
    era: "1990s",
    brand: "Campus Fleece",
    measurements: 'Pit-to-pit 24" · Length 27"',
    fitNote: "Relaxed everyday L",
    stylingNote: "Pair with light-wash jeans, a faded dad cap, and your favorite everyday sneakers.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Garment-washed slate-navy pullover hoodie with natural seam fading and a plush brushed interior. A dependable everyday thrift staple.",
    imageUrl: "/images/items/navy-pullover-hoodie.webp",
    likesCount: 11,
    isSample: true,
    isSold: false,
  },
  {
    slug: "olive-striped-cardigan",
    name: "Olive Striped Cardigan",
    category: "Knitwear",
    priceCents: 4400,
    size: "M",
    condition: "Like new",
    era: "1990s",
    brand: "Grandpa Knit Co.",
    measurements: 'Pit-to-pit 22.5" · Length 25.5"',
    fitNote: "Slouchy unisex M",
    stylingNote: "Button two middle buttons over a plain white tee with brown corduroy pants or blue denim.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Relaxed V-neck cardigan in mossy olive and oatmeal stripes finished with carved wooden buttons. Medium-weight knit that wears effortlessly over a plain tee.",
    imageUrl: "/images/items/olive-striped-cardigan.webp",
    likesCount: 25,
    isSample: true,
    isSold: false,
  },
  {
    slug: "washed-charcoal-dad-cap",
    name: "Washed Charcoal Dad Cap",
    category: "Accessories",
    priceCents: 1800,
    size: "One size",
    condition: "Good",
    era: "Y2K",
    brand: "Unbranded Vintage",
    measurements: "Adjustable brass-clasp back strap",
    fitNote: "Unstructured low crown · Adjustable",
    stylingNote: "Easy add-on with any hoodie, graphic tee, or chore coat to unlock 10% off 2+ pieces.",
    photoStyle: "Flat-lay",
    isCutout: true,
    tag: null,
    description:
      "Unstructured six-panel cotton twill cap in sun-faded charcoal with a softly curved brim and clean interior sweatband. Zero logos, pairs with everything.",
    imageUrl: "/images/items/washed-charcoal-cap.webp",
    likesCount: 9,
    isSample: true,
    isSold: false,
  },
];

const SEED_LOOKS: {
  slug: string;
  name: string;
  description: string;
  lookType: LookType;
  styledWith: string | null;
  modelNote: string;
  stylingNote: string;
  sortOrder: number;
  imageUrl: string;
  imageLgUrl: string;
  pins: { slug: string; x: number; y: number }[];
}[] = [
  {
    slug: "90s-workwear",
    name: "90s Workwear",
    description: "Pointed-collar espresso leather jacket, rigid washed denim, and suede retro runners.",
    lookType: "model",
    styledWith: "Charcoal crewneck tee (model's own)",
    modelNote: 'Model 5\'11" · Wearing L jacket, W32 jeans',
    stylingNote: "Wear the jacket unzipped over any plain dark tee to keep focus on the worn-in leather.",
    sortOrder: 1,
    imageUrl: "/images/runway/look-1.webp",
    imageLgUrl: "/images/runway/look-1-lg.webp",
    pins: [
      { slug: "90s-leather-bomber", x: 36, y: 33 },
      { slug: "washed-straight-denim", x: 56, y: 63 },
      { slug: "suede-retro-runners", x: 42, y: 92 },
    ],
  },
  {
    slug: "sunday-flea",
    name: "Sunday Tee",
    description: "Solo thrifted tee drop — styled with previously sold trousers and sneakers for fit.",
    lookType: "model",
    styledWith: "Olive trousers & canvas high-tops (already sold — styling only)",
    modelNote: 'Model 5\'6" · Wearing tagged M (relaxed)',
    stylingNote: "Only the tee is for sale. Half-tuck it into your own wide-leg pants or pair it from the rack below.",
    sortOrder: 2,
    imageUrl: "/images/runway/look-2.webp",
    imageLgUrl: "/images/runway/look-2-lg.webp",
    pins: [{ slug: "faded-sun-graphic-tee", x: 50, y: 34 }],
  },
  {
    slug: "campus-fleece",
    name: "Campus Fleece",
    description: "Heavyweight forest hoodie, baggy charcoal denim, and gum-sole court lows.",
    lookType: "model",
    styledWith: null,
    modelNote: 'Model 6\'0" · Wearing XL hoodie, W34 jeans',
    stylingNote: "All 3 pieces are available separately or together — buy just the hoodie or mix any 2+ for 10% off.",
    sortOrder: 3,
    imageUrl: "/images/runway/look-3.webp",
    imageLgUrl: "/images/runway/look-3-lg.webp",
    pins: [
      { slug: "forest-heavyweight-hoodie", x: 49, y: 34 },
      { slug: "charcoal-baggy-jeans", x: 57, y: 65 },
      { slug: "gum-sole-court-sneakers", x: 42, y: 92 },
    ],
  },
  {
    slug: "indigo-layer",
    name: "Indigo Layer",
    description: "80s denim trucker jacket, snap-stud saddle crossbody, and chocolate corduroy.",
    lookType: "model",
    styledWith: "Rust ribbed top & brown ankle boots (model's own)",
    modelNote: 'Model 5\'5" · Wearing M jacket, W27 pants',
    stylingNote: "Leave the oversized trucker open over a fitted knit and sling the saddle bag across the hip.",
    sortOrder: 4,
    imageUrl: "/images/runway/look-4.webp",
    imageLgUrl: "/images/runway/look-4-lg.webp",
    pins: [
      { slug: "oversized-trucker-jacket", x: 63, y: 33 },
      { slug: "saddle-leather-crossbody", x: 39, y: 46 },
      { slug: "brown-corduroy-pants", x: 56, y: 66 },
    ],
  },
  {
    slug: "late-record",
    name: "Late Record",
    description: "Caramel duck-canvas chore coat over a washed-black graphic tee and lug derbies.",
    lookType: "model",
    styledWith: "Dark indigo straight jeans (model's own)",
    modelNote: 'Model 5\'10" · Wearing L coat & L tee',
    stylingNote: "Layer the boxy chore coat over the faded eclipse tee with your own dark jeans.",
    sortOrder: 5,
    imageUrl: "/images/runway/look-5.webp",
    imageLgUrl: "/images/runway/look-5-lg.webp",
    pins: [
      { slug: "caramel-canvas-chore-coat", x: 62, y: 39 },
      { slug: "washed-black-tour-tee", x: 48, y: 30 },
      { slug: "chunky-leather-derbies", x: 42, y: 92 },
    ],
  },
  {
    slug: "cozy-archive",
    name: "Cozy Archive",
    description: "2-piece drop: deep wine cable-knit sweater and a structured heavy canvas tote.",
    lookType: "model",
    styledWith: "Denim midi skirt (sold) & espresso loafers (model's own)",
    modelNote: 'Model 5\'7" · Wearing tagged M knit',
    stylingNote: "Two pieces left from this fit — tuck the front hem of the knit into your own jeans or skirt.",
    sortOrder: 6,
    imageUrl: "/images/runway/look-6.webp",
    imageLgUrl: "/images/runway/look-6-lg.webp",
    pins: [
      { slug: "burgundy-cable-knit", x: 54, y: 34 },
      { slug: "canvas-archive-tote", x: 34, y: 43 },
    ],
  },
];

const LEGACY_SAMPLE_SLUGS = [
  "brown-shearling-jacket-sample",
  "daisy-days-graphic-tee-sample",
  "everyday-cream-hoodie-sample",
  "classic-canvas-high-tops-sample",
  "oversized-denim-jacket-sample",
  "soft-knit-layers-sample",
  "retro-runner-sneakers-sample",
  "everywhere-tote-sample",
];

/** Projection that strips heavy base64 blobs + secrets from public reads. */
export const PUBLIC_PRODUCT_PROJECTION = {
  imageData: 0,
  secondaryImageData: 0,
  extraImages: 0,
  manageToken: 0,
} as const;

export function toPublicProduct(row: ProductDoc): PublicProduct {
  const hasSecondary = Boolean(row.secondaryImageMime || row.secondaryImageData);
  const primary = row.imageUrl ?? `/api/products/${row.id}/image`;
  const secondary =
    row.secondaryImageUrl ?? (hasSecondary ? `/api/products/${row.id}/image?slot=2` : null);
  const extras = (row.extraImages ?? [])
    .map((_, idx) => `/api/products/${row.id}/image?slot=${idx + 3}`)
    .filter(Boolean);
  const imageUrls = [primary, ...(secondary ? [secondary] : []), ...extras].filter(
    (url, idx, all) => all.indexOf(url) === idx,
  );
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    priceCents: row.priceCents,
    size: row.size,
    condition: row.condition,
    era: row.era,
    brand: row.brand,
    measurements: row.measurements,
    fitNote: row.fitNote,
    stylingNote: row.stylingNote,
    photoStyle: row.photoStyle || "Flat-lay",
    isCutout: row.isCutout,
    isFeatured: row.isFeatured,
    tag: row.tag,
    description: row.description,
    imageUrl: imageUrls[0] ?? primary,
    secondaryImageUrl: secondary,
    imageUrls,
    contactEmail: row.contactEmail,
    instagramHandle: row.instagramHandle,
    likesCount: row.likesCount,
    isSample: row.isSample,
    isSold: row.isSold,
    createdAt: row.createdAt.toISOString(),
  };
}

export function parsePins(raw: string): LookPin[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p) =>
          p &&
          Number.isInteger(p.productId) &&
          typeof p.x === "number" &&
          Number.isFinite(p.x) &&
          typeof p.y === "number" &&
          Number.isFinite(p.y),
      )
      .map((p) => ({
        productId: p.productId,
        x: Math.min(95, Math.max(5, Number(p.x.toFixed(1)))),
        y: Math.min(96, Math.max(5, Number(p.y.toFixed(1)))),
      }));
  } catch {
    return [];
  }
}

export function toPublicLook(row: LookDoc): PublicLook {
  const fallback = `/api/looks/${row.id}/image`;
  const lookType: LookType = (LOOK_TYPES as readonly string[]).includes(row.lookType)
    ? (row.lookType as LookType)
    : "model";
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    lookType,
    styledWith: row.styledWith,
    modelNote: row.modelNote,
    stylingNote: row.stylingNote,
    sortOrder: row.sortOrder,
    imageUrl: row.imageUrl ?? fallback,
    imageLgUrl: row.imageLgUrl ?? row.imageUrl ?? fallback,
    isCutout: row.isCutout,
    pins: parsePins(row.pinsJson),
    isSample: row.isSample,
    createdAt: row.createdAt.toISOString(),
  };
}

const PRODUCT_DEFAULTS: Omit<ProductDoc, "id" | "createdAt" | "slug" | "name" | "category" | "priceCents" | "size" | "condition" | "description"> = {
  era: null,
  brand: null,
  measurements: null,
  fitNote: null,
  stylingNote: null,
  photoStyle: "Flat-lay",
  isCutout: false,
  isFeatured: false,
  tag: null,
  imageUrl: null,
  imageData: null,
  imageMime: null,
  secondaryImageUrl: null,
  secondaryImageData: null,
  secondaryImageMime: null,
  extraImages: null,
  userId: null,
  contactEmail: null,
  instagramHandle: null,
  manageToken: null,
  likesCount: 0,
  isSample: false,
  isSold: false,
};

let seedPromise: Promise<void> | null = null;

async function runSeed() {
  // Materialize embedded seed photography into public/images if missing
  // (e.g. a fresh download of this project).
  ensurePublicAssets();
  await ensureDemoUsers();
  const db = await getDb();
  const productsCol = db.collection<ProductDoc>("products");
  const looksCol = db.collection<LookDoc>("looks");

  const existingCount = await looksCol.countDocuments({}, { limit: 1 });
  const needsSampleRefresh =
    existingCount > 0 &&
    (await looksCol.countDocuments({ isSample: true, modelNote: null }, { limit: 1 })) > 0;
  if (existingCount > 0 && !needsSampleRefresh) return;

  // Clean out earlier v1 placeholder sample rows (never touches user uploads).
  await productsCol.deleteMany({ slug: { $in: LEGACY_SAMPLE_SLUGS }, isSample: true });

  const defaultEmail = serverConfig.contactEmail;

  if (existingCount === 0) {
    for (const item of [...SEED_PRODUCTS].reverse()) {
      await productsCol.updateOne(
        { slug: item.slug },
        {
          $setOnInsert: {
            ...PRODUCT_DEFAULTS,
            ...item,
            isFeatured: FEATURED_SET.has(item.slug),
            contactEmail: defaultEmail,
            instagramHandle: "@reworn.archive",
            id: await nextId("products"),
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
    }
  } else {
    // Idempotently refresh sample products only (never touches user uploads).
    for (const item of SEED_PRODUCTS) {
      await productsCol.updateOne(
        { slug: item.slug, isSample: true },
        {
          $set: {
            name: item.name,
            description: item.description,
            measurements: item.measurements ?? null,
            fitNote: item.fitNote ?? null,
            stylingNote: item.stylingNote ?? null,
            photoStyle: item.photoStyle ?? "Flat-lay",
            isCutout: true,
            isFeatured: FEATURED_SET.has(item.slug),
            isSold: item.isSold ?? false,
            imageUrl: item.imageUrl ?? null,
          },
        },
      );
    }
  }

  const seededRows = await productsCol
    .find({ slug: { $in: SEED_PRODUCTS.map((i) => i.slug) } }, { projection: { id: 1, slug: 1 } })
    .toArray();
  const idBySlug = new Map(seededRows.map((row) => [row.slug, row.id]));

  for (const look of SEED_LOOKS) {
    const pinsJson = JSON.stringify(
      look.pins
        .map((pin) => {
          const productId = idBySlug.get(pin.slug);
          return productId ? { productId, x: pin.x, y: pin.y } : null;
        })
        .filter((pin): pin is LookPin => pin !== null),
    );
    await looksCol.updateOne(
      { slug: look.slug, isSample: true },
      {
        $set: {
          name: look.name,
          description: look.description,
          lookType: look.lookType,
          styledWith: look.styledWith,
          modelNote: look.modelNote,
          stylingNote: look.stylingNote,
          sortOrder: look.sortOrder,
          imageUrl: look.imageUrl,
          imageLgUrl: look.imageLgUrl,
          isCutout: true,
          pinsJson,
        },
        $setOnInsert: {
          id: await nextId("looks"),
          slug: look.slug,
          imageData: null,
          imageMime: null,
          manageToken: null,
          isSample: true,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
  }
}

export async function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

export async function getPublicProducts(): Promise<PublicProduct[]> {
  await ensureSeeded();
  const db = await getDb();
  const rows = await db
    .collection<ProductDoc>("products")
    .find({}, { projection: PUBLIC_PRODUCT_PROJECTION })
    .sort({ isSample: 1, id: -1 })
    .toArray();
  return rows.map((r) => toPublicProduct(r as ProductDoc));
}

export async function getPublicLooks(): Promise<PublicLook[]> {
  await ensureSeeded();
  const db = await getDb();
  const rows = await db
    .collection<LookDoc>("looks")
    .find({}, { projection: { imageData: 0, manageToken: 0 } })
    .sort({ sortOrder: 1, id: 1 })
    .toArray();
  return rows.map((r) => toPublicLook(r as LookDoc));
}

export async function getSubscriberCount(): Promise<number> {
  const db = await getDb();
  return db.collection("subscribers").countDocuments();
}

export async function getStoreData() {
  await ensureSeeded();
  const [products, looks, subscriberCount] = await Promise.all([
    getPublicProducts(),
    getPublicLooks(),
    getSubscriberCount(),
  ]);
  return { products, looks, subscriberCount, settings: getPublicSettings() };
}

export async function getProductBySlug(slug: string): Promise<PublicProduct | null> {
  await ensureSeeded();
  const db = await getDb();
  const row = await db
    .collection<ProductDoc>("products")
    .findOne({ slug }, { projection: PUBLIC_PRODUCT_PROJECTION });
  return row ? toPublicProduct(row as ProductDoc) : null;
}

export async function getLookBySlug(slug: string): Promise<PublicLook | null> {
  await ensureSeeded();
  const db = await getDb();
  const row = await db
    .collection<LookDoc>("looks")
    .findOne({ slug }, { projection: { imageData: 0, manageToken: 0 } });
  return row ? toPublicLook(row as LookDoc) : null;
}
