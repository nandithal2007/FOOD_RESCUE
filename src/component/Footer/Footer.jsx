import React, { useContext } from "react";
import { Link } from "react-router";
import { AuthContext } from "../../Context/AuthContext";
import { useFoodRescue } from "../../Context/useFoodRescue";

const Footer = () => {
  const { user } = useContext(AuthContext);
  const { donations } = useFoodRescue();
  const exploreLinks = !user
    ? [
        { to: "/", label: "Home" },
        { to: "/login", label: "Sign in" },
      ]
    : user.role === "ngo"
      ? [
          { to: "/", label: "Home" },
          { to: "/ngo", label: "Dashboard" },
          { to: "/avlailablefood", label: "Rescue Feed" },
          { to: "/ngo#history", label: "History" },
        ]
      : [
          { to: "/", label: "Home" },
          { to: "/donor", label: "Dashboard" },
          { to: "/addfood", label: "Donate Food" },
          { to: "/managefood", label: "History" },
        ];
  const portionsListed = donations.reduce(
    (total, donation) => total + (Number(donation.quantity) || 0),
    0,
  );

  return (
    <footer className="border-t border-[#D4A359]/15 bg-[#0A1915]/90">
      <div className="responsive grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr] md:items-end">
        <div>
          <Link
            to="/"
            className="font-editorial text-3xl font-semibold tracking-tight"
          >
            Food<span className="text-[#E5B869]">Rescue</span>
          </Link>
          <p className="mt-3 max-w-sm text-sm leading-6 text-[#A8B8B2]">
            A local network for getting surplus food to the people and
            organizations ready to use it.
          </p>
        </div>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#A8B8B2]">
            Explore
          </p>
          <nav aria-label="Footer navigation" className="grid gap-2 text-sm">
            {exploreLinks.map((link) => (
              <Link className="footer-link" key={link.to} to={link.to}>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="md:justify-self-end">
          <div className="glass-card inline-flex items-center gap-3 rounded-2xl px-4 py-3">
            <span className="text-2xl text-[#4ADE80]" aria-hidden="true">
              ✳
            </span>
            <span>
              <strong className="block text-lg text-[#F5F3EE]">
                {portionsListed.toLocaleString()}
              </strong>
              <span className="text-xs text-[#A8B8B2]">
                portions listed locally
              </span>
            </span>
          </div>
        </div>
      </div>
      <div className="border-t border-white/5 py-4 text-center text-xs text-[#82928C]">
        © {new Date().getFullYear()} FoodRescue. All rights reserved.
      </div>
    </footer>
  );
};

export default Footer;
