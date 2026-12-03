import React, { useContext } from "react";
import { FaBell, FaLeaf } from "react-icons/fa6";
import { Link, NavLink } from "react-router";
import { toast } from "react-toastify";
import { AuthContext } from "../../Context/AuthContext";
import { useFoodRescue } from "../../Context/useFoodRescue";
import { isHistoricalDonation } from "../../utils/donationActivity";

const Nav = () => {
  const { user, handlesignOut } = useContext(AuthContext);
  const { donations = [] } = useFoodRescue();
  const mode = user?.role === "ngo" ? "ngo" : "donor";
  const links = user
    ? mode === "donor"
      ? [
          { to: "/donor", label: "Dashboard" },
          { to: "/addfood", label: "Donate Food" },
          { to: "/managefood", label: "History" },
        ]
      : [
          { to: "/ngo", label: "Dashboard" },
          { to: "/avlailablefood", label: "Rescue Feed" },
          { to: "/ngo#history", label: "History" },
        ]
    : [{ to: "/", label: "Home" }];
  const activeCount = donations.filter(
    (donation) => !isHistoricalDonation(donation),
  ).length;
  const displayName = user?.displayName || user?.name || user?.email || "";
  const avatarText =
    displayName
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "F";

  const logoutUser = async () => {
    try {
      await handlesignOut();
      toast.success("Successfully logged out.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const renderLinks = (className = "") =>
    links.map((link) => (
      <li key={`${link.to}-${link.label}`} className={className}>
        <NavLink
          className={({ isActive }) =>
            `nav-link ${isActive ? "nav-link-active" : ""}`
          }
          to={link.to}
        >
          {link.label}
        </NavLink>
      </li>
    ));

  return (
    <header className="site-nav fixed inset-x-0 top-0 z-50">
      <div className="responsive flex min-h-[72px] items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="dropdown lg:hidden">
            <button
              type="button"
              tabIndex={0}
              aria-label="Open navigation menu"
              className="btn btn-ghost btn-sm text-lg"
            >
              <span aria-hidden="true">☰</span>
            </button>
            <ul
              tabIndex={0}
              className="menu nav-mobile-menu dropdown-content z-10 mt-3 w-60 rounded-2xl border p-3 shadow-xl"
            >
              {renderLinks("py-2 text-sm font-semibold")}
            </ul>
          </div>
          <Link
            to="/"
            aria-label="FoodRescue home"
            className="flex items-center gap-2 font-editorial text-xl font-semibold tracking-tight sm:text-2xl"
          >
            <span className="brand-mark grid h-9 w-9 place-items-center rounded-full">
              <FaLeaf aria-hidden="true" />
            </span>
            <span className="brand-name">
              Food<span>Rescue</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="hidden lg:block">
          <ul className="flex items-center gap-8 text-sm font-medium">
            {renderLinks()}
          </ul>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link
                to={mode === "donor" ? "/managefood" : "/ngo"}
                className="nav-notification relative grid h-10 w-10 place-items-center rounded-full"
                aria-label={`${activeCount} active FoodRescue listings`}
                title="Active listings"
              >
                <FaBell aria-hidden="true" />
                <span className="nav-count">
                  {activeCount > 99 ? "99+" : activeCount}
                </span>
              </Link>
              <button
                type="button"
                onClick={logoutUser}
                className="nav-avatar grid h-10 w-10 place-items-center rounded-full text-sm font-bold"
                aria-label={`Log out${displayName ? ` ${displayName}` : ""}`}
                title={displayName || "Log out"}
              >
                {avatarText}
              </button>
            </>
          ) : (
            <Link className="nav-signin rounded-full px-5 py-2 text-sm font-semibold" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};

export default Nav;
