import {
  auth,
  onAuthStateChanged,
  db,
  storage,
  collection,
  doc,
  query,
  orderBy,
  where,
  limit,
  startAfter,
  onSnapshot,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  setDoc,
  deleteDoc,
  increment,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL,
} from "./firebase.js?v=krim29";
import { requireUser } from "./auth.js?v=krim29";
import { getUploadErrorMessage, validateImage } from "./image-upload.js?v=krim29";
import { $, categories, escapeHtml, formatDate, friendlyError, getAvatar, getDisplayName, avatarFor, showSkeleton, toast, stripMarkdown } from "./ui.js?v=krim29";

const DEFAULT_PAGE_SIZE = 8;
const savedIds = new Set(); // question ids the current user has bookmarked

function questionTime(value) {
  if (!value) return 0;
  if (typeof value.toDate === "function") return value.toDate().getTime();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

function withTimeout(promise, message = "Request timed out. Firebase rules/network check karo.", ms = 15000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function getQuestionErrorMessage(error) {
  const messages = {
    "permission-denied": "Firestore rules write allow nahi kar rahe. Firebase Console > Firestore rules mein authenticated create allow karo.",
    "unauthenticated": "Session expire ho gaya. Login karke dobara publish karo.",
    "failed-precondition": "Firestore database/index setup incomplete hai. Firebase Console mein Firestore Database enable karo.",
    "unavailable": "Firebase temporarily unavailable hai. Network check karke dobara try karo.",
  };
  return messages[error.code] || "Question publish nahi ho paya. Thodi der baad try karo.";
}

function setFirebaseStatus(type, message) {
  const box = $("#firebase-status");
  if (!box) return;
  box.className = `firebase-status ${type}`;
  const icon = type === "ok" ? "CircleCheck" : type === "error" ? "TriangleAlert" : "LoaderCircle";
  box.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(message)}</span>`;
  if (window.lucide) window.lucide.createIcons();
}

export function questionCard(question, id) {
  const tagList = Array.isArray(question.tags) ? question.tags : [];
  const tags = tagList.slice(0, 4).map((tag) => `<span>#${escapeHtml(tag)}</span>`).join("");
  const rawDesc = stripMarkdown(question.description || "");
  const shortDesc = rawDesc.length > 180 ? `${rawDesc.slice(0, 180)}...` : rawDesc;
  const isSaved = savedIds.has(id);
  return `
    <article class="question-card tilt-card" data-question-id="${id}">
      <a class="question-card-link" href="question.html?id=${id}" aria-label="${escapeHtml(question.title)}"></a>
      <div class="question-meta">
        <img src="${escapeHtml(avatarFor(question.authorPhoto, question.authorName))}" alt="" class="avatar" loading="lazy" decoding="async">
        <div>
          <strong>${escapeHtml(question.authorName)}</strong>
          <span>${formatDate(question.createdAt)} · ${escapeHtml(question.category)}</span>
        </div>
      </div>
      <div class="question-kicker">
        <span class="question-category">${escapeHtml(question.category)}</span>
        <span class="question-state ${question.replyCount ? "has-answers" : "needs-answer"}"><i data-lucide="${question.replyCount ? "MessagesSquare" : "CircleHelp"}"></i>${question.replyCount ? "Active answers" : "Needs an answer"}</span>
      </div>
      <h3>${escapeHtml(question.title)}</h3>
      <p>${escapeHtml(shortDesc)}</p>
      ${question.imageUrl ? `<img class="question-thumb" src="${escapeHtml(question.imageUrl)}" alt="Question attachment">` : ""}
      <div class="tag-row">${tags}</div>
      <div class="card-actions">
        <button class="icon-action" data-like-question="${id}" type="button"><i data-lucide="Heart"></i><span>${question.likeCount || 0}</span></button>
        <span class="icon-action passive"><i data-lucide="MessageCircle"></i><span>${question.replyCount || 0}</span></span>
        <button class="icon-action${isSaved ? " is-saved" : ""}" data-bookmark-question="${id}" type="button"><i data-lucide="Bookmark"></i><span>${isSaved ? "Saved" : "Save"}</span></button>
      </div>
    </article>
  `;
}

async function uploadQuestionImage(file, userId) {
  if (!file || !file.size) return "";
  validateImage(file);
  const safeName = file.name.replace(/[^a-z0-9._-]/gi, "-").toLowerCase();
  const imageRef = ref(storage, `questions/${userId}/${crypto.randomUUID()}-${safeName}`);
  await uploadBytes(imageRef, file, { contentType: file.type });
  return getDownloadURL(imageRef);
}

export function initAskPage() {
  const form = $("#ask-form");
  const categoryInput = $("#category");
  const categoryTrigger = $("[data-category-select] .custom-select-trigger");
  const categoryCurrent = $("[data-category-current]");
  const categoryMenu = $("[data-category-menu]");
  if (!form) return;

  form.querySelectorAll("[data-count-input]").forEach((input) => {
    const counter = input.parentElement.querySelector("[data-count]");
    const updateCount = () => {
      if (counter) counter.textContent = String(input.value.length);
    };
    input.addEventListener("input", updateCount);
    updateCount();
  });

  const imageInput = form.querySelector("input[name='image']");
  const imagePreview = $("#question-image-preview");
  const imageDrop = $("#question-image-drop");
  const imageLabel = $("[data-image-label]");
  let previewUrl = "";
  imageInput?.addEventListener("change", () => {
    const file = imageInput.files?.[0];
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!file || !imagePreview) return;
    previewUrl = URL.createObjectURL(file);
    imagePreview.innerHTML = `<img src="${previewUrl}" alt="Selected question image"><button class="preview-remove" type="button" aria-label="Remove selected image"><i data-lucide="X"></i></button>`;
    imagePreview.hidden = false;
    imageDrop?.classList.add("has-file");
    if (imageLabel) imageLabel.textContent = file.name;
    if (window.lucide) window.lucide.createIcons();
  });
  imagePreview?.addEventListener("click", (event) => {
    if (!event.target.closest(".preview-remove")) return;
    imageInput.value = "";
    imagePreview.hidden = true;
    imagePreview.innerHTML = "";
    imageDrop?.classList.remove("has-file");
    if (imageLabel) imageLabel.textContent = "Upload question image";
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
  });

  onAuthStateChanged(auth, (user) => {
    if (!user) {
      setFirebaseStatus("warn", "Login required hai. Publish karne ke liye pehle login karo.");
      return;
    }
    setFirebaseStatus("ok", `Logged in as ${getDisplayName(user)}. Ready to publish.`);
  });

  if (categoryInput && categoryMenu && categoryTrigger && categoryCurrent) {
    categoryMenu.innerHTML = categories.map((category) => `
      <button type="button" style="--accent:${category.color}" data-category-option="${escapeHtml(category.name)}">
        <i data-lucide="${category.icon}"></i>
        <span>${escapeHtml(category.name)}</span>
      </button>
    `).join("");

    categoryTrigger.addEventListener("click", () => {
      const open = categoryTrigger.getAttribute("aria-expanded") === "true";
      categoryTrigger.setAttribute("aria-expanded", String(!open));
      categoryMenu.classList.toggle("is-open", !open);
    });

    categoryMenu.addEventListener("click", (event) => {
      const option = event.target.closest("[data-category-option]");
      if (!option) return;
      categoryInput.value = option.dataset.categoryOption;
      categoryCurrent.textContent = option.dataset.categoryOption;
      categoryTrigger.setAttribute("aria-expanded", "false");
      categoryMenu.classList.remove("is-open");
    });

    document.addEventListener("click", (event) => {
      if (!event.target.closest("[data-category-select]")) {
        categoryTrigger.setAttribute("aria-expanded", "false");
        categoryMenu.classList.remove("is-open");
      }
    });

    if (window.lucide) window.lucide.createIcons();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = await requireUser();
    if (!user) return;
    const data = new FormData(form);
    const submit = form.querySelector("button[type='submit']");
    const original = submit.innerHTML;
    const title = String(data.get("title") || "").trim();
    const description = String(data.get("description") || "").trim();
    const category = String(data.get("category") || "").trim();
    if (!title || !description || !category) {
      toast("Title, description aur category required hain.", "error");
      return;
    }
    submit.disabled = true;
    submit.innerHTML = `<i data-lucide="LoaderCircle"></i>Publishing...`;
    if (window.lucide) window.lucide.createIcons();
    try {
      let imageUrl = "";
      try {
        imageUrl = await withTimeout(uploadQuestionImage(data.get("image"), user.uid), "Image upload stuck hai. Storage rules/network check karo.");
      } catch (imageError) {
        setFirebaseStatus("warn", `${getUploadErrorMessage(imageError)} Question text ke saath publish ho raha hai.`);
        toast(`${getUploadErrorMessage(imageError)} Question text ke saath publish ho raha hai.`, "warning");
        console.warn("Image upload skipped:", imageError);
      }
      const tags = String(data.get("tags") || "")
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
      const docRef = await withTimeout(addDoc(collection(db, "questions"), {
        title,
        description,
        category,
        tags,
        imageUrl,
        authorId: user.uid,
        authorName: getDisplayName(user),
        authorPhoto: getAvatar(user),
        likeCount: 0,
        replyCount: 0,
        bookmarks: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }), "Publish request timed out. Firestore rules/network check karo.");
      setFirebaseStatus("ok", "Question saved successfully.");
      toast("Question launched into the hub.", "success");
      location.href = `question.html?id=${docRef.id}`;
    } catch (error) {
      setFirebaseStatus("error", getQuestionErrorMessage(error));
      toast(getQuestionErrorMessage(error), "error");
      console.error("Publish failed:", error);
    } finally {
      submit.disabled = false;
      submit.innerHTML = original;
      if (window.lucide) window.lucide.createIcons();
    }
  });
}

export function listenQuestionList(container, options = {}) {
  if (!container) return () => {};
  showSkeleton(container, options.skeletonCount || 4);
  const constraints = [orderBy(options.orderField || "createdAt", "desc"), limit(options.limit || DEFAULT_PAGE_SIZE)];
  if (options.category) constraints.unshift(where("category", "==", options.category));
  const q = query(collection(db, "questions"), ...constraints);
  return onSnapshot(q, (snapshot) => {
    container.innerHTML = snapshot.docs.map((docSnap) => questionCard(docSnap.data(), docSnap.id)).join("") || `<p class="empty-state">No questions yet. Start the signal.</p>`;
    if (window.lucide) window.lucide.createIcons();
  }, (error) => {
    console.error("Question feed failed:", error);
    container.innerHTML = `<p class="empty-state">${escapeHtml(friendlyError(error, "Could not load questions right now."))}</p>`;
  });
}

export function listenCategoryQuestions(container, pagination, category, pageLimit = 15) {
  if (!container) return () => {};
  let currentPage = Math.floor(Number(new URLSearchParams(location.search).get("page")) || 1);
  if (!Number.isFinite(currentPage) || currentPage < 1) currentPage = 1;
  const pageCache = new Map();      // page -> [{ id, data }]
  const lastDocByPage = new Map();  // page -> last QueryDocumentSnapshot (cursor)
  const hasMoreByPage = new Map();  // page -> boolean (is there a further page?)

  showSkeleton(container, 4);

  // Fetch one page server-side (limit + startAfter), caching pages so we can
  // walk forward/backward without downloading the whole category.
  let fallbackDocs = null; // used when the composite index is missing

  function sliceFallback(page) {
    const start = (page - 1) * pageLimit;
    hasMoreByPage.set(page, fallbackDocs.length > page * pageLimit);
    return fallbackDocs.slice(start, start + pageLimit);
  }

  async function loadFallback() {
    // No orderBy -> only the automatic single-field index is needed, so this
    // works even before firestore.indexes.json is deployed.
    const snapshot = await getDocs(
      category
        ? query(collection(db, "questions"), where("category", "==", category))
        : query(collection(db, "questions"))
    );
    fallbackDocs = snapshot.docs
      .map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }))
      .sort((a, b) => questionTime(b.data.createdAt) - questionTime(a.data.createdAt));
  }

  async function fetchPage(page) {
    if (pageCache.has(page)) return pageCache.get(page);
    if (fallbackDocs) {
      const items = sliceFallback(page);
      pageCache.set(page, items);
      return items;
    }
    if (page > 1) {
      await fetchPage(page - 1);
      if (fallbackDocs) {
        const items = sliceFallback(page);
        pageCache.set(page, items);
        return items;
      }
      if (!lastDocByPage.get(page - 1)) {
        pageCache.set(page, []);
        hasMoreByPage.set(page, false);
        return [];
      }
    }
    const constraints = [orderBy("createdAt", "desc"), limit(pageLimit + 1)];
    if (category) constraints.unshift(where("category", "==", category));
    const cursor = page > 1 ? lastDocByPage.get(page - 1) : null;
    if (cursor) constraints.push(startAfter(cursor));
    let snapshot;
    try {
      snapshot = await getDocs(query(collection(db, "questions"), ...constraints));
    } catch (error) {
      if (error && error.code === "failed-precondition") {
        console.warn("Category index missing; using client-side sort fallback. Deploy firestore.indexes.json for server-side pagination.", error);
        await loadFallback();
        const items = sliceFallback(page);
        pageCache.set(page, items);
        return items;
      }
      throw error;
    }
    const docs = snapshot.docs;
    const pageDocs = docs.slice(0, pageLimit);
    lastDocByPage.set(page, pageDocs[pageDocs.length - 1] || null);
    hasMoreByPage.set(page, docs.length > pageLimit);
    const items = pageDocs.map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }));
    pageCache.set(page, items);
    return items;
  }

  async function render(page) {
    try {
      const items = await fetchPage(page);
      const hasPrev = page > 1;
      const hasNext = hasMoreByPage.get(page) === true;
      container.innerHTML = items.map((question) => questionCard(question.data, question.id)).join("")
        || `<p class="empty-state">No questions in this category yet.</p>`;
      if (pagination) {
        pagination.innerHTML = (hasPrev || hasNext) ? `
          <button class="page-button" type="button" data-page="${page - 1}" aria-label="Previous page" ${hasPrev ? "" : "disabled"}><i data-lucide="ChevronLeft"></i></button>
          <span class="page-current">Page ${page}</span>
          <button class="page-button" type="button" data-page="${page + 1}" aria-label="Next page" ${hasNext ? "" : "disabled"}><i data-lucide="ChevronRight"></i></button>
        ` : "";
      }
      if (window.lucide) window.lucide.createIcons();
    } catch (error) {
      console.error("Category feed failed:", error);
      container.innerHTML = `<p class="empty-state">${escapeHtml(friendlyError(error, category ? "Could not load this category right now." : "Could not load discussions right now."))}</p>`;
      if (pagination) pagination.innerHTML = "";
    }
  }

  pagination?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-page]");
    if (!button || button.disabled) return;
    const next = Number(button.dataset.page);
    if (!Number.isFinite(next) || next < 1) return;
    currentPage = next;
    const params = new URLSearchParams(location.search);
    params.set("category", category);
    params.set("page", String(currentPage));
    history.replaceState({}, "", `${location.pathname}?${params.toString()}#latest-discussions`);
    render(currentPage);
    document.querySelector("#latest-discussions")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  render(currentPage);
  return () => {};
}

const likeLocks = new Map();

// Serialise like/unlike per question so a fast double-click can't race and
// double-count (read-then-write must happen one at a time).
function serializeLike(key, task) {
  const prev = likeLocks.get(key) || Promise.resolve();
  const run = prev.then(task, task);
  likeLocks.set(key, run.catch(() => {}));
  return run;
}

function syncBookmarkButtons() {
  document.querySelectorAll("[data-bookmark-question]").forEach((btn) => {
    const id = btn.dataset.bookmarkQuestion;
    const saved = savedIds.has(id);
    btn.classList.toggle("is-saved", saved);
    const label = btn.querySelector("span");
    if (label) label.textContent = saved ? "Saved" : "Save";
  });
}

export function initQuestionActions() {
  onAuthStateChanged(auth, async (user) => {
    savedIds.clear();
    if (user) {
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        (snap.data()?.bookmarks || []).forEach((id) => savedIds.add(id));
      } catch (error) {
        console.warn("Bookmarks unavailable:", error);
      }
    }
    syncBookmarkButtons();
  });

  document.addEventListener("click", async (event) => {
    const likeButton = event.target.closest("[data-like-question]");
    const bookmarkButton = event.target.closest("[data-bookmark-question]");
    if (!likeButton && !bookmarkButton) return;
    event.preventDefault();
    const user = await requireUser();
    if (!user) return;
    try {
      if (likeButton) {
        const id = likeButton.dataset.likeQuestion;
        await serializeLike(id, async () => {
          const likeRef = doc(db, "questions", id, "likes", user.uid);
          const likeSnap = await getDoc(likeRef);
          const delta = likeSnap.exists() ? -1 : 1;
          await updateDoc(doc(db, "questions", id), { likeCount: increment(delta) });
          if (likeSnap.exists()) await deleteDoc(likeRef);
          else await setDoc(likeRef, { userId: user.uid, createdAt: serverTimestamp() });
          // keep the visible count in sync (detail page isn't a live snapshot)
          const countEl = likeButton.querySelector("span");
          if (countEl) countEl.textContent = String(Math.max(0, (Number(countEl.textContent) || 0) + delta));
        });
      }
      if (bookmarkButton) {
        const id = bookmarkButton.dataset.bookmarkQuestion;
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);
        const saved = (userSnap.data()?.bookmarks || []).includes(id);
        await setDoc(userRef, {
          bookmarks: saved ? arrayRemove(id) : arrayUnion(id),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        if (saved) savedIds.delete(id);
        else savedIds.add(id);
        bookmarkButton.classList.toggle("is-saved", !saved);
        const label = bookmarkButton.querySelector("span");
        if (label) label.textContent = saved ? "Save" : "Saved";
        toast(saved ? "Removed from your saved questions." : "Saved to your profile.", "success");
      }
    } catch (error) {
      console.error("Question action failed:", error);
      toast(friendlyError(error, "Could not update that. Please try again."), "error");
    }
  });
}

export async function getQuestion(id) {
  const snap = await getDoc(doc(db, "questions", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// NOTE: this is a bounded client-side search over the most recent questions
// only. Firestore has no full-text search, so matching happens in the browser
// after fetching a small window. For true search across all questions, wire up
// a dedicated service (e.g. Algolia/Typesense) or a server-side index.
const SEARCH_SCAN_LIMIT = 50;

export function listenSearch(input, results) {
  if (!input || !results) return;
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const term = input.value.trim().toLowerCase();
    if (term.length < 2) {
      results.innerHTML = "";
      results.hidden = true;
      return;
    }
    timer = setTimeout(async () => {
      try {
        const snapshot = await getDocs(query(collection(db, "questions"), orderBy("createdAt", "desc"), limit(SEARCH_SCAN_LIMIT)));
        const matches = snapshot.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
          .filter((question) => `${question.title} ${question.description} ${(Array.isArray(question.tags) ? question.tags : []).join(" ")}`.toLowerCase().includes(term))
          .slice(0, 6);
        results.hidden = false;
        results.innerHTML = matches.map((question) => `
          <a href="question.html?id=${question.id}">
            <strong>${escapeHtml(question.title)}</strong>
            <span>${escapeHtml(question.category)} · ${question.likeCount || 0} likes</span>
          </a>
        `).join("") || `<p>No live matches yet.</p>`;
      } catch (error) {
        console.error("Search failed:", error);
        results.hidden = false;
        results.innerHTML = `<p>${escapeHtml(friendlyError(error, "Search is unavailable right now."))}</p>`;
      }
    }, 180);
  });
}
