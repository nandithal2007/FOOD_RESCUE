import React, { useContext, useMemo } from "react";
import { Link, useLocation, useParams } from "react-router";
import { AuthContext } from "../Context/AuthContext";
import { useFoodRescue } from "../Context/useFoodRescue";
import DeliveryMap from "../component/DeliveryMap/DeliveryMap";
import { donationBelongsToDonor } from "../utils/donorOwnership";
import { compareLatestActivity } from "../utils/donationActivity";

const TRACKABLE_STATUSES = new Set([
  "Delivery Assigned",
  "Picked Up",
  "In Transit",
  "Arrived",
  "Received",
]);

const Transit = () => {
  const { user } = useContext(AuthContext);
  const { donations, deliveryPeople, ngos } = useFoodRescue();
  const location = useLocation();
  const { donationId: pathDonationId } = useParams();
  const search = new URLSearchParams(location.search);
  const requestedDonationId = pathDonationId || search.get("donationId");
  const requestedAllocationId = search.get("allocationId");
  const isDonor = user?.role !== "ngo";

  const deliveries = useMemo(
    () =>
      donations
        .filter((donation) =>
          isDonor ? donationBelongsToDonor(donation, user) : true,
        )
        .flatMap((donation) =>
          (donation.allocations || [])
            .filter(
              (allocation) =>
                TRACKABLE_STATUSES.has(allocation.status) && allocation.route,
            )
            .map((allocation) => {
              const driver = deliveryPeople.find(
                (person) =>
                  person.id ===
                  (allocation.assignedDriverId ?? allocation.deliveryPersonId),
              );
              const ngo = ngos.find(
                (organization) => organization.id === allocation.ngoId,
              );
              return driver && ngo
                ? { donation, allocation, driver, ngo }
                : null;
            })
            .filter(Boolean),
        )
        .sort(compareLatestActivity),
    [deliveryPeople, donations, isDonor, ngos, user],
  );
  const selectedDeliveries =
    requestedDonationId || requestedAllocationId
      ? deliveries.filter(
          ({ donation, allocation }) =>
            (!requestedDonationId ||
              String(donation.id) === String(requestedDonationId)) &&
            (!requestedAllocationId ||
              String(allocation.id) === String(requestedAllocationId)),
        )
      : deliveries;
  const hasSelection = Boolean(
    requestedDonationId || requestedAllocationId,
  );
  const displayedDeliveries =
    selectedDeliveries.length > 0 ? selectedDeliveries : deliveries;
  const dashboardPath = isDonor ? "/managefood" : "/ngo";
  const secondaryPath = isDonor ? "/addfood" : "/avlailablefood";

  return (
    <main className="secondary min-h-screen px-5 pb-16 pt-28 sm:pt-32">
      <div className="responsive">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#92720D]">
              FoodRescue · live route view
            </p>
            <h1 className="mt-2 text-3xl font-bold text-[#1E242B] sm:text-4xl">
              Transit & Delivery Tracking
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#59616A]">
              Follow assigned drivers along their road route. Progress and
              delivery status stay synchronized with the {isDonor ? "donor" : "NGO"} dashboard.
            </p>
          </div>
          <Link className="btn btn-outline" to={dashboardPath}>
            Back to {isDonor ? "Donation Status" : "NGO Dashboard"}
          </Link>
        </header>

        {hasSelection && selectedDeliveries.length === 0 && (
          <div className="mb-5 rounded-2xl border border-[#E1E4E6] bg-white p-5 text-sm text-[#59616A]">
            No active delivery matches that selection.
            {deliveries.length > 0 &&
              " Here are the other current routes available to track."}
          </div>
        )}

        {displayedDeliveries.length ? (
          <div className="grid gap-6">
            {displayedDeliveries.map(
              ({ donation, allocation, driver, ngo }) => (
                <article
                  className="overflow-hidden rounded-2xl border border-[#E1E4E6] bg-white p-4 shadow-sm sm:p-6"
                  key={`${donation.id}-${allocation.id}`}
                >
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#1E242B]">
                        {donation.foodName}
                      </h2>
                      <p className="mt-1 text-sm text-[#59616A]">
                        {allocation.quantity} portions · {ngo.name} ·{" "}
                        {allocation.status}
                      </p>
                    </div>
                    <span className="badge badge-outline">
                      {allocation.status}
                    </span>
                  </div>
                  <DeliveryMap
                    donation={donation}
                    allocation={allocation}
                    ngo={ngo}
                    driver={driver}
                  />
                </article>
              ),
            )}
          </div>
        ) : (
          <section className="rounded-2xl border border-dashed border-[#CFD3D6] bg-white p-8 text-center shadow-sm">
            <h2 className="text-xl font-bold text-[#1E242B]">
              No active delivery is available to track yet.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#59616A]">
              Once an NGO assigns a driver, the route and live progress will
              appear here. Your existing donations and proposals remain
              available from the dashboard.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link className="btn primary" to={dashboardPath}>
                Open {isDonor ? "Donation Status" : "NGO Dashboard"}
              </Link>
              <Link className="btn btn-outline" to={secondaryPath}>
                {isDonor ? "Donate Food" : "Rescue Feed"}
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default Transit;
