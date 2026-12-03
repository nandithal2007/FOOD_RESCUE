import React, { useEffect, useMemo, useState } from "react";
import { FaSearch } from "react-icons/fa";
import AvailableFood from "./AvailableFood";
import { useFoodRescue } from "../../Context/useFoodRescue";
import {
  compareLatestActivity,
  isHistoricalDonation,
} from "../../utils/donationActivity";

const AvialableFoods = () => {
  const { donations } = useFoodRescue();
  const [searchText, setSearchText] = useState("");
  const [threeColumns, setThreeColumns] = useState(false);
  const [feedFilter, setFeedFilter] = useState("active");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleDonations = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    return donations
      .filter(
        (donation) =>
          (feedFilter === "history"
            ? isHistoricalDonation(donation, now)
            : !isHistoricalDonation(donation, now)) &&
          (!search ||
            donation.foodName.toLowerCase().includes(search) ||
            donation.foodType.toLowerCase().includes(search)),
      )
      .slice()
      .sort(compareLatestActivity);
  }, [donations, feedFilter, now, searchText]);
  const historyCount = useMemo(
    () =>
      donations.filter((donation) => isHistoricalDonation(donation, now))
        .length,
    [donations, now],
  );

  return (
    <main className="secondary w-full min-h-screen py-32">
      <div className="text-color responsive text-center">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
        NGO portal · local listings
      </p>
        <h1 className="mb-3 text-3xl font-bold">Available Donations</h1>
        <p className="text-sm font-bold">
          Review local simulation donations, matching status, and eligibility
          reasons before taking action.
        </p>

        <div className="my-8 flex justify-center">
          <label className="flex w-full max-w-xl items-center rounded-md bg-white px-3">
            <input
              className="w-full p-3 focus:outline-none"
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search by food name or category..."
              aria-label="Search donations"
            />
            <FaSearch aria-hidden="true" />
          </label>
        </div>

        <div className="hidden justify-center py-3 lg:flex">
          <button
            type="button"
            onClick={() => setThreeColumns((current) => !current)}
            className="btn"
          >
            {threeColumns ? "Four Columns" : "Three Columns"}
          </button>
        </div>

        <div className="mb-7 flex flex-wrap justify-center gap-2">
          {[
            ["active", "Active"],
            ["history", `Donation & Rescued History (${historyCount})`],
          ].map(([filter, label]) => (
            <button
              key={filter}
              type="button"
              aria-pressed={feedFilter === filter}
              onClick={() => setFeedFilter(filter)}
              className={`btn btn-sm rounded-full ${
                feedFilter === filter
                  ? "primary border-none font-bold"
                  : "btn-outline"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleDonations.length ? (
          <div
            className={`grid grid-cols-1 gap-6 md:grid-cols-2 ${
              threeColumns ? "lg:grid-cols-3" : "lg:grid-cols-4"
            }`}
          >
            {visibleDonations.map((donation) => (
              <AvailableFood key={donation.id} allfood={donation} />
            ))}
          </div>
        ) : (
          <p className="text-xl font-bold">No matching donations found.</p>
        )}
      </div>
    </main>
  );
};

export default AvialableFoods;
