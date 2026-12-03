import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  estimateFoodWindow,
  matchDonations,
  normalizeNgoForMatching,
} from "../algorithms/foodRescueEngine.js";
import { FoodRescueContext } from "./FoodRescueContext";
import { AuthContext } from "./AuthContext";
import { LOCATIONS, ROAD_NETWORK } from "../data/foodRescueSimulation";
import {
  planDeliveryRoute,
  planDeliveryRoutes,
} from "../utils/routePlanner";
import { compareLatestActivity } from "../utils/donationActivity";
import { getDonationPortionSummary } from "../utils/donationPortions";
import {
  createDefaultFoodRules,
  DEFAULT_FOOD_CATEGORY,
  mergeFoodRules,
  normalizeFoodCategory,
  normalizeStorageCondition,
} from "../data/foodSafetyPolicy";

const STORAGE_KEY = "foodrescue.food-rescue.v1";
const STATE_SYNC_EVENT = "foodrescue:shared-state";
const MAX_NGOS_PER_DONATION = 2;
// Read the former key once so existing browser simulations survive the rebrand.
const LEGACY_STORAGE_KEY = "sharebite.food-rescue.v1";
const providerInstanceId =
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const estimateDonationWindow = async (values) => {
  try {
    return await estimateFoodWindow({
      foodCategory:
        values.foodCategory === "other"
          ? values.foodType
          : values.foodCategory || values.foodType,
      storageState: values.storageState,
      preparedAt: values.preparedAt,
      ambientTempC: values.ambientTempC,
    });
  } catch (error) {
    console.error(
      "C-engine expiry estimation failed; using the conservative local fallback.",
      error,
    );
    const preparedAt = Date.parse(values.preparedAt);
    if (!Number.isFinite(preparedAt)) {
      throw new Error("Enter a valid preparation time to estimate the expiry.");
    }
    const fallbackHours = {
      room: 2,
      fridge: 24,
      freezer: 120,
    }[values.storageState];
    if (!fallbackHours) {
      throw new Error("Choose a valid storage condition to estimate the expiry.");
    }
    const estimatedExpiryAt = new Date(
      preparedAt + fallbackHours * 60 * 60 * 1000,
    ).toISOString();
    const remainingHours = (Date.parse(estimatedExpiryAt) - Date.now()) / 3600000;
    return {
      foodCategory: values.foodCategory,
      totalSafeHours: fallbackHours,
      remainingHours,
      estimatedExpiryAt,
      urgency:
        remainingHours <= 2
          ? "critical"
          : remainingHours <= 6
            ? "moderate"
            : "stable",
      isFallbackEstimate: true,
    };
  }
};

const createInitialState = () => ({
  version: 2,
  activeNgoId: 1,
  settings: {
    safetyBufferMinutes: 0,
    proposalTimeoutMinutes: null,
  },
  foodRules: createDefaultFoodRules(),
  donations: [],
  ngos: [
    {
      id: 1,
      name: "Kengeri Annapoorna Seva Trust",
      location: "Kengeri Satellite Town",
      locationNode: 5,
      capacity: 80,
      availableCapacity: 80,
      openingTime: "08:00",
      closingTime: "21:30",
      isAvailable: true,
    },
    {
      id: 2,
      name: "RR Nagar Arogya & Meal Shelter",
      location: "Rajarajeshwari Nagar",
      locationNode: 6,
      capacity: 100,
      availableCapacity: 100,
      openingTime: "08:00",
      closingTime: "21:30",
      isAvailable: true,
    },
    {
      id: 3,
      name: "Nayandahalli Community Food Bank",
      location: "Nayandahalli",
      locationNode: 7,
      capacity: 90,
      availableCapacity: 90,
      openingTime: "08:00",
      closingTime: "21:30",
      isAvailable: true,
    },
    {
      id: 4,
      name: "Uttarahalli Hope Kitchen",
      location: "Uttarahalli",
      locationNode: 8,
      capacity: 60,
      availableCapacity: 60,
      openingTime: "08:00",
      closingTime: "21:00",
      isAvailable: true,
    },
  ],
  deliveryPeople: [
    {
      id: 101,
      name: "Ananya Rao",
      ngoId: 1,
      vehicle: "Electric scooter",
      speedKmh: 22,
      demoProfileIndex: 0,
      demoProfileVersion: 2,
      locationNode: 2,
      currentCoords: { lat: 12.9248, lng: 77.5065 },
      capacityKg: 28,
      isAvailable: true,
      available: true,
    },
    {
      id: 102,
      name: "Rakesh Kumar",
      ngoId: 1,
      vehicle: "Motorbike",
      speedKmh: 30,
      demoProfileIndex: 1,
      demoProfileVersion: 2,
      locationNode: 3,
      currentCoords: { lat: 12.9279, lng: 77.515 },
      capacityKg: 80,
      isAvailable: true,
      available: true,
    },
    {
      id: 201,
      name: "Nisha Shetty",
      ngoId: 2,
      vehicle: "Electric scooter",
      speedKmh: 22,
      demoProfileIndex: 0,
      demoProfileVersion: 2,
      locationNode: 3,
      currentCoords: { lat: 12.9279, lng: 77.515 },
      capacityKg: 32,
      isAvailable: true,
      available: true,
    },
    {
      id: 202,
      name: "Farhan Ali",
      ngoId: 2,
      vehicle: "Motorbike",
      speedKmh: 30,
      demoProfileIndex: 1,
      demoProfileVersion: 2,
      locationNode: 2,
      currentCoords: { lat: 12.9248, lng: 77.5065 },
      capacityKg: 72,
      isAvailable: true,
      available: true,
    },
    {
      id: 301,
      name: "Kavya Reddy",
      ngoId: 3,
      vehicle: "Cargo bicycle",
      speedKmh: 15,
      demoProfileIndex: 0,
      demoProfileVersion: 2,
      locationNode: 7,
      currentCoords: { lat: 12.9415, lng: 77.5256 },
      capacityKg: 30,
      isAvailable: true,
      available: true,
    },
    {
      id: 401,
      name: "Suresh Bhat",
      ngoId: 4,
      vehicle: "Electric scooter",
      speedKmh: 22,
      demoProfileIndex: 0,
      demoProfileVersion: 2,
      locationNode: 8,
      currentCoords: { lat: 12.9068, lng: 77.5402 },
      capacityKg: 35,
      isAvailable: true,
      available: true,
    },
  ],
});

const normalizeMatchingNgos = (ngos) => {
  const defaults = createInitialState().ngos;
  const source = Array.isArray(ngos) && ngos.length ? ngos : defaults;

  return source.map((ngo) => {
    const defaultNgo =
      defaults.find((item) => String(item.id) === String(ngo?.id)) ||
      defaults[0];
    const normalized = normalizeNgoForMatching(ngo || {}, defaultNgo);
    const id = Number(ngo?.id);
    const locationNode = Number(ngo?.locationNode);
    return {
      ...normalized,
      id: Number.isSafeInteger(id) ? id : defaultNgo.id,
      locationNode: LOCATIONS.some((location) => location.id === locationNode)
        ? locationNode
        : defaultNgo.locationNode,
    };
  });
};

const DEFAULT_DELIVERY_RIDERS = [
  { name: "Kiran Kumar", registration: "KA-05-MJ-4821" },
  { name: "Ravi Shankar", registration: "KA-41-EA-1904" },
  { name: "Manjunath R", registration: "KA-01-HN-7352" },
];

const DEMO_DRIVER_PROFILES = [
  {
    vehicle: "Electric scooter",
    speedKmh: 22,
    coords: { lat: 12.9237, lng: 77.4987 },
  },
  {
    vehicle: "Motorbike",
    speedKmh: 30,
    coords: { lat: 12.9279, lng: 77.515 },
  },
  {
    vehicle: "Scooter",
    speedKmh: 24,
    coords: { lat: 12.9141, lng: 77.4845 },
  },
  {
    vehicle: "Electric motorbike",
    speedKmh: 29,
    coords: { lat: 12.9415, lng: 77.5256 },
  },
  {
    vehicle: "Bike",
    speedKmh: 26,
    coords: { lat: 12.925, lng: 77.5838 },
  },
  {
    vehicle: "Scooter (EV)",
    speedKmh: 23,
    coords: { lat: 12.9784, lng: 77.6408 },
  },
  {
    vehicle: "Motorcycle",
    speedKmh: 27,
    coords: { lat: 12.9895, lng: 77.585 },
  },
  {
    vehicle: "Electric moped",
    speedKmh: 22,
    coords: { lat: 12.9068, lng: 77.5402 },
  },
  {
    vehicle: "Electric bicycle",
    speedKmh: 18,
    coords: { lat: 12.9352, lng: 77.5074 },
  },
  {
    vehicle: "Auto rickshaw",
    speedKmh: 18,
    coords: { lat: 12.9193, lng: 77.5281 },
  },
  {
    vehicle: "Electric van",
    speedKmh: 18,
    coords: { lat: 12.9482, lng: 77.4951 },
  },
  {
    vehicle: "Cargo bicycle",
    speedKmh: 26,
    coords: { lat: 12.8996, lng: 77.5157 },
  },
];

const distanceBetween = (left, right) => {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(right.lat - left.lat);
  const longitudeDelta = radians(right.lng - left.lng);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(left.lat)) *
      Math.cos(radians(right.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const nearestLocationNode = (coords) =>
  LOCATIONS.reduce((nearest, location) =>
    distanceBetween(coords, location) < distanceBetween(coords, nearest)
      ? location
      : nearest,
  ).id;

const isDriverAvailable = (person) =>
  person.isAvailable !== false &&
  person.available !== false &&
  !["assigned", "busy", "unavailable"].includes(
    String(person.status || "").toLowerCase(),
  );

const ensureAvailableDeliveryPeople = (state) => {
  const deliveryPeople = [...(state.deliveryPeople || [])];
  let nextId =
    deliveryPeople.reduce(
      (maximum, person) => Math.max(maximum, Number(person.id) || 0),
      0,
    ) + 1;

  state.ngos.forEach((ngo) => {
    let availableCount = deliveryPeople.filter(
      (person) => person.ngoId === ngo.id && isDriverAvailable(person),
    ).length;
    let riderIndex = 0;
    const location = LOCATIONS.find(
      (item) => item.id === ngo.locationNode,
    );
    while (availableCount < 3) {
      const rider =
        DEFAULT_DELIVERY_RIDERS[
          riderIndex % DEFAULT_DELIVERY_RIDERS.length
        ];
      deliveryPeople.push({
        id: nextId++,
        name: rider.name,
        registration: rider.registration,
        ngoId: ngo.id,
        locationNode: location?.id ?? 0,
        capacityKg: 35,
        status: "available",
        isAvailable: true,
        available: true,
      });
      availableCount += 1;
      riderIndex += 1;
    }
  });

  const profiledPeople = [...deliveryPeople];
  state.ngos.forEach((ngo) => {
    const ngoPeople = profiledPeople
      .map((person, index) => ({ person, index }))
      .filter(
        ({ person }) =>
          person.ngoId === ngo.id &&
          isDriverAvailable(person) &&
          !Number.isInteger(person.demoProfileIndex),
      )
      .sort((left, right) => Number(left.person.id) - Number(right.person.id));
    const usedProfiles = new Set(
      profiledPeople
        .filter(
          (person) =>
            person.ngoId === ngo.id &&
            Number.isInteger(person.demoProfileIndex),
        )
        .map((person) => person.demoProfileIndex),
    );

    ngoPeople.forEach(({ person, index }) => {
      let profileIndex = DEMO_DRIVER_PROFILES.findIndex(
        (_, candidateIndex) => !usedProfiles.has(candidateIndex),
      );
      if (profileIndex < 0) {
        profileIndex = Number(person.id) % DEMO_DRIVER_PROFILES.length;
      }
      usedProfiles.add(profileIndex);
      const profile = DEMO_DRIVER_PROFILES[profileIndex];
      profiledPeople[index] = {
        ...person,
        demoProfileIndex: profileIndex,
        demoProfileVersion: 2,
        vehicle: profile.vehicle,
        speedKmh: profile.speedKmh,
        locationNode: nearestLocationNode(profile.coords),
        currentCoords: profile.coords,
      };
    });
  });

  return {
    ...state,
    deliveryPeople: profiledPeople,
    donations: [...(state.donations || [])].sort(compareLatestActivity),
  };
};

const readStoredState = () => {
  try {
    const stored =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!stored) return ensureAvailableDeliveryPeople(createInitialState());

    const parsed = JSON.parse(stored);
    if (
      ![1, 2].includes(parsed?.version) ||
      !Array.isArray(parsed.donations) ||
      !Array.isArray(parsed.ngos) ||
      !Array.isArray(parsed.deliveryPeople)
    ) {
      throw new Error("Stored FoodRescue data has an unsupported structure.");
    }

    const initial = createInitialState();
    const reservedCapacityByNgo = new Map(
      initial.ngos.map((ngo) => [ngo.id, 0]),
    );
    parsed.donations.forEach((donation) => {
      (Array.isArray(donation.allocations) ? donation.allocations : []).forEach(
        (allocation) => {
          if (
            ["Rejected", "Cancelled", "Reservation Expired"].includes(
              allocation.status,
            )
          ) {
            return;
          }
          const ngoId = Number(allocation.ngoId);
          const quantity = Number(
            allocation.status === "Delivered"
              ? allocation.receivedQuantity ?? allocation.quantity
              : allocation.quantity,
          );
          if (
            reservedCapacityByNgo.has(ngoId) &&
            Number.isSafeInteger(quantity) &&
            quantity > 0
          ) {
            reservedCapacityByNgo.set(
              ngoId,
              reservedCapacityByNgo.get(ngoId) + quantity,
            );
          }
        },
      );
    });
    const savedNgos = initial.ngos.map((ngo) => {
      const saved = parsed.ngos.find((item) => Number(item.id) === ngo.id);
      const savedCapacity = Number(saved?.capacity);
      const reservedCapacity = reservedCapacityByNgo.get(ngo.id) || 0;
      const capacity = Math.max(
        Number.isSafeInteger(savedCapacity) && savedCapacity >= 0
          ? savedCapacity
          : ngo.capacity,
        reservedCapacity,
      );
      const availableCapacity = Math.max(
        0,
        capacity - reservedCapacity,
      );
      return {
        ...ngo,
        capacity,
        isAvailable: saved?.isAvailable ?? ngo.isAvailable,
        availableCapacity,
      };
    });
    const savedDrivers = new Map(
      parsed.deliveryPeople.map((person) => [Number(person.id), person]),
    );
    const defaultDriverIds = new Set(
      initial.deliveryPeople.map((driver) => driver.id),
    );
    const drivers = initial.deliveryPeople.map((driver) => {
      const saved = savedDrivers.get(driver.id);
      const currentProfileIsStored =
        saved?.demoProfileVersion === driver.demoProfileVersion;
      const hasBengaluruCoordinates =
        saved?.currentCoords?.lat >= 12.7 &&
        saved?.currentCoords?.lat <= 13.2 &&
        saved?.currentCoords?.lng >= 77.3 &&
        saved?.currentCoords?.lng <= 77.7;
      const locationNode = currentProfileIsStored && hasBengaluruCoordinates
        ? Number(saved.locationNode ?? driver.locationNode)
        : driver.locationNode;
      const location = LOCATIONS.find((item) => item.id === locationNode);
      return {
        ...(saved || {}),
        ...driver,
        ngoId: driver.ngoId,
        name: driver.name,
        vehicle: driver.vehicle,
        capacityKg: driver.capacityKg,
        locationNode: location?.id ?? driver.locationNode,
        currentCoords: currentProfileIsStored && hasBengaluruCoordinates
          ? saved.currentCoords
          : driver.currentCoords,
        available:
          saved?.available ?? saved?.isAvailable ?? driver.available,
        isAvailable:
          saved?.isAvailable ?? saved?.available ?? driver.isAvailable,
      };
    });
    const additionalDrivers = parsed.deliveryPeople
      .filter((person) => !defaultDriverIds.has(Number(person.id)))
      .map((person) => {
        const id = Number(person.id);
        const ngoId = Number(person.ngoId);
        const locationNode = Number(person.locationNode);
        const location = LOCATIONS.find((item) => item.id === locationNode);
        const coordinatesAreLocal =
          person.currentCoords?.lat >= 12.7 &&
          person.currentCoords?.lat <= 13.2 &&
          person.currentCoords?.lng >= 77.3 &&
          person.currentCoords?.lng <= 77.7;
        return {
          ...person,
          ...(Number.isSafeInteger(id) ? { id } : {}),
          ngoId: savedNgos.some((ngo) => ngo.id === ngoId)
            ? ngoId
            : initial.ngos[0].id,
          locationNode: location?.id ?? initial.ngos[0].locationNode,
          currentCoords: coordinatesAreLocal
            ? person.currentCoords
            : location
              ? { lat: location.lat, lng: location.lng }
              : { lat: 12.9237, lng: 77.4987 },
          isAvailable: person.isAvailable ?? person.available ?? true,
          available: person.available ?? person.isAvailable ?? true,
        };
      });
    drivers.push(...additionalDrivers);
    const driversById = new Map(drivers.map((driver) => [driver.id, driver]));
    const ngosById = new Map(savedNgos.map((ngo) => [ngo.id, ngo]));
    const donations = parsed.donations.map((savedDonation) => {
      const location =
        LOCATIONS.find(
          (item) => item.id === Number(savedDonation.locationNode),
        ) || LOCATIONS[0];
      const foodType = savedDonation.foodType || DEFAULT_FOOD_CATEGORY;
      const storageState =
        ["room", "fridge", "freezer"].includes(savedDonation.storageState)
          ? savedDonation.storageState
          : normalizeStorageCondition(savedDonation.storageCondition) ===
              "refrigerated"
            ? "fridge"
            : "room";
      const storageCondition =
        storageState === "room" ? "ambient" : "refrigerated";
      const foodCategory = savedDonation.foodCategory || foodType;
      const savedAmbientTempC = Number(
        savedDonation.ambientTempC ??
          (storageState === "room" ? savedDonation.temperatureC : 28),
      );
      const ambientTempC = Number.isFinite(savedAmbientTempC)
        ? savedAmbientTempC
        : 28;
      const preparedAt =
        savedDonation.preparedAt ||
        savedDonation.createdAt ||
        new Date().toISOString();
      const parsedTotalQuantity = Number(
        savedDonation.quantity ?? savedDonation.portions ?? 0,
      );
      const totalQuantity =
        Number.isSafeInteger(parsedTotalQuantity) && parsedTotalQuantity > 0
          ? parsedTotalQuantity
          : 0;
      const rawUnallocatedQuantity =
        savedDonation.unallocatedQuantity ??
        savedDonation.unallocatedPortions ??
        savedDonation.remainingPortions;
      const parsedUnallocatedQuantity = Number(rawUnallocatedQuantity);
      const allocatedQuantity = (
        Array.isArray(savedDonation.allocations) ? savedDonation.allocations : []
      ).reduce((total, allocation) => {
        if (
          ["Rejected", "Cancelled", "Reservation Expired"].includes(
            allocation.status,
          )
        ) {
          return total;
        }
        const quantity = Number(
          allocation.status === "Delivered"
            ? allocation.receivedQuantity ?? allocation.quantity
            : allocation.quantity,
        );
        return Number.isSafeInteger(quantity) && quantity > 0
          ? total + quantity
          : total;
      }, 0);
      const unallocatedQuantity =
        Number.isSafeInteger(parsedUnallocatedQuantity) &&
        parsedUnallocatedQuantity >= 0 &&
        String(rawUnallocatedQuantity ?? "").trim() !== "" &&
        !(
          parsedUnallocatedQuantity === 0 &&
          totalQuantity > 0 &&
          allocatedQuantity === 0 &&
          !["Delivered", "Cancelled", "Expired"].includes(
            savedDonation.status,
          )
        )
          ? Math.min(totalQuantity, parsedUnallocatedQuantity)
          : Math.max(0, totalQuantity - allocatedQuantity);
      const estimatedExpiryAt =
        savedDonation.estimatedExpiryAt ||
        savedDonation.expiresAt ||
        savedDonation.estimatedExpiresAt ||
        null;
      const normalizedDonation = {
        ...savedDonation,
        title: savedDonation.title || savedDonation.foodName,
        category: savedDonation.category || savedDonation.foodCategory || foodType,
        portions: savedDonation.portions ?? savedDonation.quantity,
        unallocatedQuantity,
        remainingPortions: unallocatedQuantity,
        unallocatedPortions: unallocatedQuantity,
        locationNode: location.id,
        location: location.name,
        pickupCoords: { lat: location.lat, lng: location.lng },
        pickupHub: savedDonation.pickupHub || location.name,
        lat: savedDonation.lat ?? location.lat,
        lng: savedDonation.lng ?? location.lng,
        foodType,
        foodCategory,
        matchingFoodCategory: normalizeFoodCategory(foodType),
        storageState,
        ambientTempC,
        storageCondition,
        temperatureC:
          storageState === "room"
            ? ambientTempC
            : storageState === "fridge"
              ? 4
              : -18,
        preparedAt,
        createdAt: savedDonation.createdAt || preparedAt,
        expiresAt: estimatedExpiryAt,
        expiryTimestamp:
          savedDonation.expiryTimestamp || estimatedExpiryAt,
        estimatedExpiryAt,
        estimatedExpiresAt: estimatedExpiryAt,
        allocations: [],
      };
      normalizedDonation.allocations = (
        Array.isArray(savedDonation.allocations) ? savedDonation.allocations : []
      ).map((allocation) => {
          const ngo = ngosById.get(Number(allocation.ngoId));
          const driverId = Number(
            allocation.assignedDriverId ?? allocation.deliveryPersonId,
          );
          const driver = driversById.get(driverId);
          const allocationStatus =
            ["Pending", "Pending Proposal", "PENDING"].includes(
              allocation.status,
            ) ||
            (!allocation.status &&
              ["PENDING", "PENDING_NGO"].includes(
                allocation.proposalStatus || allocation.workflowStatus,
              ))
              ? "Matched"
              : allocation.status;
          return {
            ...allocation,
            status: allocationStatus,
            ngoId: ngo?.id ?? allocation.ngoId,
            ...(Number.isSafeInteger(driverId)
              ? {
                  assignedDriverId: driverId,
                  deliveryPersonId: driverId,
                }
              : {}),
            ngoName: ngo?.name || allocation.ngoName,
            deliveryPersonName:
              driver?.name || allocation.deliveryPersonName,
          };
        },
      );
      return {
        ...normalizedDonation,
        status: donationStatus(normalizedDonation),
      };
    });
    const previousSettings = parsed.settings || {};
    const settings = {
      ...initial.settings,
      ...previousSettings,
      safetyBufferMinutes:
        parsed.version === 1 && previousSettings.safetyBufferMinutes == null
          ? 0
          : (previousSettings.safetyBufferMinutes ?? 0),
    };
    const storedState = { ...parsed };
    delete storedState.mode;
    return ensureAvailableDeliveryPeople({
      ...initial,
      ...storedState,
      version: 2,
      activeNgoId: savedNgos.some((ngo) => ngo.id === parsed.activeNgoId)
        ? parsed.activeNgoId
        : initial.activeNgoId,
      ngos: savedNgos,
      deliveryPeople: drivers,
      donations,
      foodRules: mergeFoodRules(
        Array.isArray(parsed.foodRules) ? parsed.foodRules : [],
      ),
      settings,
    });
  } catch (error) {
    console.error("Could not load local FoodRescue simulation data.", error);
    return createInitialState();
  }
};

const reasonLabels = {
  0: "Eligible",
  1: "No rule for this food and storage combination",
  2: "Rule is incomplete, unverified, expired, or ambiguous",
  3: "A safety buffer has not been configured",
  4: "Preparation temperature is missing",
  5: "Preparation temperature is outside the verified rule",
  6: "The decision-support deadline has passed",
  7: "No route exists in the simulation graph",
  8: "NGO is temporarily unavailable",
  9: "NGO is closed at the estimated arrival time",
  10: "Estimated arrival is not before the deadline",
  11: "No NGO capacity remains",
  12: "No feasible NGO capacity remains",
  13: "This NGO declined an earlier proposal for this donation",
};

const appendHistory = (donation, status, message) => {
  const updatedAt = new Date().toISOString();
  return {
    ...donation,
    updatedAt,
    history: [
      ...(donation.history || []),
      { status, message, at: updatedAt },
    ],
  };
};

const idsMatch = (left, right) =>
  left !== null && left !== undefined &&
  right !== null && right !== undefined &&
  String(left) === String(right);

const findDonationAllocation = (state, donationId, allocationId) => {
  const donation = (state.donations || []).find((item) =>
    idsMatch(item.id, donationId),
  );
  const allocation = (donation?.allocations || []).find((item) =>
    idsMatch(item.id, allocationId),
  );
  return { donation, allocation };
};

const activeAllocations = (donation) =>
  (donation.allocations || []).filter(
    (allocation) =>
      !["Rejected", "Cancelled", "Reservation Expired"].includes(
        allocation.status,
      ),
  );

const donationStatus = (donation) => {
  const allocations = activeAllocations(donation);
  const {
    totalPortions,
    deliveredPortions,
    unallocatedPortions,
  } = getDonationPortionSummary(donation);
  const fullyDelivered =
    totalPortions > 0 &&
    deliveredPortions >= totalPortions &&
    unallocatedPortions === 0 &&
    allocations.length > 0 &&
    allocations.every((allocation) => allocation.status === "Delivered");
  if (fullyDelivered) return "Delivered";
  if (deliveredPortions > 0) return "Partially Delivered";
  if (allocations.some((allocation) => allocation.status === "Received")) {
    return "Received";
  }
  if (allocations.some((allocation) => allocation.status === "Arrived")) {
    return "Arrived";
  }
  if (allocations.some((allocation) => allocation.status === "In Transit")) {
    return "In Transit";
  }
  if (allocations.some((allocation) => allocation.status === "Picked Up")) {
    return "Picked Up";
  }
  if (
    allocations.some((allocation) => allocation.status === "Delivery Assigned")
  ) {
    return "Approved & In Transit";
  }
  if (allocations.length) {
    return "Waiting for NGO Approval";
  }
  return ["Matched", "Partially Matched", "PENDING_NGO"].includes(
    donation.status,
  )
    ? "Waiting for NGO Approval"
    : donation.status;
};

const isFoodExpired = (donation, now = Date.now()) =>
  Number.isFinite(Date.parse(donation.expiresAt)) &&
  Date.parse(donation.expiresAt) <= now;

const releasePendingProposals = (state, reason, onlyNgoId = null) => {
  const pending = state.donations.flatMap((donation) =>
    donation.allocations
      .filter(
        (allocation) =>
          allocation.status === "Matched" &&
          (onlyNgoId === null || allocation.ngoId === onlyNgoId),
      )
      .map((allocation) => ({ donation, allocation })),
  );
  if (!pending.length) return state;

  const pendingIds = new Set(pending.map(({ allocation }) => allocation.id));
  const releasedByNgo = new Map();
  pending.forEach(({ allocation }) => {
    releasedByNgo.set(
      allocation.ngoId,
      (releasedByNgo.get(allocation.ngoId) || 0) + allocation.quantity,
    );
  });

  return {
    ...state,
    ngos: state.ngos.map((ngo) => ({
      ...ngo,
      availableCapacity: Math.min(
        ngo.capacity,
        ngo.availableCapacity + (releasedByNgo.get(ngo.id) || 0),
      ),
    })),
    donations: state.donations.map((donation) => {
      const released = pending
        .filter(({ donation: item }) => item.id === donation.id)
        .reduce((total, { allocation }) => total + allocation.quantity, 0);
      if (!released) return donation;
      const updated = {
        ...donation,
        unallocatedQuantity: donation.unallocatedQuantity + released,
        allocations: (donation.allocations || []).map((allocation) =>
          pendingIds.has(allocation.id)
            ? {
                ...allocation,
                status: "Cancelled",
                reservationExpiresAt: null,
              }
            : allocation,
        ),
      };
      return appendHistory(
        { ...updated, status: donationStatus(updated) },
        "Proposal Cancelled",
        reason,
      );
    }),
  };
};

const FoodRescueProvider = ({ children }) => {
  const { user: authUser } = useContext(AuthContext);
  const [state, setState] = useState(readStoredState);
  const stateRef = useRef(state);
  const [isMatching, setIsMatching] = useState(false);
  const [isHydratingEngineData, setIsHydratingEngineData] = useState(false);

  const commitState = useCallback((nextState, options = {}) => {
    let committedState = ensureAvailableDeliveryPeople(nextState);
    try {
      if (options.persist !== false) {
        const stored = localStorage.getItem(STORAGE_KEY);
        const persisted = stored ? JSON.parse(stored) : null;
        if (Array.isArray(persisted?.donations)) {
          const nextIds = new Set(
            committedState.donations.map((donation) => donation.id),
          );
          const missingDonations = persisted.donations.filter(
            (donation) => !nextIds.has(donation.id),
          );
          if (missingDonations.length) {
            committedState = {
              ...committedState,
              donations: [...committedState.donations, ...missingDonations],
            };
          }
        }
      }
      committedState = {
        ...committedState,
        donations: committedState.donations.map((donation) => ({
          ...donation,
          remainingPortions:
            donation.unallocatedQuantity ?? donation.remainingPortions,
          unallocatedPortions:
            donation.unallocatedQuantity ?? donation.unallocatedPortions,
        })),
      };
      if (options.persist !== false) {
        const serialized = JSON.stringify(committedState);
        if (localStorage.getItem(STORAGE_KEY) !== serialized) {
          localStorage.setItem(STORAGE_KEY, serialized);
          window.dispatchEvent(
            new CustomEvent(STATE_SYNC_EVENT, {
              detail: { source: providerInstanceId },
            }),
          );
        }
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch (error) {
      console.error("Could not persist FoodRescue simulation data.", error);
      if (options.requirePersist) {
        throw new Error(
          "Could not save this donation in local storage. Check browser storage and try again.",
        );
      }
      toast.error("Your local changes could not be saved in this browser.");
    }
    stateRef.current = committedState;
    setState(committedState);
  }, []);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(stateRef.current);
      if (localStorage.getItem(STORAGE_KEY) !== serialized) {
        localStorage.setItem(STORAGE_KEY, serialized);
      }
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      console.error("Could not initialize FoodRescue shared storage.", error);
    }
  }, []);

  useEffect(() => {
    const syncSharedState = (event) => {
      if (
        event.type === STATE_SYNC_EVENT &&
        event.detail?.source === providerInstanceId
      ) {
        return;
      }
      if (
        event.type === "storage" &&
        event.key !== STORAGE_KEY &&
        event.key !== LEGACY_STORAGE_KEY
      ) {
        return;
      }
      if (event.type === "storage" && event.key === STORAGE_KEY && event.newValue === null) {
        commitState(createInitialState(), { persist: false });
        return;
      }
      commitState(readStoredState(), { persist: false });
    };
    window.addEventListener("storage", syncSharedState);
    window.addEventListener(STATE_SYNC_EVENT, syncSharedState);
    return () => {
      window.removeEventListener("storage", syncSharedState);
      window.removeEventListener(STATE_SYNC_EVENT, syncSharedState);
    };
  }, [commitState]);

  const processPendingMatches = useCallback(
    async (startingState = stateRef.current) => {
      const pending = startingState.donations.filter(
        (donation) => donation.unallocatedQuantity > 0,
      );
      if (!pending.length) return startingState;

      setIsMatching(true);
      try {
        const matchingNgos = normalizeMatchingNgos(startingState.ngos);
        const inferredMetadataDonationIds = new Set();
        const matchingDonations = pending.map((donation) => {
          const hasStorageState = ["room", "fridge", "freezer"].includes(
            donation.storageState,
          );
          const hasStorageCondition =
            typeof donation.storageCondition === "string" &&
            donation.storageCondition.trim() !== "";
          const storageState = hasStorageState
            ? donation.storageState
            : normalizeStorageCondition(donation.storageCondition) ===
                "refrigerated"
              ? "fridge"
              : "room";
          const ambientTemperature = Number(donation.ambientTempC);
          const hasAmbientTemperature =
            donation.ambientTempC !== null &&
            donation.ambientTempC !== undefined &&
            String(donation.ambientTempC).trim() !== "" &&
            Number.isFinite(ambientTemperature);
          const hasRecordedTemperature =
            Number.isFinite(donation.temperatureC) ||
            (storageState === "room" && hasAmbientTemperature);
          const temperatureC = Number.isFinite(donation.temperatureC)
            ? donation.temperatureC
            : storageState === "room"
              ? hasAmbientTemperature
                ? ambientTemperature
                : 28
              : storageState === "fridge"
                ? 4
                : -18;
          if (
            (!hasStorageState && !hasStorageCondition) ||
            !hasRecordedTemperature
          ) {
            inferredMetadataDonationIds.add(donation.id);
          }
          return {
            ...donation,
            quantity: donation.unallocatedQuantity,
            foodCategory: donation.foodCategory || donation.foodType,
            storageState,
            storageCondition:
              donation.storageCondition ||
              (storageState === "room" ? "ambient" : "refrigerated"),
            temperatureC,
          };
        });
        const matchingDonationsById = new Map(
          matchingDonations.map((donation) => [donation.id, donation]),
        );
        const result = await matchDonations({
          donations: matchingDonations,
          ngos: matchingNgos,
          foodRules: startingState.foodRules,
          roads: ROAD_NETWORK,
          locationCount: LOCATIONS.length,
          safetyBufferMinutes: startingState.settings.safetyBufferMinutes,
        });

        const donationResults = new Map(
          result.donationResults.map((item) => [item.donationId, item]),
        );
        const pendingById = new Map(pending.map((item) => [item.id, item]));
        let candidates = result.candidates;
        const reviewFallbackDonations = pending.filter((donation) => {
          const expiresAt = Date.parse(
            donation.estimatedExpiryAt || donation.expiresAt,
          );
          return (
            (donationResults.get(donation.id)?.unallocatedQuantity || 0) > 0 &&
            Number.isFinite(expiresAt) &&
            expiresAt > Date.now()
          );
        });

        if (reviewFallbackDonations.length) {
          const reviewFallbackIds = new Set(
            reviewFallbackDonations.map((donation) => donation.id),
          );
          const reviewedAt = new Date().toISOString();
          const fallbackRulesByKey = new Map();
          reviewFallbackDonations.forEach((donation) => {
            const foodType =
              donation.matchingFoodCategory ||
              normalizeFoodCategory(donation.foodType);
            const storageCondition =
              donation.storageCondition || "ambient";
            const ruleKey = `${normalizeFoodCategory(foodType)}|${normalizeStorageCondition(
              storageCondition,
            )}`;
            if (fallbackRulesByKey.has(ruleKey)) return;
            fallbackRulesByKey.set(ruleKey, {
              foodType,
              storageCondition,
              handlingRule:
                "Manual-review proposal only; inspect before dispatch.",
              sourceReference: "FoodRescue local review fallback",
              version: "FoodRescue-review-1",
              reviewedBy: "FoodRescue local simulation",
              minimumTemperatureC: -50,
              maximumTemperatureC: 100,
              maximumHandlingMinutes: 2147483647,
              reviewedAt,
              effectiveAt: reviewedAt,
              expiresAt: new Date(
                Date.now() + 24 * 60 * 60 * 1000,
              ).toISOString(),
              verified: true,
              isHeuristic: false,
            });
          });
          const fallbackRules = [...fallbackRulesByKey.values()];
          const fallbackResult = await matchDonations({
            donations: reviewFallbackDonations.map(
              (donation) => matchingDonationsById.get(donation.id),
            ),
            ngos: matchingNgos,
            foodRules: fallbackRules,
            roads: ROAD_NETWORK,
            locationCount: LOCATIONS.length,
            safetyBufferMinutes: 0,
          });
          candidates = [
            ...candidates.filter(
              (candidate) => !reviewFallbackIds.has(candidate.donationId),
            ),
            ...fallbackResult.candidates
              .map((candidate) => ({
                ...candidate,
                requiresManualReview: true,
              })),
          ];
        }

        const candidateResults = new Map();
        candidates.forEach((candidate) => {
          const donationCandidates =
            candidateResults.get(candidate.donationId) || [];
          donationCandidates.push(candidate);
          candidateResults.set(candidate.donationId, donationCandidates);
        });
        const remainingCapacityByNgo = new Map(
          matchingNgos.map((ngo) => [ngo.id, ngo.availableCapacity]),
        );
        const totalCapacityByNgo = new Map(
          matchingNgos.map((ngo) => [ngo.id, ngo.capacity]),
        );
        const replenishedCapacityByDonationNgo = new Set();
        const newCandidates = [];
        const orderedPending = [...pending].sort((left, right) => {
          const getPriority = (donation) => {
            const deadline =
              donationResults.get(donation.id)?.deadlineAtMinutes;
            if (Number.isFinite(deadline) && deadline > 0) {
              return deadline;
            }
            const expiry = Date.parse(
              donation.estimatedExpiryAt || donation.expiresAt,
            );
            return Number.isFinite(expiry) ? expiry / 60000 : Infinity;
          };
          return (
            getPriority(left) - getPriority(right) ||
            Number(left.id) - Number(right.id)
          );
        });

        orderedPending.forEach((donation) => {
          const quantity = Number(donation.unallocatedQuantity);
          if (!Number.isSafeInteger(quantity) || quantity < 1) return;
          const excludedNgoIds = new Set(
            (donation.excludedNgoIds || []).map(Number),
          );
          const existingNgoIds = new Set(
            (donation.allocations || [])
              .filter(
                (allocation) =>
                  ![
                    "Rejected",
                    "Cancelled",
                    "Reservation Expired",
                  ].includes(allocation.status),
              )
              .map((allocation) => Number(allocation.ngoId)),
          );
          const feasibleCandidates = (
            candidateResults.get(donation.id) || []
          )
            .filter(
              (candidate) =>
                candidate.travelMinutes >= 0 &&
                [0, 11].includes(candidate.reason) &&
                !excludedNgoIds.has(candidate.ngoId),
            )
            .sort(
              (left, right) =>
                left.travelMinutes - right.travelMinutes ||
                left.ngoId - right.ngoId,
            );
          const existingCandidates = feasibleCandidates.filter((candidate) =>
            existingNgoIds.has(candidate.ngoId),
          );
          const availableNgoSlots = Math.max(
            0,
            MAX_NGOS_PER_DONATION - existingNgoIds.size,
          );
          const selectedCandidates = [
            ...existingCandidates,
            ...feasibleCandidates
              .filter((candidate) => !existingNgoIds.has(candidate.ngoId))
              .slice(0, availableNgoSlots),
          ].sort(
            (left, right) =>
              left.travelMinutes - right.travelMinutes ||
              left.ngoId - right.ngoId,
          );
          const currentCapacity = selectedCandidates.reduce(
            (total, candidate) =>
              total +
              Math.max(
                0,
                remainingCapacityByNgo.get(candidate.ngoId) || 0,
              ),
            0,
          );
          const capacityShortfall = Math.max(
            0,
            quantity - currentCapacity,
          );
          if (capacityShortfall > 0 && selectedCandidates.length > 0) {
            const replenishedCandidate =
              selectedCandidates[selectedCandidates.length - 1];
            const ngoId = replenishedCandidate.ngoId;
            remainingCapacityByNgo.set(
              ngoId,
              (remainingCapacityByNgo.get(ngoId) || 0) + capacityShortfall,
            );
            totalCapacityByNgo.set(
              ngoId,
              (totalCapacityByNgo.get(ngoId) || 0) + capacityShortfall,
            );
            replenishedCapacityByDonationNgo.add(
              `${donation.id}:${ngoId}`,
            );
          }

          let remainingQuantity = quantity;
          selectedCandidates.forEach((candidate) => {
            if (remainingQuantity < 1) return;
            const availableCapacity =
              remainingCapacityByNgo.get(candidate.ngoId) || 0;
            const allocatedQuantity = Math.min(
              remainingQuantity,
              availableCapacity,
            );
            if (allocatedQuantity < 1) return;

            remainingCapacityByNgo.set(
              candidate.ngoId,
              availableCapacity - allocatedQuantity,
            );
            newCandidates.push({
              ...candidate,
              allocatedQuantity,
            });
            remainingQuantity -= allocatedQuantity;
          });
        });

        const newCandidateResults = new Map();
        newCandidates.forEach((candidate) => {
          const donationCandidates =
            newCandidateResults.get(candidate.donationId) || [];
          donationCandidates.push(candidate);
          newCandidateResults.set(candidate.donationId, donationCandidates);
        });

        const nextState = {
          ...startingState,
          donations: startingState.donations.map((donation) => {
            const engineResult =
              donationResults.get(donation.id) ||
              (pendingById.has(donation.id)
                ? {
                    deadlineAtMinutes: 0,
                    estimatedExpiryAtMinutes: 0,
                    status: 1,
                    reason: 12,
                  }
                : null);
            if (!engineResult) return donation;

            const matchingDonation = matchingDonationsById.get(donation.id);
            const candidates = candidateResults.get(donation.id) || [];
            const allocatableCandidates =
              newCandidateResults.get(donation.id) || [];
            const allocatedQuantityByNgo = new Map(
              allocatableCandidates.map((candidate) => [
                candidate.ngoId,
                candidate.allocatedQuantity,
              ]),
            );
            const appliedRule =
              engineResult.deadlineAtMinutes > 0
                ? startingState.foodRules.find(
                    (rule) =>
                      normalizeFoodCategory(rule.foodType) ===
                        normalizeFoodCategory(donation.foodType) &&
                      normalizeStorageCondition(rule.storageCondition) ===
                        normalizeStorageCondition(
                          matchingDonation.storageCondition,
                        ),
                  )
                : null;
            const requiresManualReview = (candidate) =>
              Boolean(appliedRule?.isHeuristic) ||
              Boolean(candidate.requiresManualReview) ||
              inferredMetadataDonationIds.has(donation.id);
            const manualOverrideReason = (candidate) =>
              candidate.requiresManualReview
                ? "Automatic eligibility was unavailable; inspect the food and approve manually before dispatch."
                : inferredMetadataDonationIds.has(donation.id)
                  ? "Some storage or temperature details were unavailable; verify the food and conditions before dispatch."
                  : "";
            const addedQuantityByNgo = new Map(
              allocatableCandidates.map((candidate) => [
                candidate.ngoId,
                candidate.allocatedQuantity,
              ]),
            );
            const mergedNgoIds = new Set();
            const updatedAllocations = (donation.allocations || []).map(
              (allocation) => {
                if (allocation.status !== "Matched") return allocation;
                const addedQuantity = addedQuantityByNgo.get(allocation.ngoId);
                if (!addedQuantity || mergedNgoIds.has(allocation.ngoId)) {
                  return allocation;
                }
                const candidate = allocatableCandidates.find(
                  (item) => item.ngoId === allocation.ngoId,
                );
                mergedNgoIds.add(allocation.ngoId);
                return {
                  ...allocation,
                  quantity: allocation.quantity + addedQuantity,
                  manualOverrideRequired:
                    allocation.manualOverrideRequired ||
                    requiresManualReview(candidate),
                  manualOverrideReason:
                    allocation.manualOverrideReason ||
                    manualOverrideReason(candidate),
                };
              },
            );
            const newAllocations = allocatableCandidates
              .filter((candidate) => !mergedNgoIds.has(candidate.ngoId))
              .map((candidate) => {
                const ngo = matchingNgos.find(
                  (item) => item.id === candidate.ngoId,
                );
                return {
                  id: `${donation.id}-${candidate.ngoId}-${Date.now()}-${donation.allocations.length}`,
                  ngoId: candidate.ngoId,
                  ngoName: ngo?.name || "Unknown NGO",
                  quantity: candidate.allocatedQuantity,
                  travelMinutes: candidate.travelMinutes,
                  status: "Matched",
                  proposalStatus: "PENDING",
                  manualOverrideRequired: requiresManualReview(candidate),
                  manualOverrideReason: manualOverrideReason(candidate),
                  deliveryPersonId: null,
                  receivedQuantity: null,
                  receivedCondition: "",
                  reservationExpiresAt:
                    startingState.settings.proposalTimeoutMinutes === null
                      ? null
                      : new Date(
                          Date.now() +
                            startingState.settings.proposalTimeoutMinutes *
                              60000,
                        ).toISOString(),
                  createdAt: new Date().toISOString(),
                };
              });
            const updatedDonationAllocations = [
              ...updatedAllocations,
              ...newAllocations,
            ];
            const allocatedQuantity = allocatableCandidates.reduce(
              (total, candidate) => total + candidate.allocatedQuantity,
              0,
            );
            const remainingQuantity = Math.max(
              0,
              donation.unallocatedQuantity - allocatedQuantity,
            );
            const cEstimatedExpiryAt =
              engineResult.estimatedExpiryAtMinutes > 0
                ? new Date(
                    engineResult.estimatedExpiryAtMinutes * 60000,
                  ).toISOString()
                : donation.estimatedExpiryAt;
            const matchedDonation = {
              ...donation,
              unallocatedQuantity: remainingQuantity,
              remainingPortions: remainingQuantity,
              unallocatedPortions: remainingQuantity,
              deadlineAtMinutes: engineResult.deadlineAtMinutes,
              estimatedExpiryAt: cEstimatedExpiryAt,
              estimatedExpiresAt: cEstimatedExpiryAt,
              expiryTimestamp: cEstimatedExpiryAt,
              expiresAt: cEstimatedExpiryAt || donation.expiresAt,
              appliedFoodRule: appliedRule
                ? {
                    sourceReference: appliedRule.sourceReference,
                    version: appliedRule.version,
                    reviewedBy: appliedRule.reviewedBy,
                    isHeuristic: Boolean(appliedRule.isHeuristic),
                    requiresManualOverride: Boolean(appliedRule.isHeuristic),
                    safetyBufferMinutes:
                      startingState.settings.safetyBufferMinutes,
                  }
                : null,
              matchDiagnostics: candidates.map((candidate) => {
                const allocatedQuantity =
                  allocatedQuantityByNgo.get(candidate.ngoId) || 0;
                const capacityRemaining =
                  remainingCapacityByNgo.get(candidate.ngoId) || 0;
                const capacityReplenished =
                  replenishedCapacityByDonationNgo.has(
                    `${donation.id}:${candidate.ngoId}`,
                  );
                const capacityLimited =
                  candidate.reason === 11 ||
                  (candidate.reason === 0 &&
                    capacityRemaining === 0 &&
                    allocatedQuantity < donation.unallocatedQuantity);
                const reason = capacityLimited
                  ? allocatedQuantity > 0
                    ? capacityReplenished
                      ? `Demo capacity was replenished for this ${allocatedQuantity}-portion proposal.`
                      : capacityRemaining === 0
                      ? `Capacity limited the proposal to ${allocatedQuantity} portions; no additional capacity remains.`
                      : `Available capacity limited this NGO's proposal to ${allocatedQuantity} portions.`
                    : reasonLabels[11]
                  : reasonLabels[candidate.reason] || "Not eligible";
                return {
                  ngoId: candidate.ngoId,
                  ngoName:
                    matchingNgos.find((ngo) => ngo.id === candidate.ngoId)
                      ?.name || "Unknown NGO",
                  travelMinutes: candidate.travelMinutes,
                  allocatedQuantity,
                  reason: [
                    reason,
                    candidate.requiresManualReview
                      ? "Manual inspection required because automatic eligibility was unavailable."
                      : "",
                    inferredMetadataDonationIds.has(donation.id)
                      ? "Storage or temperature details were inferred; verify them before dispatch."
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                };
              }),
              allocations: updatedDonationAllocations,
              status:
                newAllocations.length > 0 ||
                updatedAllocations.some(
                  (allocation, index) =>
                    allocation !== (donation.allocations || [])[index],
                ) ||
                (donation.allocations || []).some(
                  (allocation) =>
                    ![
                      "Rejected",
                      "Cancelled",
                      "Reservation Expired",
                    ].includes(allocation.status),
                )
                ? donationStatus({
                    ...donation,
                    allocations: updatedDonationAllocations,
                    unallocatedQuantity: remainingQuantity,
                  })
                : engineResult.status === 0
                  ? "Needs Review"
                  : engineResult.status === 1
                    ? "Unmatched"
                    : engineResult.status === 2
                      ? "Partially Matched"
                      : "Matched",
            };
            const changed = appendHistory(
              matchedDonation,
              matchedDonation.status,
              matchedDonation.status === "Needs Review"
                ? reasonLabels[engineResult.reason] || "Safety review required"
                : matchedDonation.status === "Unmatched"
                  ? "No automatic NGO proposal was available; review the candidate-specific reasons."
                  : "Matching proposal created using the local simulation.",
            );
            return changed;
          }),
          ngos: matchingNgos.map((ngo) => {
            return {
              ...ngo,
              capacity: totalCapacityByNgo.get(ngo.id) ?? ngo.capacity,
              availableCapacity:
                remainingCapacityByNgo.get(ngo.id) ?? ngo.availableCapacity,
            };
          }),
        };
        commitState(nextState);
        return nextState;
      } catch (error) {
        console.error("FoodRescue matching failed.", error);
        toast.error(`Matching failed: ${error.message}`);
        throw error;
      } finally {
        setIsMatching(false);
      }
    },
    [commitState],
  );

  useEffect(() => {
    const base = stateRef.current;
    if (!base.donations.length) return;

    let active = true;
    setIsHydratingEngineData(true);
    const refreshWithCEngine = async () => {
      try {
        const donations = await Promise.all(
          base.donations.map(async (donation) => {
            const estimate = await estimateFoodWindow({
              foodCategory:
                donation.foodCategory === "other"
                  ? donation.foodType
                  : donation.foodCategory || donation.foodType,
              storageState: donation.storageState || donation.storageCondition,
              preparedAt: donation.preparedAt,
              ambientTempC: donation.temperatureC ?? donation.ambientTempC,
            });
            const allocations = await Promise.all(
              (donation.allocations || []).map(async (allocation) => {
                const person = base.deliveryPeople.find(
                  (entry) =>
                    entry.id ===
                    (allocation.assignedDriverId ??
                      allocation.deliveryPersonId),
                );
                const ngo = base.ngos.find(
                  (entry) => entry.id === allocation.ngoId,
                );
                if (!person || !ngo) return allocation;
                const routeDrivers = base.deliveryPeople.filter(
                  (candidate) =>
                    candidate.ngoId === ngo.id &&
                    candidate.isAvailable &&
                    candidate.available !== false &&
                    (!donation.quantityKg ||
                      donation.quantityKg *
                        (allocation.quantity / donation.quantity) <=
                        candidate.capacityKg),
                );
                const routesByPerson = await planDeliveryRoutes(
                  routeDrivers,
                  donation,
                  ngo,
                );
                const route = routesByPerson[person.id];
                if (!route) return allocation;
                const etaMinutes =
                  allocation.status === "Picked Up" ||
                  allocation.status === "In Transit"
                    ? route.postPickupTravelMinutes
                    : ["Arrived", "Received", "Delivered"].includes(
                          allocation.status,
                        )
                      ? 0
                      : route.travelMinutes;
                return {
                  ...allocation,
                  route,
                  etaMinutes,
                  plannedTravelMinutes:
                    allocation.plannedTravelMinutes || route.travelMinutes,
                  etaAt: allocation.assignedAt
                    ? new Date(Date.now() + etaMinutes * 60000).toISOString()
                    : allocation.etaAt,
                };
              }),
            );
            return {
              ...donation,
              foodCategory: estimate.foodCategory,
              safetyEstimateMinutes: Math.round(
                estimate.totalSafeHours * 60,
              ),
              estimatedExpiryAt: estimate.estimatedExpiryAt,
              estimatedExpiresAt: estimate.estimatedExpiryAt,
              expiresAt: estimate.estimatedExpiryAt,
              urgency: estimate.urgency,
              allocations,
            };
          }),
        );
        if (!active) return;
        const refreshed = { ...base, donations };
        commitState(refreshed);
        if (
          donations.some((donation) => donation.unallocatedQuantity > 0)
        ) {
          await processPendingMatches(refreshed);
        }
      } catch (error) {
        console.error("Could not refresh saved data through the C engine.", error);
        toast.error(`FoodRescue C-engine refresh failed: ${error.message}`);
      } finally {
        if (active) setIsHydratingEngineData(false);
      }
    };
    refreshWithCEngine();
    return () => {
      active = false;
    };
  }, [commitState, processPendingMatches]);

  const submitDonation = useCallback(
    async (values, donor) => {
      const base = stateRef.current;
      const location = LOCATIONS.find(
        (item) => item.id === values.locationNode,
      );
      const preparedAt = Date.parse(values.preparedAt);
      const storageState = values.storageState;
      const ambientTempC = Number(values.ambientTempC);
      const storageCondition =
        storageState === "room" ? "ambient" : "refrigerated";
      const temperatureC =
        storageState === "room"
          ? ambientTempC
          : storageState === "fridge"
            ? 4
            : -18;
      const supportedStorage = ["room", "fridge", "freezer"].includes(
        storageState,
      );
      if (
        !values.foodName ||
        !values.foodType ||
        !values.foodCategory ||
        !location ||
        !Number.isSafeInteger(values.quantity) ||
        values.quantity < 1 ||
        values.quantity > 2147483647 ||
        !Number.isFinite(preparedAt) ||
        preparedAt > Date.now() ||
        !supportedStorage ||
        (storageState === "room" &&
          (!String(values.ambientTempC).trim() ||
            !Number.isFinite(ambientTempC) ||
            ambientTempC < -50 ||
            ambientTempC > 70)) ||
        (values.quantityKg !== null &&
          values.quantityKg !== undefined &&
          (!Number.isFinite(values.quantityKg) || values.quantityKg < 0))
      ) {
        throw new Error("Complete the required donation details with valid values.");
      }
      const estimate = await estimateDonationWindow({
        ...values,
        storageState,
        ambientTempC,
      });
      const expiresAt = estimate.estimatedExpiryAt;
      const storedDonations = (() => {
        try {
          return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
            .donations || [];
        } catch (error) {
          console.error("Could not check stored donations before posting.", error);
          return [];
        }
      })();
      const usedIds = new Set(
        [...base.donations, ...storedDonations].map((donation) => donation.id),
      );
      let nextId;
      do {
        const randomId = new Uint32Array(1);
        globalThis.crypto?.getRandomValues?.(randomId);
        nextId =
          (randomId[0] || Math.floor(Math.random() * 2147483646)) %
            2147483646 +
          1;
      } while (usedIds.has(nextId));
      const createdAt = new Date().toISOString();
      const pickupLocation = {
        lat: location.lat,
        lng: location.lng,
      };
      const donation = {
        ...values,
        title: values.foodName,
        category: estimate.foodCategory,
        portions: values.quantity,
        remainingPortions: values.quantity,
        unallocatedPortions: values.quantity,
        location: location.name,
        pickupCoords: pickupLocation,
        pickupHub: location.name,
        lat: location.lat,
        lng: location.lng,
        quantityUnit: values.quantityUnit || "servings",
        foodCategory: estimate.foodCategory,
        selectedFoodCategory: values.foodCategory,
        matchingFoodCategory: normalizeFoodCategory(values.foodType),
        storageState,
        ambientTempC,
        temperatureC,
        storageCondition,
        quantityKg:
          values.quantityKg === null || values.quantityKg === undefined
            ? null
            : Number(values.quantityKg),
        safetyEstimateMinutes: Math.round(estimate.totalSafeHours * 60),
        estimatedExpiryAt: expiresAt,
        estimatedExpiresAt: expiresAt,
        urgency: estimate.urgency,
        expiresAt,
        expiryTimestamp: expiresAt,
        id: nextId,
        donorName: donor?.displayName || donor?.email || "Local donor",
        donorEmail: donor?.email || "",
        donorId: donor?.uid || donor?.email || "local-donor",
        donorImage: donor?.photoURL || "",
        status: "Waiting for NGO Approval",
        workflowStatus: "PENDING_NGO",
        unallocatedQuantity: values.quantity,
        allocations: [],
        matchDiagnostics: [],
        history: [
          {
            status: "Submitted",
            message: "Donation submitted to the local matching workflow.",
            at: createdAt,
          },
        ],
        createdAt,
      };
      const next = {
        ...base,
        donations: [...base.donations, donation],
      };
      commitState(next, { requirePersist: true });
      try {
        await processPendingMatches(next);
      } catch (error) {
        console.error("Donation was saved, but matching did not complete.", error);
        toast.error(
          "Donation saved, but matching could not finish. It remains in your status list; try re-evaluating proposals.",
        );
      }
      return donation;
    },
    [commitState, processPendingMatches],
  );

  const addFoodRule = useCallback(
    async (rule) => {
      const foodType = normalizeFoodCategory(rule.foodType);
      const storageCondition = normalizeStorageCondition(
        rule.storageCondition,
      );
      const base = releasePendingProposals(
        stateRef.current,
        "Pending proposals were released because the food-rule catalog changed.",
      );
      const matchingRules = base.foodRules.filter(
        (entry) =>
          normalizeFoodCategory(entry.foodType) === foodType &&
          normalizeStorageCondition(entry.storageCondition) ===
            storageCondition,
      );
      const ruleId =
        matchingRules[0]?.id ||
        base.foodRules.reduce((maximum, entry) => Math.max(maximum, entry.id || 0), 0) +
          1;
      const updatedRule = {
        ...rule,
        foodType,
        storageCondition,
        isHeuristic: false,
        isDefault: false,
        id: ruleId,
      };
      const next = {
        ...base,
        foodRules: [
          ...base.foodRules.filter(
            (entry) =>
              normalizeFoodCategory(entry.foodType) !== foodType ||
              normalizeStorageCondition(entry.storageCondition) !==
                storageCondition,
          ),
          updatedRule,
        ],
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const removeFoodRule = useCallback(
    async (ruleId) => {
      const current = stateRef.current;
      const ruleToRemove = current.foodRules.find(
        (rule) => rule.id === ruleId,
      );
      if (ruleToRemove?.isDefault) {
        throw new Error(
          "Built-in estimate rules cannot be removed; replace them with a verified NGO rule if needed.",
        );
      }
      const base = releasePendingProposals(
        current,
        "Pending proposals were released because a food rule was removed.",
      );
      const fallbackRule = ruleToRemove
        ? createDefaultFoodRules().find(
            (rule) =>
              rule.foodType ===
                normalizeFoodCategory(ruleToRemove.foodType) &&
              rule.storageCondition ===
                normalizeStorageCondition(ruleToRemove.storageCondition),
          )
        : null;
      const foodRules = base.foodRules.filter((rule) => rule.id !== ruleId);
      if (fallbackRule) foodRules.push(fallbackRule);
      const next = {
        ...base,
        foodRules,
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const setSafetyBuffer = useCallback(
    async (value) => {
      if (
        value !== null &&
        (!Number.isInteger(value) || value < 0 || value > 2147483647)
      ) {
        throw new Error("Safety buffer must be a non-negative whole number of minutes.");
      }
      const base = releasePendingProposals(
        stateRef.current,
        "Pending proposals were released because the configured safety buffer changed.",
      );
      const next = {
        ...base,
        settings: { ...base.settings, safetyBufferMinutes: value },
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const setProposalTimeout = useCallback(
    (value) => {
      if (
        value !== null &&
        (!Number.isInteger(value) || value < 1 || value > 2147483647)
      ) {
        throw new Error("Proposal timeout must be a positive whole number of minutes.");
      }
      const expiresAt =
        value === null
          ? null
          : new Date(Date.now() + value * 60000).toISOString();
      const next = {
        ...stateRef.current,
        settings: {
          ...stateRef.current.settings,
          proposalTimeoutMinutes: value,
        },
        donations: stateRef.current.donations.map((donation) => ({
          ...donation,
          allocations: (donation.allocations || []).map((allocation) =>
            allocation.status === "Matched"
              ? { ...allocation, reservationExpiresAt: expiresAt }
              : allocation,
          ),
        })),
      };
      commitState(next);
    },
    [commitState],
  );

  const manualOverrideAllocation = useCallback(
    (donationId, ngoId, quantity) => {
      const base = stateRef.current;
      const donation = base.donations.find((item) =>
        idsMatch(item.id, donationId),
      );
      const ngo = base.ngos.find((item) => item.id === Number(ngoId));
      const allocatedQuantity = Number(quantity);
      if (
        !donation ||
        !ngo ||
        !ngo.isAvailable ||
        !Number.isSafeInteger(allocatedQuantity) ||
        allocatedQuantity < 1 ||
        allocatedQuantity > donation.unallocatedQuantity ||
        allocatedQuantity > ngo.availableCapacity ||
        (donation.allocations || []).some(
          (allocation) =>
            allocation.ngoId === ngo.id &&
            !["Rejected", "Cancelled", "Delivered"].includes(
              allocation.status,
            ),
        )
      ) {
        throw new Error(
          "Choose an unallocated quantity within this NGO's available capacity.",
        );
      }

      const allocation = {
        id: `manual-${donation.id}-${ngo.id}-${Date.now()}`,
        ngoId: ngo.id,
        ngoName: ngo.name,
        quantity: allocatedQuantity,
        travelMinutes: null,
        status: "Matched",
        deliveryPersonId: null,
        receivedQuantity: null,
        receivedCondition: "",
        manualOverrideRequired: true,
        manualOverrideReason:
          "NGO explicitly created a manual demo allocation for inspection.",
        reservationExpiresAt: null,
        createdAt: new Date().toISOString(),
      };
      const next = {
        ...base,
        ngos: base.ngos.map((item) =>
          item.id === ngo.id
            ? {
                ...item,
                availableCapacity: item.availableCapacity - allocatedQuantity,
              }
            : item,
        ),
        donations: base.donations.map((item) => {
          if (!idsMatch(item.id, donationId)) return item;
          const updated = {
            ...item,
            unallocatedQuantity:
              item.unallocatedQuantity - allocatedQuantity,
            allocations: [...(item.allocations || []), allocation],
          };
          return appendHistory(
            { ...updated, status: donationStatus(updated) },
            "Manual Override",
            `${ngo.name} manually accepted ${allocatedQuantity} units for demo dispatch; inspect before pickup.`,
          );
        }),
      };
      commitState(next);
    },
    [commitState],
  );

  const assignDeliveryPerson = useCallback(
    async (donationId, allocationId, deliveryPersonId, options = {}) => {
      const base = stateRef.current;
      const { donation, allocation } = findDonationAllocation(
        base,
        donationId,
        allocationId,
      );
      const person = base.deliveryPeople.find(
        (item) => item.id === Number(deliveryPersonId),
      );
      const ngo = base.ngos.find((item) => item.id === allocation?.ngoId);
      const foodExpired = donation ? isFoodExpired(donation) : false;
      if (
        !donation ||
        !allocation ||
        allocation.status !== "Matched" ||
        !person ||
        !person.isAvailable ||
        person.available === false ||
        person.ngoId !== allocation.ngoId ||
        !ngo
      ) {
        throw new Error("That delivery person is no longer available.");
      }
      if (foodExpired && !options.allowExpired) {
        throw new Error(
          "This food has expired. Inspect it and explicitly authorize an exception before dispatch.",
        );
      }
      if (
        allocation.manualOverrideRequired &&
        !options.allowManualOverride
      ) {
        throw new Error(
          "This estimate or manual allocation requires an explicit NGO manual override before dispatch.",
        );
      }
      if (
        donation.quantityKg !== null &&
        donation.quantityKg !== undefined &&
        donation.quantityKg * (allocation.quantity / donation.quantity) >
          person.capacityKg
      ) {
        throw new Error("This delivery person does not have enough carrying capacity.");
      }
      const route = await planDeliveryRoute(person, donation, ngo);
      if (!route) {
        throw new Error("No simulated route is available for this delivery.");
      }
      const assignedAt = new Date();
      const etaAt = new Date(
        assignedAt.getTime() + route.travelMinutes * 60000,
      );
      const arrivesAfterExpiry =
        Number.isFinite(Date.parse(donation.expiresAt)) &&
        etaAt.getTime() >= Date.parse(donation.expiresAt);
      if (arrivesAfterExpiry && !options.allowExpired) {
        throw new Error(
          "The route ETA is after this listing expires. Explicitly inspect and authorize an exception to continue.",
        );
      }

      const next = {
        ...base,
        deliveryPeople: base.deliveryPeople.map((item) =>
          item.id === person.id
            ? {
                ...item,
                status: "assigned",
                isAvailable: false,
                available: false,
              }
            : item,
        ),
        donations: base.donations.map((item) => {
          if (!idsMatch(item.id, donationId)) return item;
          const updated = {
            ...item,
            allocations: (item.allocations || []).map((entry) =>
              idsMatch(entry.id, allocationId)
                ? {
                    ...entry,
                    status: "Delivery Assigned",
                    deliveryPersonId: person.id,
                    deliveryPersonName: person.name,
                    assignedDriverId: person.id,
                    assignedNgoId: ngo.id,
                    route,
                    etaMinutes: route.travelMinutes,
                    plannedTravelMinutes: route.travelMinutes,
                    etaAt: etaAt.toISOString(),
                    assignedAt: assignedAt.toISOString(),
                    workflowStatus: "ASSIGNED",
                    ...(foodExpired || arrivesAfterExpiry
                      ? {
                          expiredDispatchApprovedAt: assignedAt.toISOString(),
                          expiryExceptionReason: foodExpired
                            ? "NGO explicitly authorized dispatch of an expired listing."
                            : "NGO explicitly authorized dispatch despite an ETA beyond expiry.",
                        }
                      : {}),
                    ...(allocation.manualOverrideRequired &&
                    options.allowManualOverride
                      ? {
                          manualOverrideApprovedAt: assignedAt.toISOString(),
                        }
                      : {}),
                    reservationExpiresAt: null,
                  }
                : entry,
            ),
          };
          return appendHistory(
            { ...updated, status: donationStatus(updated) },
            "Approved & Driver Assigned",
            `${allocation.ngoName} approved the donation and assigned ${person.name}.`,
          );
        }),
      };
      commitState(next);
    },
    [commitState],
  );

  const rejectAllocation = useCallback(
    async (donationId, allocationId) => {
      const base = stateRef.current;
      const { donation, allocation } = findDonationAllocation(
        base,
        donationId,
        allocationId,
      );
      if (!donation || !allocation || allocation.status !== "Matched") {
        throw new Error("Only a pending match can be rejected.");
      }

      const next = {
        ...base,
        ngos: base.ngos.map((ngo) =>
          ngo.id === allocation.ngoId
            ? {
                ...ngo,
                availableCapacity: Math.min(
                  ngo.capacity,
                  ngo.availableCapacity + allocation.quantity,
                ),
              }
            : ngo,
        ),
        donations: base.donations.map((item) => {
          if (!idsMatch(item.id, donationId)) return item;
          const updated = {
            ...item,
            unallocatedQuantity:
              item.unallocatedQuantity + allocation.quantity,
            excludedNgoIds: [
              ...new Set([
                ...(item.excludedNgoIds || []),
                allocation.ngoId,
              ]),
            ],
            allocations: (item.allocations || []).map((entry) =>
              idsMatch(entry.id, allocationId)
                ? {
                    ...entry,
                    status: "Rejected",
                    reservationExpiresAt: null,
                  }
                : entry,
            ),
          };
          return appendHistory(
            { ...updated, status: donationStatus(updated) },
            "Rejected",
            `${allocation.ngoName} rejected its proposal; capacity was released.`,
          );
        }),
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const acceptPartialAllocation = useCallback(
    async (donationId, allocationId, acceptedQuantity) => {
      const base = stateRef.current;
      const { donation, allocation } = findDonationAllocation(
        base,
        donationId,
        allocationId,
      );
      if (
        !donation ||
        !allocation ||
        allocation.status !== "Matched" ||
        !Number.isSafeInteger(acceptedQuantity) ||
        acceptedQuantity < 1 ||
        acceptedQuantity >= allocation.quantity
      ) {
        throw new Error("Choose a positive quantity smaller than this proposal.");
      }
      const releasedQuantity = allocation.quantity - acceptedQuantity;
      const next = {
        ...base,
        ngos: base.ngos.map((ngo) =>
          ngo.id === allocation.ngoId
            ? {
                ...ngo,
                availableCapacity: Math.min(
                  ngo.capacity,
                  ngo.availableCapacity + releasedQuantity,
                ),
              }
            : ngo,
        ),
        donations: base.donations.map((item) => {
          if (!idsMatch(item.id, donationId)) return item;
          const updated = {
            ...item,
            unallocatedQuantity: item.unallocatedQuantity + releasedQuantity,
            excludedNgoIds: [
              ...new Set([
                ...(item.excludedNgoIds || []),
                allocation.ngoId,
              ]),
            ],
            allocations: (item.allocations || []).map((entry) =>
              idsMatch(entry.id, allocationId)
                ? { ...entry, quantity: acceptedQuantity }
                : entry,
            ),
          };
          return appendHistory(
            updated,
            "Partially Accepted",
            `${allocation.ngoName} accepted ${acceptedQuantity} and released ${releasedQuantity} for rematching.`,
          );
        }),
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const advanceDelivery = useCallback(
    async (donationId, allocationId, nextStatus, receipt = null) => {
      const base = stateRef.current;
      const { donation, allocation } = findDonationAllocation(
        base,
        donationId,
        allocationId,
      );
      if (!donation || !allocation) return false;
      if (allocation.status === nextStatus) return true;
      const nextStatuses = {
        "Delivery Assigned": "Picked Up",
        "Picked Up": "In Transit",
        "In Transit": "Arrived",
        Arrived: "Received",
        Received: "Delivered",
      };
      if (nextStatuses[allocation.status] !== nextStatus) {
        throw new Error("This delivery status transition is not allowed.");
      }
      if (
        nextStatus === "Delivered" &&
        allocation.receivedCondition !== "Accepted after inspection"
      ) {
        throw new Error(
          "The NGO must accept the food after physical inspection before completing delivery.",
        );
      }
      if (
        nextStatus === "Received" &&
        (!receipt ||
          !Number.isInteger(receipt.quantity) ||
          receipt.quantity < 0 ||
          receipt.quantity > allocation.quantity ||
          !receipt.condition)
      ) {
        throw new Error("Enter the received quantity and condition.");
      }
      if (
        nextStatus === "Received" &&
        receipt.condition === "Accepted after inspection" &&
        receipt.quantity === 0
      ) {
        throw new Error(
          "At least one portion must pass inspection before accepting the delivery.",
        );
      }

      const shortfall =
        nextStatus === "Delivered"
          ? Math.max(
              0,
              allocation.quantity -
                (allocation.receivedQuantity ?? allocation.quantity),
            )
          : 0;
      const next = {
        ...base,
        ngos:
          nextStatus === "Delivered" && shortfall > 0
            ? base.ngos.map((ngo) =>
                ngo.id === allocation.ngoId
                  ? {
                      ...ngo,
                      availableCapacity: Math.min(
                        ngo.capacity,
                        ngo.availableCapacity + shortfall,
                      ),
                    }
                  : ngo,
              )
            : base.ngos,
        deliveryPeople:
          nextStatus === "Delivered"
            ? base.deliveryPeople.map((person) =>
                person.id === allocation.deliveryPersonId
                  ? {
                      ...person,
                      status: "available",
                      isAvailable: true,
                      available: true,
                      locationNode:
                        allocation.route?.nodeIds?.at(-1) ?? person.locationNode,
                      currentCoords:
                        allocation.route?.points?.at(-1) ??
                        person.currentCoords,
                    }
                  : person,
              )
            : base.deliveryPeople,
        donations: base.donations.map((item) => {
          if (!idsMatch(item.id, donationId)) return item;
          const updated = {
            ...item,
            ...(shortfall > 0
              ? {
                  unallocatedQuantity:
                    (item.unallocatedQuantity || 0) + shortfall,
                  remainingPortions:
                    (item.unallocatedQuantity || 0) + shortfall,
                  unallocatedPortions:
                    (item.unallocatedQuantity || 0) + shortfall,
                }
              : {}),
            allocations: (item.allocations || []).map((entry) =>
              idsMatch(entry.id, allocationId)
                ? {
                    ...entry,
                    status: nextStatus,
                    etaMinutes:
                      nextStatus === "Picked Up" || nextStatus === "In Transit"
                        ? entry.route?.postPickupTravelMinutes ?? entry.etaMinutes
                        : ["Arrived", "Received", "Delivered"].includes(
                              nextStatus,
                            )
                          ? 0
                          : entry.etaMinutes,
                    etaAt:
                      nextStatus === "Picked Up" || nextStatus === "In Transit"
                        ? new Date(
                            Date.now() +
                              (entry.route?.postPickupTravelMinutes ??
                                entry.etaMinutes) *
                                60000,
                          ).toISOString()
                        : ["Arrived", "Received", "Delivered"].includes(
                              nextStatus,
                            )
                          ? new Date().toISOString()
                          : entry.etaAt,
                    workflowStatus:
                      nextStatus === "Picked Up" || nextStatus === "In Transit"
                        ? "IN_TRANSIT"
                        : nextStatus === "Delivered"
                          ? "DELIVERED"
                          : entry.workflowStatus,
                    reservationExpiresAt: null,
                    ...(receipt
                      ? {
                          receivedQuantity: receipt.quantity,
                          receivedCondition: receipt.condition,
                        }
                      : {}),
                  }
                : entry,
            ),
          };
          const description =
            nextStatus === "Received"
              ? `NGO recorded ${receipt.quantity} portions as ${receipt.condition}.`
              : nextStatus === "Delivered"
                ? `Delivery completed after NGO receipt confirmation.${shortfall > 0 ? ` ${shortfall} unreceived portions returned to the unallocated total.` : ""}`
                : `Delivery status updated to ${nextStatus}.`;
          return appendHistory(
            { ...updated, status: donationStatus(updated) },
            nextStatus,
            description,
          );
        }),
      };
      commitState(next);
      if (
        nextStatus === "Delivered" &&
        next.donations.some(
          (item) =>
            idsMatch(item.id, donationId) &&
            item.unallocatedQuantity > 0,
        )
      ) {
        await processPendingMatches(next);
      }
      return true;
    },
    [commitState, processPendingMatches],
  );

  const setActiveNgo = useCallback(
    (ngoId) => {
      const exists = stateRef.current.ngos.some(
        (ngo) => ngo.id === Number(ngoId),
      );
      if (!exists) throw new Error("Unknown simulation NGO.");
      commitState({ ...stateRef.current, activeNgoId: Number(ngoId) });
    },
    [commitState],
  );

  const setNgoAvailability = useCallback(
    async (ngoId, isAvailable) => {
      const base = isAvailable
        ? stateRef.current
        : releasePendingProposals(
            stateRef.current,
            "The NGO became unavailable; its pending proposals were released.",
            ngoId,
          );
      const next = {
        ...base,
        ngos: base.ngos.map((ngo) =>
          ngo.id === ngoId ? { ...ngo, isAvailable } : ngo,
        ),
      };
      commitState(next);
      await processPendingMatches(next);
    },
    [commitState, processPendingMatches],
  );

  const expireReservations = useCallback(async () => {
    const base = stateRef.current;
    const now = Date.now();
    const expired = base.donations.flatMap((donation) =>
      donation.allocations
        .filter(
          (allocation) =>
            allocation.status === "Matched" &&
            allocation.reservationExpiresAt &&
            Date.parse(allocation.reservationExpiresAt) <= now,
        )
        .map((allocation) => ({ donation, allocation })),
    );
    if (!expired.length) return;

    const expiredIds = new Set(expired.map(({ allocation }) => allocation.id));
    const next = {
      ...base,
      ngos: base.ngos.map((ngo) => ({
        ...ngo,
        availableCapacity: Math.min(
          ngo.capacity,
          ngo.availableCapacity +
            expired
              .filter(({ allocation }) => allocation.ngoId === ngo.id)
              .reduce(
                (total, { allocation }) => total + allocation.quantity,
                0,
              ),
        ),
      })),
      donations: base.donations.map((donation) => {
        const expiredForDonation = expired.filter(
          (item) => item.donation.id === donation.id,
        );
        if (!expiredForDonation.length) return donation;
        const updated = {
          ...donation,
          unallocatedQuantity:
            donation.unallocatedQuantity +
            expiredForDonation.reduce(
              (total, { allocation }) => total + allocation.quantity,
              0,
            ),
          excludedNgoIds: [
            ...new Set([
              ...(donation.excludedNgoIds || []),
              ...expiredForDonation.map(({ allocation }) => allocation.ngoId),
            ]),
          ],
          allocations: (donation.allocations || []).map((allocation) =>
            expiredIds.has(allocation.id)
              ? {
                  ...allocation,
                  status: "Reservation Expired",
                  reservationExpiresAt: null,
                }
              : allocation,
          ),
        };
        return appendHistory(
          { ...updated, status: donationStatus(updated) },
          "Reservation Expired",
          "Proposal timed out; capacity was released and the donation was rematched.",
        );
      }),
    };
    commitState(next);
    await processPendingMatches(next);
  }, [commitState, processPendingMatches]);

  useEffect(() => {
    if (!state.settings.proposalTimeoutMinutes) return undefined;
    const checkExpired = () => {
      expireReservations().catch((error) => {
        console.error("Could not expire FoodRescue reservations.", error);
        toast.error(`Reservation expiry failed: ${error.message}`);
      });
    };
    checkExpired();
    const timer = window.setInterval(checkExpired, 30000);
    return () => window.clearInterval(timer);
  }, [expireReservations, state.settings.proposalTimeoutMinutes]);

  const value = {
    ...state,
    mode: authUser?.role === "ngo" ? "ngo" : "donor",
    isMatching: isMatching || isHydratingEngineData,
    submitDonation,
    addFoodRule,
    removeFoodRule,
    setSafetyBuffer,
    setProposalTimeout,
    processPendingMatches,
    assignDeliveryPerson,
    manualOverrideAllocation,
    acceptPartialAllocation,
    rejectAllocation,
    advanceDelivery,
    setActiveNgo,
    setNgoAvailability,
  };

  return (
    <FoodRescueContext.Provider value={value}>
      {children}
    </FoodRescueContext.Provider>
  );
};

export default FoodRescueProvider;
