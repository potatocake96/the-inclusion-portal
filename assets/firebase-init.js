// assets/firebase-init.js (paste-only)
(function(){
  const firebaseConfig = {
apiKey: "AIzaSyD4PHXMZVuT6IqqaQIksGjRmVUnJX9Df0Y",
  authDomain: "mate-suite.firebaseapp.com",
  projectId: "mate-suite",
  storageBucket: "mate-suite.firebasestorage.app",
  messagingSenderId: "783964439772",
  appId: "1:783964439772:web:1d5a1924322142b1436019",
  measurementId: "G-LHJQEHH8T3"
};
  if(!firebaseConfig || !firebaseConfig.apiKey){ console.error("Firebase config missing"); }

  window.firebaseApp = (firebase.apps && firebase.apps.length) ? firebase.app() : firebase.initializeApp(firebaseConfig);
  window.auth = firebase.auth();
  window.db   = firebase.firestore();
  try { window.func = firebase.app().functions('us-central1'); } catch(e){ window.func = null; }
})();
