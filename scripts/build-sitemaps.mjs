// Regenerate sitemap.xml (indexable pages), sitemap-questions.xml (all
// question pages) and sitemap-index.xml (references both).
// Usage: node scripts/build-sitemaps.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASE = "https://bajrangteam.github.io/QuestionHub";
const TODAY = new Date().toISOString().slice(0, 10);
const EXCLUDE = new Set(["404.html"]);

const files = [];
for (const dir of ["", "topics", "blog"]) {
  const abs = path.join(ROOT, dir);
  for (const name of fs.readdirSync(abs)) {
    if (!name.endsWith(".html")) continue;
    const rel = dir ? `${dir}/${name}` : name;
    if (EXCLUDE.has(rel)) continue;
    if (/^google[0-9a-f]+\.html$/i.test(name)) continue;
    files.push(rel);
  }
}

const isIndexable = (rel) => {
  const html = fs.readFileSync(path.join(ROOT, rel), "utf8");
  return !/name="robots"\s+content="[^"]*noindex/i.test(html);
};

const indexable = files.filter(isIndexable).sort();
const skipped = files.filter((f) => !isIndexable(f));

const questionFiles = fs
  .readdirSync(path.join(ROOT, "q"))
  .filter((n) => n.endsWith(".html"))
  .map((n) => `q/${n}`)
  .sort();

const priority = (rel) => {
  if (rel === "index.html") return "1.0";
  if (rel === "topics/index.html") return "0.9";
  if (rel.startsWith("topics/")) return "0.8";
  if (rel.startsWith("blog/")) return "0.7";
  if (rel === "ask.html") return "0.8";
  if (rel === "question.html") return "0.6";
  if (rel === "about.html") return "0.5";
  if (rel === "contact.html") return "0.4";
  if (rel === "privacy.html") return "0.3";
  if (rel === "login.html") return "0.3";
  if (rel === "profile.html") return "0.2";
  return "0.5";
};

const url = (rel, p) => `  <url>
    <loc>${BASE}/${rel}</loc>
    <lastmod>${TODAY}</lastmod>
    <priority>${p}</priority>
  </url>`;

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable.map((rel) => url(rel, priority(rel))).join("\n")}
</urlset>
`;

const questions = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${questionFiles.map((rel) => url(rel, rel === "q/index.html" ? "0.6" : "0.5")).join("\n")}
</urlset>
`;

const index = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${BASE}/sitemap.xml</loc>
    <lastmod>${TODAY}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${BASE}/sitemap-questions.xml</loc>
    <lastmod>${TODAY}</lastmod>
  </sitemap>
</sitemapindex>
`;

fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);
fs.writeFileSync(path.join(ROOT, "sitemap-questions.xml"), questions);
fs.writeFileSync(path.join(ROOT, "sitemap-index.xml"), index);
fs.writeFileSync(path.join(ROOT, "sitemapindex.xml"), index);

console.log(`sitemap.xml: ${indexable.length} URLs`);
console.log(`sitemap-questions.xml: ${questionFiles.length} URLs`);
console.log(`sitemap-index.xml: references 2 sitemaps`);
if (skipped.length) console.log(`skipped (noindex): ${skipped.join(", ")}`);
