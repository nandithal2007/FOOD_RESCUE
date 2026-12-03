import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  browserSessionPersistence,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  setPersistence,
  updateProfile,
} from "firebase/auth";
import { AuthContext } from "./AuthContext";
import { auth } from "../firebase/firebase.init";
import {
  clearLocalSession,
  createLocalAccount,
  createLocalGoogleSession,
  getStoredProfile,
  persistLocalSession,
  readLocalSession,
  saveProfile,
  signInLocalAccount,
} from "../utils/localAuth";

const FALLBACK_ERRORS = new Set([
  "auth/app-not-authorized",
  "auth/invalid-api-key",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.",
  "auth/network-request-failed",
  "auth/operation-not-allowed",
  "auth/popup-blocked",
  "auth/popup-closed-by-user",
  "auth/unauthorized-domain",
  "auth/web-storage-unsupported",
  "auth/unsupported-persistence-type",
]);

const profileForUser = (firebaseUser, profile = {}) => {
  const saved = getStoredProfile(firebaseUser.email);
  const role = saved?.role || profile.role;
  if (!["donor", "ngo"].includes(role)) {
    throw new Error(
      "This account has no saved role. Create an account and choose Food Donor or NGO Partner first.",
    );
  }
  const merged = {
    name:
      saved?.name ||
      profile.name ||
      firebaseUser.displayName ||
      firebaseUser.email?.split("@")[0] ||
      "",
    email: firebaseUser.email || profile.email || "",
    role,
    organizationName:
      saved?.organizationName ?? profile.organizationName ?? "",
    location: saved?.location ?? profile.location ?? "",
    photoURL:
      saved?.photoURL || profile.photoURL || firebaseUser.photoURL || "",
  };
  return {
    ...firebaseUser,
    ...merged,
    displayName: merged.name,
    authProvider: "firebase",
  };
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readLocalSession);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth) {
      setUser(readLocalSession());
      setLoading(false);
      return undefined;
    }

    let active = true;
    let settled = false;
    const finishLoading = () => {
      settled = true;
      if (active) setLoading(false);
    };
    const fallbackTimer = window.setTimeout(() => {
      if (!settled && active) {
        console.error("Firebase auth initialization timed out; using local session.");
        setUser(readLocalSession());
        finishLoading();
      }
    }, 8000);

    let unsubscribe;
    const subscribeToAuth = async () => {
      try {
        await setPersistence(auth, browserSessionPersistence);
        if (!active) return;
        unsubscribe = onAuthStateChanged(
          auth,
          (firebaseUser) => {
            try {
              if (!active) return;
              if (!firebaseUser) {
                setUser(readLocalSession());
                finishLoading();
                return;
              }
              const current = profileForUser(firebaseUser);
              try {
                persistLocalSession(current);
              } catch (error) {
                console.error(
                  "Could not persist the Firebase user profile locally.",
                  error,
                );
              }
              setUser(current);
              finishLoading();
            } catch (error) {
              console.error(
                "Could not restore the Firebase user profile.",
                error,
              );
              if (active) {
                setUser(readLocalSession());
                finishLoading();
              }
            }
          },
          (error) => {
            console.error("Firebase auth state could not be restored.", error);
            if (active) {
              setUser(readLocalSession());
              finishLoading();
            }
          },
        );
      } catch (error) {
        console.error("Firebase auth listener could not start.", error);
        if (active) {
          setUser(readLocalSession());
          finishLoading();
        }
      }
    };
    subscribeToAuth();

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe?.();
    };
  }, []);

  const activateFirebaseUser = useCallback((firebaseUser, profile) => {
    const nextUser = profileForUser(firebaseUser, profile);
    const savedProfile = saveProfile(nextUser);
    const enrichedUser = { ...nextUser, ...savedProfile, displayName: savedProfile.name };
    try {
      persistLocalSession(enrichedUser);
    } catch (error) {
      console.error("Could not save the current user session locally.", error);
    }
    setUser(enrichedUser);
    return enrichedUser;
  }, []);

  const withLocalFallback = useCallback(async (firebaseAction, localAction) => {
    if (!auth) return localAction();
    try {
      await setPersistence(auth, browserSessionPersistence);
      return await firebaseAction();
    } catch (error) {
      if (!FALLBACK_ERRORS.has(error?.code)) throw error;
      console.warn(
        `Firebase Authentication unavailable (${error.code}); using local authentication.`,
      );
      return localAction();
    }
  }, []);

  const handleLoginWithEmailPass = useCallback(
    async (email, password) => {
      setLoading(true);
      try {
        const signedIn = await withLocalFallback(
          async () => {
            const result = await signInWithEmailAndPassword(auth, email, password);
            return activateFirebaseUser(result.user);
          },
          async () => {
            const localUser = await signInLocalAccount(email, password);
            const storedUser = persistLocalSession(localUser);
            setUser(storedUser);
            return storedUser;
          },
        );
        return signedIn;
      } finally {
        setLoading(false);
      }
    },
    [activateFirebaseUser, withLocalFallback],
  );

  const createUser = useCallback(
    async (email, password, profile = {}) => {
      setLoading(true);
      try {
        return await withLocalFallback(
          async () => {
            const result = await createUserWithEmailAndPassword(auth, email, password);
            if (profile.name || profile.photoURL) {
              await updateProfile(result.user, {
                displayName: profile.name || "",
                photoURL: profile.photoURL || "",
              });
            }
            return activateFirebaseUser(result.user, { ...profile, email });
          },
          async () => {
            const localUser = await createLocalAccount(email, password, profile);
            const storedUser = persistLocalSession(localUser);
            setUser(storedUser);
            return storedUser;
          },
        );
      } finally {
        setLoading(false);
      }
    },
    [activateFirebaseUser, withLocalFallback],
  );

  const createUserWithGoogle = useCallback(
    async (profile = {}) => {
      if (!["donor", "ngo"].includes(profile.role)) {
        throw new Error("Choose Food Donor or NGO Partner before Google sign-in.");
      }
      setLoading(true);
      const signInLocally = () => {
        const localUser = createLocalGoogleSession(profile);
        const storedUser = persistLocalSession(localUser);
        setUser(storedUser);
        return storedUser;
      };
      try {
        if (!auth) return signInLocally();
        try {
          await setPersistence(auth, browserSessionPersistence);
          const result = await signInWithPopup(auth, new GoogleAuthProvider());
          if (profile.name || profile.photoURL) {
            await updateProfile(result.user, {
              displayName: profile.name || result.user.displayName || "",
              photoURL: profile.photoURL || result.user.photoURL || "",
            });
          }
          return activateFirebaseUser(result.user, profile);
        } catch (error) {
          if (!String(error?.code || "").startsWith("auth/")) throw error;
          console.warn(
            `Firebase Google sign-in unavailable (${error.code}); using local authentication.`,
          );
          return signInLocally();
        }
      } finally {
        setLoading(false);
      }
    },
    [activateFirebaseUser],
  );

  const updateUserProfile = useCallback(
    async (updates = {}) => {
      if (!user?.email) throw new Error("Sign in before updating your profile.");
      const mergedProfile = {
        name: updates.name ?? user.name ?? user.displayName,
        email: user.email,
        role: user.role,
        organizationName:
          updates.organizationName ?? user.organizationName ?? "",
        location: updates.location ?? user.location ?? "",
        photoURL: updates.photoURL ?? user.photoURL ?? "",
      };
      if (updates.role && updates.role !== user.role) {
        throw new Error(
          "Account roles cannot be changed. Create or sign in with a separate account for the other role.",
        );
      }
      if (auth?.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: mergedProfile.name,
          photoURL: mergedProfile.photoURL,
        });
      }
      const savedProfile = saveProfile(mergedProfile);
      const nextUser = {
        ...user,
        ...savedProfile,
        displayName: savedProfile.name,
      };
      const storedUser = persistLocalSession(nextUser);
      setUser(storedUser);
      return storedUser;
    },
    [user],
  );

  const UpdateUserProfile = useCallback(
    (name, photoURL, extras = {}) =>
      updateUserProfile({ ...extras, name, photoURL }),
    [updateUserProfile],
  );

  const handlesignOut = useCallback(async () => {
    setLoading(true);
    try {
      if (auth?.currentUser) await signOut(auth);
      clearLocalSession();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleResetPassword = useCallback(
    async (email) => {
      if (!auth) {
        return {
          delivery: "local",
          message: `Demo mode: a password reset notice was prepared for ${email}. Firebase Auth keys are not configured in .env, so no email was sent.`,
        };
      }
      try {
        await sendPasswordResetEmail(auth, email);
        return { delivery: "firebase" };
      } catch (error) {
        if (
          error?.code === "auth/invalid-api-key" ||
          error?.code?.startsWith("auth/api-key-not-valid")
        ) {
          return {
            delivery: "local",
            message: `Demo mode: a password reset notice was prepared for ${email}. Firebase Auth keys in .env are invalid, so no email was sent.`,
          };
        }
        throw error;
      }
    },
    [],
  );

  const myRequest = useCallback(
    (email) => {
      if (user?.authProvider?.startsWith("local")) return Promise.resolve([]);
      return fetch(
        `https://food-donet-server.vercel.app/myrequest?email=${encodeURIComponent(email)}`,
        { headers: { authorization: `Bearer ${user?.accessToken}` } },
      ).then((response) => {
        if (!response.ok) throw new Error("Could not load your food requests.");
        return response.json();
      });
    },
    [user],
  );

  const myPostedFoods = useCallback(
    (email) => {
      if (user?.authProvider?.startsWith("local")) return Promise.resolve([]);
      return fetch(
        `https://food-donet-server.vercel.app/mypostedfoods?email=${encodeURIComponent(email)}`,
        { headers: { authorization: `Bearer ${user?.accessToken}` } },
      ).then((response) => {
        if (!response.ok) throw new Error("Could not load your posted foods.");
        return response.json();
      });
    },
    [user],
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      authMode: auth ? "firebase" : "local",
      createUserWithGoogle,
      handlesignOut,
      handleLoginWithEmailPass,
      handleResetPassword,
      createUser,
      UpdateUserProfile,
      updateUserProfile,
      myRequest,
      myPostedFoods,
    }),
    [
      user,
      loading,
      createUserWithGoogle,
      handlesignOut,
      handleLoginWithEmailPass,
      handleResetPassword,
      createUser,
      UpdateUserProfile,
      updateUserProfile,
      myRequest,
      myPostedFoods,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
