import React, { useContext, useState } from "react";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { AuthContext } from "../../Context/AuthContext";
import { getStoredProfile } from "../../utils/localAuth";


const Login = () => {
  
  const [showPass, setShowPass] = useState(false);
  const { createUserWithGoogle, handleLoginWithEmailPass, handleResetPassword, loading } =
    useContext(AuthContext);
  const [error, setError] = useState("");
  const [googleProfile, setGoogleProfile] = useState({
    email: "",
    role: "",
    organizationName: "",
    location: "",
  });
  const navigate = useNavigate();
  const location = useLocation();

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

  const resetPass = async (e) => {
    e.preventDefault();
    const emailValue = document.getElementById("email")?.value?.trim();
    setError("");
    if (!emailValue) {
      setError("Enter your email address first.");
      return;
    }
    try {
      const result = await handleResetPassword(emailValue);
      if (result.delivery === "local") {
        toast.info(result.message);
      } else {
        toast.success("Password reset email sent. Check your inbox.");
      }
    } catch (resetError) {
      const message = resetError.message || "Could not request a password reset.";
      setError(message);
      toast.error(message);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const email = e.target.email.value;
    const password = e.target.password.value;
    setError("");
    try {
      const authenticatedUser = await handleLoginWithEmailPass(email, password);
      toast.success("Successfully signed in.");
      redirectForRole(authenticatedUser);
    } catch (loginError) {
      setError(loginError.message);
      toast.error(loginError.message);
    }
  };

  const handleUserWithGoogle = async () => {
    setError("");
    if (!["donor", "ngo"].includes(googleProfile.role)) {
      setError("Choose Food Donor or NGO Partner before continuing.");
      return;
    }
    if (
      googleProfile.role === "ngo" &&
      (!googleProfile.organizationName.trim() || !googleProfile.location.trim())
    ) {
      setError("Enter your organization name and location to continue as an NGO.");
      return;
    }
    try {
      const authenticatedUser = await createUserWithGoogle(googleProfile);
      toast.success(
        authenticatedUser.authProvider === "local-google-fallback"
          ? "Signed in with a local FoodRescue account."
          : "Signed in with Google.",
      );
      redirectForRole(authenticatedUser);
    } catch (googleError) {
      setError(googleError.message);
      toast.error(googleError.message);
    }
  };
  return (
    <main className="flex min-h-screen items-center justify-center px-5 pb-14 pt-28">
      <div className="auth-shell grid w-full max-w-5xl overflow-hidden rounded-[1.8rem] lg:grid-cols-2">
        <div className="auth-visual relative hidden min-h-[620px] flex-col justify-end p-10 lg:flex">
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
              Welcome back to FoodRescue
            </p>
            <h2 className="mt-4 max-w-md text-4xl leading-tight text-[#F5F3EE]">
              Good food is worth finding its way home.
            </h2>
          </div>
        </div>

        <section className="px-6 py-9 sm:px-10 sm:py-12">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#E5B869]">
              Your rescue network
            </p>
            <h1 className="mt-3 text-3xl text-[#F5F3EE]">Welcome back</h1>
            <p className="mt-2 text-sm text-[#A8B8B2]">
              Sign in to continue to your FoodRescue portal.
            </p>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <label className="grid gap-2 text-sm font-semibold text-[#DCE3DF]">
              Email
              <input
                id="email"
                type="email"
                name="email"
                required
                className="input w-full rounded-xl"
                placeholder="you@example.com"
                onChange={(event) => {
                  const email = event.target.value;
                  const saved = getStoredProfile(email);
                  setGoogleProfile((profile) => ({
                    ...profile,
                    email,
                    role: saved?.role || "",
                    organizationName: saved?.organizationName || "",
                    location: saved?.location || "",
                  }));
                }}
              />
            </label>
            <div className="relative grid gap-2">
              <label htmlFor="login-password" className="text-sm font-semibold text-[#DCE3DF]">
                Password
              </label>
              <input
                id="login-password"
                required
                name="password"
                type={showPass ? "text" : "password"}
                className="input w-full rounded-xl pr-12"
                placeholder="Your password"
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
              type="button"
              onClick={resetPass}
              className="link link-hover w-fit text-sm font-semibold text-[#E5B869]"
            >
              Forgot password?
            </button>
            <button
              disabled={loading}
              className="btn primary mt-1 min-h-12 w-full rounded-xl border-none font-bold"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-[#A8B8B2]">
              First-time Google sign-in requires a role. Existing accounts keep
              the role saved on their profile.
            </p>
            <select
              className="select w-full"
              aria-label="Google account role"
              value={googleProfile.role}
              onChange={(event) =>
                setGoogleProfile((profile) => ({
                  ...profile,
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
            {googleProfile.role === "ngo" && (
              <>
                <input
                  className="input w-full"
                  placeholder="Organization name"
                  aria-label="Organization name"
                  value={googleProfile.organizationName}
                  onChange={(event) =>
                    setGoogleProfile((profile) => ({
                      ...profile,
                      organizationName: event.target.value,
                    }))
                  }
                />
                <input
                  className="input w-full"
                  placeholder="Location"
                  aria-label="Organization location"
                  value={googleProfile.location}
                  onChange={(event) =>
                    setGoogleProfile((profile) => ({
                      ...profile,
                      location: event.target.value,
                    }))
                  }
                />
              </>
            )}
          </div>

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
            New to FoodRescue?{" "}
            <Link className="font-bold text-[#E5B869] hover:text-[#F1D59B]" to="/signup">
              Create an account
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
};

export default Login;
