/* Google sign-in settings (Firebase project featherlauncher-30f99).
   These values are safe to put in a public site: the Firestore rules (firestore.rules)
   decide who can read what, not this file. Set this to null to hide the Sign in button. */
export default {
  apiKey: "AIzaSyADEYd26wKDZPGBy0tG_KyStpOYIokHWH8",
  authDomain: "featherlauncher-30f99.firebaseapp.com",
  projectId: "featherlauncher-30f99",
  storageBucket: "featherlauncher-30f99.firebasestorage.app",
  messagingSenderId: "514294551128",
  appId: "1:514294551128:web:35f931fd64bcbe3684b02d",
  measurementId: "G-H6DY4NP4L3",
  /* sites where sign-in runs through the site's own address (needs the redirect URI added in Google Cloud) */
  sameSiteAuth: ["featherlauncher.pages.dev", "featherlauncher.eaglercraftlaunchers.workers.dev", "featherlauncher.vercel.app"]
};
