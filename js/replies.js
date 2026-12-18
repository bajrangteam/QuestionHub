import {
  auth,
  db,
  storage,
  collection,
  doc,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  setDoc,
  deleteDoc,
  getDoc,
  increment,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL,
} from "./firebase.js?v=krim25";
import { requireUser } from "./auth.js?v=krim25";
import { getUploadErrorMessage, validateImage } from "./image-upload.js?v=krim25";
import { $, escapeHtml, formatDate, friendlyError, getAvatar, getDisplayName, toast, renderMarkdown } from "./ui.js?v=krim25";

// Emoji reactions are stored under stable ASCII keys rather than the emoji
// itself, so Firestore field paths never contain non-ASCII characters.
const REACTIONS = [
  { emoji: "👍", key: "thumbsup" },
  { emoji: "🔥", key: "fire" },
  { emoji: "💡", key: "bulb" },
  { emoji: "🚀", key: "rocket" },
];

async function uploadReplyImage(file, userId) {
  if (!file || !file.size) return "";
  validateImage(file);
  const safeName = file.name.replace(/[^a-z0-9._-]/gi, "-").toLowerCase();
  const imageRef = ref(storage, `replies/${userId}/${crypto.randomUUID()}-${safeName}`);
  await uploadBytes(imageRef, file, { contentType: file.type });
  return getDownloadURL(imageRef);
}

function replyMarkup(reply, id) {
  const reactions = reply.reactions || {};
  return `
    <article class="reply-card" data-reply-id="${id}">
      <div class="question-meta">
        <img src="${escapeHtml(reply.authorPhoto)}" alt="" class="avatar">
        <div>
          <strong>${escapeHtml(reply.authorName)}</strong>
          <span>${formatDate(reply.createdAt)}</span>
        </div>
      </div>
      <div class="prose">${renderMarkdown(reply.body)}</div>
      ${reply.imageUrl ? `<img class="reply-image" src="${escapeHtml(reply.imageUrl)}" alt="Reply attachment">` : ""}
      <div class="card-actions">
        <button class="icon-action" data-like-reply="${id}" type="button" aria-label="Like this reply"><i data-lucide="Heart"></i><span>${reply.likeCount || 0}</span></button>
        ${REACTIONS.map(({ emoji, key }) => `
          <button class="emoji-action" data-react-reply="${id}" data-react-key="${key}" type="button" aria-label="React with ${key}" title="React with ${key}">${emoji} ${reactions[key] || 0}</button>
        `).join("")}
      </div>
    </article>
  `;
}

export function initReplies(questionId) {
  const list = $("#reply-list");
  const form = $("#reply-form");
  if (!list || !form || !questionId) return;

  onSnapshot(
    query(collection(db, "questions", questionId, "replies"), orderBy("createdAt", "asc")),
    (snapshot) => {
      list.innerHTML = snapshot.docs.map((docSnap) => replyMarkup(docSnap.data(), docSnap.id)).join("") || `<p class="empty-state">No replies yet. Drop the first signal.</p>`;
      highlightCode(list);
      if (window.lucide) window.lucide.createIcons();
    },
    (error) => {
      console.error("Replies feed failed:", error);
      list.innerHTML = `<p class="empty-state">${escapeHtml(friendlyError(error, "Could not load replies right now."))}</p>`;
    }
  );

  // Keep any visible reply counter in sync with the question document.
  onSnapshot(doc(db, "questions", questionId), (snap) => {
    const count = snap.exists() ? (snap.data().replyCount || 0) : 0;
    document.querySelectorAll("[data-reply-count]").forEach((el) => { el.textContent = String(count); });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = await requireUser();
    if (!user) return;
    const data = new FormData(form);
    const body = String(data.get("body") || "").trim();
    if (!body) {
      toast("Reply cannot be empty.", "error");
      return;
    }
    const submit = form.querySelector("button[type='submit']");
    submit.disabled = true;
    submit.textContent = "Sending...";
    try {
      let imageUrl = "";
      try {
        imageUrl = await uploadReplyImage(data.get("image"), user.uid);
      } catch (imageError) {
        toast(`${getUploadErrorMessage(imageError)} Reply text ke saath post ho raha hai.`, "warning");
      }
      await addDoc(collection(db, "questions", questionId, "replies"), {
        body,
        imageUrl,
        authorId: user.uid,
        authorName: getDisplayName(user),
        authorPhoto: getAvatar(user),
        likeCount: 0,
        reactions: {},
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "questions", questionId), {
        replyCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      form.reset();
      toast("Reply posted live.", "success");
    } catch (error) {
      console.error("Reply failed:", error);
      toast(friendlyError(error, "Could not post your reply. Please try again."), "error");
    } finally {
      submit.disabled = false;
      submit.textContent = "Post reply";
    }
  });

  list.addEventListener("click", async (event) => {
    const likeButton = event.target.closest("[data-like-reply]");
    const reactButton = event.target.closest("[data-react-reply]");
    if (!likeButton && !reactButton) return;
    const user = await requireUser();
    if (!user) return;
    try {
      if (likeButton) {
        const replyId = likeButton.dataset.likeReply;
        const likeRef = doc(db, "questions", questionId, "replies", replyId, "likes", user.uid);
        const likeSnap = await getDoc(likeRef);
        await updateDoc(doc(db, "questions", questionId, "replies", replyId), { likeCount: increment(likeSnap.exists() ? -1 : 1) });
        if (likeSnap.exists()) await deleteDoc(likeRef);
        else await setDoc(likeRef, { userId: user.uid, createdAt: serverTimestamp() });
      }
      if (reactButton) {
        const replyId = reactButton.dataset.reactReply;
        const key = reactButton.dataset.reactKey;
        const replyRef = doc(db, "questions", questionId, "replies", replyId);
        // One reaction per user per emoji: a per-user doc records the reaction,
        // so clicking again toggles it off instead of counting up forever.
        const reactionRef = doc(db, "questions", questionId, "replies", replyId, "reactions", `${user.uid}_${key}`);
        const reactionSnap = await getDoc(reactionRef);
        const delta = reactionSnap.exists() ? -1 : 1;
        await updateDoc(replyRef, { [`reactions.${key}`]: increment(delta) });
        if (reactionSnap.exists()) await deleteDoc(reactionRef);
        else await setDoc(reactionRef, { userId: user.uid, key, createdAt: serverTimestamp() });
      }
    } catch (error) {
      console.error("Reply action failed:", error);
      toast(friendlyError(error, "Could not update that reply. Please try again."), "error");
    }
  });
}

// Local copy so a stale cached ui.js can never break module loading.
function highlightCode(root = document) {
  if (!window.hljs) return;
  root.querySelectorAll("pre code").forEach((block) => {
    try { window.hljs.highlightElement(block); } catch (e) { /* ignore */ }
  });
}
