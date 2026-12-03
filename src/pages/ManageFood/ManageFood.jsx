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
  <span className="badge badge-outline whitespace-nowrap">{status}</span>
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
    <div className="w-full secondary min-h-screen py-32">
      <div className="responsive">
        <div className="text-color text-center">
          <h1 className="mb-3 text-3xl font-bold">My Donation Status</h1>
          <p className="text-sm font-bold">
            Follow matching decisions, unallocated portions, and each NGO
            delivery update.
          </p>
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            className="btn btn-outline"
            aria-pressed={showHistory}
            onClick={() => setShowHistory((current) => !current)}
          >
            {showHistory
              ? `Show Active Donations (${activeDonations.length})`
              : `See Donation & Rescued History (${historyDonations.length})`}
          </button>
        </div>

        {visibleDonations.length === 0 ? (
          <div className="mt-10 rounded-xl bg-white p-8 text-center shadow-sm">
            <p className="font-bold">
              {showHistory
                ? "No past, delivered, or expired donations to show."
                : "You have no active donations."}
            </p>
            {!showHistory && (
              <Link className="btn primary mt-4 text-white" to="/addfood">
                List Surplus Food
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-10 grid gap-5">
            {visibleDonations.map((donation) => {
                const acceptedAllocations = getAcceptedAllocations(donation);
                const hasAcceptedAllocation = acceptedAllocations.length > 0;
                const portionSummary = getDonationPortionSummary(donation);
                return (
                  <article
                    key={donation.id}
                    className="card bg-base-100 shadow-sm md:card-side"
                  >
                  {donation.foodImage && (
                    <figure className="md:w-56">
                      <img
                        src={donation.foodImage}
                        alt={donation.foodName}
                        className="h-52 w-full object-cover md:h-full"
                      />
                    </figure>
                  )}
                  <div className="card-body">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="card-title">{donation.foodName}</h2>
                        <p className="text-sm text-gray-600">
                          {donation.foodType} · {donation.quantity} portions ·{" "}
                          {donation.location}
                        </p>
                        {hasAcceptedAllocation && (
                          <p className="mt-1 text-sm text-gray-700">
                            Portions: {portionSummary.totalPortions} total ·{" "}
                            {portionSummary.deliveredPortions} delivered ·{" "}
                            {portionSummary.remainingPortions} remaining
                            {" · "}
                            {portionSummary.unallocatedPortions} unallocated
                          </p>
                        )}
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
                              className="rounded-lg border border-green-800/20 bg-green-50 p-3"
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
    </div>
  );
};

export default ManageFood;
