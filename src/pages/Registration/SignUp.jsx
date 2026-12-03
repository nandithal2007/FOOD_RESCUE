import React, { useContext, useState } from "react";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa";
import { toast } from "react-toastify";
import { Link, useLocation, useNavigate } from "react-router";
import { AuthContext } from "../../Context/AuthContext";
import { getStoredProfile } from "../../utils/localAuth";

const SignUp = () => {
  const { createUserWithGoogle, createUser, loading } = useContext(AuthContext);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState({
    name: "",
    email: "",
    role: "",
    organizationName: "",
    location: "",
    photoURL: "",
  });

  const redirectForRole = (authenticatedUser) => {
    const role = authenticatedUser.role === "ngo" ? "ngo" : "donor";
    const requestedPath = location.state?.from?.pathname;
    const permittedPrefixes =
      role === "ngo"
        ? ["/ngo", "/availablefoods", "/avlailablefood", "/details/", "/foodrequest", "/ngo-dashboard", "/transit", "/tracking"]
        : ["/donor", "/addfood", "/managefood", "/transit", "/tracking"];
    const returnPath =
      requestedPath &&
      permittedPrefixes.some((prefix) => requestedPath.startsWith(prefix))
        ? requestedPath
        : role === "ngo"
          ? "/ngo"
          : "/donor";
    navigate(returnPath, { replace: true });
  };

  const handleUserWithGoogle = async () => {
    setError("");
    if (!["donor", "ngo"].includes(profile.role)) {
      setError("Choose Food Donor or NGO Partner before continuing.");
      return;
    }
    if (
      profile.role === "ngo" &&
      (!profile.organizationName.trim() || !profile.location.trim())
    ) {
      setError("Enter your organization name and location to continue as an NGO.");
      return;
    }
    try {
      const authenticatedUser = await createUserWithGoogle(profile);
      toast.success(
        authenticatedUser.authProvider === "local-google-fallback"
          ? "Local FoodRescue account ready."
          : "Account ready. Welcome to FoodRescue.",
      );
      redirectForRole(authenticatedUser);
    } catch (googleError) {
      setError(googleError.message);
      toast.error(googleError.message);
    }
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const value = (key) => String(formData.get(key) || "");
    const email = value("email");
    const password = value("password");
    const formProfile = {
      name: value("name").trim(),
      email,
      role: value("role"),
      organizationName: value("organizationName").trim(),
      location: value("location").trim(),
      photoURL: value("photoUrl").trim(),
    };
    setError("");
    const passregex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])[A-Za-z\d!@#$%^&*]{6,}$/;
    if (!passregex.test(password)) {
      const message =
        "Password must be at least 6 characters and include an uppercase letter, a number, and a special character.";
      setError(message);
      toast.error(message);
      return;
    }

    try {
      const authenticatedUser = await createUser(email, password, formProfile);
      toast.success("Your FoodRescue account has been created.");
      redirectForRole(authenticatedUser);
    } catch (signupError) {
      const message =
        signupError.code === "auth/email-already-in-use"
          ? "This email is already registered. Please sign in."
          : signupError.code === "auth/weak-password"
            ? "Password is too weak. Please use at least 6 characters."
            : signupError.message;
      setError(message);
      toast.error(message);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-5 pb-14 pt-28">
      <div className="auth-shell grid w-full max-w-5xl overflow-hidden rounded-[1.8rem] lg:grid-cols-2">
        <section className="px-6 py-9 sm:px-10 sm:py-12">
          <div className="mb-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#E5B869]">
              Join the rescue network
            </p>
            <h1 className="mt-3 text-3xl text-[#F5F3EE]">Create your account</h1>
            <p className="mt-2 text-sm text-[#A8B8B2]">
              Start sharing surplus or coordinating local rescues.
            </p>
          </div>
          <form onSubmit={handleSignIn} className="flex flex-col gap-3">
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              Name
              <input
                type="text"
                name="name"
                required
                className="input w-full rounded-xl"
                placeholder="Your name"
                value={profile.name}
                onChange={(event) =>
                  setProfile((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              Email
              <input
                type="email"
                name="email"
                required
                className="input w-full rounded-xl"
                placeholder="you@example.com"
                value={profile.email}
                onChange={(event) => {
                  const email = event.target.value;
                  const saved = getStoredProfile(email);
                  setProfile((current) => ({
                    ...current,
                    email,
                    role: saved?.role || "",
                    organizationName: saved?.organizationName || "",
                    location: saved?.location || "",
                  }));
                }}
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              Account role
              <select
                name="role"
                className="select w-full rounded-xl"
                required
                value={profile.role}
                onChange={(event) =>
                  setProfile((current) => ({
                    ...current,
                    role: event.target.value,
                  }))
                }
              >
                <option value="" disabled>
                  Choose account role
                </option>
                <option value="donor">Food Donor</option>
                <option value="ngo">NGO Partner</option>
              </select>
            </label>
            {profile.role === "ngo" && (
              <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
                Organization name
                <input
                  type="text"
                  name="organizationName"
                  required
                  className="input w-full rounded-xl"
                  placeholder="Your NGO"
                  value={profile.organizationName}
                  onChange={(event) =>
                    setProfile((current) => ({
                      ...current,
                      organizationName: event.target.value,
                    }))
                  }
                />
              </label>
            )}
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              {profile.role === "ngo" ? "Organization location" : "Location"}
              <input
                type="text"
                name="location"
                required={profile.role === "ngo"}
                className="input w-full rounded-xl"
                placeholder="City or neighborhood"
                value={profile.location}
                onChange={(event) =>
                  setProfile((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              Profile photo URL (optional)
              <input
                type="url"
                name="photoUrl"
                className="input w-full rounded-xl"
                placeholder="https://"
                value={profile.photoURL}
                onChange={(event) =>
                  setProfile((current) => ({
                    ...current,
                    photoURL: event.target.value,
                  }))
                }
              />
            </label>
            <div className="relative grid gap-2">
              <label htmlFor="signup-password" className="text-sm font-semibold text-[#DCE3DF]">
                Password
              </label>
              <input
                id="signup-password"
                required
                name="password"
                type={showPass ? "text" : "password"}
                className="input w-full rounded-xl pr-12"
                placeholder="Create a password"
              />
              <button
                type="button"
                aria-label={showPass ? "Hide password" : "Show password"}
                onClick={() => setShowPass(!showPass)}
                className="absolute right-2 top-8 grid h-9 w-9 place-items-center rounded-lg text-[#A8B8B2] hover:bg-white/5 hover:text-[#E5B869]"
              >
                {showPass ? <FaRegEyeSlash /> : <FaRegEye />}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}
            <button
              disabled={loading}
              className="btn primary mt-1 min-h-12 w-full rounded-xl border-none font-bold"
            >
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-[#82928C]">
            <span className="h-px flex-1 bg-white/10" />
            OR CONTINUE WITH
            <span className="h-px flex-1 bg-white/10" />
          </div>
          <button
            type="button"
            onClick={handleUserWithGoogle}
            className="auth-google btn min-h-12 w-full rounded-xl font-semibold"
          >
            <svg
              aria-label="Google logo"
              width="16"
              height="16"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 512 512"
            >
              <g>
                <path d="m0 0H512V512H0" fill="#fff"></path>
                <path
                  fill="#34a853"
                  d="M153 292c30 82 118 95 171 60h62v48A192 192 0 0190 341"
                ></path>
                <path
                  fill="#4285f4"
                  d="m386 400a140 175 0 0053-179H260v74h102q-7 37-38 57"
                ></path>
                <path
                  fill="#fbbc02"
                  d="m90 341a208 200 0 010-171l63 49q-12 37 0 73"
                ></path>
                <path
                  fill="#ea4335"
                  d="m153 219c22-69 116-109 179-50l55-54c-78-75-230-72-297 55"
                ></path>
              </g>
            </svg>
            Continue with Google
          </button>
          <p className="mt-6 text-sm text-[#A8B8B2]">
            Already registered?{" "}
            <Link className="font-bold text-[#E5B869] hover:text-[#F1D59B]" to="/login">
              Sign in
            </Link>
          </p>
        </section>
        <div className="auth-visual relative hidden min-h-[720px] flex-col justify-end p-10 lg:flex">
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
              Good food deserves a future
            </p>
            <h2 className="mt-4 max-w-md text-4xl leading-tight text-[#F5F3EE]">
              A small handoff can make a lasting difference.
            </h2>
          </div>
        </div>
      </div>
    </main>
  );
};

export default SignUp;
