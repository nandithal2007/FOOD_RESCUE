import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { toast } from "react-toastify";
import { useFoodRescue } from "../../Context/useFoodRescue";
import DeliveryMap from "../../component/DeliveryMap/DeliveryMap";
import DonationExpiry from "../../component/DeliveryMap/DonationExpiry";
import { planDeliveryRoutes } from "../../utils/routePlanner";
import {
  normalizeFoodCategory,
  normalizeStorageCondition,
} from "../../data/foodSafetyPolicy";
import { compareLatestActivity } from "../../utils/donationActivity";
import { getDonationPortionSummary } from "../../utils/donationPortions";

const storageStateLabels = {
  room: "Room Temperature",
  fridge: "Refrigerated ~4°C",
  freezer: "Frozen -18°C",
};
const ALL_NGOS = "all";

class DeliveryCardBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("Could not render an NGO delivery card.", error);
  }

  componentDidUpdate(previousProps) {
    if (
      this.state.hasError &&
      previousProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <article
          role="alert"
          className="rounded-2xl border border-amber-200/20 bg-[#183029]/80 p-5 text-[#F5F3EE]"
        >
          <h3 className="font-semibold">Delivery details are refreshing</h3>
          <p className="mt-1 text-sm text-[#A8B8B2]">
            The NGO dashboard is still available. Retry this card or continue
            from the delivery list.
          </p>
          <button
            type="button"
            className="btn btn-sm btn-outline mt-3"
            onClick={() => this.setState({ hasError: false })}
          >
            Retry delivery card
          </button>
        </article>
      );
    }
    return this.props.children;
  }
}

const AllocationCard = ({
  donation,
  allocation,
  activeNgoId,
  deliveryPeople,
  isMatching,
  assignDeliveryPerson,
  acceptPartialAllocation,
  rejectAllocation,
  advanceDelivery,
  ngos,
}) => {
  const [deliveryPersonId, setDeliveryPersonId] = useState("");
  const [acceptedQuantity, setAcceptedQuantity] = useState(
    String(Math.max(1, Math.floor(allocation.quantity / 2))),
  );
  const [allowManualOverride, setAllowManualOverride] = useState(false);
  const [receivedQuantity, setReceivedQuantity] = useState(
    String(allocation.quantity),
  );
  const [receivedCondition, setReceivedCondition] = useState("");
  useEffect(() => {
    setAcceptedQuantity(String(Math.max(1, Math.floor(allocation.quantity / 2))));
    setReceivedQuantity(String(allocation.quantity));
  }, [allocation.id, allocation.quantity]);
  const expiresAt = Date.parse(donation.expiresAt);
  const foodExpired = Number.isFinite(expiresAt) && expiresAt <= Date.now();
  const portionSummary = getDonationPortionSummary(donation);
  const ngo = ngos.find((item) => item.id === allocation.ngoId);
  const availablePeople = useMemo(
    () =>
      deliveryPeople.filter(
        (person) =>
          person.ngoId === activeNgoId &&
          person.isAvailable &&
          person.available !== false &&
          (!donation.quantityKg ||
            (donation.quantityKg * (allocation.quantity / donation.quantity) <=
              person.capacityKg)),
      ),
    [
      activeNgoId,
      allocation.quantity,
      deliveryPeople,
      donation.quantity,
      donation.quantityKg,
    ],
  );
  const [routesByPerson, setRoutesByPerson] = useState({});
  const projectedRoute = routesByPerson[deliveryPersonId] || null;
  const arrivalAfterExpiry =
    projectedRoute &&
    Number.isFinite(expiresAt) &&
    Date.now() + projectedRoute.travelMinutes * 60000 >= expiresAt;
  const requiresManualOverride =
    Boolean(allocation.manualOverrideRequired) ||
    foodExpired ||
    Boolean(arrivalAfterExpiry);

  useEffect(() => {
    let active = true;
    setRoutesByPerson({});
    if (!ngo || !availablePeople.length) {
      return () => {
        active = false;
      };
    }

    planDeliveryRoutes(availablePeople, donation, ngo)
      .then((routes) => {
        if (active) setRoutesByPerson(routes);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not calculate C-engine driver routes.", error);
        toast.error(`Driver route calculation failed: ${error.message}`);
      });

    return () => {
      active = false;
    };
  }, [
    availablePeople,
    donation,
    ngo,
  ]);

  const handleAssign = async () => {
    try {
      if (!deliveryPersonId) {
        throw new Error("Select an available delivery person.");
      }
      await assignDeliveryPerson(donation.id, allocation.id, deliveryPersonId, {
        allowExpired: allowManualOverride,
        allowManualOverride,
      });
      toast.success("Delivery person assigned.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handlePartialAcceptance = async () => {
    try {
      if (
        !Number.isSafeInteger(Number(acceptedQuantity)) ||
        Number(acceptedQuantity) < 1 ||
        Number(acceptedQuantity) >= allocation.quantity
      ) {
        throw new Error(
          "Choose a positive portion count smaller than the full proposal.",
        );
      }
      await acceptPartialAllocation(
        donation.id,
        allocation.id,
        Number(acceptedQuantity),
      );
      toast.success(
        "Partial quantity accepted; the remaining food is available for rematching.",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleReject = async () => {
    try {
      await rejectAllocation(donation.id, allocation.id);
      toast.info("Proposal rejected; capacity was released for rematching.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleAdvance = async (nextStatus) => {
    try {
      const advanced = await advanceDelivery(
        donation.id,
        allocation.id,
        nextStatus,
      );
      if (advanced === false) {
        toast.info("This delivery is no longer available. You remain on the NGO dashboard.");
        return;
      }
      toast.success(`Delivery marked ${nextStatus.toLowerCase()}.`);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleReceipt = async (event) => {
    event.preventDefault();
    try {
      const advanced = await advanceDelivery(
        donation.id,
        allocation.id,
        "Received",
        {
          quantity: Number(receivedQuantity),
          condition: receivedCondition,
        },
      );
      if (advanced === false) {
        toast.info("This delivery is no longer available. You remain on the NGO dashboard.");
        return;
      }
      toast.success("NGO receipt details recorded.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <article className="rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 text-[#F5F3EE] shadow-sm">
      <div className="card-body">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="card-title">{donation.foodName}</h3>
            <p className="text-sm text-[#A8B8B2]">
              Donor: {donation.donorName} · Proposal {allocation.quantity} of{" "}
              {portionSummary.totalPortions}{" "}
              {donation.quantityUnit || "servings"}
            </p>
            <p className="text-sm text-[#A8B8B2]">
              {donation.location} ·{" "}
              {Number.isFinite(allocation.travelMinutes)
                ? `simulated route ${allocation.travelMinutes} min`
                : "route ETA calculated after driver selection"}
            </p>
            <p className="text-xs text-[#A8B8B2]">
              Proposal for {allocation.ngoName || ngo?.name || "this NGO"}
            </p>
          </div>
          <span className="badge badge-secondary">{allocation.status}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-outline border-[#D4A359]/30 text-[#E5B869]">
            {storageStateLabels[donation.storageState] || "Storage not recorded"}
          </span>
          <DonationExpiry
            expiresAt={donation.estimatedExpiryAt || donation.expiresAt}
          />
        </div>
        <p className="text-sm text-[#A8B8B2]">
          Donation portions: {portionSummary.totalPortions} total ·{" "}
          {portionSummary.deliveredPortions} delivered ·{" "}
          {portionSummary.remainingPortions} remaining ·{" "}
          {portionSummary.unallocatedPortions} unallocated
        </p>
        {foodExpired && (
          <p className="rounded-xl border border-red-300/20 bg-red-400/10 p-3 text-sm text-red-200">
            EXPIRED — standard dispatch is blocked. Review the food in person
            before authorizing an exception.
          </p>
        )}
        {allocation.manualOverrideReason && (
          <p className="rounded-xl border border-amber-200/20 bg-amber-400/10 p-3 text-sm text-amber-100">
            {allocation.manualOverrideReason}
          </p>
        )}

        {allocation.deliveryPersonName && (
          <p className="text-sm text-[#A8B8B2]">
            Delivery person: <strong>{allocation.deliveryPersonName}</strong>
          </p>
        )}
        {allocation.reservationExpiresAt && allocation.status === "Matched" && (
          <p className="text-xs text-[#A8B8B2]">
            Proposal reservation expires{" "}
            {new Date(allocation.reservationExpiresAt).toLocaleString()}
          </p>
        )}

        {allocation.status === "Matched" && (
          <div className="mt-2 grid gap-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <select
                className="select select-bordered w-full border-white/10 bg-[#10231D] text-[#F5F3EE]"
                value={deliveryPersonId}
                onChange={(event) => setDeliveryPersonId(event.target.value)}
                aria-label={`Delivery person for ${donation.foodName}`}
              >
                <option value="">Select available delivery person</option>
                {availablePeople.map((person) => {
                  const route = routesByPerson[person.id];
                  return (
                    <option key={person.id} value={person.id}>
                      {person.name}
                      {person.registration ? ` (${person.registration})` : ""} ·{" "}
                      {person.vehicle} ·{" "}
                      {route
                        ? `${route.pickupDistanceKm.toFixed(1)} km / ${route.pickupTravelMinutes} min to pickup`
                        : routesByPerson[person.id] === null
                          ? "no simulated C route"
                          : "calculating C route..."}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                className="btn primary text-white"
                disabled={
                  isMatching ||
                  availablePeople.length === 0 ||
                  !deliveryPersonId ||
                  (requiresManualOverride && !allowManualOverride)
                }
                onClick={handleAssign}
              >
                Accept all {allocation.quantity} proposed portions & assign driver
              </button>
              <button
                type="button"
                className="btn btn-outline btn-error"
                disabled={isMatching}
                onClick={handleReject}
              >
                Reject
              </button>
            </div>
            {projectedRoute && (
              <p
                className={`text-sm ${
                  arrivalAfterExpiry ? "text-amber-200" : "text-[#A8B8B2]"
                }`}
              >
                Route to pickup: {projectedRoute.pickupDistanceKm.toFixed(1)}{" "}
                km · {projectedRoute.pickupTravelMinutes} min; to NGO:{" "}
                {projectedRoute.distanceKm.toFixed(1)} km ·{" "}
                {projectedRoute.travelMinutes} min total
                {arrivalAfterExpiry &&
                  " · ETA is after expiry; explicit inspection exception required."}
              </p>
            )}
            {requiresManualOverride && (
              <label className="flex items-start gap-2 text-sm text-amber-100">
                <input
                  type="checkbox"
                  className="checkbox checkbox-warning mt-0.5"
                  checked={allowManualOverride}
                  onChange={(event) =>
                    setAllowManualOverride(event.target.checked)
                  }
                />
                <span>
                  I manually inspected this listing and explicitly approve
                  dispatch using this illustrative estimate
                  {foodExpired || arrivalAfterExpiry
                    ? ", despite expiration or ETA"
                    : ""}
                  .
                </span>
              </label>
            )}
            {allocation.quantity > 1 && (
              <div className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
                <label className="grid gap-1 text-xs text-[#A8B8B2]">
                  Split proposal (up to {allocation.quantity - 1}) and
                  forward the remainder
                  <input
                    className="input input-sm w-40"
                    type="number"
                    min="1"
                    max={allocation.quantity - 1}
                    step="1"
                    value={acceptedQuantity}
                    onChange={(event) =>
                      setAcceptedQuantity(event.target.value)
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-sm btn-outline border-[#D4A359]/50 text-[#E5B869]"
                  disabled={
                    isMatching ||
                    !Number.isSafeInteger(Number(acceptedQuantity)) ||
                    Number(acceptedQuantity) < 1 ||
                    Number(acceptedQuantity) >= allocation.quantity
                  }
                  onClick={handlePartialAcceptance}
                >
                  Accept {Number(acceptedQuantity) || 0} & Forward{" "}
                  {Math.max(
                    0,
                    allocation.quantity - (Number(acceptedQuantity) || 0),
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {allocation.status === "Matched" && availablePeople.length === 0 && (
          <p className="text-sm text-amber-200">
            No delivery person is currently available for this NGO.
          </p>
        )}

        {allocation.route &&
          allocation.status !== "Matched" &&
          allocation.status !== "Rejected" &&
          (() => {
            const driver = deliveryPeople.find(
              (person) =>
                person.id ===
                (allocation.assignedDriverId ??
                  allocation.deliveryPersonId),
            );
            return driver && ngo ? (
              <>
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
              </>
            ) : null;
          })()}

        {allocation.status === "Delivery Assigned" && (
          <button
            type="button"
            className="btn primary mt-2 w-fit text-white"
            onClick={() => handleAdvance("Picked Up")}
          >
            Mark Picked Up
          </button>
        )}
        {allocation.status === "Picked Up" && (
          <button
            type="button"
            className="btn primary mt-2 w-fit text-white"
            onClick={() => handleAdvance("In Transit")}
          >
            Start Transit
          </button>
        )}
        {allocation.status === "In Transit" && (
          <button
            type="button"
            className="btn primary mt-2 w-fit text-white"
            onClick={() => handleAdvance("Arrived")}
          >
            Mark Arrived
          </button>
        )}
        {allocation.status === "Arrived" && (
          <form
            onSubmit={handleReceipt}
            className="mt-3 grid gap-3 rounded-xl border border-[#D4A359]/15 bg-[#142822] p-4 sm:grid-cols-2"
          >
            <label className="form-control">
              <span className="label-text font-semibold">
                Portions received
              </span>
              <input
                type="number"
                min="0"
                max={allocation.quantity}
                step="1"
                required
                className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                value={receivedQuantity}
                onChange={(event) => setReceivedQuantity(event.target.value)}
              />
            </label>
            <label className="form-control">
              <span className="label-text font-semibold">
                Physical inspection result
              </span>
              <select
                className="select select-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                required
                value={receivedCondition}
                onChange={(event) => setReceivedCondition(event.target.value)}
              >
                <option value="">Select condition</option>
                <option value="Accepted after inspection">
                  Accepted after inspection
                </option>
                <option value="Needs further review">
                  Needs further review
                </option>
                <option value="Rejected on inspection">
                  Rejected on inspection
                </option>
              </select>
            </label>
            <button type="submit" className="btn primary border-none font-bold text-[#10231D] sm:col-span-2">
              Confirm NGO Receipt
            </button>
          </form>
        )}
        {allocation.status === "Received" &&
          allocation.receivedCondition === "Accepted after inspection" && (
            <button
              type="button"
              className="btn primary mt-2 w-fit text-white"
              onClick={() => handleAdvance("Delivered")}
            >
              Complete Delivery
            </button>
          )}
        {allocation.status === "Received" &&
          allocation.receivedCondition !== "Accepted after inspection" && (
            <p className="rounded-md border border-amber-200/20 bg-amber-400/10 p-3 text-sm text-amber-100">
              This receipt needs physical review before the delivery can be
              completed.
            </p>
          )}
        {allocation.receivedQuantity !== null && (
          <p className="text-sm text-[#A8B8B2]">
            Received: {allocation.receivedQuantity} portions ·{" "}
            {allocation.receivedCondition}
          </p>
        )}
      </div>
    </article>
  );
};

const ManualOverrideAction = ({
  donation,
  activeNgo,
  isMatching,
  manualOverrideAllocation,
}) => {
  const [quantity, setQuantity] = useState(1);
  const alreadyAllocated =
    activeNgo &&
    donation.allocations?.some(
      (allocation) =>
        allocation.ngoId === activeNgo.id &&
        !["Rejected", "Cancelled", "Reservation Expired"].includes(
          allocation.status,
        ),
    );
  if (!activeNgo || donation.unallocatedQuantity < 1 || alreadyAllocated) {
    return null;
  }

  const maxQuantity = Math.min(
    donation.unallocatedQuantity,
    activeNgo.availableCapacity,
  );
  const acceptedQuantity = Math.min(
    maxQuantity,
    Math.max(1, Number(quantity) || 1),
  );

  const handleAccept = () => {
    try {
      manualOverrideAllocation(
        donation.id,
        activeNgo.id,
        acceptedQuantity,
      );
      toast.success(
        "Manual allocation created. Inspect the food, then approve override before dispatch.",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-amber-200/20 bg-amber-400/10 p-3">
      <p className="text-sm text-amber-100">
        Review in person before using this demo override. It bypasses automatic
        matching, not the inspection requirement.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-[#A8B8B2]">
          Quantity for {activeNgo.name}
          <input
            className="input input-sm w-32 border-white/10 bg-[#10231D] text-[#F5F3EE]"
            type="number"
            min="1"
            max={maxQuantity}
            step="1"
            value={acceptedQuantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="btn btn-sm btn-outline border-amber-200/50 text-amber-100"
          disabled={
            isMatching ||
            !activeNgo.isAvailable ||
            maxQuantity < 1
          }
          onClick={handleAccept}
        >
          Manual Override & Accept
        </button>
      </div>
      {!activeNgo.isAvailable && (
        <p className="mt-2 text-xs text-amber-100">
          Set this NGO available before creating an allocation.
        </p>
      )}
    </div>
  );
};

const FoodRuleForm = ({ addFoodRule, isMatching }) => {
  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const rule = {
      foodType: normalizeFoodCategory(values.foodType),
      storageCondition: normalizeStorageCondition(
        values.storageCondition,
      ),
      handlingRule: values.handlingRule.trim(),
      sourceReference: values.sourceReference.trim(),
      version: values.version.trim(),
      reviewedBy: values.reviewedBy.trim(),
      minimumTemperatureC: Number(values.minimumTemperatureC),
      maximumTemperatureC: Number(values.maximumTemperatureC),
      maximumHandlingMinutes: Number(values.maximumHandlingMinutes),
      reviewedAt: values.reviewedAt,
      effectiveAt: values.effectiveAt,
      expiresAt: values.expiresAt,
      verified: values.verified === "on",
    };

    try {
      if (
        !rule.foodType ||
        !rule.storageCondition ||
        !rule.handlingRule ||
        !rule.sourceReference ||
        !rule.version ||
        !rule.reviewedBy ||
        !Number.isFinite(rule.minimumTemperatureC) ||
        !Number.isFinite(rule.maximumTemperatureC) ||
        rule.minimumTemperatureC > rule.maximumTemperatureC ||
        !Number.isInteger(rule.maximumHandlingMinutes) ||
        rule.maximumHandlingMinutes < 1 ||
        !rule.reviewedAt ||
        !rule.effectiveAt ||
        !rule.expiresAt ||
        !rule.verified
      ) {
        throw new Error(
          "Complete every rule field and attest that it matches the cited source.",
        );
      }
      if (
        Date.parse(rule.effectiveAt) >= Date.parse(rule.expiresAt) ||
        Date.parse(rule.reviewedAt) > Date.now()
      ) {
        throw new Error("Review and effective dates are inconsistent.");
      }

      await addFoodRule(rule);
      form.reset();
      toast.success("Rule saved. Pending donations were re-evaluated.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 grid gap-3 rounded-2xl border border-[#D4A359]/15 bg-[#142822] p-4 text-[#DCE3DF] shadow-sm md:grid-cols-2"
    >
      <label className="form-control">
        <span className="label-text font-semibold">Food type / category</span>
        <input className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]" name="foodType" required />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Storage condition</span>
        <input className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]" name="storageCondition" required />
      </label>
      <label className="form-control md:col-span-2">
        <span className="label-text font-semibold">
          Handling / time rule (as stated by source)
        </span>
        <textarea
          className="textarea textarea-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          name="handlingRule"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">
          Maximum handling duration (minutes)
        </span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="number"
          min="1"
          step="1"
          name="maximumHandlingMinutes"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Source reference URL</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="url"
          name="sourceReference"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Rule version</span>
        <input className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]" name="version" required />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Reviewed by</span>
        <input className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]" name="reviewedBy" required />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Minimum temperature (&deg;C)</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="number"
          step="any"
          name="minimumTemperatureC"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Maximum temperature (&deg;C)</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="number"
          step="any"
          name="maximumTemperatureC"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Reviewed at (local time)</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="datetime-local"
          name="reviewedAt"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Effective from (local time)</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="datetime-local"
          name="effectiveAt"
          required
        />
      </label>
      <label className="form-control">
        <span className="label-text font-semibold">Valid until (local time)</span>
        <input
          className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
          type="datetime-local"
          name="expiresAt"
          required
        />
      </label>
      <label className="flex items-start gap-3 rounded-lg border border-amber-200/15 bg-amber-400/10 p-3 text-sm text-amber-100 md:col-span-2">
        <input
          className="checkbox mt-1"
          type="checkbox"
          name="verified"
          required
        />
        <span>
          I verified this entry against the cited source. The local simulation
          stores this attestation but cannot independently verify the source or
          food-safety claim.
        </span>
      </label>
      <button
        type="submit"
        disabled={isMatching}
        className="btn primary text-white md:col-span-2"
      >
        Add Verified Rule
      </button>
    </form>
  );
};

const NGODashboard = () => {
  const location = useLocation();
  const {
    addFoodRule,
    acceptPartialAllocation,
    advanceDelivery,
    assignDeliveryPerson,
    deliveryPeople,
    donations,
    foodRules,
    isMatching,
    manualOverrideAllocation,
    ngos,
    processPendingMatches,
    removeFoodRule,
    rejectAllocation,
    resetDemo,
    setActiveNgo,
    setNgoAvailability,
    setProposalTimeout,
    setSafetyBuffer,
    settings,
  } = useFoodRescue();
  const [bufferValue, setBufferValue] = useState(
    settings.safetyBufferMinutes ?? "",
  );
  const [proposalTimeoutValue, setProposalTimeoutValue] = useState(
    settings.proposalTimeoutMinutes ?? "",
  );
  const [selectedNgoFilter, setSelectedNgoFilter] = useState(ALL_NGOS);
  const [historyFilter, setHistoryFilter] = useState("all");
  const showHistory = location.hash === "#history";
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!showHistory) return;
    window.requestAnimationFrame(() => {
      document.getElementById("history")?.scrollIntoView();
    });
  }, [showHistory]);
  const filteredNgoId =
    selectedNgoFilter === ALL_NGOS ? null : Number(selectedNgoFilter);
  const activeNgo = ngos.find((ngo) => ngo.id === filteredNgoId);
  const allPendingAllocations = useMemo(
    () =>
      donations
        .flatMap((donation) =>
          (donation.allocations || [])
            .filter((allocation) => allocation.status === "Matched")
            .map((allocation) => ({ donation, allocation })),
        )
        .sort(compareLatestActivity),
    [donations],
  );
  const pendingCountByNgo = useMemo(() => {
    const counts = new Map(ngos.map((ngo) => [Number(ngo.id), 0]));
    allPendingAllocations.forEach(({ allocation }) => {
      const ngoId = Number(allocation.ngoId);
      if (counts.has(ngoId)) {
        counts.set(ngoId, counts.get(ngoId) + 1);
      }
    });
    return counts;
  }, [allPendingAllocations, ngos]);
  const ngoDonations = donations.filter((donation) =>
    donation.allocations?.some(
      (allocation) =>
        filteredNgoId === null || allocation.ngoId === filteredNgoId,
    ),
  );
  const pendingAllocations = allPendingAllocations.filter(
    ({ allocation }) =>
      filteredNgoId === null || Number(allocation.ngoId) === filteredNgoId,
  );
  const inProgressAllocations = ngoDonations.flatMap((donation) =>
    (donation.allocations || [])
      .filter(
        (allocation) =>
          (filteredNgoId === null || allocation.ngoId === filteredNgoId) &&
          !["Matched", "Rejected", "Cancelled", "Delivered"].includes(
            allocation.status,
          ),
      )
      .map((allocation) => ({ donation, allocation })),
  ).sort(compareLatestActivity);
  const reviewDonations = donations.filter((donation) => {
    const hasUnallocatedPortions = Number(donation.unallocatedQuantity) > 0;
    const hasBlockedCandidate = donation.matchDiagnostics?.some(
      (candidate) =>
        candidate.allocatedQuantity < 1 && candidate.reason !== "Eligible",
    );
    const needsReview =
      ["Needs Review", "Unmatched", "Partially Matched"].includes(
        donation.status,
      ) ||
      (hasUnallocatedPortions && hasBlockedCandidate);
    const expiry = Date.parse(
      donation.estimatedExpiryAt || donation.expiresAt,
    );
    return (
      needsReview &&
      (!Number.isFinite(expiry) || expiry > now) &&
      hasUnallocatedPortions &&
      (filteredNgoId === null ||
        donation.matchDiagnostics?.some(
          (candidate) => candidate.ngoId === filteredNgoId,
        ))
    );
  }).sort(compareLatestActivity);
  const expiredDonations = donations
    .filter(
      (donation) =>
        donation.status !== "Cancelled" &&
        (filteredNgoId === null ||
          donation.allocations?.some(
            (allocation) => allocation.ngoId === filteredNgoId,
          ) ||
          donation.unallocatedQuantity > 0) &&
        Number.isFinite(
          Date.parse(donation.estimatedExpiryAt || donation.expiresAt),
        ) &&
        Date.parse(donation.estimatedExpiryAt || donation.expiresAt) <= now,
    )
    .sort(compareLatestActivity);
  const terminalStatuses = new Set([
    "Delivered",
    "Rejected",
    "Cancelled",
    "Reservation Expired",
  ]);
  const terminalHistoryDonations = ngoDonations.filter((donation) =>
    donation.allocations?.some(
      (allocation) =>
        (filteredNgoId === null || allocation.ngoId === filteredNgoId) &&
        terminalStatuses.has(allocation.status),
    ),
  );
  const historyDonations = Array.from(
    new Map(
      [...expiredDonations, ...terminalHistoryDonations].map((donation) => [
        donation.id,
        donation,
      ]),
    ).values(),
  ).sort(compareLatestActivity);
  const historyCounts = historyDonations.reduce(
    (counts, donation) => {
      const expiry = Date.parse(
        donation.estimatedExpiryAt || donation.expiresAt,
      );
      const isExpired = Number.isFinite(expiry) && expiry <= now;
      const isDelivered =
        donation.status === "Delivered" ||
        donation.allocations?.some(
          (allocation) =>
            allocation.status === "Delivered" &&
            (filteredNgoId === null || allocation.ngoId === filteredNgoId),
        );
      counts[isExpired ? "expired" : isDelivered ? "delivered" : "other"] += 1;
      return counts;
    },
    { all: historyDonations.length, delivered: 0, expired: 0, other: 0 },
  );
  const visibleHistoryDonations = historyDonations.filter((donation) => {
    if (historyFilter === "all") return true;
    const expiry = Date.parse(
      donation.estimatedExpiryAt || donation.expiresAt,
    );
    const isExpired = Number.isFinite(expiry) && expiry <= now;
    const isDelivered =
      donation.status === "Delivered" ||
      donation.allocations?.some(
        (allocation) =>
          allocation.status === "Delivered" &&
          (filteredNgoId === null || allocation.ngoId === filteredNgoId),
      );
    const category = isExpired ? "expired" : isDelivered ? "delivered" : "other";
    return category === historyFilter;
  });

  const saveBuffer = async (event) => {
    event.preventDefault();
    try {
      const value = bufferValue.trim() === "" ? null : Number(bufferValue);
      if (value !== null && (!Number.isInteger(value) || value < 0)) {
        throw new Error("Enter a non-negative whole number of minutes.");
      }
      await setSafetyBuffer(value);
      toast.success(
        value === null
          ? "Safety buffer cleared; automatic allocation is paused."
          : "Project safety buffer saved and pending donations re-evaluated.",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const saveProposalTimeout = (event) => {
    event.preventDefault();
    try {
      const value =
        proposalTimeoutValue.trim() === ""
          ? null
          : Number(proposalTimeoutValue);
      setProposalTimeout(value);
      toast.success(
        value === null
          ? "Automatic proposal expiry cleared."
          : "Pending proposal reservations now have an expiry.",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleAvailability = async () => {
    try {
      await setNgoAvailability(activeNgo.id, !activeNgo.isAvailable);
      toast.success(
        activeNgo.isAvailable
          ? "NGO marked temporarily unavailable."
          : "NGO is available again.",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleRecheck = async () => {
    try {
      await processPendingMatches();
      toast.success("Pending donations re-evaluated.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleResetDemo = () => {
    if (
      !window.confirm(
        "Reset the local demo? This removes saved donations and restores the default NGO capacities and availability.",
      )
    ) {
      return;
    }
    try {
      resetDemo();
      setSelectedNgoFilter(ALL_NGOS);
      setHistoryFilter("all");
      toast.success("Demo reset. Seed NGO capacity and availability restored.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleRemoveRule = async (ruleId) => {
    try {
      await removeFoodRule(ruleId);
      toast.success("Rule removed and pending donations re-evaluated.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <main className="secondary min-h-screen w-full py-32">
      <div className="responsive">
        <header className="text-color text-center">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
            Local simulation · RVCE / Mysuru Road, Bengaluru
          </p>
          <h1 className="mb-3 text-4xl font-semibold sm:text-5xl">
            {showHistory ? "Donation & Rescued History" : "NGO Rescue Dashboard"}
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-[#A8B8B2]">
            {showHistory
              ? "Inspect completed, delivered, rejected, cancelled, and expired donation records."
              : "Review urgency-ranked proposals, split quantities across NGOs, assign drivers, and follow each delivery along its route."}
          </p>
        </header>

        {!showHistory && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={handleResetDemo}
              disabled={isMatching}
            >
              Reset Demo
            </button>
          </div>
        )}

        <nav
          aria-label="NGO dashboard views"
          className="mt-6 flex justify-center gap-3"
        >
          <Link
            aria-current={!showHistory ? "page" : undefined}
            className={`btn btn-sm rounded-full ${
              !showHistory ? "primary border-none font-bold" : "btn-outline"
            }`}
            to="/ngo"
          >
            Dashboard
          </Link>
          <Link
            aria-current={showHistory ? "page" : undefined}
            className={`btn btn-sm rounded-full ${
              showHistory ? "primary border-none font-bold" : "btn-outline"
            }`}
            to="/ngo#history"
          >
            History ({historyDonations.length})
          </Link>
        </nav>

        <div hidden={showHistory}>
        <section className="mt-8 rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-4 text-[#F5F3EE] shadow-sm">
          <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
            <label className="form-control">
              <span className="label-text font-semibold">
                Simulating as NGO
              </span>
              <select
                className="select select-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                value={selectedNgoFilter}
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectedNgoFilter(value);
                  if (value !== ALL_NGOS) setActiveNgo(value);
                }}
              >
                <option value={ALL_NGOS}>
                  All NGOs ({pendingAllocations.length} pending)
                </option>
                {ngos.map((ngo) => (
                  <option key={ngo.id} value={ngo.id}>
                    {ngo.name} ({pendingCountByNgo.get(ngo.id) || 0} pending)
                  </option>
                ))}
              </select>
            </label>
            {activeNgo && (
              <button
                type="button"
                className={`btn ${
                  activeNgo.isAvailable ? "btn-outline" : "primary text-white"
                }`}
                onClick={handleAvailability}
              >
                {activeNgo.isAvailable
                  ? "Mark Temporarily Unavailable"
                  : "Set Available"}
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="stat rounded-lg bg-[#142822]">
                <div className="stat-title">Available capacity</div>
                <div className="stat-value text-2xl">
                  {activeNgo
                    ? activeNgo.availableCapacity
                    : ngos.reduce(
                        (total, ngo) => total + ngo.availableCapacity,
                        0,
                      )}
                </div>
                <div className="stat-desc">portions in this simulation</div>
              </div>
              <div className="stat rounded-lg bg-[#142822]">
                <div className="stat-title">Pending proposals</div>
                <div className="stat-value text-2xl">
                  {pendingAllocations.length}
                </div>
              </div>
              <div className="stat rounded-lg bg-[#142822]">
                <div className="stat-title">Available delivery people</div>
                <div className="stat-value text-2xl">
                  {
                    deliveryPeople.filter(
                      (person) =>
                        (filteredNgoId === null ||
                          person.ngoId === filteredNgoId) &&
                        person.isAvailable &&
                        person.available !== false,
                    ).length
                  }
                </div>
              </div>
          </div>
        </section>

        <section id="pending-proposals" className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">
                Pending Proposals ({pendingAllocations.length})
            </h2>
            <button
              type="button"
              className="btn btn-outline"
              disabled={isMatching}
              onClick={handleRecheck}
            >
              {isMatching ? "Evaluating..." : "Re-evaluate pending"}
            </button>
          </div>
          {pendingAllocations.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {pendingAllocations.map(({ donation, allocation }) => (
                <DeliveryCardBoundary
                  key={`${donation.id}-${allocation.id}`}
                  resetKey={`${donation.updatedAt}-${allocation.status}`}
                >
                  <AllocationCard
                    donation={donation}
                    allocation={allocation}
                    activeNgoId={allocation.ngoId}
                    deliveryPeople={deliveryPeople}
                    ngos={ngos}
                    isMatching={isMatching}
                    assignDeliveryPerson={assignDeliveryPerson}
                    acceptPartialAllocation={acceptPartialAllocation}
                    rejectAllocation={rejectAllocation}
                    advanceDelivery={advanceDelivery}
                  />
                </DeliveryCardBoundary>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 bg-[#183029]/70 p-6 text-center text-[#A8B8B2]">
              No pending proposals for the selected filter.
            </p>
          )}
        </section>

        <section className="mt-8">
          <h2 className="mb-4 text-2xl font-bold">Collection and delivery</h2>
          {inProgressAllocations.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {inProgressAllocations.map(({ donation, allocation }) => (
                <DeliveryCardBoundary
                  key={`${donation.id}-${allocation.id}`}
                  resetKey={`${donation.updatedAt}-${allocation.status}`}
                >
                  <AllocationCard
                    donation={donation}
                    allocation={allocation}
                    activeNgoId={allocation.ngoId}
                    deliveryPeople={deliveryPeople}
                    ngos={ngos}
                    isMatching={isMatching}
                    assignDeliveryPerson={assignDeliveryPerson}
                    acceptPartialAllocation={acceptPartialAllocation}
                    rejectAllocation={rejectAllocation}
                    advanceDelivery={advanceDelivery}
                  />
                </DeliveryCardBoundary>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 bg-[#183029]/70 p-6 text-center text-[#A8B8B2]">
              No deliveries are in progress.
            </p>
          )}
        </section>
        </div>

        {showHistory && (
        <section id="history" className="mt-8 scroll-mt-28">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold text-[#F5F3EE]">
              History records ({visibleHistoryDonations.length} shown)
            </h2>
            <label className="flex items-center gap-2 text-sm font-semibold">
              Filter history
              <select
                aria-label="Filter donation history"
                className="select select-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                value={historyFilter}
                onChange={(event) => setHistoryFilter(event.target.value)}
              >
                <option value="all">All ({historyCounts.all})</option>
                <option value="delivered">
                  Delivered ({historyCounts.delivered})
                </option>
                <option value="expired">Expired ({historyCounts.expired})</option>
                <option value="other">
                  Other completed ({historyCounts.other})
                </option>
              </select>
            </label>
          </div>
          {visibleHistoryDonations.length ? (
              <div className="grid gap-3 md:grid-cols-2">
              {visibleHistoryDonations.map((donation) => {
                const expiry = Date.parse(
                  donation.estimatedExpiryAt || donation.expiresAt,
                );
                const isExpired = Number.isFinite(expiry) && expiry <= now;
                const portionSummary = getDonationPortionSummary(donation);
                const relevantAllocations = (donation.allocations || []).filter(
                  (allocation) =>
                    filteredNgoId === null ||
                    allocation.ngoId === filteredNgoId,
                );
                return (
                <article
                  key={donation.id}
                  className={`rounded-2xl border ${
                    isExpired
                      ? "border-red-300/15"
                      : "border-white/10"
                  } bg-[#183029]/80 p-4`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[#F5F3EE]">
                      {donation.foodName}
                    </strong>
                    <span
                      className={`badge ${
                        isExpired ? "badge-error" : "badge-outline"
                      }`}
                    >
                      {isExpired ? "EXPIRED" : donation.status}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="badge badge-outline">
                      {storageStateLabels[donation.storageState] ||
                        "Storage not recorded"}
                    </span>
                    <DonationExpiry
                      expiresAt={
                        donation.estimatedExpiryAt || donation.expiresAt
                      }
                    />
                  </div>
                  <p className="mt-2 text-sm text-[#A8B8B2]">
                    {donation.quantity} {donation.quantityUnit || "servings"} ·{" "}
                    {donation.location} · {donation.status}
                  </p>
                  <p className="mt-1 text-sm text-[#A8B8B2]">
                    Portions: {portionSummary.totalPortions} total ·{" "}
                    {portionSummary.deliveredPortions} delivered ·{" "}
                    {portionSummary.remainingPortions} remaining ·{" "}
                    {portionSummary.unallocatedPortions} unallocated
                  </p>
                  {relevantAllocations.length > 0 && (
                    <ul className="mt-2 grid gap-1 text-sm text-[#A8B8B2]">
                      {relevantAllocations.map((allocation) => (
                        <li key={allocation.id}>
                          {allocation.ngoName} · {allocation.status} ·{" "}
                          {allocation.quantity} portions
                          {allocation.deliveryPersonName
                            ? ` · ${allocation.deliveryPersonName}`
                            : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                  {isExpired && donation.unallocatedQuantity > 0 && (
                    <ManualOverrideAction
                      key={`${donation.id}-${selectedNgoFilter}`}
                      donation={donation}
                      activeNgo={
                        activeNgo ||
                        ngos.find(
                          (ngo) =>
                            ngo.isAvailable && ngo.availableCapacity > 0,
                        )
                      }
                      isMatching={isMatching}
                      manualOverrideAllocation={manualOverrideAllocation}
                    />
                  )}
                  <Link
                    className="mt-2 inline-block text-sm font-semibold text-[#E5B869]"
                    to={`/details/${donation.id}`}
                  >
                    Review food details →
                  </Link>
                </article>
                );
              })}
              </div>
            ) : (
              <p className="rounded-xl border border-white/10 bg-[#183029]/70 p-6 text-center text-[#A8B8B2]">
                No {historyFilter === "all" ? "past, delivered, or expired" : historyFilter} donations to show.
              </p>
            )}
        </section>
        )}

        <div hidden={showHistory}>
        <section className="mt-8">
          <h2 className="mb-2 text-2xl font-bold">
            Unmatched donations and review reasons
          </h2>
          <p className="mb-4 text-sm text-[#A8B8B2]">
            When automatic matching cannot place an item or remaining portion,
            its reason remains visible here. Manual demo approval is available
            after in-person review.
          </p>
          {reviewDonations.length ? (
            <div className="grid gap-3">
              {reviewDonations.map((donation) => {
                const candidate = donation.matchDiagnostics?.find(
                  (item) =>
                    (filteredNgoId === null ||
                      item.ngoId === filteredNgoId) &&
                    item.allocatedQuantity < 1,
                ) ||
                  donation.matchDiagnostics?.find(
                    (item) =>
                      filteredNgoId === null ||
                      item.ngoId === filteredNgoId,
                  );
                const candidateNgo = ngos.find(
                  (ngo) => ngo.id === candidate?.ngoId,
                );
                return (
                  <article
                    key={donation.id}
                    className="rounded-xl border border-[#D4A359]/15 bg-[#183029]/80 p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>{donation.foodName}</strong>
                      <span className="badge badge-outline">
                        {donation.status}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="badge badge-outline">
                        {storageStateLabels[donation.storageState] ||
                          "Storage not recorded"}
                      </span>
                      <DonationExpiry
                        expiresAt={
                          donation.estimatedExpiryAt || donation.expiresAt
                        }
                      />
                    </div>
                    <p className="mt-2 text-sm">
                      {donation.unallocatedQuantity} unallocated portions ·{" "}
                      {candidate?.reason}
                    </p>
                    <ManualOverrideAction
                      key={`${donation.id}-${selectedNgoFilter}`}
                      donation={donation}
                      activeNgo={
                        candidateNgo ||
                        activeNgo ||
                        ngos.find(
                          (ngo) =>
                            ngo.isAvailable && ngo.availableCapacity > 0,
                        )
                      }
                      isMatching={isMatching}
                      manualOverrideAllocation={manualOverrideAllocation}
                    />
                    <Link
                      className="link link-success mt-2 inline-block text-sm"
                      to={`/details/${donation.id}`}
                    >
                      View full evaluation
                    </Link>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 bg-[#183029]/70 p-6 text-center text-[#A8B8B2]">
              No unmatched donations currently need review.
            </p>
          )}
        </section>

        <details className="mt-10 rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-5 text-[#F5F3EE] shadow-sm">
          <summary className="cursor-pointer text-2xl font-bold">
            Food-rule lookup catalog · {foodRules.length} rules saved
          </summary>
          <div className="mt-4">
          <p className="mt-2 text-sm text-[#A8B8B2]">
            Built-in category estimates cover rice, biriyani, cooked meals,
            curries, snacks, kachori, bakery, dairy, sweets, and packaged food
            across room, refrigerated, and frozen storage. The C engine returns
            heuristic decision-support windows; these are not certified
            shelf-life limits. Verified NGO rules may replace the estimate for
            a matching category and condition.
          </p>
          <p className="mt-2 text-sm text-[#A8B8B2]">
            Rules saved: <strong>{foodRules.length}</strong>. Default estimate
            rules cannot be removed; a verified rule for the same key replaces
            that estimate. Source references are stored but not independently
            verified by the app.
          </p>
          {foodRules.length > 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {foodRules.map((rule) => (
                <article
                  key={rule.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#142822] p-3"
                >
                  <div className="min-w-0 text-sm">
                    <strong>
                      {rule.foodType} · {rule.storageCondition}
                    </strong>
                    {rule.isDefault && (
                      <p className="mt-1 text-xs text-[#E5B869]">
                        Built-in illustrative estimate
                      </p>
                    )}
                    <p className="break-all">{rule.sourceReference}</p>
                    <p>
                      Version {rule.version} · reviewed by {rule.reviewedBy}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline btn-error"
                    disabled={isMatching || rule.isDefault}
                    onClick={() => handleRemoveRule(rule.id)}
                  >
                    {rule.isDefault ? "Built-in" : "Remove"}
                  </button>
                </article>
              ))}
            </div>
          )}
          <FoodRuleForm addFoodRule={addFoodRule} isMatching={isMatching} />
          </div>
        </details>

        <details className="mt-8 rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-5 text-[#F5F3EE] shadow-sm">
          <summary className="cursor-pointer text-xl font-bold">
            Configurable project buffer
          </summary>
          <div className="mt-4">
          <p className="mt-2 text-sm text-[#A8B8B2]">
            This value is a project setting, not an official FSSAI value. Leave
            it blank to keep automatic allocation paused for food-safety review.
          </p>
          <form
            onSubmit={saveBuffer}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <label className="form-control flex-1">
              <span className="label-text font-semibold">
                Safety buffer (minutes)
              </span>
              <input
                className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                type="number"
                min="0"
                step="1"
                value={bufferValue}
                onChange={(event) => setBufferValue(event.target.value)}
                placeholder="Not configured"
              />
            </label>
            <button
              type="submit"
              disabled={isMatching}
              className="btn primary self-end text-white"
            >
              Save Buffer
            </button>
          </form>
          </div>
        </details>

        <section className="mt-6 rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-5 text-[#F5F3EE] shadow-sm">
          <h2 className="text-xl font-bold">Proposal reservation expiry</h2>
          <p className="mt-2 text-sm text-[#A8B8B2]">
            This local policy has no preset duration. If configured, pending
            matches expire after the entered number of minutes while the app is
            open, release reserved capacity, and rematch without proposing to
            the same NGO again. Leave it blank for manual accept/reject.
          </p>
          <form
            onSubmit={saveProposalTimeout}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <label className="form-control flex-1">
              <span className="label-text font-semibold">
                Proposal timeout (minutes)
              </span>
              <input
                className="input input-bordered border-white/10 bg-[#10231D] text-[#F5F3EE]"
                type="number"
                min="1"
                step="1"
                value={proposalTimeoutValue}
                onChange={(event) =>
                  setProposalTimeoutValue(event.target.value)
                }
                placeholder="Not configured"
              />
            </label>
            <button type="submit" className="btn primary self-end text-white">
              Save Timeout
            </button>
          </form>
        </section>

        <p className="mt-8 rounded-lg border border-amber-200/15 bg-amber-400/10 p-4 text-sm text-amber-100">
          Route ETAs use estimated RVCE / Mysuru Road graph weights, not live
          traffic or navigation. Expiry deadlines are decision support only,
          not a food-safety guarantee; inspect food at collection and receipt.
        </p>
        </div>
      </div>
    </main>
  );
};

export default NGODashboard;
