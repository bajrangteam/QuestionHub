# Root site (bajrangteam.github.io)

GitHub serves `https://bajrangteam.github.io/` only from a repository named
**`bajrangteam.github.io`**. Right now that repository does not exist, so the
domain root returns 404 — and Google Search Console's sitemap fetch fails when
it resolves a sitemap against the root.

## Why this matters

In Search Console the property is `https://bajrangteam.github.io/` (domain
root). A sitemap submitted as `sitemap.xml` resolves to
`https://bajrangteam.github.io/sitemap.xml`, which 404s. That is the
"Couldn't fetch" error.

## Fix (2 minutes, on github.com)

1. Create a new **public** repository named `bajrangteam.github.io`.
2. Copy the three files in this folder into it: `index.html`, `robots.txt`,
   `sitemap.xml`.
3. Commit to `main`.
4. Settings → Pages → Source: **Deploy from a branch**, branch `main`, folder
   `/ (root)`. Save.
5. Wait ~1 minute, then open:
   - https://bajrangteam.github.io/ → redirects to /QuestionHub/
   - https://bajrangteam.github.io/sitemap.xml → the sitemap index
   - https://bajrangteam.github.io/robots.txt → allow all + sitemap line

## In Search Console

Either submit `QuestionHub/sitemap-index.xml` under the root property, or (cleaner)
add a URL-prefix property `https://bajrangteam.github.io/QuestionHub/`, verify it
with the existing `googleb644b76877ab833c.html` file, and submit
`sitemap-index.xml` there. Remove the three failing sitemap rows first.
