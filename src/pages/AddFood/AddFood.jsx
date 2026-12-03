import React, { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "react-toastify";
import { AuthContext } from "../../Context/AuthContext";
import { useFoodRescue } from "../../Context/useFoodRescue";
import { estimateFoodWindow } from "../../algorithms/foodRescueEngine.js";
import { PICKUP_LOCATIONS } from "../../data/foodRescueSimulation";
import DeliveryMap from "../../component/DeliveryMap/DeliveryMap";
import DonationExpiry from "../../component/DeliveryMap/DonationExpiry";
import {
  donationBelongsToDonor,
  getAcceptedAllocations,
} from "../../utils/donorOwnership";
import {
  compareLatestActivity,
  isHistoricalDonation,
} from "../../utils/donationActivity";

const FOOD_CATEGORY_OPTIONS = [
  { value: "rice_grains", label: "Cooked Rice / Biryani" },
  { value: "curries_dal", label: "Curries / Gravies / Dal" },
  { value: "dairy_sweets", label: "Paneer / Sweets / Dairy" },
  { value: "rotis_bread", label: "Roti / Bread" },
  { value: "dry_snacks", label: "Dry Snacks / Bakery" },
];

const toLocalDateTimeInput = (date) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
};

const AddFood = () => {
  const { user } = useContext(AuthContext);
  const { submitDonation, isMatching, donations, deliveryPeople, ngos } =
    useFoodRescue();
  const [selectedFoodCategory, setSelectedFoodCategory] = useState("");
  const [customFoodCategory, setCustomFoodCategory] = useState("");
  const [storageState, setStorageState] = useState("room");
  const [ambientTempC, setAmbientTempC] = useState("28");
  const [temperatureSource, setTemperatureSource] = useState(
    "Using the 28°C default while requesting local temperature.",
  );
  const ambientWasEdited = useRef(false);
  const [clockNow, setClockNow] = useState(Date.now());
  const [expiryEstimate, setExpiryEstimate] = useState(null);
  const [expiryEstimateError, setExpiryEstimateError] = useState("");
  const [submissionError, setSubmissionError] = useState("");
  const [submissionSuccess, setSubmissionSuccess] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [preparedAt, setPreparedAt] = useState(() =>
    toLocalDateTimeInput(new Date()),
  );
  const foodType =
    customFoodCategory.trim() ||
    FOOD_CATEGORY_OPTIONS.find(
      (option) => option.value === selectedFoodCategory,
    )?.label ||
    "";
  const isRoomStorage = storageState === "room";

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setExpiryEstimate(null);
    setExpiryEstimateError("");
    if (!foodType || !Number.isFinite(Date.parse(preparedAt))) {
      return () => {
        active = false;
      };
    }

    estimateFoodWindow({
      foodCategory: customFoodCategory.trim() || selectedFoodCategory,
      storageState,
      preparedAt,
      ambientTempC: Number(ambientTempC),
      now: clockNow,
    })
      .then((estimate) => {
        if (active) setExpiryEstimate(estimate);
      })
      .catch((error) => {
        if (!active) return;
        setExpiryEstimateError(error.message);
        console.error("Could not calculate the C-engine food-window estimate.", error);
      });

    return () => {
      active = false;
    };
  }, [
    ambientTempC,
    clockNow,
    customFoodCategory,
    foodType,
    preparedAt,
    selectedFoodCategory,
    storageState,
  ]);

  useEffect(() => {
    if (!navigator.geolocation) {
      return undefined;
    }

    const controller = new AbortController();
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const query = new URLSearchParams({
            latitude: String(coords.latitude),
            longitude: String(coords.longitude),
            current: "temperature_2m",
          });
          const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?${query}`,
            { signal: controller.signal },
          );
          if (!response.ok) {
            throw new Error(`Open-Meteo returned HTTP ${response.status}.`);
          }
          const data = await response.json();
          const temperature = Number(data?.current?.temperature_2m);
          if (!Number.isFinite(temperature)) {
            throw new Error("Open-Meteo did not return a valid temperature.");
          }
          if (!ambientWasEdited.current) {
            setAmbientTempC(String(temperature));
            setTemperatureSource("Current local temperature from Open-Meteo.");
          }
        } catch (error) {
          if (error.name === "AbortError") return;
          console.warn("Could not fetch local ambient temperature.", error);
          if (!ambientWasEdited.current) {
            setAmbientTempC("28");
            setTemperatureSource(
              "Weather unavailable; using the 28°C default. You can edit it.",
            );
          }
        }
      },
      () => {
        if (!ambientWasEdited.current) {
          setAmbientTempC("28");
          setTemperatureSource(
            "Location unavailable; using the 28°C default. You can edit it.",
          );
        }
      },
      { enableHighAccuracy: false, maximumAge: 600000, timeout: 8000 },
    );

    return () => controller.abort();
  }, []);

  const myDonations = donations.filter((donation) =>
    donationBelongsToDonor(donation, user),
  );
  const historyDonations = myDonations
    .filter((donation) => isHistoricalDonation(donation, clockNow))
    .slice()
    .sort(compareLatestActivity);
  const activeDonations = myDonations
    .filter((donation) => !isHistoricalDonation(donation, clockNow))
    .slice()
    .sort(compareLatestActivity);
  const visibleDonations = showHistory ? historyDonations : activeDonations;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const submittedFoodType = foodType;
    const foodCategory = customFoodCategory.trim()
      ? "other"
      : selectedFoodCategory;
    setSubmissionError("");
    setSubmissionSuccess("");

    try {
      if (!user?.email) {
        throw new Error("Your donor session could not be verified. Sign in again.");
      }
      if (!values.foodName?.trim()) {
        throw new Error("Enter a food name for this donation.");
      }
      if (!submittedFoodType || !foodCategory) {
        throw new Error(
          "Choose a food category or enter a custom food name/category.",
        );
      }
      const quantity = Number(values.quantity);
      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        throw new Error("Enter a whole-number quantity of at least one serving.");
      }
      if (!Number.isSafeInteger(Number(values.locationNode))) {
        throw new Error("Select a pickup location.");
      }
      const preparedTimestamp = Date.parse(values.preparedAt);
      if (!Number.isFinite(preparedTimestamp) || preparedTimestamp > Date.now()) {
        throw new Error("Enter a valid preparation time that is not in the future.");
      }
      if (
        storageState === "room" &&
        (!ambientTempC.trim() || !Number.isFinite(Number(ambientTempC)))
      ) {
        throw new Error("Enter a valid ambient temperature.");
      }
      if (
        values.quantityKg.trim() !== "" &&
        (!Number.isFinite(Number(values.quantityKg)) ||
          Number(values.quantityKg) < 0)
      ) {
        throw new Error("Enter a valid non-negative weight in kilograms.");
      }
      if (values.foodImage.trim()) {
        try {
          new URL(values.foodImage.trim());
        } catch {
          throw new Error("Enter a valid image URL or leave the field blank.");
        }
      }
      const storageCondition =
        storageState === "room" ? "ambient" : "refrigerated";
      const temperatureC =
        storageState === "room"
          ? Number(ambientTempC)
          : storageState === "fridge"
            ? 4
            : -18;
      await submitDonation(
        {
          foodName: values.foodName.trim(),
          foodType: submittedFoodType,
          foodCategory,
          storageState,
          ambientTempC: Number(ambientTempC),
          foodImage: values.foodImage.trim(),
          quantity: Number(values.quantity),
          quantityKg:
            values.quantityKg.trim() === ""
              ? values.quantityUnit === "kg"
                ? Number(values.quantity)
                : null
              : Number(values.quantityKg),
          quantityUnit: values.quantityUnit,
          locationNode: Number(values.locationNode),
          preparedAt: values.preparedAt,
          storageCondition,
          temperatureC,
          notes: values.notes.trim(),
        },
        user,
      );
      form.reset();
      setSelectedFoodCategory("");
      setCustomFoodCategory("");
      setStorageState("room");
      setPreparedAt(toLocalDateTimeInput(new Date()));
      setSubmissionSuccess("Donation posted. Waiting for NGO Approval.");
      toast.success("Donation posted. Waiting for NGO Approval.");
    } catch (error) {
      const message = error.message || "Could not post this donation.";
      setSubmissionError(message);
      toast.error(message);
    }
  };

  return (
    <main className="w-full secondary min-h-screen py-32">
      <div className="responsive">
        <div className="text-center text-color">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
          Donor portal
        </p>
        <h1 className="mb-3 text-4xl font-semibold sm:text-5xl">
          Share Your Surplus Food
        </h1>
          <p>
            Add the preparation and storage details needed to evaluate a
          listing, then track the assigned driver through the simulated route.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-4 text-sm text-[#A8B8B2] shadow-sm">
          <strong>C-engine heuristic:</strong> FoodRescue estimates a
          decision-support window from the entered food category, storage, preparation
          time, and room temperature. It is not FSSAI/WHO-certified shelf life
          or a safety guarantee; the NGO must inspect the food before dispatch.
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          onChange={() => {
            setSubmissionError("");
            setSubmissionSuccess("");
          }}
          className="mt-8"
        >
          <fieldset className="fieldset mx-auto w-full space-y-1 rounded-2xl border border-[#D4A359]/15 bg-[#183029]/80 p-5 text-[#F5F3EE] shadow-xl md:w-2/3">
            <label className="font-bold text-[#DCE3DF]" htmlFor="foodName">
              Listing title
            </label>
            <input
              id="foodName"
              type="text"
              className="input w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359] focus:outline-none"
              placeholder="Food name"
              required
              name="foodName"
            />

            <label
              className="font-bold text-[#DCE3DF]"
              htmlFor="foodCategory"
            >
              Food Type / Category
            </label>
            <select
              id="foodCategory"
              className="select w-full border border-white/10 bg-[#10231D] text-[#F5F3EE]"
              value={selectedFoodCategory}
              onChange={(event) =>
                setSelectedFoodCategory(event.target.value)
              }
            >
              <option value="">Select a common food category</option>
              {FOOD_CATEGORY_OPTIONS.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
              <option value="other">Other (Type your own)</option>
            </select>
            <label
              className="font-bold text-[#DCE3DF]"
              htmlFor="customFoodCategory"
            >
              Custom food name / category (optional)
            </label>
            <input
              id="customFoodCategory"
              type="text"
              className="input w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359] focus:outline-none"
              placeholder="e.g. pongal, chicken stew, seasonal fruit"
              value={customFoodCategory}
              onChange={(event) => setCustomFoodCategory(event.target.value)}
              required={selectedFoodCategory === "other"}
            />
            <p className="text-xs text-[#A8B8B2]">
              Enter any food name or category. Unrecognized entries use the
              general cooked/perishable estimate for your selected storage.
            </p>

            <label className="font-bold text-[#DCE3DF]" htmlFor="foodImage">
              Food Image
            </label>
            <input
              id="foodImage"
              type="url"
              className="input w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359] focus:outline-none"
              placeholder="Food image URL (optional)"
              name="foodImage"
            />

            <label className="font-bold text-[#DCE3DF]" htmlFor="quantity">
              Quantity (whole servings / units)
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                id="quantity"
                type="number"
                min="1"
                max="2147483647"
                step="1"
                className="input w-full border-white/10 bg-[#10231D] text-[#F5F3EE]"
                placeholder="Quantity"
                required
                name="quantity"
              />
              <select
                className="select w-full border-white/10 bg-[#10231D] text-[#F5F3EE]"
                name="quantityUnit"
                aria-label="Quantity unit"
                defaultValue="servings"
              >
                <option value="servings">Servings / units</option>
                <option value="kg">Kilograms (whole kg units)</option>
              </select>
            </div>
            <label className="font-bold text-[#DCE3DF]" htmlFor="quantityKg">
              Approximate weight in kg (optional, for driver capacity)
            </label>
            <input
              id="quantityKg"
              type="number"
              min="0"
              step="0.1"
              className="input w-full border-white/10 bg-[#10231D] text-[#F5F3EE]"
              placeholder="e.g. 12"
              name="quantityKg"
            />

            <label className="font-bold text-[#DCE3DF]" htmlFor="locationNode">
              Pickup Location (simulation)
            </label>
            <select
              id="locationNode"
              className="select w-full border border-white/10 bg-[#10231D] text-[#F5F3EE]"
              name="locationNode"
              required
              defaultValue=""
            >
              <option value="" disabled>
                Select an RVCE / Mysuru Road pickup hub
              </option>
              {PICKUP_LOCATIONS.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>

            <label className="font-bold text-[#DCE3DF]" htmlFor="preparedAt">
              Prepared / Cooked Time
            </label>
            <input
              id="preparedAt"
              type="datetime-local"
              className="input w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359] focus:outline-none"
              required
              name="preparedAt"
              value={preparedAt}
              onChange={(event) => setPreparedAt(event.target.value)}
            />
            <p className="text-sm text-[#A8B8B2]">
              Estimate recalculates as category, storage, preparation time, or
              room temperature changes.
            </p>

            <fieldset className="grid gap-2">
              <legend className="font-bold text-[#DCE3DF]">
                Storage Condition
              </legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  ["room", "Room Temperature"],
                  ["fridge", "Refrigerated ~4°C"],
                  ["freezer", "Frozen -18°C"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={storageState === value}
                    onClick={() => setStorageState(value)}
                    className={`btn border ${
                      storageState === value
                        ? "border-[#D4A359] bg-[#D4A359]/15 text-[#F1D59B]"
                        : "border-white/10 bg-[#10231D] text-[#A8B8B2]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            {isRoomStorage && (
              <div className="grid gap-2">
                <label
                  className="font-bold text-[#DCE3DF]"
                  htmlFor="ambientTempC"
                >
                  Ambient Temperature (°C)
                </label>
                <input
                  id="ambientTempC"
                  type="number"
                  min="-50"
                  max="70"
                  step="any"
                  className="input w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359] focus:outline-none"
                  required
                  value={ambientTempC}
                  onChange={(event) => {
                    ambientWasEdited.current = true;
                    setAmbientTempC(event.target.value);
                    setTemperatureSource("Using your manually entered temperature.");
                  }}
                />
                <p className="text-xs text-[#A8B8B2]">{temperatureSource}</p>
              </div>
            )}

            {expiryEstimate && (
              <div
                className={`rounded-xl border p-4 ${
                  expiryEstimate.urgency === "critical"
                    ? "border-red-300/25 bg-red-400/10"
                    : expiryEstimate.urgency === "moderate"
                      ? "border-amber-200/25 bg-amber-400/10"
                      : "border-[#4ADE80]/20 bg-[#4ADE80]/[0.06]"
                }`}
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[#F5F3EE]">
                    Estimated safe window: ~
                    {expiryEstimate.totalSafeHours.toFixed(1)} hrs
                  </strong>
                  <span className="badge badge-outline">
                    {expiryEstimate.urgency}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#DCE3DF]">
                  {expiryEstimate.remainingHours <= 0
                    ? "Estimated window has passed"
                    : `About ${expiryEstimate.remainingHours.toFixed(1)} hrs remaining`}{" "}
                  · expires at{" "}
                  {new Date(
                    expiryEstimate.estimatedExpiryAt,
                  ).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
                <p className="mt-2 text-xs text-[#A8B8B2]">
                  Heuristic C-engine estimate only, not a certified safety
                  determination. The NGO must inspect the food and storage
                  conditions.
                </p>
              </div>
            )}
            {expiryEstimateError && (
              <p role="alert" className="text-sm text-red-200">
                C-engine estimate unavailable: {expiryEstimateError}
              </p>
            )}
            {submissionError && (
              <p role="alert" className="rounded-lg border border-red-300/25 bg-red-400/10 p-3 text-sm text-red-200">
                {submissionError}
              </p>
            )}
            {submissionSuccess && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-lg border border-emerald-300/25 bg-emerald-400/10 p-3 text-sm text-emerald-100"
              >
                {submissionSuccess}
              </p>
            )}

            <label className="font-bold text-[#DCE3DF]" htmlFor="notes">
              Additional Notes
            </label>
            <textarea
              id="notes"
              className="textarea w-full border border-white/10 bg-[#10231D] text-[#F5F3EE] focus:border-[#D4A359]"
              placeholder="Optional notes for the receiving NGO"
              name="notes"
            />

            <button
              type="submit"
              disabled={isMatching}
              className="primary btn mt-5 border-none font-bold text-[#10231D] hover:bg-[#F1D59B]"
            >
              {isMatching ? "Running match..." : "Post Donation"}
            </button>
          </fieldset>
        </form>

        <section className="mt-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#E5B869]">
                Your live handoffs
              </p>
              <h2 className="mt-2 text-3xl text-[#F5F3EE]">
                {showHistory
                  ? "Donation & Rescued History"
                  : "Active donations & driver tracking"}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                aria-pressed={showHistory}
                onClick={() => setShowHistory((current) => !current)}
              >
                {showHistory
                  ? `Show Active Donations (${activeDonations.length})`
                  : `See Donation & Rescued History (${historyDonations.length})`}
              </button>
              <Link
                className="text-sm font-bold text-[#E5B869]"
                to="/managefood"
              >
                Full donation status →
              </Link>
            </div>
          </div>
          {visibleDonations.length ? (
            <div className="grid gap-5">
              {visibleDonations.map((donation) => {
                const acceptedAllocations = getAcceptedAllocations(donation);
                const hasAcceptedAllocation = acceptedAllocations.length > 0;
                return (
                  <article
                    key={donation.id}
                    className="rounded-2xl border border-[#D4A359]/15 bg-[#183029]/70 p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-2xl text-[#F5F3EE]">
                          {donation.foodName}
                        </h3>
                        <p className="mt-1 text-sm text-[#A8B8B2]">
                          {donation.quantity}{" "}
                          {donation.quantityUnit || "servings"} ·{" "}
                          {donation.location} ·{" "}
                          {hasAcceptedAllocation
                            ? donation.status
                            : "Waiting for NGO Approval"}
                        </p>
                      </div>
                      <DonationExpiry expiresAt={donation.expiresAt} />
                    </div>
                    <p className="mt-3 text-xs text-[#82928C]">
                      Posted {new Date(donation.createdAt).toLocaleString()}
                      {hasAcceptedAllocation &&
                        donation.unallocatedQuantity > 0 &&
                        ` · ${donation.unallocatedQuantity} units remain unallocated`}
                    </p>

                    {!hasAcceptedAllocation && (
                      <p className="mt-3 rounded-xl border border-[#D4A359]/15 bg-[#10231D] p-3 text-sm text-[#E5B869]">
                        Waiting for an NGO to accept this donation.
                      </p>
                    )}
                    {acceptedAllocations.map((allocation) => {
                      const driver = deliveryPeople.find(
                        (person) =>
                          person.id ===
                          (allocation.assignedDriverId ??
                            allocation.deliveryPersonId),
                      );
                      const ngo = ngos.find(
                        (organization) => organization.id === allocation.ngoId,
                      );
                      return (
                        <div
                          key={allocation.id}
                          className="mt-4 border-t border-white/10 pt-4"
                        >
                          <div className="mb-3 flex flex-wrap justify-between gap-2 text-sm">
                            <span className="font-semibold text-[#F5F3EE]">
                              {allocation.ngoName} · {allocation.quantity}{" "}
                              {donation.quantityUnit || "servings"}
                            </span>
                            <span className="text-[#4ADE80]">
                              {allocation.status === "Delivery Assigned"
                                ? "Approved & Driver Assigned"
                                : allocation.status}
                              {allocation.etaMinutes !== undefined &&
                                ` · Driver ETA ${allocation.etaMinutes} mins`}
                            </span>
                          </div>
                          {driver && ngo && allocation.route && (
                            <DeliveryMap
                              donation={donation}
                              allocation={allocation}
                              ngo={ngo}
                              driver={driver}
                            />
                          )}
                        </div>
                      );
                    })}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D4A359]/25 p-8 text-center text-sm text-[#A8B8B2]">
              {showHistory
                ? "No past, delivered, or expired donations to show."
                : "Your active donations and delivery maps will appear here."}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default AddFood;
