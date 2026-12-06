// App side (served by Firebase Hosting at app.[your-domain].com). ES module, no build step.
// Approach A: Firebase email-link sign-in, then refreshAccess sets custom claims.
// Approach B: /redeem#t=... page exchanges a single-use link for a custom token.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"; // pin to the current version
import {
  getAuth, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
  signInWithCustomToken, onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";

const firebaseConfig = { /* paste from Project settings > Your apps */ };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const functions = getFunctions(app);
const FUNCTIONS_ORIGIN = "https://[region]-[project-id].cloudfunctions.net";

// ---------- Approach A ----------
export async function sendLink(email) {
  await sendSignInLinkToEmail(auth, email, {
    url: `${location.origin}/finish`, // must be an authorised domain in Firebase Auth settings
    handleCodeInApp: true,
  });
  localStorage.setItem("emailForSignIn", email); // so same-device sign-in needs no retyping
}

export async function finishLinkIfPresent() {
  if (!isSignInWithEmailLink(auth, location.href)) return false;
  let email = localStorage.getItem("emailForSignIn");
  // Opened on another device: ask again (Firebase's guidance against session fixation).
  if (!email) email = window.prompt("Confirm the email you used on the course");
  if (!email) return false;
  await signInWithEmailLink(auth, email, location.href);
  localStorage.removeItem("emailForSignIn");
  history.replaceState(null, "", "/"); // drop the one-time code from the address bar
  await refreshClaims();
  return true;
}

export async function refreshClaims() {
  const res = await httpsCallable(functions, "refreshAccess")();
  await auth.currentUser.getIdToken(true); // pick up the new custom claims now
  return res.data.access === true;
}

// ---------- Approach B ----------
export async function requestLink(email) {
  await fetch(`${FUNCTIONS_ORIGIN}/requestAccessLink`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
  });
}

export async function redeemFromHash() {
  const token = new URLSearchParams(location.hash.slice(1)).get("t");
  if (!token) return false;
  history.replaceState(null, "", "/redeem"); // remove the token from the address bar first
  const res = await fetch(`${FUNCTIONS_ORIGIN}/redeemAccessLink`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error((await res.json()).error || "link not valid");
  const { customToken } = await res.json();
  await signInWithCustomToken(auth, customToken);
  return true;
}

// ---------- Gate the app on the claim, never on anything in the URL ----------
export function onAccess(cb) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) return cb({ state: "signed-out" });
    const { claims } = await user.getIdTokenResult();
    cb({ state: claims.kajabi_access === true ? "ok" : "no-access", uid: user.uid, offers: claims.kajabi_offers || [] });
  });
}
