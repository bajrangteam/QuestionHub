# Prompt playbook (from this chat)

## Your pattern in this chat

1. Short, imperative asks, often Hinglish or Devanagari ("fix", "check", "isko fix karo").
2. You lead with a screenshot or a live URL when something looks wrong.
3. You want the fix shipped, not explained — direct commits to `main`, no PR review.
4. You test by using the site, and you expect bugs to be found by running it, not by reading code.
5. You care about how it looks: colours, alignment, code blocks, "kriminal jaisa" references.
6. You iterate in tight loops: one issue per message, next issue right after.
7. You push on auth/UX details: guest names, uniqueness, phone login, edit rights.
8. You track SEO closely: Search Console screenshots, sitemaps, indexing status.
9. You set standing rules (research first) and expect them to persist.
10. You want proof: commit ids, test counts, and what changed.

## Ten prompts

1. **Research first.** "Before touching anything, research this task and tell me what you found, then implement it."
2. **Test-driven bug hunt.** "Run the site in a browser, find every bug you can, fix them, and show the test counts."
3. **Visual detailing pass.** "Take desktop and mobile screenshots of every page type, list the visual problems, and fix them."
4. **SEO/indexing audit.** "Check sitemaps, robots, canonical, schema and indexing status; fix what blocks Google."
5. **Content push.** "Write one new long-form guide in the blog, link it internally, and add it to the sitemap and feed."
6. **Auth/UX hardening.** "Audit the login flows (guest, Google, email, phone) and fix gaps, edge cases and validation."
7. **Performance pass.** "Measure load time, vendor what is remote, lazy-load images and split the JS."
8. **Accessibility pass.** "Run an accessibility audit (labels, headings, focus, contrast) and fix the failures."
9. **Security pass.** "Review Firestore and Storage rules, tighten anything loose, deploy and verify."
10. **Status report.** "Give me one line per change: what changed, commit id, test counts, and what is next."
