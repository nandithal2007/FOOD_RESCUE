import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router";
import { AuthContext } from "../../Context/AuthContext";
import { useFoodRescue } from "../../Context/useFoodRescue";
import DeliveryMap from "../../component/DeliveryMap/DeliveryMap";
import {
  donationBelongsToDonor,
  getAcceptedAllocations,
} from "../../utils/donorOwnership";
import {
  compareLatestActivity,
  isHistoricalDonation,
} from "../../utils/donationActivity";
import { getDonationPortionSummary } from "../../utils/donationPortions";

const StatusBadge = ({ status }) => (
  <span className="badge badge-outline whitespace-nowrap border-[#C8BFA8] bg-[#FBF8EF] text-[#584A23]">
    {status}
  </span>
);

const FoodPlateIllustration = ({ compact = false }) => (
  <div
    role="img"
    aria-label="Illustration of a fresh meal on a plate"
    className={`relative isolate grid aspect-square place-items-center overflow-hidden rounded-full border-[10px] border-white bg-[#E8E9E8] shadow-[0_16px_38px_rgba(30,36,43,0.12)] ${
      compact ? "h-full w-full border-[6px]" : "w-full max-w-[19rem]"
    }`}
  >
    <div className="absolute inset-[8%] rounded-full border border-[#E8E0D0] bg-white shadow-inner" />
    <div className="absolute inset-[19%] rounded-full bg-[#F5EBD7]" />
    <span className="absolute left-[27%] top-[28%] text-4xl sm:text-5xl" aria-hidden="true">
      🍛
    </span>
    <span className="absolute right-[24%] top-[27%] text-3xl sm:text-4xl" aria-hidden="true">
      🥬
    </span>
    <span className="absolute bottom-[26%] left-[28%] text-3xl sm:text-4xl" aria-hidden="true">
      🥕
    </span>
    <span className="absolute bottom-[26%] right-[25%] text-3xl sm:text-4xl" aria-hidden="true">
      🍋
    </span>
  </div>
);

const DonationThumbnail = ({ donation }) => {
  const [imageUnavailable, setImageUnavailable] = useState(false);

  return (
    <div className="h-44 w-full shrink-0 overflow-hidden rounded-2xl bg-[#ECEEF0] p-3 md:h-full md:w-52">
      {donation.foodImage && !imageUnavailable ? (
        <img
          src={donation.foodImage}
          alt={`${donation.foodName} food`}
          className="h-full w-full rounded-xl object-cover"
          onError={() => setImageUnavailable(true)}
        />
      ) : (
        <FoodPlateIllustration compact />
      )}
    </div>
  );
};

const FoodCategoryCards = () => (
  <div className="mt-6 grid gap-3 sm:grid-cols-3">
    {[
      { icon: "🍲", title: "Prepared meals", detail: "Cooked dishes and curries" },
      { icon: "🍞", title: "Bread & grains", detail: "Bakery, rice and staples" },
      { icon: "🥬", title: "Fresh produce", detail: "Fruit and vegetables" },
    ].map((category) => (
      <article
        key={category.title}
        className="flex items-center gap-4 rounded-2xl border border-[#C8BFA8] bg-white p-4 shadow-sm"
      >
        <span
          aria-hidden="true"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#F7F1DE] text-2xl"
        >
          {category.icon}
        </span>
        <div>
          <h2 className="font-semibold text-[#1E242B]">{category.title}</h2>
          <p className="mt-1 text-sm text-[#6B6253]">{category.detail}</p>
        </div>
      </article>
    ))}
  </div>
);

const allocationStatusLabel = (allocation) =>
  allocation.status === "Matched"
    ? "Waiting for NGO Approval"
    : allocation.status === "Delivery Assigned"
      ? "Approved & Driver Assigned"
      : allocation.status;

const ManageFood = () => {
  const { user } = useContext(AuthContext);
  const { donations, deliveryPeople, ngos } = useFoodRescue();
  const [showHistory, setShowHistory] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const myDonations = donations.filter((donation) =>
    donationBelongsToDonor(donation, user),
  );
  const historyDonations = myDonations
    .filter((donation) => isHistoricalDonation(donation, now))
    .slice()
    .sort(compareLatestActivity);
  const activeDonations = myDonations
    .filter((donation) => !isHistoricalDonation(donation, now))
    .slice()
    .sort(compareLatestActivity);
  const visibleDonations = showHistory ? historyDonations : activeDonations;

  return (
    <main className="min-h-screen w-full bg-[#F3F4F6] py-28 text-[#1E242B] sm:py-32">
      <div className="responsive">
        <header className="grid items-center gap-8 rounded-[2rem] border border-[#C8BFA8] bg-[#F7F7F5] p-6 shadow-sm sm:p-9 lg:grid-cols-[1.2fr_0.8fr] lg:p-12">
          <div className="text-center lg:text-left">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#8B6B13]">
              Donor dashboard
            </p>
            <h1 className="mb-4 font-editorial text-4xl font-semibold leading-tight sm:text-5xl">
              My Donation <span className="text-[#D6A626]">Status</span>
            </h1>
            <p className="mx-auto max-w-xl text-sm leading-6 text-[#59616A] sm:text-base lg:mx-0">
              Follow matching decisions, unallocated portions, and each NGO
              delivery update.
            </p>
          </div>
          <div className="mx-auto w-full max-w-[19rem] rounded-full bg-[#E8E9E8] p-3 lg:ml-auto">
            <FoodPlateIllustration />
          </div>
        </header>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            className="btn btn-outline rounded-full border-[#D6A626] bg-white px-6 text-[#584A23] hover:bg-[#F7F1DE]"
            aria-pressed={showHistory}
            onClick={() => setShowHistory((current) => !current)}
          >
            {showHistory
              ? `Show Active Donations (${activeDonations.length})`
              : `See Donation & Rescued History (${historyDonations.length})`}
          </button>
        </div>

        {visibleDonations.length === 0 ? (
          <>
            <section className="mt-10 rounded-[1.75rem] border border-[#C8BFA8] bg-white p-6 text-center shadow-sm sm:p-9">
              <span className="mb-4 inline-flex rounded-full bg-[#F7F1DE] px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-[#765D0B]">
                {showHistory ? "Donation history" : "Ready to share surplus"}
              </span>
              <p className="text-lg font-semibold text-[#1E242B]">
                {showHistory
                  ? "No past, delivered, or expired donations to show."
                  : "You have no active donations."}
              </p>
              {!showHistory && (
                <Link
                  className="btn primary mt-5 rounded-full border-none px-6 font-semibold"
                  to="/addfood"
                >
                  List Surplus Food
                </Link>
              )}
            </section>
            {!showHistory && <FoodCategoryCards />}
          </>
        ) : (
          <div className="mt-10 grid gap-5">
            {visibleDonations.map((donation) => {
                const acceptedAllocations = getAcceptedAllocations(donation);
                const hasAcceptedAllocation = acceptedAllocations.length > 0;
                const portionSummary = getDonationPortionSummary(donation);
                const unallocatedReasons = [
                  ...new Set(
                    (donation.matchDiagnostics || [])
                      .map((candidate) => candidate.reason)
                      .filter((reason) => reason && reason !== "Eligible"),
                  ),
                ];
                return (
                  <article
                    key={donation.id}
                    className="grid overflow-hidden rounded-[1.5rem] border border-[#C8BFA8] bg-white shadow-sm transition hover:shadow-md md:grid-cols-[13rem_1fr]"
                  >
                  <div className="p-4 md:p-5">
                    <DonationThumbnail donation={donation} />
                  </div>
                  <div className="card-body p-5 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="card-title">{donation.foodName}</h2>
                        <p className="text-sm text-gray-600">
                          {donation.foodType} · {donation.quantity} portions ·{" "}
                          {donation.location}
                        </p>
                        <p className="mt-1 text-sm text-gray-700">
                          Portions: {portionSummary.totalPortions} total ·{" "}
                          {portionSummary.deliveredPortions} delivered ·{" "}
                          {portionSummary.remainingPortions} remaining
                          {" · "}
                          {portionSummary.unallocatedPortions} unallocated
                        </p>
                      </div>
                      <StatusBadge
                        status={
                          hasAcceptedAllocation
                            ? donation.status
                            : "Waiting for NGO Approval"
                        }
                      />
                    </div>

                    {!hasAcceptedAllocation && (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                        Waiting for an NGO to accept this donation.
                      </p>
                    )}
                    {portionSummary.unallocatedPortions > 0 && (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                        {portionSummary.unallocatedPortions} portions remain
                        unallocated
                        {unallocatedReasons.length > 0
                          ? `: ${unallocatedReasons.join("; ")}`
                          : "."}
                      </p>
                    )}
                    <p className="text-xs text-gray-500">
                      Preparation:{" "}
                      {new Date(donation.preparedAt).toLocaleString()}
                    </p>
                    <p className="text-xs text-amber-800">
                      Calculated deadlines are decision support only; the
                      receiving NGO must inspect the food.
                    </p>

                    {hasAcceptedAllocation && (
                      <div className="mt-2 grid gap-3">
                        {acceptedAllocations.map((allocation) => {
                          const driver = deliveryPeople.find(
                            (person) =>
                              person.id ===
                              (allocation.assignedDriverId ??
                                allocation.deliveryPersonId),
                          );
                          const ngo = ngos.find(
                            (organization) =>
                              organization.id === allocation.ngoId,
                          );
                          const isTracking =
                            [
                              "Delivery Assigned",
                              "Picked Up",
                              "In Transit",
                              "Arrived",
                              "Received",
                              "Delivered",
                            ].includes(allocation.status) &&
                            driver &&
                            ngo &&
                            allocation.route;

                          return (
                            <div
                              key={allocation.id}
                              className="rounded-xl border border-[#C8BFA8] bg-[#F7F7F5] p-4"
                            >
                              <div className="flex flex-wrap justify-between gap-2">
                                <strong>{allocation.ngoName}</strong>
                                <StatusBadge
                                  status={allocationStatusLabel(allocation)}
                                />
                              </div>
                              <p className="mt-1 text-sm">
                                {allocation.quantity} portions
                                {allocation.status === "Matched" &&
                                  ` · candidate route ${allocation.travelMinutes} min`}
                                {allocation.etaMinutes !== undefined &&
                                  ` · driver ETA ${allocation.etaMinutes} min`}
                                {allocation.deliveryPersonName &&
                                  ` · ${allocation.deliveryPersonName}`}
                              </p>
                              {allocation.receivedQuantity !== null && (
                                <p className="text-sm">
                                  NGO confirmed {allocation.receivedQuantity}{" "}
                                  portions · condition:{" "}
                                  {allocation.receivedCondition}
                                </p>
                              )}
                              {isTracking && (
                                <div className="mt-4">
                                  <DeliveryMap
                                    donation={donation}
                                    allocation={allocation}
                                    ngo={ngo}
                                    driver={driver}
                                  />
                                  <Link
                                    className="btn btn-outline btn-sm mt-3"
                                    to={`/transit?donationId=${donation.id}&allocationId=${allocation.id}`}
                                  >
                                    Open live tracking
                                  </Link>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {hasAcceptedAllocation && donation.status === "Needs Review" && (
                      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                        Review required:{" "}
                        {donation.history?.at(-1)?.message ||
                          "No verified rule is available."}
                      </p>
                    )}
                    {hasAcceptedAllocation && donation.status === "Unmatched" && (
                      <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                        No allocation was made. Candidate reasons are shown in
                        NGO Mode; this donation can be considered again when
                        capacity or a verified rule changes.
                      </div>
                    )}

                    {hasAcceptedAllocation && donation.history?.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-sm font-semibold">
                          Status history ({donation.history.length})
                        </summary>
                        <ol className="mt-2 grid gap-2 text-sm text-gray-600">
                          {donation.history
                            .slice()
                            .reverse()
                            .map((event, index) => (
                              <li key={`${event.at}-${index}`}>
                                <span className="font-semibold">
                                  {event.status}
                                </span>{" "}
                                · {event.message} ·{" "}
                                {new Date(event.at).toLocaleString()}
                              </li>
                            ))}
                        </ol>
                      </details>
                    )}
                  </div>
                  </article>
                );
              })}
          </div>
        )}
      </div>
    </main>
  );
};

export default ManageFood;
