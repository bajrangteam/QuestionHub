# QuestionHub — detailing checklist

Living list. `[x]` shipped, `[ ]` planned. Grouped by area.

## Discovery & SEO (what gets a site indexed and found)
- [x] `sitemap.xml` + `sitemap-index.xml` + robots (path issue with GSC noted in docs/root-site)
- [x] Canonical, OG, Twitter, JSON-LD on every page type
- [x] `WebSite` + `SearchAction` (sitelinks search box) on the home page
- [x] Breadcrumbs + `BreadcrumbList` on the question page
- [x] Related questions under a thread (internal linking)
- [x] `FAQPage` schema on blog guides
- [x] RSS feed (`feed.xml`) linked from blog pages
- [x] `manifest.webmanifest` (installable, theme colour)
- [x] IndexNow key + `scripts/indexnow.mjs` + workflow step (Bing/Yandex ping)
- [x] Live question/answer counts on the home page (social proof)
- [x] Static question pages (noindex, crawlable) and topic pages
- [ ] Per-question OG images
- [ ] Tag pages (`/tags/<tag>.html`)
- [ ] Structured data validation run in Search Console

## Reliability
- [x] Vendor marked, DOMPurify, Turndown, highlight.js, lucide (no CDN at runtime)
- [x] Static icons painted on load (login nav toggle, password eye)
- [x] Cache-bust every internal JS import (`?v=` on imports and script tags)
- [x] Image error fallback to the local icon (blocked avatar services)
- [x] Single `<h1>` per page, semantic heading order
- [ ] Service-worker offline shell (read-only cache)
- [ ] Retry + offline banner when Firestore is unreachable

## Accessibility
- [x] `aria-label` on the global search input
- [x] `aria-current="page"` on the active nav link
- [x] Labelled reaction buttons (aria-label + title)
- [x] Skip-to-content link
- [x] `:focus-visible` outline on interactive elements
- [x] Escape closes the mobile nav
- [ ] Trap focus inside the edit dialog (native dialog handles most cases)
- [ ] Colour-contrast pass on muted text and category cards
- [ ] `aria-live` count for search results

## Layout & polish
- [x] Footer aligned to the 1120px content grid
- [x] Long code blocks scroll inside the card (no page overflow)
- [x] Markdown hint left-aligned on mobile
- [x] Login: guest block separated with its own divider; shorter "Sign up" tab
- [x] Empty state for "Saved questions" when logged out
- [ ] Sticky section headers on long feeds
- [ ] Consistent vertical rhythm between sections on mobile

## Content & navigation
- [x] Custom 404 page with useful links
- [x] Client-side filter on `/q/index.html` (1000+ links)
- [ ] Breadcrumbs on topic and blog index pages
- [ ] Blog: reading time + share row
- [ ] About: roadmap section

## Question & reply UX
- [x] Author can edit their question
- [x] Copy-link button on the question page
- [x] Markdown rendering + rich-text paste → Markdown
- [x] Syntax highlighting with a crimson theme
- [ ] Code block language label + copy button
- [ ] Reply character counter and disabled state when empty
- [ ] Relative timestamps ("2 min ago") with a title tooltip
- [ ] Delete own question/reply with confirmation

## Auth
- [x] Anonymous (guest) login with a chosen display name
- [x] Random unique username when the guest name is blank
- [x] Unique usernames via `usernames/{name}` lock docs
- [x] Phone (OTP) login with a country selector
- [x] Guest soft-logout (same guest account on re-login)
- [ ] Link a guest account to Google/phone (upgrade path)
- [ ] Profile: edit display name after signup

## Performance
- [x] Lazy-load card avatars (`loading="lazy"`, `decoding="async"`)
- [x] Local vendored libraries (no third-party round trips)
- [ ] Split `app.js` per page type
- [ ] Preload the hero font only
- [ ] Paginate or lazy-render `/q/index.html`

## Security & data
- [x] Hardened Firestore rules (author-only edits, field size limits)
- [x] Description limit raised to 100,000 characters
- [ ] Storage rules deploy (manual step in Firebase console)
- [ ] Rotate the exposed service-account key
- [ ] Rate limiting / spam guard on question creation
- [ ] Report / moderation flow for harmful questions
