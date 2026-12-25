import {
  auth,
  db,
  googleProvider,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  getFirebaseSetupIssue,
} from "./firebase.js?v=krim29";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInAnonymously,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithRedirect,
  getRedirectResult,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { $, getAvatar, getDisplayName, toast, isGuestLoggedOut, setGuestLoggedOut } from "./ui.js?v=krim29";

let authActionInFlight = false;
let authRedirecting = false;
let initialAuthStatePending = true;

function showAuthSetupIssue() {
  const issue = getFirebaseSetupIssue();
  if (!issue) return false;
  const card = $(".auth-card");
  let warning = $("#firebase-warning");
  if (!warning && card) {
    warning = document.createElement("div");
    warning.id = "firebase-warning";
    warning.className = "setup-warning";
    card.insertBefore(warning, card.querySelector(".auth-tabs"));
  }
  if (warning) {
    warning.innerHTML = `
      <strong>Firebase setup required</strong>
      <span>${issue}</span>
    `;
  }
  toast(issue, "warning");
  return true;
}

function getAuthErrorMessage(error) {
  const currentDomain = location.hostname || "current domain";
  const messages = {
    "auth/configuration-not-found": "Firebase Authentication abhi project mein enable nahi hai. Firebase Console > Authentication > Get started kholo, phir Email/Password aur Google providers enable karo.",
    "auth/operation-not-allowed": "Ye sign-in provider disabled hai. Firebase Console > Authentication > Sign-in method mein provider enable karo.",
    "auth/unauthorized-domain": `${currentDomain} authorized domain mein nahi hai. Firebase Console > Authentication > Settings > Authorized domains mein ${currentDomain} add karo.`,
    "auth/email-already-in-use": "Is email se account already bana hua hai. Login tab use karo.",
    "auth/invalid-email": "Email address valid nahi lag raha.",
    "auth/weak-password": "Password kam se kam 6 characters ka hona chahiye.",
    "auth/invalid-credential": "Email ya password galat hai, ya account register nahi hua.",
    "auth/user-not-found": "Is email se account nahi mila. Register tab use karo.",
    "auth/popup-closed-by-user": "Google login popup close ho gaya. Dobara try karo.",
    "auth/popup-blocked": "Browser ne popup block kar diya. Google login ke liye popup allow karo ya dobara try karo.",
    "auth/popup-timeout": "Google login popup response nahi de raha. Dobara try karo.",
    "auth/network-request-failed": "Network connection check karke dobara try karo.",
    "auth/too-many-requests": "Bahut zyada attempts ho gaye. Thodi der baad try karo.",
    "auth/user-disabled": "Ye account disabled hai. Firebase administrator se contact karo.",
    "auth/account-exists-with-different-credential": "Is email ka account kisi aur login provider se connected hai.",
    "auth/missing-password": "Password enter karo.",
    "auth/invalid-phone-number": "Phone number valid nahi hai. Country code ke saath likho (jaise +91XXXXXXXXXX).",
    "auth/missing-phone-number": "Phone number enter karo.",
    "auth/invalid-verification-code": "OTP galat hai. Dobara check karke enter karo.",
    "auth/code-expired": "OTP expire ho gaya. Naya code bhejo.",
    "auth/quota-exceeded": "SMS quota exceed ho gaya. Thodi der baad try karo.",
    "auth/captcha-check-failed": "reCAPTCHA verify nahi hua. Page refresh karke dobara try karo.",
  };
  return messages[error.code] || "Login mein issue aaya. Dobara try karo.";
}

function goAfterLogin(path = "index.html") {
  if (authRedirecting) return;
  authRedirecting = true;
  window.location.assign(new URL(path, window.location.href).href);
}

function setAuthStatus(message = "", type = "info") {
  const status = $("#auth-status");
  if (!status) return;
  status.className = `auth-status ${message ? `is-${type}` : ""}`;
  status.textContent = message;
}

function setFormBusy(form, busy, label) {
  if (!form) return;
  const submit = form.querySelector("button[type='submit']");
  if (!submit) return;
  if (!submit.dataset.defaultHtml) submit.dataset.defaultHtml = submit.innerHTML;
  submit.disabled = busy;
  form.setAttribute("aria-busy", String(busy));
  if (busy) submit.innerHTML = `<i data-lucide="LoaderCircle"></i><span>${label}</span>`;
  else submit.innerHTML = submit.dataset.defaultHtml;
  if (window.lucide) window.lucide.createIcons();
}

function setGoogleBusy(button, busy) {
  if (!button) return;
  if (!button.dataset.defaultHtml) button.dataset.defaultHtml = button.innerHTML;
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
  if (busy) button.innerHTML = `<i data-lucide="LoaderCircle"></i><span>Connecting...</span>`;
  else button.innerHTML = button.dataset.defaultHtml;
  if (window.lucide) window.lucide.createIcons();
}

async function saveUser(user) {
  if (!user) return;
  try {
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      name: getDisplayName(user),
      nameLower: normalizeName(getDisplayName(user)),
      email: user.email || "",
      photoURL: getAvatar(user),
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (error) {
    console.warn("Profile save skipped:", error);
  }
}

const NAME_ADJ = ["Silent","Cosmic","Neon","Swift","Crimson","Lunar","Pixel","Quantum","Shadow","Turbo","Electric","Frost","Solar","Rapid","Mystic","Golden","Hidden","Velvet","Iron","Crystal"];
const NAME_NOUN = ["Falcon","Coder","Nova","Rider","Pilot","Comet","Tiger","Ghost","Spark","Wave","Orbit","Ninja","Raven","Fox","Storm","Hunter","Sage","Drift","Echo","Blaze"];

function randomUsername() {
  const a = NAME_ADJ[Math.floor(Math.random() * NAME_ADJ.length)];
  const n = NAME_NOUN[Math.floor(Math.random() * NAME_NOUN.length)];
  const d = Math.floor(10 + Math.random() * 90);
  return `${a}${n}${d}`;
}

function normalizeName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]+/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

async function isNameTaken(lower, uid) {
  if (!lower) return false;
  try {
    const snap = await getDoc(doc(db, "usernames", lower));
    return snap.exists() && snap.data().uid !== uid;
  } catch (error) {
    console.warn("Name check failed:", error);
    return false;
  }
}

// Claim a unique username. A usernames/{lower} doc acts as a lock; Firestore
// rules stop a second user from overwriting someone else's claim.
async function claimName(uid, desiredDisplay, { autoSuffix }) {
  const base = normalizeName(desiredDisplay) || "guest";
  let candidate = base;
  for (let i = 1; i <= 60; i++) {
    const ref = doc(db, "usernames", candidate);
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data().uid === uid) {
      try {
        await setDoc(ref, { uid, name: desiredDisplay, createdAt: serverTimestamp() }, { merge: true });
        return desiredDisplay;
      } catch (error) {
        if (!autoSuffix) throw new Error("NAME_TAKEN");
      }
    } else if (!autoSuffix) {
      throw new Error("NAME_TAKEN");
    }
    candidate = `${base}${i + 1}`;
  }
  throw new Error("NAME_TAKEN");
}

export function requireUser() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, (user) => {
      const active = !!user && !(user.isAnonymous && isGuestLoggedOut());
      if (!active) {
        toast("Please log in to continue.", "warning");
        setTimeout(() => { location.href = "login.html"; }, 650);
        resolve(null);
        return;
      }
      resolve(user);
    });
  });
}

export function initAuthPage() {
  const loginForm = $("#login-form");
  const registerForm = $("#register-form");
  const googleButton = $("#google-login");
  const switchers = document.querySelectorAll("[data-auth-switch]");
  showAuthSetupIssue();

  onAuthStateChanged(auth, (user) => {
    const active = !!user && !(user.isAnonymous && isGuestLoggedOut());
    if (initialAuthStatePending && active && !authActionInFlight) {
      goAfterLogin("index.html");
    }
    initialAuthStatePending = false;
  });

  // A redirect login resolves after the browser returns to this page. Reading
  // the result here makes that flow explicit and surfaces redirect errors.
  getRedirectResult(auth)
    .then(async (result) => {
      if (!result?.user) return;
      authActionInFlight = true;
      await saveUser(result.user);
      setAuthStatus("Login successful. Opening your feed...", "success");
      goAfterLogin("index.html");
    })
    .catch((error) => {
      authActionInFlight = false;
      setGoogleBusy(googleButton, false);
      setAuthStatus(getAuthErrorMessage(error), "error");
    });

  switchers.forEach((button) => {
    button.addEventListener("click", () => {
      document.body.dataset.authMode = button.dataset.authSwitch;
      switchers.forEach((item) => item.setAttribute("aria-selected", String(item === button)));
      setAuthStatus("");
    });
  });

  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.closest(".password-wrap")?.querySelector("input");
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      button.innerHTML = `<i data-lucide="${showing ? "Eye" : "EyeOff"}"></i>`;
      if (window.lucide) window.lucide.createIcons();
    });
  });

  $("#forgot-password")?.addEventListener("click", async () => {
    const email = String(loginForm?.elements.email?.value || "").trim();
    if (!email) {
      setAuthStatus("Pehle apna email enter karo.", "warning");
      loginForm?.elements.email?.focus();
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthStatus("Password reset link email par bhej diya gaya hai.", "success");
    } catch (error) {
      setAuthStatus(getAuthErrorMessage(error), "error");
    }
  });

  googleButton?.addEventListener("click", async () => {
    if (showAuthSetupIssue()) return;
    authActionInFlight = true;
    setGoogleBusy(googleButton, true);
    setAuthStatus("Google sign-in secure popup open kar raha hai...", "info");
    try {
      setGuestLoggedOut(false);
      const result = await signInWithPopup(auth, googleProvider);
      try {
        const desired = getDisplayName(result.user);
        const claimed = await claimName(result.user.uid, desired, { autoSuffix: true });
        if (claimed !== desired) await updateProfile(result.user, { displayName: claimed });
      } catch (nameError) {
        console.warn("Google name claim skipped:", nameError);
      }
      await saveUser(result.user);
      setAuthStatus("Login successful. Opening your feed...", "success");
      goAfterLogin("index.html");
    } catch (error) {
      if (["auth/popup-blocked", "auth/popup-timeout"].includes(error.code)) {
        setAuthStatus("Popup blocked hai. Secure redirect login start ho raha hai...", "warning");
        try {
          await signInWithRedirect(auth, googleProvider);
        } catch (redirectError) {
          authActionInFlight = false;
          setGoogleBusy(googleButton, false);
          setAuthStatus(getAuthErrorMessage(redirectError), "error");
        }
        return;
      }
      authActionInFlight = false;
      setGoogleBusy(googleButton, false);
      setAuthStatus(getAuthErrorMessage(error), "error");
    }
  });

  const guestButton = $("#guest-login");
  guestButton?.addEventListener("click", async () => {
    if (showAuthSetupIssue()) return;
    authActionInFlight = true;
    setGoogleBusy(guestButton, true);
    setAuthStatus("Creating a guest session...", "info");
    try {
      const existing = auth.currentUser;
      if (existing && existing.isAnonymous) {
        setGuestLoggedOut(false);
        const desired = String($("#guest-name")?.value || "").trim().slice(0, 40);
        if (desired && normalizeName(desired) !== normalizeName(existing.displayName || "")) {
          if (await isNameTaken(normalizeName(desired), existing.uid)) {
            setAuthStatus("Ye username already taken hai. Dusra naam choose karo.", "warning");
            authActionInFlight = false;
            setGoogleBusy(guestButton, false);
            return;
          }
          try {
            const claimed = await claimName(existing.uid, desired, { autoSuffix: false });
            await updateProfile(existing, { displayName: claimed });
          } catch (nameError) {
            setAuthStatus("Ye username abhi kisi ne le liya. Dusra naam choose karo.", "warning");
            authActionInFlight = false;
            setGoogleBusy(guestButton, false);
            return;
          }
        }
        await saveUser(existing);
        try { localStorage.setItem("qh_guest_reused", "1"); } catch (e) { /* ignore */ }
        setAuthStatus("Welcome back. Opening your feed...", "success");
        goAfterLogin("index.html");
        return;
      }
      const guestName = String($("#guest-name")?.value || "").trim().slice(0, 40);
      if (guestName && await isNameTaken(normalizeName(guestName))) {
        setAuthStatus("Ye username already taken hai. Dusra naam choose karo.", "warning");
        authActionInFlight = false;
        setGoogleBusy(guestButton, false);
        return;
      }
      const result = await signInAnonymously(auth);
      let finalName = guestName;
      if (!finalName) {
        finalName = randomUsername();
      }
      try {
        finalName = await claimName(result.user.uid, finalName, { autoSuffix: !guestName });
        await updateProfile(result.user, { displayName: finalName });
      } catch (nameError) {
        if (nameError.message === "NAME_TAKEN") {
          setAuthStatus("Ye username abhi kisi ne le liya. Dusra naam choose karo.", "warning");
          authActionInFlight = false;
          setGoogleBusy(guestButton, false);
          return;
        }
        console.warn("Guest display name skipped:", nameError);
      }
      await saveUser(result.user);
      setAuthStatus("Guest session ready. Opening your feed...", "success");
      goAfterLogin("index.html");
    } catch (error) {
      authActionInFlight = false;
      setGoogleBusy(guestButton, false);
      setAuthStatus(getAuthErrorMessage(error), "error");
    }
  });

  // Phone (OTP) login
  const phoneForm = $("#phone-form");
  const phoneInput = $("#phone-number");
  const otpBlock = $("#otp-block");
  const otpInput = $("#otp-code");
  const sendOtp = $("#send-otp");
  const verifyOtp = $("#verify-otp");
  let recaptchaVerifier = null;
  let phoneConfirmation = null;

  sendOtp?.addEventListener("click", async () => {
    if (showAuthSetupIssue()) return;
    const raw = String(phoneInput?.value || "").trim();
    const cc = String($("#country-code")?.value || "91").replace(/\D/g, "");
    let phone;
    if (raw.startsWith("+")) {
      phone = "+" + raw.replace(/\D/g, "");
    } else {
      const digits = raw.replace(/\D/g, "");
      phone = `+${cc}${digits}`;
    }
    const digitsOnly = phone.replace(/\D/g, "");
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      setAuthStatus("Valid phone number likho (country select karke, bina +91 ke).", "warning");
      phoneInput?.focus();
      return;
    }
    sendOtp.disabled = true;
    setAuthStatus("OTP bhej rahe hain...", "info");
    try {
      if (!recaptchaVerifier) {
        recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", { size: "invisible" });
      }
      phoneConfirmation = await signInWithPhoneNumber(auth, phone, recaptchaVerifier);
      if (otpBlock) otpBlock.hidden = false;
      setAuthStatus("OTP bhej diya gaya. SMS mein aaya 6-digit code enter karo.", "success");
      otpInput?.focus();
    } catch (error) {
      setAuthStatus(getAuthErrorMessage(error), "error");
      try { recaptchaVerifier?.clear(); } catch (e) { /* ignore */ }
      recaptchaVerifier = null;
    } finally {
      sendOtp.disabled = false;
    }
  });

  verifyOtp?.addEventListener("click", async () => {
    const code = String(otpInput?.value || "").trim();
    if (!phoneConfirmation) { setAuthStatus("Pehle OTP bhejo.", "warning"); return; }
    if (!/^\d{4,8}$/.test(code)) { setAuthStatus("SMS mein aaya code enter karo.", "warning"); return; }
    verifyOtp.disabled = true;
    setAuthStatus("Verifying code...", "info");
    try {
      setGuestLoggedOut(false);
      const result = await phoneConfirmation.confirm(code);
      await saveUser(result.user);
      setAuthStatus("Phone login successful. Opening your feed...", "success");
      goAfterLogin("index.html");
    } catch (error) {
      setAuthStatus(getAuthErrorMessage(error), "error");
      verifyOtp.disabled = false;
    }
  });

  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (showAuthSetupIssue()) return;
    const data = new FormData(loginForm);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    if (!email || !password) {
      setAuthStatus("Email aur password dono required hain.", "warning");
      return;
    }
    authActionInFlight = true;
    setFormBusy(loginForm, true, "Logging in...");
    setAuthStatus("Checking your account...", "info");
    try {
      setGuestLoggedOut(false);
      const result = await signInWithEmailAndPassword(auth, email, password);
      await saveUser(result.user);
      setAuthStatus("Login successful. Opening your feed...", "success");
      goAfterLogin("index.html");
    } catch (error) {
      authActionInFlight = false;
      setFormBusy(loginForm, false);
      setAuthStatus(getAuthErrorMessage(error), "error");
    }
  });

  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (showAuthSetupIssue()) return;
    const data = new FormData(registerForm);
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    if (!name || !email || password.length < 6) {
      setAuthStatus("Name, valid email aur 6+ character password required hain.", "warning");
      return;
    }
    if (await isNameTaken(normalizeName(name))) {
      setAuthStatus("Ye username already taken hai. Dusra naam choose karo.", "warning");
      return;
    }
    authActionInFlight = true;
    setFormBusy(registerForm, true, "Creating account...");
    setAuthStatus("Creating your QuestionHub account...", "info");
    try {
      setGuestLoggedOut(false);
      const result = await createUserWithEmailAndPassword(auth, email, password);
      try {
        const claimed = await claimName(result.user.uid, name, { autoSuffix: false });
        await updateProfile(result.user, { displayName: claimed });
      } catch (profileError) {
        console.warn("Display name update skipped:", profileError);
      }
      await saveUser(result.user);
      setAuthStatus("Account ready. Opening your profile...", "success");
      goAfterLogin("profile.html");
    } catch (error) {
      authActionInFlight = false;
      setFormBusy(registerForm, false);
      setAuthStatus(getAuthErrorMessage(error), "error");
    }
  });
}

export function initAuthControls() {
  const logoutButton = $("#logout-button");
  logoutButton?.addEventListener("click", async () => {
    const user = auth.currentUser;
    if (user && user.isAnonymous) {
      setGuestLoggedOut(true);
      toast("Guest session paused. Continue as guest to resume.", "info");
      location.href = "login.html";
      return;
    }
    setGuestLoggedOut(false);
    await signOut(auth);
    toast("Signed out.", "info");
    goAfterLogin("index.html");
  });
}
