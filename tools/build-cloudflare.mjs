import { cp, mkdir, rm, stat, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist");

const copyEntries = [
  "index.html",
  "404.html",
  "styles.css",
  "script.js",
  "robots.txt",
  "sitemap.xml",
  "_headers",
  "_redirects",
  "content",
  "assets/brand",
];

const artworkAllowlist = [
  "barely-hanging.jpg",
  "barely-hanging-md.jpg",
  "buldak-spicy-ramen.jpg",
  "buldak-spicy-ramen-md.jpg",
  "chiaroscuro-still-life.jpg",
  "chiaroscuro-still-life-md.jpg",
  "charjon-1.jpg",
  "charjon-1-md.jpg",
  "charjon-2.jpg",
  "charjon-2-md.jpg",
  "charjon-3.jpg",
  "charjon-3-md.jpg",
  "charjon-4.jpg",
  "charjon-4-md.jpg",
  "for-them-from-me.jpg",
  "for-them-from-me-md.jpg",
  "lisbon-lemon-tree.jpg",
  "lisbon-lemon-tree-md.jpg",
  "ma005a-photography-01.jpg",
  "ma005a-photography-01-md.jpg",
  "ma005a-photography-02.jpg",
  "ma005a-photography-02-md.jpg",
  "ma008-naris-forms.jpg",
  "ma008-naris-forms-md.jpg",
  "ma008-pomegranates.jpg",
  "ma008-pomegranates-md.jpg",
  "ma011-monochrome-still-life.jpg",
  "ma011-monochrome-still-life-md.jpg",
  "ma011-photography-1900.jpg",
  "ma011-photography-1900-md.jpg",
  "ma011-photography-1726.jpg",
  "ma011-photography-1726-md.jpg",
  "ma011-photography-1651-recovered.jpg",
  "ma011-photography-1651-recovered-md.jpg",
  "ma011-photography-1793.jpg",
  "ma011-photography-1793-md.jpg",
  "ma011-photography-2301-2-2.jpg",
  "ma011-photography-2301-2-2-md.jpg",
  "ma011-photography-1929.jpg",
  "ma011-photography-1929-md.jpg",
  "ma011-photography-2425.jpg",
  "ma011-photography-2425-md.jpg",
  "ma011-photography-1600.jpg",
  "ma011-photography-1600-md.jpg",
  "ma020-sculpture-01-v1.png",
  "ma020-sculpture-02-v1.jpg",
  "ma020-sculpture-03-v1.jpg",
  "ma020-sculpture-04-v1.jpg",
  "ma020-sculpture-05-v1.jpg",
  "ma020-sculpture-06-v1.jpg",
  "ma020-sculpture-07-v1.jpg",
  "ma020-sculpture-08-v1.jpg",
  "narrative-painting.jpg",
  "narrative-painting-md.jpg",
  "muntaha-portrait-gallery.jpg",
  "muntaha-portrait-gallery-md.jpg",
  "spark-my-heart.jpg",
  "spark-my-heart-md.jpg",
  "speakeasy.jpg",
  "speakeasy-md.jpg",
  "speed-of-light.jpg",
  "speed-of-light-md.jpg",
  "still-david.jpg",
  "still-david-md.jpg",
  "the-eleventh-hour-01.jpg",
  "the-eleventh-hour-01-md.jpg",
  "the-eleventh-hour-02.jpg",
  "the-eleventh-hour-02-md.jpg",
  "the-eleventh-hour-03.jpg",
  "the-eleventh-hour-03-md.jpg",
  "the-eleventh-hour-04.jpg",
  "the-eleventh-hour-04-md.jpg",
  "untitled-gouache.jpg",
  "untitled-gouache-md.jpg",
];

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of copyEntries) {
  const src = path.join(root, entry);
  if (await exists(src)) {
    await cp(src, path.join(out, entry), { recursive: true });
  }
}

// Fingerprint mutable code/style assets so a new HTML document never points
// to an older immutable URL. Keep the stable copies for older HTML clients.
const siteAssets = path.join(out, "assets", "site");
await mkdir(siteAssets, { recursive: true });
let index = await readFile(path.join(out, "index.html"), "utf8");
let script = await readFile(path.join(out, "script.js"), "utf8");
// Pair each release script with exact content bytes rather than mutable URLs.
for (const file of ["site.json", "artworks.json", "journal.json"]) {
  const bytes = await readFile(path.join(out, "content", file));
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const name = `${path.basename(file, ".json")}.${digest}.json`;
  const marker = `loadJson("content/${file}")`;
  if (!script.includes(marker)) throw new Error(`Missing content reference to ${file}`);
  script = script.replace(marker, `loadJson("/assets/site/${name}")`);
  await writeFile(path.join(siteAssets, name), bytes);
}
for (const file of ["styles.css", "script.js"]) {
  const bytes = file === "script.js" ? Buffer.from(script, "utf8") : await readFile(path.join(out, file));
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const ext = path.extname(file);
  const name = `${path.basename(file, ext)}.${digest}${ext}`;
  const marker = file === "styles.css" ? /href="styles\.css\?v=\d+"/ : /src="script\.js\?v=\d+"/;
  if (!marker.test(index)) throw new Error(`Missing versioned reference to ${file}`);
  index = index.replace(marker, `${file === "styles.css" ? "href" : "src"}="/assets/site/${name}"`);
  await writeFile(path.join(siteAssets, name), bytes);
}
await writeFile(path.join(out, "index.html"), index);

await mkdir(path.join(out, "assets", "artwork"), { recursive: true });
for (const file of artworkAllowlist) {
  await cp(path.join(root, "assets", "artwork", file), path.join(out, "assets", "artwork", file));
}

// Generate public share pages from the published catalog only.
const htmlEscape = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const siteConfig = JSON.parse(await readFile(path.join(out, "content/site.json"), "utf8"));
const catalog = JSON.parse(await readFile(path.join(out, "content/artworks.json"), "utf8"));
const artworks = Array.isArray(catalog) ? catalog : catalog.items;
if (!Array.isArray(artworks)) throw new Error("Invalid artwork catalog");
const origin = new URL(siteConfig.site.url).origin;
const artist = siteConfig.site.artistName || "Muntaha Rahman";
const previewDir = path.join(out, "assets", "share");
await mkdir(previewDir, { recursive: true });
const routeTags = { paintings: ["painting"], photography: ["photography"], sculpture: ["sculpture", "ceramics"], design: ["design", "typography", "graphic design"], paper: ["paper", "drawing", "gouache"] };
for (const route of ["contact", "works", "works/all", ...Object.keys(routeTags).map(slug => "works/" + slug)]) {
  const file = path.join(out, route + ".html");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, index.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, '<link rel="canonical" href="' + origin + "/" + route + '" />'));
}
const seen = new Set();
for (const art of artworks) {
  if (typeof art.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(art.id) || seen.has(art.id)) {
    throw new Error("Invalid or duplicate artwork share ID: " + art.id);
  }
  seen.add(art.id);
  const title = (art.title || "Untitled") + " — Muntaha";
  const details = [art.year, art.medium, art.dimensions, art.technique].filter(Boolean).join(" · ");
  const imageAlt = art.alt || art.title || "Artwork";
  const description = [details, art.alt || art.collection || "Artwork", "By " + artist + "."].filter(Boolean).join(" — ");
  const asset = art.imageMd || art.image;
  if (typeof asset !== "string" || !/^assets\/artwork\/[a-zA-Z0-9_-]+\.(?:jpg|png|webp)$/.test(asset) || !artworkAllowlist.includes(path.basename(asset))) {
    throw new Error("Invalid or unpublished preview image for " + art.id);
  }
  const bytes = await readFile(path.join(out, asset));
  const extension = path.extname(asset).toLowerCase();
  const validImage = extension === ".jpg" ? bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 : extension === ".png" ? bytes.length > 12 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!validImage) throw new Error("Invalid share preview source for " + art.id);
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const previewExt = extension;
  const previewMime = extension === ".jpg" ? "image/jpeg" : extension === ".png" ? "image/png" : "image/webp";
  const previewName = art.id + "." + digest + previewExt;
  await writeFile(path.join(previewDir, previewName), bytes);
  const image = origin + "/assets/share/" + previewName;
  const shareUrl = origin + "/artwork/" + art.id;
  const target = "/works/all/art/" + encodeURIComponent(art.id);
  const esc = htmlEscape;
  const page = [
    "<!doctype html>", '<html lang="en">', "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + esc(title) + "</title>",
    '<meta name="description" content="' + esc(description) + '">',
    '<link rel="canonical" href="' + esc(shareUrl) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Muntaha">',
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(description) + '">',
    '<meta property="og:url" content="' + esc(shareUrl) + '">',
    '<meta property="og:image" content="' + esc(image) + '">',
    '<meta property="og:image:secure_url" content="' + esc(image) + '">',
    '<meta property="og:image:type" content="' + previewMime + '">',
    '<meta property="og:image:alt" content="' + esc(imageAlt) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(title) + '">',
    '<meta name="twitter:description" content="' + esc(description) + '">',
    '<meta name="twitter:image" content="' + esc(image) + '">',
    '<meta name="twitter:image:alt" content="' + esc(imageAlt) + '">',
    '<style>body{margin:2rem auto;padding:0 1.25rem;max-width:45rem;color:#222;font:1rem/1.6 Georgia,serif;background:#fff}img{display:block;max-width:100%;max-height:70vh;width:auto;height:auto}a{color:#a6232a}h1{font-weight:400}</style>',
    "</head>", "<body><main>",
    '<p><a href="/">Muntaha</a></p>',
    "<h1>" + esc(art.title || "Untitled") + "</h1>",
    '<img src="/assets/share/' + esc(previewName) + '" alt="' + esc(imageAlt) + '">',
    "<p>" + esc(description) + "</p>",
    '<p><a id="view-artwork" href="' + esc(target) + '">View artwork in the portfolio</a></p>',
    "</main>",
    '<script>window.location.replace(document.getElementById("view-artwork").href);</script>',
    "</body></html>", ""
  ].join("\n");
  const pageDir = path.join(out, "artwork");
  await mkdir(pageDir, { recursive: true });
  await writeFile(path.join(pageDir, art.id + ".html"), page);
  // Real HTML assets for deep links and crawlers; the app opens the same dialog.
  const artworkRoutes = ["all", ...Object.entries(routeTags).filter(([, tags]) => tags.some(tag => art.tags?.includes(tag))).map(([slug]) => slug)];
  const previewMeta = page.split("\n").filter(line => /<(?:meta (?:property="og:|name="twitter:|name="description")|link rel="canonical")/.test(line)).join("\n");
  const artworkShell = index.replace(/^.*<(?:meta (?:property="og:|name="twitter:|name="description")|link rel="canonical").*\r?\n/gm, "").replace("</head>", previewMeta + "\n</head>");
  for (const category of artworkRoutes) {
    const dir = path.join(out, "works", category, "art");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, art.id + ".html"), artworkShell);
  }
}
console.log("Generated " + seen.size + " artwork sharing pages.");

console.log(`Cloudflare Pages output ready: ${out}`);
