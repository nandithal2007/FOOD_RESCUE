import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AuthContext } from "../../Context/AuthContext";
import { useFoodRescue } from "../../Context/useFoodRescue";
import { donationBelongsToDonor } from "../../utils/donorOwnership";
import {
  compareLatestActivity,
  isHistoricalDonation,
} from "../../utils/donationActivity";

const foodPhotos = [
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=85",
  "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=500&q=85",
  "https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=500&q=85",
];

const expiryLabel = (deadline, now) => {
  if (!deadline) return "Fresh listing";
  const remaining = Math.max(0, Math.floor(deadline * 60000 - now));
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  if (!remaining) return "Review needed";
  return hours ? `Exp. in ${hours}h` : `Exp. in ${minutes}m`;
};

const storageLabel = (condition = "") => {
  const value = String(condition).toLowerCase();
  if (value.includes("refriger") || value.includes("chill")) return "Chilled";
  if (value.includes("frozen")) return "Frozen";
  if (value.includes("ambient") || value.includes("room")) return "Room Temp";
  return "Fresh";
};

const FeaturedFoods = () => {
  const { user } = useContext(AuthContext);
  const { mode, donations } = useFoodRescue();
  const isDonor = mode === "donor";
  const [now, setNow] = useState(Date.now());
  const foods = useMemo(
    () =>
      donations
        .filter((food) =>
          isDonor ? donationBelongsToDonor(food, user) : true,
        )
        .filter((food) => !isHistoricalDonation(food, now))
        .slice()
        .sort(compareLatestActivity)
        .slice(0, 3),
    [donations, isDonor, now, user],
  );
  const allFoodsPath = isDonor ? "/managefood" : "/avlailablefood";

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="food-strip px-5 py-10 sm:py-14">
      <div className="responsive">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#92720D]">
              {isDonor ? "Your latest listings" : "Fresh from the community"}
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[#1E242B] sm:text-3xl">
              {isDonor ? "Active donations" : "Meals ready to rescue"}
            </h2>
          </div>
          <Link
            to={allFoodsPath}
            className="see-all-food hidden shrink-0 items-center gap-2 text-sm font-semibold sm:inline-flex"
          >
            See all food <span aria-hidden="true">→</span>
          </Link>
        </div>

        {foods.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {foods.map((food, index) => {
              const status = food.status || "Waiting for NGO Approval";
              const foodName = food.foodName || food.title || "Food donation";
              const actionPath = isDonor
                ? "/managefood"
                : `/details/${food.id}`;
              return (
                <article className="food-listing-card" key={food.id}>
                  <div className="food-card-photo-panel">
                    <img
                      src={food.foodImage || foodPhotos[index % foodPhotos.length]}
                      alt=""
                      className="food-card-plate"
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                      }}
                    />
                  </div>
                  <div className="food-card-body">
                    <h3 className="truncate text-center text-lg font-bold text-[#1E242B]">
                      {foodName}
                    </h3>
                    <div className="food-card-meta">
                      <span>{food.remainingPortions ?? food.quantity ?? 0} servings</span>
                      <span>{storageLabel(food.storageCondition)}</span>
                      <span>{expiryLabel(food.deadlineAtMinutes, now)}</span>
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-xs font-medium text-[#59616A]">
                        {status}
                      </span>
                      <Link
                        to={actionPath}
                        className="food-card-action shrink-0 rounded-full px-4 py-2 text-xs font-bold"
                      >
                        {isDonor ? "Track" : "Rescue"}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="food-empty-state">
            <span className="food-empty-icon" aria-hidden="true">✳</span>
            <div>
              <p className="font-semibold text-[#1E242B]">
                {isDonor
                  ? "Your new listings will show up here."
                  : "No active meals are listed right now."}
              </p>
              <p className="mt-1 text-sm text-[#59616A]">
                {isDonor
                  ? "Share a fresh surplus meal to start a local rescue."
                  : "Check back soon for fresh food shared by local donors."}
              </p>
            </div>
            <Link
              to={isDonor ? "/addfood" : "/avlailablefood"}
              className="food-card-action rounded-full px-4 py-2 text-xs font-bold"
            >
              {isDonor ? "Donate Food" : "Open Rescue Feed"}
            </Link>
          </div>
        )}

        <Link
          to={allFoodsPath}
          className="see-all-food mt-5 inline-flex items-center gap-2 text-sm font-semibold sm:hidden"
        >
          See all food <span aria-hidden="true">→</span>
        </Link>
        <p className="mt-5 text-xs leading-5 text-[#6B7280]">
          Any displayed deadline is local decision support, not a food-safety
          certification.
        </p>
      </div>
    </section>
  );
};

export default FeaturedFoods;
