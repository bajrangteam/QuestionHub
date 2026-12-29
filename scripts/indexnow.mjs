// Submit URLs to IndexNow (Bing, Yandex, Seznam, Naver) after a deploy.
// Usage: node scripts/indexnow.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const KEY = "67c6a4a96ecca788f173987554c9902f";
const HOST = "bajrangteam.github.io";
const KEY_LOCATION = `https://${HOST}/QuestionHub/${KEY}.txt`;

function urlsFrom(file) {
  try {
    const xml = fs.readFileSync(path.join(ROOT, file), "utf8");
    return [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].trim());
  } catch {
    return [];
  }
}

const urls = [...new Set([...urlsFrom("sitemap.xml"), ...urlsFrom("sitemap-questions.xml")])]
  .filter((u) => u.startsWith(`https://${HOST}/QuestionHub/`))
  .slice(0, 10000);

if (!urls.length) {
  console.log("IndexNow: no URLs found, skipping.");
  process.exit(0);
}

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls }),
});

console.log(`IndexNow: submitted ${urls.length} URLs, status ${res.status}`);
