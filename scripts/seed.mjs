// Seed QuestionHub Firestore with realistic-looking activity.
//
//   cd scripts
//   npm install
//   # put your service account key at scripts/serviceAccountKey.json
//   npm run seed          # add demo users + questions + replies + likes
//   npm run seed:wipe     # wipe seeded collections first, then seed
//
// Uses the Firebase Admin SDK, which bypasses security rules. Never commit
// serviceAccountKey.json — it is gitignored.

import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  || path.join(process.cwd(), "serviceAccountKey.json");

if (!fs.existsSync(keyPath)) {
  console.error(`\n✖ Service account key not found at:\n  ${keyPath}\n\n` +
    "Firebase Console → Project settings → Service accounts → Generate new private key,\n" +
    "save it as scripts/serviceAccountKey.json, then re-run.\n");
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });
const db = admin.firestore();
const { Timestamp } = admin.firestore;

const WIPE = process.argv.includes("--wipe");
const CONFIRM = process.argv.includes("--yes");

/* ------------------------------------------------------------------ rng */
let seedState = 1337;
const rnd = () => { seedState = (seedState * 1664525 + 1013904223) >>> 0; return seedState / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const chance = (p) => rnd() < p;

/* --------------------------------------------------------------- content */
const USERS = [
  "Aarav Sharma", "Priya Nair", "Rohan Verma", "Isha Patel", "Kabir Singh",
  "Meera Iyer", "Aditya Rao", "Sneha Gupta", "Vikram Joshi", "Ananya Das",
  "Rahul Menon", "Tara Khan",
];
const avatar = (name) =>
  `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=0f1025`;

const QUESTIONS = {
  "Gaming": [
    ["Best budget gaming mouse under ₹2,000?", "My old mouse double-clicks. Looking for something reliable for FPS games."],
    ["Why does my GPU fan ramp up instantly?", "It hits 100% for a second when I open any game, then settles."],
    ["Controller vs keyboard for racing games?", "Trying to decide which is actually faster for sim racing."],
  ],
  "Cyber Security": [
    ["How do I know if a password manager is safe?", "Any signs a password manager is trustworthy before I move everything into it?"],
    ["Is 2FA with SMS still okay in 2026?", "Some sites only offer SMS. How bad is that really?"],
    ["How to spot a phishing email quickly?", "The fake ones are getting really good. What should I check first?"],
  ],
  "Technology": [
    ["SSD vs NVMe — will I notice the difference?", "Mostly browsing, some video editing. Is NVMe worth the extra?"],
    ["Best way to back up a laptop automatically?", "I keep forgetting manual backups and lost files once already."],
    ["Should I upgrade RAM or CPU first?", "Laptop feels slow with many tabs open. What gives the biggest gain?"],
  ],
  "AI & Robots": [
    ["What is the difference between AI and machine learning?", "People use them interchangeably. Where is the actual line?"],
    ["Can a small local model replace a cloud AI?", "Privacy matters to me. What can I realistically run on a laptop?"],
    ["How do image generators actually learn?", "Curious about the training part, not just the prompts."],
  ],
  "Sci-Fi": [
    ["Best sci-fi book to start with?", "Never read sci-fi but want something not too dense."],
    ["Which sci-fi movie aged the best?", "Rewatched a few classics and some feel dated. Which still hold up?"],
    ["Is the 'three-body problem' really unsolvable?", "Keep seeing it referenced. What does it actually mean?"],
  ],
  "Space": [
    ["How far can we actually see in space?", "Confused about the edge of the observable universe."],
    ["Why does the Moon look bigger near the horizon?", "Is it a real effect or just an illusion?"],
    ["What happens to a body in zero gravity long-term?", "Curious about muscle and bone loss over months."],
  ],
  "Science": [
    ["Why does hot water sometimes freeze faster?", "Saw the Mpemba effect mentioned — is it real?"],
    ["How do vaccines actually train immunity?", "Want a simple but accurate explanation."],
    ["Why is the sky blue but sunsets red?", "The usual answer never fully made sense to me."],
  ],
  "News & Current Affairs": [
    ["How do you verify breaking news before sharing?", "Too many fake screenshots going around."],
    ["Best way to follow daily news without doomscrolling?", "I want to stay informed but not anxious."],
    ["How do fact-checkers work so fast?", "Do they have a checklist or is it just experience?"],
  ],
  "Coding": [
    ["When should I use a Map instead of an object?", "In JavaScript, both seem to do the same thing."],
    ["How do you structure a growing vanilla JS project?", "No framework, but the files are getting messy."],
    ["Why does my async function return a Promise?", "Trying to understand await properly."],
  ],
  "Movies & Entertainment": [
    ["Best movie with a twist you didn't see coming?", "No spoilers, just names please."],
    ["Why do sequels usually feel worse?", "Is it budget, writing, or just expectations?"],
    ["Which show gets better after season one?", "Many start slow — which are worth sticking with?"],
  ],
  "Sports": [
    ["How do you improve stamina without a gym?", "Home workouts only, no equipment."],
    ["What makes a good cricket captain?", "Tactics or man-management — which matters more?"],
    ["Is stretching before a run actually useful?", "Some say it hurts performance. What is right?"],
  ],
  "Education": [
    ["How to study for long hours without burning out?", "Two hours in and my focus is gone."],
    ["Active recall vs rereading — which works?", "I keep rereading and forgetting everything."],
    ["Best free resources to learn statistics?", "Need something practical, not just theory."],
  ],
  "Business": [
    ["How do you price a freelance project?", "Hourly or fixed price — what works better?"],
    ["What is a realistic first-year revenue target?", "Small online store, one person running it."],
    ["How to validate a product idea cheaply?", "Before spending months building it."],
  ],
  "Memes & Fun": [
    ["What's the most useless skill you have?", "Mine is opening a bottle with a spoon."],
    ["Which meme format refuses to die?", "And why does it keep coming back?"],
    ["Best comeback to 'you're too quiet'?", "Need something friendly, not rude."],
  ],
  "Mystery & Paranormal": [
    ["What's the creepiest unexplained case you know?", "Real cases only, no fiction."],
    ["Why do people believe in haunted places?", "Curious about the psychology, not the ghosts."],
    ["Are 'glitches in the matrix' just memory errors?", "Experienced one recently and it spooked me."],
  ],
  "Social Media": [
    ["How to grow an account without buying followers?", "Organic only, even if slow."],
    ["Is deleting social media actually good for you?", "Anyone done it long term?"],
    ["How do algorithms decide what you see?", "Trying to understand the basics."],
  ],
  "FutureTech": [
    ["Will we get real brain-computer interfaces soon?", "Or is it still decades away?"],
    ["What tech will feel normal in 10 years?", "Like smartphones did after 2010."],
    ["Are quantum computers actually useful yet?", "Or still mostly research?"],
  ],
};

const REPLY_TEMPLATES = [
  "This is a great question — here's what worked for me:",
  "I ran into the same thing last week.",
  "Short answer: it depends on your setup.",
  "Honestly, the simplest option is usually the best here.",
  "I tried this before and it fixed it for me.",
  "Good point. Worth also checking the settings first.",
  "Not an expert, but this is what I found.",
  "Following — I want to know this too.",
  "You're right to ask; a lot of guides get this wrong.",
  "I'd start small and test before committing.",
];
const REPLY_BODY = [
  "Start with the cheapest change and measure the difference.",
  "Check the logs first — they usually point straight at the cause.",
  "I'd recommend a small test before doing it at scale.",
  "There's a trade-off here between speed and simplicity.",
  "This worked for me: do it in steps, not all at once.",
  "Make sure your data is backed up before anything else.",
  "The default settings are fine for most people, honestly.",
  "Give it a day or two — sometimes it settles on its own.",
];
const REACTION_KEYS = ["thumbsup", "fire", "bulb", "rocket"];

/* ------------------------------------------------------------- utilities */
const now = Date.now();
const minutesAgo = (m) => Timestamp.fromDate(new Date(now - m * 60 * 1000));
const randomDateBetween = (minMinutes, maxMinutes) => minutesAgo(int(minMinutes, maxMinutes));

let pending = [];
let committed = 0;
async function flush() {
  if (!pending.length) return;
  const batch = db.batch();
  for (const op of pending) op(batch);
  await batch.commit();
  committed += pending.length;
  pending = [];
}
async function queue(fn) {
  pending.push(fn);
  if (pending.length >= 400) await flush();
}

/* ------------------------------------------------------------------ wipe */
if (WIPE) {
  if (!CONFIRM) {
    console.error("\n✖ --wipe needs --yes to confirm (it deletes all questions & users).\n");
    process.exit(1);
  }
  console.log("Wiping questions and users…");
  await db.recursiveDelete(db.collection("questions"));
  await db.recursiveDelete(db.collection("users"));
  console.log("Wiped.\n");
}

/* ------------------------------------------------------------------ seed */
console.log("Seeding users…");
const userDocs = USERS.map((name, i) => {
  const uid = "seed-user-" + String(i + 1).padStart(2, "0");
  return { uid, name, email: `demo${i + 1}@questionhub.local`, photoURL: avatar(name) };
});
for (const u of userDocs) {
  await queue((b) => b.set(db.collection("users").doc(u.uid), {
    uid: u.uid, name: u.name, email: u.email, photoURL: u.photoURL,
    bookmarks: [], updatedAt: Timestamp.fromDate(new Date(now)),
  }));
}

let questionIndex = 0;
const allQuestions = [];
for (const [category, items] of Object.entries(QUESTIONS)) {
  for (const [title, description] of items) {
    const author = pick(userDocs);
    // newest few questions are within the last 12 hours so the feed looks live
    const createdAt = questionIndex < 8
      ? randomDateBetween(3, 720)
      : randomDateBetween(720, 60 * 24 * 21);
    const qref = db.collection("questions").doc();
    const likes = userDocs.filter(() => chance(0.55)).slice(0, 9);
    const likeCount = likes.length;
    const repliesCount = questionIndex < 10 ? int(1, 5) : int(0, 3);

    allQuestions.push({ ref: qref, category, author, createdAt, likeCount, repliesCount });

    await queue((b) => b.set(qref, {
      title, description, category,
      tags: [category.split(" ")[0].toLowerCase(), pick(["help", "discussion", "question", "tips"])],
      imageUrl: "",
      authorId: author.uid, authorName: author.name, authorPhoto: author.photoURL,
      likeCount, replyCount: repliesCount,
      bookmarks: [],
      createdAt, updatedAt: createdAt,
    }));

    for (const liker of likes) {
      await queue((b) => b.set(qref.collection("likes").doc(liker.uid), {
        userId: liker.uid, createdAt: Timestamp.fromDate(new Date(createdAt.toMillis() + int(1, 120) * 60000)),
      }));
    }

    for (let r = 0; r < repliesCount; r++) {
      const replier = pick(userDocs);
      const rref = qref.collection("replies").doc();
      const rLikes = userDocs.filter(() => chance(0.25)).slice(0, 4);
      const reactions = {};
      for (const k of REACTION_KEYS) if (chance(0.4)) reactions[k] = int(1, 6);
      const rCreated = Timestamp.fromDate(new Date(createdAt.toMillis() + int(5, 240) * 60000));
      await queue((b) => b.set(rref, {
        body: `${pick(REPLY_TEMPLATES)} ${pick(REPLY_BODY)}`,
        imageUrl: "",
        authorId: replier.uid, authorName: replier.name, authorPhoto: replier.photoURL,
        likeCount: rLikes.length, reactions, createdAt: rCreated,
      }));
      for (const liker of rLikes) {
        await queue((b) => b.set(rref.collection("likes").doc(liker.uid), {
          userId: liker.uid, createdAt: Timestamp.fromDate(new Date(rCreated.toMillis() + int(1, 60) * 60000)),
        }));
      }
    }
    questionIndex++;
  }
}

// bookmarks so profiles are not empty
console.log("Seeding bookmarks…");
for (const u of userDocs) {
  const picks = allQuestions.filter(() => chance(0.2)).slice(0, 4).map((q) => q.ref.id);
  if (picks.length) {
    await queue((b) => b.set(db.collection("users").doc(u.uid), { bookmarks: picks }, { merge: true }));
  }
}

await flush();

console.log(`\n✔ Done. Wrote ${committed} documents.`);
console.log(`  Users: ${userDocs.length}`);
console.log(`  Questions: ${allQuestions.length}`);
console.log("\nOpen your site — the feed, trending and categories should now look active.\n");
