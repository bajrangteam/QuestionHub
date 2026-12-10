# Seeding demo activity

This script fills your Firestore project with realistic-looking activity so the
site does not look empty: 12 demo users, ~50 questions across all 17 categories,
replies, likes, reactions and bookmarks — with timestamps spread over the last
three weeks (the newest ones within the last 12 hours).

It uses the **Firebase Admin SDK**, which bypasses security rules. Run it once
against your own project.

## 1. Get a service account key

Firebase Console → **Project settings** (⚙️) → **Service accounts** →
**Generate new private key**. Save the JSON as:

```
scripts/serviceAccountKey.json
```

This file is gitignored — never commit it.

## 2. Install and run

```bash
cd scripts
npm install
npm run seed
```

To wipe previously seeded `questions` and `users` first (destructive):

```bash
npm run seed:wipe
```

## 3. Check the site

Reload the site. The home feed, trending list and every category page should now
have content, replies and counts.

## Notes

- **It appends** — running `npm run seed` twice creates a second batch. Use
  `npm run seed:wipe` to reset.
- The category pages use a composite index (`category` + `createdAt`); the app
  falls back to client-side sorting until you deploy
  `firestore.indexes.json`, so it works either way.
- These are clearly demo accounts (`@questionhub.local`). If you show the site
  publicly, consider marking it as demo data rather than presenting it as real
  community activity.
- To keep it looking alive long-term, the better path is real posts — invite a
  few friends to ask one question each, and reply to every question within a
  day. That beats seeded data for trust.
