import { auth, db, onAuthStateChanged, doc, getDoc, updateDoc, serverTimestamp, collection, getCountFromServer, query, where, orderBy, limit, getDocs } from "./firebase.js?v=krim26";
import { initAuthControls } from "./auth.js?v=krim26";
import { initAskPage, initQuestionActions, listenQuestionList, listenCategoryQuestions, listenSearch, getQuestion } from "./questions.js?v=krim26";
import { initReplies } from "./replies.js?v=krim26";
import { $, categories, escapeHtml, formatDate, friendlyError, initPageChrome, renderCategoryCards, renderMarkdown, isGuestLoggedOut, toast } from "./ui.js?v=krim26";

initPageChrome();
initAuthControls();
initQuestionActions();

const page = document.body.dataset.page;

if (page === "home") {
  const countsEl = $("#live-counts");
  if (countsEl) {
    (async () => {
      try {
        const [qs, rs] = await Promise.all([
          getCountFromServer(collection(db, "questions")),
          getCountFromServer(collection(db, "replies")),
        ]);
        const fmt = (n) => new Intl.NumberFormat("en-IN").format(n);
        countsEl.textContent = `${fmt(qs.data().count)} questions · ${fmt(rs.data().count)} answers and counting`;
      } catch (error) {
        console.warn("Counts unavailable:", error);
      }
    })();
  }

  renderCategoryCards($("#category-grid"), (category) => {
    location.href = `index.html?category=${encodeURIComponent(category)}`;
  });
  const params = new URLSearchParams(location.search);
  const category = params.get("category");
  if (category) {
    $("[data-feed-section='trending']")?.setAttribute("hidden", "true");
    $("#latest-eyebrow").textContent = "Category feed · 15 per page";
    $("#latest-title").textContent = category;
    $("#latest-feed-badge").innerHTML = `<i data-lucide="Layers3"></i>15 per page`;
    listenCategoryQuestions($("#latest-list"), $("#latest-pagination"), category, 15);
  } else {
    listenQuestionList($("#trending-list"), { orderField: "likeCount", limit: 5, skeletonCount: 3 });
    listenCategoryQuestions($("#latest-list"), $("#latest-pagination"), null, 15);
  }
  listenSearch($("#global-search"), $("#search-results"));
  const tagWrap = $("#trending-tags");
  if (tagWrap) {
    tagWrap.innerHTML = ["firebase", "ai", "gaming", "security", "javascript", "space", "anime"].map((tag) => `<a href="index.html?tag=${tag}">#${tag}</a>`).join("");
  }
}

if (page === "ask") {
  initAskPage();
}

if (page === "question") {
  const id = new URLSearchParams(location.search).get("id");
  const shell = $("#question-detail");
  const dialog = $("#edit-question-dialog");
  const editForm = $("#edit-question-form");

  const openEdit = (question) => {
    if (!dialog || !editForm) return;
    $("#edit-title").value = question.title || "";
    $("#edit-description").value = question.description || "";
    const catSelect = $("#edit-category");
    catSelect.innerHTML = categories
      .map((c) => {
        const name = (c && c.name) || String(c || "");
        return `<option value="${escapeHtml(name)}"${name === question.category ? " selected" : ""}>${escapeHtml(name)}</option>`;
      })
      .join("");
    editForm.dataset.questionId = question.id;
    dialog.showModal();
    $("#edit-title")?.focus();
  };

  editForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const questionId = editForm.dataset.questionId;
    if (!questionId) return;
    const title = String($("#edit-title").value || "").trim();
    const description = String($("#edit-description").value || "").trim();
    const category = String($("#edit-category").value || "").trim();
    if (!title || !description || !category) {
      toast("Title, description aur category required hain.", "warning");
      return;
    }
    const submit = editForm.querySelector("button[type='submit']");
    if (submit) submit.disabled = true;
    try {
      await updateDoc(doc(db, "questions", questionId), {
        title, description, category, updatedAt: serverTimestamp(),
      });
      toast("Question updated.", "success");
      dialog.close();
      loadDetail();
    } catch (error) {
      toast(friendlyError(error, "Could not update the question."), "error");
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  $("[data-edit-cancel]")?.addEventListener("click", () => dialog?.close());

  const loadRelated = async (question) => {
    const box = $("#related-list");
    if (!box || !question.category) return;
    try {
      const snap = await getDocs(query(
        collection(db, "questions"),
        where("category", "==", question.category),
        orderBy("createdAt", "desc"),
        limit(6)
      ));
      const items = snap.docs.filter((d) => d.id !== question.id).slice(0, 4);
      if (!items.length) { box.closest("section")?.remove(); return; }
      box.innerHTML = items.map((d) => {
        const q = d.data();
        return `<a class="related-link" href="question.html?id=${encodeURIComponent(d.id)}">
          <strong>${escapeHtml(q.title || "Question")}</strong>
          <span>${escapeHtml(q.category || "")} · ${formatDate(q.createdAt)}</span>
        </a>`;
      }).join("");
    } catch (error) {
      console.warn("Related questions unavailable:", error);
      box.closest("section")?.remove();
    }
  };

  const renderDetail = (question) => {
    document.title = `${question.title} | QuestionHub`;
    const canEdit = !!auth.currentUser && auth.currentUser.uid === question.authorId;
    const catSlug = String(question.category || "").toLowerCase().replace(/&/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const shortTitle = question.title.length > 60 ? `${question.title.slice(0, 57)}…` : question.title;
    const crumbs = [
      { name: "Home", item: "https://bajrangteam.github.io/QuestionHub/" },
      { name: question.category || "Questions", item: `https://bajrangteam.github.io/QuestionHub/topics/${catSlug}.html` },
      { name: question.title, item: `https://bajrangteam.github.io/QuestionHub/question.html?id=${encodeURIComponent(question.id)}` },
    ];
    const oldLd = document.getElementById("question-breadcrumb-ld");
    if (oldLd) oldLd.remove();
    const ld = document.createElement("script");
    ld.type = "application/ld+json";
    ld.id = "question-breadcrumb-ld";
    ld.textContent = JSON.stringify({
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })),
    });
    document.head.appendChild(ld);
    shell.innerHTML = `
      <article class="detail-card">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a href="index.html">Home</a> <span>›</span>
          <a href="topics/${escapeHtml(catSlug)}.html">${escapeHtml(question.category || "Questions")}</a> <span>›</span>
          <span>${escapeHtml(shortTitle)}</span>
        </nav>
        <div class="question-meta">
          <img src="${escapeHtml(question.authorPhoto)}" alt="" class="avatar" loading="lazy" decoding="async">
          <div>
            <strong>${escapeHtml(question.authorName)}</strong>
            <span>${formatDate(question.createdAt)} · ${escapeHtml(question.category)}</span>
          </div>
        </div>
        <h1>${escapeHtml(question.title)}</h1>
        <div class="prose">${renderMarkdown(question.description)}</div>
        ${question.imageUrl ? `<img class="detail-image" src="${escapeHtml(question.imageUrl)}" alt="Question attachment">` : ""}
        <div class="tag-row">${(question.tags || []).map((tag) => `<span>#${escapeHtml(tag)}</span>`).join("")}</div>
        <div class="card-actions">
          <button class="icon-action" data-like-question="${question.id}" type="button"><i data-lucide="Heart"></i><span>${question.likeCount || 0}</span></button>
          <span class="icon-action passive"><i data-lucide="MessageCircle"></i><span data-reply-count>${question.replyCount || 0}</span></span>
          <button class="icon-action" data-bookmark-question="${question.id}" type="button"><i data-lucide="Bookmark"></i><span>Save</span></button>
          <button class="icon-action" data-copy-link type="button" aria-label="Copy a link to this question"><i data-lucide="Link"></i><span>Copy link</span></button>
          ${canEdit ? `<button class="icon-action" data-edit-question type="button"><i data-lucide="Pencil"></i><span>Edit</span></button>` : ""}
        </div>
      </article>
      <section class="section related-section">
        <div class="section-head"><div><p class="kicker">Keep reading</p><h2>Related questions</h2></div></div>
        <div class="related-list" id="related-list"></div>
      </section>
    `;
    if (window.lucide) window.lucide.createIcons();
    highlightCode(shell);
    $("[data-edit-question]")?.addEventListener("click", () => openEdit(question));
    loadRelated(question);
    $("[data-copy-link]")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        toast("Link copied.", "success");
      } catch (error) {
        toast("Could not copy the link.", "error");
      }
    });
    initReplies(question.id);
  };

  const loadDetail = () => getQuestion(id).then((question) => {
    if (!question) {
      shell.innerHTML = `<p class="empty-state">Question not found.</p>`;
      return;
    }
    renderDetail(question);
  });

  if (!id) {
    shell.innerHTML = `<p class="empty-state">Missing question id.</p>`;
  } else {
    loadDetail();
  }
}

if (page === "profile") {
  const profile = $("#profile-panel");
  const saved = $("#saved-list");
  const renderLoggedOutProfile = () => {
    profile.dataset.loaded = "true";
    profile.innerHTML = `
      <div class="profile-empty">
        <span class="profile-orb"><i data-lucide="UserRound"></i></span>
        <p class="eyebrow">Access required</p>
        <h2>Your hub is waiting</h2>
        <p>Login to view your saved questions, profile stats, and discussion shortcuts.</p>
        <a class="btn primary" href="login.html"><i data-lucide="LogIn"></i>Open login</a>
      </div>
    `;
    saved.innerHTML = `
      <div class="empty-state profile-saved-empty">
        <i data-lucide="Bookmark"></i>
        <p>Login to save questions and keep them in your vault.</p>
        <a class="btn ghost" href="login.html">Login</a>
      </div>`;
    if (window.lucide) window.lucide.createIcons();
  };
  setTimeout(() => {
    if (profile && profile.dataset.loaded !== "true") renderLoggedOutProfile();
  }, 3500);
  onAuthStateChanged(auth, async (user) => {
    if (user && user.isAnonymous && isGuestLoggedOut()) {
      renderLoggedOutProfile();
      return;
    }
    if (!user) {
      renderLoggedOutProfile();
      return;
    }
    profile.dataset.loaded = "true";
    let data = {};
    try {
      const userSnap = await getDoc(doc(db, "users", user.uid));
      data = userSnap.data() || {};
    } catch (error) {
      console.warn("Profile data unavailable:", error);
    }
    const bookmarks = data.bookmarks || [];
    const avatar = user.photoURL || data.photoURL || `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(user.displayName || data.name || user.email || "QH")}`;
    const displayName = user.displayName || data.name || "QuestionHub User";
    profile.innerHTML = `
      <div class="profile-cover"></div>
      <div class="profile-hero">
        <img class="profile-avatar" src="${escapeHtml(avatar)}" alt="">
        <div class="profile-copy">
          <p class="eyebrow">QuestionHub profile</p>
          <h2 class="profile-name">${escapeHtml(displayName)}</h2>
          <p>${escapeHtml(user.email || "No email connected")}</p>
          <div class="profile-badges">
            <span><i data-lucide="ShieldCheck"></i>${user.emailVerified ? "Verified email" : "Email not verified"}</span>
            <span><i data-lucide="Zap"></i>Live member</span>
          </div>
        </div>
        <button class="btn danger" id="logout-button" type="button"><i data-lucide="LogOut"></i>Logout</button>
      </div>
      <div class="profile-stats">
        <span><strong>${bookmarks.length}</strong> saved questions</span>
        <span><strong>${categories.length}</strong> category channels</span>
        <span><strong>${formatDate(data.updatedAt)}</strong> last sync</span>
      </div>
      <div class="profile-actions">
        <a class="profile-action-card" href="ask.html">
          <i data-lucide="PlusCircle"></i>
          <strong>Ask a question</strong>
          <span>Start a new community thread.</span>
        </a>
        <a class="profile-action-card" href="index.html#latest-discussions">
          <i data-lucide="Radar"></i>
          <strong>Explore feed</strong>
          <span>Jump into live discussions.</span>
        </a>
        <a class="profile-action-card" href="index.html">
          <i data-lucide="Grid3X3"></i>
          <strong>Browse channels</strong>
          <span>Find questions by category.</span>
        </a>
      </div>
    `;
    initAuthControls();
    if (!bookmarks.length) {
      saved.innerHTML = `
        <div class="empty-state profile-saved-empty">
          <i data-lucide="Bookmark"></i>
          <strong>No saved questions yet</strong>
          <span>Tap Save on any question to build your personal vault.</span>
        </div>
      `;
    } else {
      const savedQuestions = await Promise.all(bookmarks.slice(0, 12).map(async (id) => {
        try {
          const question = await getQuestion(id);
          return question ? `
            <a class="saved-question-card" href="question.html?id=${escapeHtml(id)}">
              <span>${escapeHtml(question.category || "Question")}</span>
              <strong>${escapeHtml(question.title || "Untitled question")}</strong>
              <small>${question.likeCount || 0} likes · ${question.replyCount || 0} replies</small>
            </a>
          ` : "";
        } catch {
          return "";
        }
      }));
      saved.innerHTML = `<div class="saved-grid">${savedQuestions.join("") || `<p class="empty-state">Saved questions could not be loaded.</p>`}</div>`;
    }
    if (window.lucide) window.lucide.createIcons();
  });
}

// Local copy so a stale cached ui.js can never break module loading.
function highlightCode(root = document) {
  if (!window.hljs) return;
  root.querySelectorAll("pre code").forEach((block) => {
    try { window.hljs.highlightElement(block); } catch (e) { /* ignore */ }
  });
}
