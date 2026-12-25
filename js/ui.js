import { auth, onAuthStateChanged } from "./firebase.js?v=krim29";

export const categories = [
  { name: "Gaming", icon: "Gamepad2", color: "#36e7ff" },
  { name: "Cyber Security", icon: "ShieldCheck", color: "#8b5cf6" },
  { name: "Technology", icon: "Cpu", color: "#00ffc8" },
  { name: "AI & Robots", icon: "Bot", color: "#67e8f9" },
  { name: "Sci-Fi", icon: "Rocket", color: "#c084fc" },
  { name: "Space", icon: "Orbit", color: "#7dd3fc" },
  { name: "Science", icon: "Atom", color: "#22d3ee" },
  { name: "News & Current Affairs", icon: "Radio", color: "#60a5fa" },
  { name: "Coding", icon: "Code2", color: "#34d399" },
  { name: "Movies & Entertainment", icon: "Clapperboard", color: "#f472b6" },
  { name: "Sports", icon: "Trophy", color: "#facc15" },
  { name: "Education", icon: "GraduationCap", color: "#2dd4bf" },
  { name: "Business", icon: "BriefcaseBusiness", color: "#38bdf8" },
  { name: "Memes & Fun", icon: "Laugh", color: "#fb7185" },
  { name: "Mystery & Paranormal", icon: "Ghost", color: "#d946ef" },
  { name: "Social Media", icon: "Share2", color: "#a78bfa" },
  { name: "FutureTech", icon: "Sparkles", color: "#45ffd2" },
];

export const $ = (selector, scope = document) => scope.querySelector(selector);
export const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

export function formatDate(timestamp) {
  if (timestamp === null || timestamp === undefined) return "just now";
  const date = timestamp && timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const time = date.getTime();
  if (!Number.isFinite(time)) return "unknown date";
  const seconds = Math.floor((Date.now() - time) / 1000);
  if (seconds < 0) {
    const ahead = Math.abs(seconds);
    if (ahead < 60) return "in a moment";
    if (ahead < 3600) return `in ${Math.floor(ahead / 60)}m`;
    if (ahead < 86400) return `in ${Math.floor(ahead / 3600)}h`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function initialsAvatar(name) {
  const label = String(name || "QH").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "QH";
  let h = 0;
  for (const ch of String(name || "QH")) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="hsl(${h},55%,22%)"/><text x="32" y="41" font-family="system-ui,sans-serif" font-size="26" font-weight="700" fill="hsl(${h},85%,72%)" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Use a local initials avatar when there is no photo or the photo is the old
// external dicebear URL (no network request needed).
export function avatarFor(photo, name) {
  if (photo && !/api\.dicebear\.com/.test(photo)) return photo;
  return initialsAvatar(name);
}

export function getAvatar(user) {
  return avatarFor(user?.photoURL, user?.displayName || user?.email || "QH");
}

export function getDisplayName(user) {
  return user?.displayName || user?.email?.split("@")[0] || "Anonymous";
}

export function escapeHtml(value = "") {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

export function toast(message, type = "info") {
  const stack = $(".toast-stack") || document.body.appendChild(Object.assign(document.createElement("div"), { className: "toast-stack" }));
  const item = document.createElement("div");
  item.className = `toast toast-${type}`;
  item.textContent = message;
  stack.appendChild(item);
  requestAnimationFrame(() => item.classList.add("is-visible"));
  setTimeout(() => {
    item.classList.remove("is-visible");
    setTimeout(() => item.remove(), 280);
  }, 3400);
}

export function showSkeleton(container, count = 3) {
  container.innerHTML = Array.from({ length: count }, () => `
    <article class="question-card skeleton-card">
      <div class="skeleton-line wide"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line short"></div>
    </article>
  `).join("");
}

export function initParticles() {
  const canvas = $("#particle-canvas");
  if (!canvas) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  const particles = [];
  const pointer = { x: -1000, y: -1000 };
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  // Low-end devices: skip the animated background entirely.
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory || 8;
  if (cores <= 2 || mem <= 2) return;
  const FRAME_MS = 33; // cap at ~30fps
  let lastFrame = 0;
  let rafId = 0;

  const resize = () => {
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const seed = () => {
    particles.length = 0;
    // Fewer particles: the old 95 with shadowBlur was the main jank source.
    const total = Math.min(26, Math.floor(innerWidth / 44));
    for (let i = 0; i < total; i += 1) {
      particles.push({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        r: Math.random() * 1.8 + 0.8,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        hue: [188, 155, 48][Math.floor(Math.random() * 3)],
      });
    }
  };
  const draw = (now = 0) => {
    rafId = requestAnimationFrame(draw);
    if (now - lastFrame < FRAME_MS) return;
    lastFrame = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    particles.forEach((p, i) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > innerWidth) p.vx *= -1;
      if (p.y < 0 || p.y > innerHeight) p.vy *= -1;
      const dist = Math.hypot(pointer.x - p.x, pointer.y - p.y);
      if (dist < 120) {
        p.x += (p.x - pointer.x) * 0.004;
        p.y += (p.y - pointer.y) * 0.004;
      }
      // No shadowBlur: it is very expensive on software-rendered canvas.
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 95%, 65%, 0.7)`;
      ctx.fill();
      for (let j = i + 1; j < Math.min(particles.length, i + 9); j += 1) {
        const q = particles[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 115) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(67, 225, 255, ${0.12 - d / 1000})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }
    });
  };
  const start = () => { if (!rafId) rafId = requestAnimationFrame(draw); };
  const stop = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } };

  addEventListener("resize", () => { resize(); seed(); });
  let moveRaf = 0;
  addEventListener("pointermove", (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (moveRaf) return;
    moveRaf = requestAnimationFrame(() => {
      moveRaf = 0;
      document.documentElement.style.setProperty("--mouse-x", `${pointer.x}px`);
      document.documentElement.style.setProperty("--mouse-y", `${pointer.y}px`);
    });
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop(); else start();
  });
  resize();
  seed();
  start();
}

export function isGuestLoggedOut() {
  try { return localStorage.getItem(GUEST_LOGOUT_KEY) === "1"; } catch (e) { return false; }
}

export function setGuestLoggedOut(value) {
  try { localStorage.setItem(GUEST_LOGOUT_KEY, value ? "1" : "0"); } catch (e) { /* ignore */ }
}

export function initNav() {
  const toggle = $(".nav-toggle");
  // Keyboard: Escape closes the mobile menu.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const linksEl = $(".nav-links");
    if (linksEl?.classList.contains("is-open")) {
      linksEl.classList.remove("is-open");
      $(".nav-toggle")?.setAttribute("aria-expanded", "false");
    }
  });
  const links = $(".nav-links");
  toggle?.addEventListener("click", () => {
    if (!links) return;
    const isOpen = links.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(isOpen));
  });
  document.addEventListener("click", (event) => {
    if (!links || !links.classList.contains("is-open")) return;
    if (event.target.closest(".nav-links") || event.target.closest(".nav-toggle")) return;
    links.classList.remove("is-open");
    toggle?.setAttribute("aria-expanded", "false");
  });
  $$(".nav-link").forEach((link) => {
    const current = location.pathname.split("/").pop() || "index.html";
    if (link.getAttribute("href") === current) { link.classList.add("is-active"); link.setAttribute("aria-current", "page"); }
  });
  const profileLink = $("[data-profile-link]");
  onAuthStateChanged(auth, (user) => {
    const active = !!user && !(user.isAnonymous && isGuestLoggedOut());
    if (profileLink) profileLink.hidden = !active;
    $$("[data-auth-visible]").forEach((el) => { el.hidden = !active; });
    $$("[data-guest-visible]").forEach((el) => { el.hidden = active; });
  });
}

export function renderCategoryCards(container, onClick) {
  if (!container) return;
  container.innerHTML = categories.map((category) => `
    <button class="category-card" style="--accent:${category.color}" data-category="${escapeHtml(category.name)}">
      <i data-lucide="${category.icon}"></i>
      <span>${escapeHtml(category.name)}</span>
    </button>
  `).join("");
  container.onclick = (event) => {
    const card = event.target.closest(".category-card");
    if (card && onClick) onClick(card.dataset.category);
  };
  if (window.lucide) window.lucide.createIcons();
}

export function initTyping() {
  const el = $("[data-typing]");
  if (!el) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = "answers";
    return;
  }
  const words = ["answers", "ideas", "debugging", "debates", "curiosity"];
  let word = 0;
  let char = 0;
  let deleting = false;
  const tick = () => {
    if (document.hidden) { setTimeout(tick, 500); return; }
    const current = words[word];
    char += deleting ? -1 : 1;
    el.textContent = current.slice(0, char);
    if (!deleting && char === current.length) deleting = true;
    if (deleting && char === 0) {
      deleting = false;
      word = (word + 1) % words.length;
    }
    setTimeout(tick, deleting ? 58 : 105);
  };
  tick();
}

export function initPageChrome() {
  // Skip-to-content link for keyboard users.
  if (!document.querySelector(".skip-link")) {
    const main = document.querySelector("main");
    if (main) {
      if (!main.id) main.id = "main";
      const skip = document.createElement("a");
      skip.className = "skip-link";
      skip.href = "#main";
      skip.textContent = "Skip to content";
      document.body.insertBefore(skip, document.body.firstChild);
    }
  }
  // If any image fails (e.g. an external avatar service is blocked), swap in
  // the local favicon so the UI never shows a broken image.
  if (!window.__imgFallbackBound) {
    window.__imgFallbackBound = true;
    document.addEventListener("error", (event) => {
      const img = event.target;
      if (!img || img.tagName !== "IMG" || img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = "1";
      const icon = document.querySelector('link[rel="icon"]');
      img.src = (icon && icon.href) || "favicon.svg";
    }, true);
  }
  initParticles();
  initNav();
  initTyping();
  initMarkdownPaste();
  // Paint any icons that are static in the HTML (nav toggle, password eye).
  const paintIcons = () => { if (window.lucide) window.lucide.createIcons(); };
  paintIcons();
  window.addEventListener("load", paintIcons);
  document.body.classList.add("page-ready");
}

// Turn a Firebase/SDK error into a short, user-safe message. The raw error
// (which can contain console links, project ids, rule text, etc.) is never
// rendered in the UI - callers log the original to the console for debugging.
export function friendlyError(error, fallback = "Something went wrong. Please try again.") {
  const code = (error && error.code) || "";
  const map = {
    "permission-denied": "You don't have permission to do that.",
    "unauthenticated": "Your session expired. Please log in again.",
    "failed-precondition": "This section is temporarily unavailable. Please try again shortly.",
    "unavailable": "Network problem. Please check your connection and retry.",
    "not-found": "That item could not be found.",
    "resource-exhausted": "Too many requests right now. Please wait a moment.",
    "deadline-exceeded": "The request timed out. Please try again.",
    "cancelled": "The request was cancelled.",
  };
  return map[code] || fallback;
}

// Render Markdown safely if marked + DOMPurify are available, else fall back
// to escaped text with line breaks preserved.
export function renderMarkdown(text) {
  const src = String(text ?? "");
  if (window.marked && window.DOMPurify) {
    try {
      return window.DOMPurify.sanitize(window.marked.parse(src));
    } catch (e) {
      console.warn("Markdown render failed", e);
    }
  }
  return escapeHtml(src).replace(/\n/g, "<br>");
}

// Plain-text excerpt for cards (strip common Markdown markers).
export function stripMarkdown(text) {
  return String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`~-]+/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// Convert rich-text pastes (Word, Google Docs, web pages) into Markdown so the
// formatting survives in a plain textarea. Requires Turndown (vendored).
export function initMarkdownPaste() {
  document.querySelectorAll("textarea[data-markdown-input]").forEach((area) => {
    if (area.dataset.pasteBound) return;
    area.dataset.pasteBound = "1";
    area.addEventListener("paste", (event) => {
      const cd = event.clipboardData;
      if (!cd) return;
      const html = cd.getData("text/html");
      if (!html) return;
      const insert = () => {
        let md = "";
        try {
          const td = new window.TurndownService({
            headingStyle: "atx", hr: "---", bulletListMarker: "-",
            codeBlockStyle: "fenced", emDelimiter: "*", strongDelimiter: "**", linkStyle: "inlined",
          });
          if (window.turndownPluginGfm) td.use(window.turndownPluginGfm.gfm);
          td.addRule("dropDataImages", {
            filter: (node) => node.nodeName === "IMG" && String(node.getAttribute("src") || "").startsWith("data:"),
            replacement: () => "",
          });
          md = td.turndown(html).trim();
        } catch (e) {
          console.warn("Paste conversion failed", e);
          return;
        }
        if (!md) return;
        const start = area.selectionStart ?? area.value.length;
        const end = area.selectionEnd ?? area.value.length;
        area.value = area.value.slice(0, start) + md + area.value.slice(end);
        const pos = start + md.length;
        area.selectionStart = area.selectionEnd = pos;
        area.dispatchEvent(new Event("input", { bubbles: true }));
        toast("Formatting converted to Markdown.", "success");
      };
      if (window.TurndownService) { event.preventDefault(); insert(); return; }
      // Load Turndown on first rich paste instead of on page load.
      event.preventDefault();
      loadVendor("turndown.js")
        .then(() => loadVendor("turndown-plugin-gfm.js"))
        .then(insert)
        .catch(() => toast("Could not load the paste converter.", "error"));
    });
  });
}

export function vendorBase() {
  const tag = document.querySelector('script[src*="app.js"]');
  return tag ? tag.getAttribute("src").replace(/js\/app\.js.*$/, "") : "";
}

const vendorLoaded = new Map();
function loadVendor(file) {
  const src = vendorBase() + "js/vendor/" + file;
  if (vendorLoaded.has(src)) return vendorLoaded.get(src);
  const promise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${file}`));
    document.head.appendChild(s);
  });
  vendorLoaded.set(src, promise);
  return promise;
}

// Highlight code blocks, loading highlight.js only when a code block exists.
export function highlightCode(root = document) {
  const blocks = root.querySelectorAll("pre code");
  if (!blocks.length) return;
  const run = () => blocks.forEach((block) => {
    try { window.hljs.highlightElement(block); } catch (e) { console.warn("Highlight failed", e); }
  });
  if (window.hljs) { run(); return; }
  loadVendor("highlight.min.js").then(run).catch(() => {});
}
