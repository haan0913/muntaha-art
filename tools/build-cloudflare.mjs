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
  "ma005a-sculpture-01.jpg",
  "ma005a-sculpture-01-md.jpg",
  "ma005a-sculpture-02.jpg",
  "ma005a-sculpture-02-md.jpg",
  "ma005a-sculpture-03.jpg",
  "ma005a-sculpture-03-md.jpg",
  "ma005a-sculpture-04.jpg",
  "ma005a-sculpture-05.jpg",
  "ma005a-sculpture-06.jpg",
  "ma005a-sculpture-06-md.jpg",
  "ma005a-sculpture-07.jpg",
  "ma005a-sculpture-07-md.jpg",
  "ma005a-sculpture-08.jpg",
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

console.log(`Cloudflare Pages output ready: ${out}`);
