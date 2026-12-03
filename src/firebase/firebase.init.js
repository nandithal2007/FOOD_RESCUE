import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_ENV_apiKey,
  authDomain: import.meta.env.VITE_ENV_authDomain,
  projectId: import.meta.env.VITE_ENV_projectId,
  storageBucket: import.meta.env.VITE_ENV_storageBucket,
  messagingSenderId: import.meta.env.VITE_ENV_messagingSenderId,
  appId: import.meta.env.VITE_ENV_appId,
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" && value.trim().length > 0,
);

let auth = null;
if (firebaseConfigured) {
  try {
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
  } catch (error) {
    console.error("Firebase Authentication could not be initialized.", error);
  }
}

export { auth };
