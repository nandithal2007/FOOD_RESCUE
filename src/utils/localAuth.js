const ACCOUNTS_KEY = "foodrescue.auth.accounts.v1";
const PROFILES_KEY = "foodrescue.auth.profiles.v1";
const SESSION_KEY = "foodrescue.auth.session.v1";
const PASSWORD_ITERATIONS = 120000;

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const readJson = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.error(`Could not read local authentication data (${key}).`, error);
    return fallback;
  }
};

const readSession = () => {
  try {
    const value = sessionStorage.getItem(SESSION_KEY);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    console.error("Could not read the FoodRescue tab session.", error);
    return null;
  }
};

const encode = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)));

const decode = (value) =>
  Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

const derivePasswordHash = async (password, salt) => {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Secure local authentication is unavailable in this browser. Use localhost or HTTPS.",
    );
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256,
  );
};

const normalizeProfile = (profile = {}) => {
  const email = normalizeEmail(profile.email);
  if (!["donor", "ngo"].includes(profile.role)) {
    throw new Error("Choose Food Donor or NGO Partner before creating an account.");
  }
  const role = profile.role;
  return {
    name: String(profile.name || profile.displayName || email.split("@")[0]).trim(),
    email,
    role,
    organizationName:
      role === "ngo" ? String(profile.organizationName || "").trim() : "",
    location: String(profile.location || "").trim(),
    photoURL: String(profile.photoURL || "").trim(),
  };
};

const asLocalUser = (profile) => ({
  ...normalizeProfile(profile),
  uid: `foodrescue-${encodeURIComponent(normalizeEmail(profile.email))}`,
  displayName: profile.name || "",
  authProvider: "local",
});

export const getStoredProfile = (email) =>
  readJson(PROFILES_KEY, {})[normalizeEmail(email)] || null;

export const saveProfile = (profile) => {
  const normalized = normalizeProfile(profile);
  if (!normalized.email) {
    throw new Error("An email address is required to save this profile.");
  }
  const profiles = readJson(PROFILES_KEY, {});
  const existing = profiles[normalized.email];
  if (existing && existing.role !== normalized.role) {
    throw new Error(
      "This email is already registered for the other role. Sign in with a separate account for this role.",
    );
  }
  profiles[normalized.email] = normalized;
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));

  const accounts = readJson(ACCOUNTS_KEY, {});
  if (accounts[normalized.email]) {
    accounts[normalized.email] = {
      ...accounts[normalized.email],
      profile: normalized,
    };
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }
  return normalized;
};

export const createLocalAccount = async (email, password, profile = {}) => {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || !password) {
    throw new Error("Enter an email address and password.");
  }
  const accounts = readJson(ACCOUNTS_KEY, {});
  if (accounts[normalizedEmail]) {
    throw new Error("An account already exists for this email. Please sign in.");
  }
  const savedProfile = normalizeProfile({ ...profile, email: normalizedEmail });
  const existingProfile = getStoredProfile(normalizedEmail);
  if (existingProfile && existingProfile.role !== savedProfile.role) {
    throw new Error(
      "This email is already registered for the other role. Use a separate account for this role.",
    );
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await derivePasswordHash(password, salt);
  saveProfile(savedProfile);
  accounts[normalizedEmail] = {
    salt: encode(salt),
    passwordHash: encode(passwordHash),
    profile: savedProfile,
  };
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  return asLocalUser(savedProfile);
};

export const signInLocalAccount = async (email, password) => {
  const normalizedEmail = normalizeEmail(email);
  const account = readJson(ACCOUNTS_KEY, {})[normalizedEmail];
  if (!account || !password) {
    throw new Error("Email or password is incorrect.");
  }
  const candidate = await derivePasswordHash(password, decode(account.salt));
  if (encode(candidate) !== account.passwordHash) {
    throw new Error("Email or password is incorrect.");
  }
  return asLocalUser(account.profile);
};

export const createLocalGoogleSession = (profile = {}) => {
  if (!["donor", "ngo"].includes(profile.role)) {
    throw new Error("Choose Food Donor or NGO Partner before Google sign-in.");
  }
  let email = normalizeEmail(profile.email);
  if (!email) {
    const key = `foodrescue.auth.google-fallback-email.v1.${profile.role}`;
    email = localStorage.getItem(key);
    if (!email) {
      const id =
        globalThis.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      email = `google-${profile.role}-${id}@foodrescue.local`;
      localStorage.setItem(key, email);
    }
  }
  const existing = getStoredProfile(email);
  const savedProfile = normalizeProfile({
    ...profile,
    ...existing,
    name:
      existing?.name ||
      profile.name ||
      (profile.role === "ngo" ? "NGO Partner" : "Food Donor"),
    email,
    role: existing?.role || profile.role,
    organizationName:
      existing?.organizationName || profile.organizationName || "",
    location: existing?.location || profile.location || "",
    photoURL: existing?.photoURL || profile.photoURL || "",
  });
  saveProfile(savedProfile);
  return {
    ...asLocalUser(savedProfile),
    authProvider: "local-google-fallback",
  };
};

export const persistLocalSession = (user) => {
  if (!user?.email) {
    throw new Error("Cannot save a session without an email address.");
  }
  const profile = saveProfile({
    name: user.name || user.displayName,
    email: user.email,
    role: user.role,
    organizationName: user.organizationName,
    location: user.location,
    photoURL: user.photoURL,
  });
  const sessionUser = {
    ...profile,
    uid: user.uid || `foodrescue-${encodeURIComponent(profile.email)}`,
    displayName: profile.name,
    authProvider: user.authProvider || "firebase",
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
  return sessionUser;
};

export const readLocalSession = () => {
  const session = readSession();
  if (!session?.email) return null;
  const savedProfile = getStoredProfile(session.email);
  return {
    ...session,
    ...(savedProfile || {}),
    uid: session.uid,
    authProvider: session.authProvider || "local",
  };
};

export const clearLocalSession = () => {
  sessionStorage.removeItem(SESSION_KEY);
};
