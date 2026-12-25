// Generate static, crawlable pages for every question.
//   cd scripts && node build-question-pages.mjs
// Auth: FIREBASE_SERVICE_ACCOUNT (JSON string) or ./serviceAccountKey.json
//
// Output: q/<slug>-<id>.html, q/index.html, sitemap-questions.xml

import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";

const ROOT = process.env.OUT_ROOT ? path.resolve(process.env.OUT_ROOT) : path.resolve(process.cwd(), "..");
const BASE = "https://bajrangteam.github.io/QuestionHub";
const VER = "krim7";

function loadCredential() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
  const p = path.join(process.cwd(), "serviceAccountKey.json");
  if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  throw new Error("No credentials: set FIREBASE_SERVICE_ACCOUNT or add serviceAccountKey.json");
}

admin.initializeApp({ credential: admin.credential.cert(loadCredential()) });
const db = admin.firestore();

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
const slugify = (s) => String(s || "question").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "question";
const toDate = (v) => {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  if (typeof v.seconds === "number") return new Date(v.seconds * 1000);
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};
const fmt = (d) => (d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const iso = (d) => (d ? d.toISOString() : "");

const CAT_SLUG = {
  "Gaming": "gaming", "Cyber Security": "cyber-security", "Technology": "technology",
  "AI & Robots": "ai-robots", "Sci-Fi": "sci-fi", "Space": "space", "Science": "science",
  "News & Current Affairs": "news-current-affairs", "Coding": "coding",
  "Movies & Entertainment": "movies-entertainment", "Sports": "sports", "Education": "education",
  "Business": "business", "Memes & Fun": "memes-fun", "Mystery & Paranormal": "mystery-paranormal",
  "Social Media": "social-media", "FutureTech": "futuretech",
};

function head({ title, desc, canonical, prefix, jsonLd = [] }) {
  const ld = jsonLd.map((j) => `  <script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#070709">
  <meta name="description" content="${esc(desc)}">
  <title>${esc(title)}</title>
  <link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">
  <link rel="icon" type="image/png" sizes="48x48" href="${prefix}favicon-48.png">
  <link rel="icon" type="image/png" sizes="96x96" href="${prefix}favicon-96.png">
  <link rel="apple-touch-icon" href="${prefix}apple-touch-icon.png">
  <link rel="canonical" href="${canonical}">
  <link rel="manifest" href="${prefix}manifest.webmanifest">
  <meta name="robots" content="noindex,follow">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="QuestionHub">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${BASE}/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="${prefix}css/style.css?v=${VER}">
  <link rel="stylesheet" href="${prefix}css/animations.css?v=${VER}">
  <link rel="stylesheet" href="${prefix}css/responsive.css?v=${VER}">
  <script src="${prefix}js/vendor/lucide.min.js" defer></script>
  <script src="${prefix}js/vendor/marked.min.js" defer></script>
  <script src="${prefix}js/vendor/purify.min.js" defer></script>
  <script type="module" src="${prefix}js/app.js?v=${VER}"></script>
${ld}
</head>`;
}

const nav = (prefix) => `  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="${prefix}index.html"><span class="brand-dot"></span>QuestionHub</a>
      <nav class="nav-links" aria-label="Primary navigation">
        <a class="nav-link" href="${prefix}index.html">Home</a>
        <a class="nav-link" href="${prefix}ask.html">Ask</a>
        <a class="nav-link" href="${prefix}topics/index.html">Topics</a>
        <a class="nav-link" href="${prefix}profile.html" data-profile-link hidden>Profile</a>
        <a class="nav-link" href="${prefix}login.html" data-guest-visible>Login</a>
      </nav>
      <button class="nav-toggle" type="button" aria-label="Open menu" aria-expanded="false"><i data-lucide="Menu"></i></button>
    </div>
  </header>`;

const footer = (prefix) => `  <footer class="site-footer">
    <p class="brand-line"><span class="brand-dot"></span>QuestionHub</p>
    <p>A live community Q&amp;A. Ask anything across 17 channels.</p>
    <nav class="footer-links" aria-label="Footer">
      <a href="${prefix}index.html">Home</a>
      <a href="${prefix}topics/index.html">Topics</a>
      <a href="${prefix}blog/index.html">Blog</a>
      <a href="${prefix}q/index.html">All questions</a>
      <a href="${prefix}ask.html">Ask</a>
      <a href="${prefix}about.html">About</a>
      <a href="${prefix}contact.html">Contact</a>
      <a href="${prefix}privacy.html">Privacy</a>
    </nav>
  </footer>`;

async function main() {
  console.log("Reading questions…");
  const qSnap = await db.collection("questions").get();
  const questions = qSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  console.log("questions:", questions.length);

  console.log("Reading replies (collection group)…");
  const rSnap = await db.collectionGroup("replies").get();
  const repliesByQ = new Map();
  rSnap.forEach((d) => {
    const qid = d.ref.parent.parent ? d.ref.parent.parent.id : null;
    if (!qid) return;
    if (!repliesByQ.has(qid)) repliesByQ.set(qid, []);
    repliesByQ.get(qid).push({ id: d.id, ...d.data() });
  });
  console.log("replies:", rSnap.size);

  questions.sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));

  const outDir = path.join(ROOT, "q");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const urls = [];
  let written = 0;

  for (const q of questions) {
    const created = toDate(q.createdAt);
    const cat = q.category || "General";
    const catSlug = CAT_SLUG[cat] || "topics";
    const slug = `${slugify(q.title)}-${q.id}`;
    const canonical = `${BASE}/q/${slug}.html`;
    const replies = (repliesByQ.get(q.id) || []).sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
    const shown = replies.slice(0, 25);
    const more = replies.length - shown.length;

    const desc = (q.description || "").replace(/\s+/g, " ").slice(0, 158);

    const jsonLd = [
      {
        "@context": "https://schema.org",
        "@type": "DiscussionForumPosting",
        headline: q.title || "Question",
        text: q.description || "",
        datePublished: iso(created),
        dateModified: iso(toDate(q.updatedAt) || created),
        author: { "@type": "Person", name: q.authorName || "QuestionHub user" },
        interactionStatistic: [
          { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: q.likeCount || 0 },
          { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: q.replyCount || replies.length },
        ],
        comment: shown.map((r) => ({
          "@type": "Comment",
          text: r.body || "",
          author: { "@type": "Person", name: r.authorName || "QuestionHub user" },
          dateCreated: iso(toDate(r.createdAt)),
        })),
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${BASE}/` },
          { "@type": "ListItem", position: 2, name: "Topics", item: `${BASE}/topics/index.html` },
          { "@type": "ListItem", position: 3, name: cat, item: `${BASE}/topics/${catSlug}.html` },
          { "@type": "ListItem", position: 4, name: q.title || "Question", item: canonical },
        ],
      },
    ];

    const replyHtml = shown.map((r) => `        <article class="q-reply">
          <p class="q-reply-meta"><strong>${esc(r.authorName || "User")}</strong> · ${esc(fmt(toDate(r.createdAt)))}</p>
          <div class="prose" data-markdown>${esc(r.body || "")}</div>
        </article>`).join("\n") || `        <p class="empty-state">No replies yet. <a href="../question.html?id=${esc(q.id)}">Be the first to reply</a>.</p>`;

    const tags = (Array.isArray(q.tags) ? q.tags : []).map((t) => `<span>#${esc(t)}</span>`).join("");

    const page = `${head({
      title: `${q.title || "Question"} — QuestionHub`,
      desc: desc || "A question on QuestionHub.",
      canonical, prefix: "../", jsonLd,
    })}
<body data-page="question-static">
  <canvas id="particle-canvas" aria-hidden="true"></canvas>
  <div class="mouse-glow" aria-hidden="true"></div>

${nav("../")}

  <main class="page page--narrow">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>›</span>
      <a href="../topics/index.html">Topics</a> <span>›</span>
      <a href="../topics/${catSlug}.html">${esc(cat)}</a> <span>›</span>
      <span>Question</span>
    </nav>

    <article class="q-static">
      <p class="tag"><span class="tag-dot"></span> ${esc(cat)}</p>
      <h1>${esc(q.title || "Question")}</h1>
      <p class="q-meta">Asked by <strong>${esc(q.authorName || "User")}</strong>${created ? " · " + esc(fmt(created)) : ""} · ${q.likeCount || 0} likes · ${q.replyCount || replies.length} replies</p>
      <div class="prose" data-markdown>${esc(q.description || "")}</div>
      ${q.imageUrl ? `<img class="detail-image" src="${esc(q.imageUrl)}" alt="Question attachment" loading="lazy">` : ""}
      ${tags ? `<div class="tag-row">${tags}</div>` : ""}
      <div class="hero-cta">
        <a class="btn primary" href="../question.html?id=${esc(q.id)}">Open live thread</a>
        <a class="btn ghost" href="../ask.html">Ask your own question</a>
      </div>
    </article>

    <section class="section">
      <div class="section-head"><div><p class="kicker">Replies</p><h2>${replies.length} ${replies.length === 1 ? "reply" : "replies"}</h2></div></div>
      <div class="q-replies">
${replyHtml}
      </div>
      ${more > 0 ? `<p class="q-more">${more} more replies on the <a href="../question.html?id=${esc(q.id)}">live thread</a>.</p>` : ""}
    </section>

    <section class="section">
      <div class="section-head"><div><p class="kicker">More</p><h2>Keep exploring</h2></div></div>
      <div class="topic-links">
        <a href="../topics/${catSlug}.html">More ${esc(cat)} questions</a>
        <a href="../topics/index.html">All topics</a>
        <a href="../q/index.html">All questions</a>
      </div>
    </section>
  </main>

${footer("../")}

  <div class="toast-stack" aria-live="polite"></div>
  <script>
  window.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-markdown]").forEach(function (el) {
      if (window.marked && window.DOMPurify) el.innerHTML = window.DOMPurify.sanitize(window.marked.parse(el.textContent));
    });
    var blocks = document.querySelectorAll("pre code");
    if (blocks.length) {
      var hs = document.createElement("script");
      hs.src = "../js/vendor/highlight.min.js";
      hs.onload = function () { blocks.forEach(function (b) { try { window.hljs.highlightElement(b); } catch (e) {} }); };
      document.head.appendChild(hs);
    }
  });
  </script>
</body>
</html>
`;
    fs.writeFileSync(path.join(outDir, `${slug}.html`), page);
    urls.push(canonical);
    written++;
    if (written % 200 === 0) console.log("  written", written);
  }

  // q/index.html
  const list = questions.map((q) => {
    const slug = `${slugify(q.title)}-${q.id}`;
    return `        <li><a href="${slug}.html">${esc(q.title || "Question")}</a> <span class="q-index-cat">${esc(q.category || "")}</span></li>`;
  }).join("\n");
  const indexPage = `${head({
    title: "All questions — QuestionHub",
    desc: `Browse ${questions.length} questions and answers across 17 channels on QuestionHub.`,
    canonical: `${BASE}/q/index.html`, prefix: "../",
    jsonLd: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "All questions", url: `${BASE}/q/index.html` }],
  })}
<body data-page="questions-index">
  <canvas id="particle-canvas" aria-hidden="true"></canvas>
  <div class="mouse-glow" aria-hidden="true"></div>

${nav("../")}

  <main class="page">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="../index.html">Home</a> <span>›</span> <span>All questions</span>
    </nav>
    <section class="page-hero">
      <p class="tag"><span class="tag-dot"></span> ${questions.length} questions</p>
      <h1>All questions</h1>
      <p class="hero-sub">Every question on QuestionHub, newest first. Open one to read the full thread.</p>
    </section>
    <section class="section">
      <input id="q-filter" class="tool-search__input" type="search" placeholder="Filter questions…" aria-label="Filter questions" style="width:100%;margin:0 0 16px">
      <ul class="q-index">
${list}
      </ul>
    </section>
  </main>

${footer("../")}

  <div class="toast-stack" aria-live="polite"></div>
  <script>
  window.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-markdown]").forEach(function (el) {
      if (window.marked && window.DOMPurify) el.innerHTML = window.DOMPurify.sanitize(window.marked.parse(el.textContent));
    });
    var blocks = document.querySelectorAll("pre code");
    if (blocks.length) {
      var hs = document.createElement("script");
      hs.src = "../js/vendor/highlight.min.js";
      hs.onload = function () { blocks.forEach(function (b) { try { window.hljs.highlightElement(b); } catch (e) {} }); };
      document.head.appendChild(hs);
    }
    var filter = document.getElementById("q-filter");
    if (filter) filter.addEventListener("input", function () {
      var v = filter.value.toLowerCase();
      document.querySelectorAll(".q-index li").forEach(function (li) {
        li.hidden = v !== "" && li.textContent.toLowerCase().indexOf(v) === -1;
      });
    });
  });
  </script>
</body>
</html>
`;
  fs.writeFileSync(path.join(outDir, "index.html"), indexPage);
  urls.push(`${BASE}/q/index.html`);

  // sitemap-questions.xml
  const lm = new Date().toISOString();
  const sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
  for (const u of urls) sm.push("  <url>", `    <loc>${u}</loc>`, `    <lastmod>${lm}</lastmod>`, "  </url>");
  sm.push("</urlset>");
  fs.writeFileSync(path.join(ROOT, "sitemap-questions.xml"), sm.join("\n") + "\n");

  console.log(`\n✔ Generated ${written} question pages + q/index.html`);
  console.log(`  sitemap-questions.xml: ${urls.length} URLs`);
}

main().catch((e) => { console.error(e); process.exit(1); });
