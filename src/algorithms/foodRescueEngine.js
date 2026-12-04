import createFoodRescueEngine from "./foodRescueEngine.mjs";

const donationBytes = 56;
const ngoBytes = 24;
const ruleBytes = 72;
const roadBytes = 24;
const donationResultBytes = 32;
const candidateResultBytes = 20;
const foodWindowCategoryNames = [
  "rice_grains",
  "curries_dal",
  "dairy_sweets",
  "rotis_bread",
  "dry_snacks",
];
const bengaluruUtcOffsetMinutes = 330;

let enginePromise;

const getEngine = () => {
  if (!enginePromise) {
    enginePromise = createFoodRescueEngine({
      locateFile: () => new URL("./foodRescueEngine.wasm", import.meta.url).href,
    });
  }
  return enginePromise;
};

const finiteMinutes = (value) => {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed / 60000 : Number.NaN;
};

const isValidClockTime = (value) =>
  typeof value === "string" &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

const nonNegativeInteger = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};

export const normalizeNgoForMatching = (ngo = {}, defaults = {}) => {
  const source = ngo || {};
  const declaredCapacity = nonNegativeInteger(source.capacity);
  const declaredAvailableCapacity = nonNegativeInteger(
    source.availableCapacity,
  );
  const defaultCapacity =
    nonNegativeInteger(defaults.capacity) ?? 80;
  const capacity =
    declaredCapacity ??
    declaredAvailableCapacity ??
    defaultCapacity;
  const availableCapacity = Math.min(
    capacity,
    declaredAvailableCapacity ?? capacity,
  );
  const availability = source.isAvailable ?? source.available;
  const isAvailable =
    availability === undefined || availability === null
      ? defaults.isAvailable ?? true
      : availability === true ||
        availability === 1 ||
        String(availability).toLowerCase() === "true";

  return {
    ...defaults,
    ...source,
    capacity,
    availableCapacity,
    openingTime: isValidClockTime(source.openingTime)
      ? source.openingTime
      : isValidClockTime(defaults.openingTime)
        ? defaults.openingTime
        : "08:00",
    closingTime: isValidClockTime(source.closingTime)
      ? source.closingTime
      : isValidClockTime(defaults.closingTime)
        ? defaults.closingTime
        : "21:30",
    isAvailable,
  };
};

const openingMinute = (value, fallback) => {
  const time = isValidClockTime(value) ? value : fallback;
  const [hours, minutes] = time.split(":").map(Number);
  return (
    (hours * 60 + minutes - bengaluruUtcOffsetMinutes + 1440) % 1440
  );
};

const allocate = (module, bytes, allocations) => {
  const pointer = module._malloc(Math.max(bytes, 1));
  if (!pointer) {
    throw new Error("Unable to allocate memory for the matching engine.");
  }
  allocations.push(pointer);
  return pointer;
};

const writeString = (module, value, allocations) => {
  const text = String(value ?? "");
  const bytes = new TextEncoder().encode(text).length + 1;
  const pointer = allocate(module, bytes, allocations);
  module.stringToUTF8(text, pointer, bytes);
  return pointer;
};

export async function matchDonations({
  donations,
  ngos,
  foodRules,
  roads,
  locationCount,
  nowMinutes = Date.now() / 60000,
  safetyBufferMinutes,
}) {
  const module = await getEngine();
  const allocations = [];
  const donationCount = donations.length;
  const normalizedNgos = ngos.map((ngo) => normalizeNgoForMatching(ngo));
  const ngoCount = normalizedNgos.length;
  const ruleCount = foodRules.length;
  const roadCount = roads.length;
  const donationPointer = allocate(
    module,
    donationCount * donationBytes,
    allocations,
  );
  const ngoPointer = allocate(module, ngoCount * ngoBytes, allocations);
  const rulePointer = allocate(module, ruleCount * ruleBytes, allocations);
  const roadPointer = allocate(module, roadCount * roadBytes, allocations);
  const donationResultPointer = allocate(
    module,
    donationCount * donationResultBytes,
    allocations,
  );
  const candidateResultPointer = allocate(
    module,
    donationCount * ngoCount * candidateResultBytes,
    allocations,
  );
  const excludedNgoIds = donations.map((donation) =>
    Array.isArray(donation.excludedNgoIds) ? donation.excludedNgoIds : [],
  );
  const excludedNgoPointers = excludedNgoIds.map((ids) =>
    allocate(module, ids.length * 4, allocations),
  );
  const donationStrings = donations.map((donation) => ({
    foodType: writeString(module, donation.foodType, allocations),
    storageCondition: writeString(
      module,
      donation.storageCondition,
      allocations,
    ),
    storageState: writeString(
      module,
      donation.storageState || donation.storageCondition,
      allocations,
    ),
    foodCategory: writeString(
      module,
      donation.foodCategory || donation.foodType,
      allocations,
    ),
  }));
  const ruleStrings = foodRules.map((rule) => ({
    foodType: writeString(module, rule.foodType, allocations),
    storageCondition: writeString(
      module,
      rule.storageCondition,
      allocations,
    ),
    handlingRule: writeString(module, rule.handlingRule, allocations),
    sourceReference: writeString(module, rule.sourceReference, allocations),
    version: writeString(module, rule.version, allocations),
    reviewedBy: writeString(module, rule.reviewedBy, allocations),
  }));
  const view = () => new DataView(module.HEAPU8.buffer);

  try {
    excludedNgoIds.forEach((ids, index) => {
      if (ids.length) {
        module.HEAP32.set(ids, excludedNgoPointers[index] / 4);
      }
    });
    let data = view();
    donations.forEach((donation, index) => {
      const base = donationPointer + index * donationBytes;
      data.setInt32(base, donation.id, true);
      data.setInt32(base + 4, donation.quantity, true);
      data.setInt32(base + 8, donation.locationNode, true);
      data.setInt32(base + 12, Number.isFinite(donation.temperatureC), true);
      data.setFloat64(base + 16, finiteMinutes(donation.preparedAt), true);
      data.setFloat64(
        base + 24,
        Number.isFinite(donation.temperatureC)
          ? donation.temperatureC
          : Number.NaN,
        true,
      );
      data.setInt32(base + 32, donationStrings[index].foodType, true);
      data.setInt32(base + 36, donationStrings[index].storageCondition, true);
      data.setInt32(base + 40, excludedNgoPointers[index], true);
      data.setInt32(base + 44, excludedNgoIds[index].length, true);
      data.setInt32(base + 48, donationStrings[index].storageState, true);
      data.setInt32(base + 52, donationStrings[index].foodCategory, true);
    });

    data = view();
    normalizedNgos.forEach((ngo, index) => {
      const base = ngoPointer + index * ngoBytes;
      data.setInt32(base, ngo.id, true);
      data.setInt32(base + 4, ngo.locationNode, true);
      data.setInt32(base + 8, ngo.availableCapacity, true);
      data.setInt32(base + 12, openingMinute(ngo.openingTime, "08:00"), true);
      data.setInt32(base + 16, openingMinute(ngo.closingTime, "21:30"), true);
      data.setInt32(base + 20, Number(ngo.isAvailable), true);
    });

    data = view();
    foodRules.forEach((rule, index) => {
      const base = rulePointer + index * ruleBytes;
      data.setInt32(base, ruleStrings[index].foodType, true);
      data.setInt32(base + 4, ruleStrings[index].storageCondition, true);
      data.setInt32(base + 8, ruleStrings[index].handlingRule, true);
      data.setInt32(base + 12, ruleStrings[index].sourceReference, true);
      data.setInt32(base + 16, ruleStrings[index].version, true);
      data.setInt32(base + 20, ruleStrings[index].reviewedBy, true);
      data.setFloat64(base + 24, rule.minimumTemperatureC, true);
      data.setFloat64(base + 32, rule.maximumTemperatureC, true);
      data.setFloat64(base + 40, finiteMinutes(rule.reviewedAt), true);
      data.setFloat64(base + 48, finiteMinutes(rule.effectiveAt), true);
      data.setFloat64(base + 56, finiteMinutes(rule.expiresAt), true);
      data.setInt32(base + 64, rule.maximumHandlingMinutes, true);
      data.setInt32(
        base + 68,
        // The C engine treats nonzero as eligible; the context separately gates
        // heuristic estimates behind an explicit NGO override at dispatch.
        rule.isHeuristic ? 2 : Number(rule.verified),
        true,
      );
    });

    data = view();
    roads.forEach((road, index) => {
      const base = roadPointer + index * roadBytes;
      data.setInt32(base, road.from, true);
      data.setInt32(base + 4, road.to, true);
      data.setInt32(base + 8, road.travelMinutes, true);
      data.setFloat64(base + 16, Number(road.distanceKm), true);
    });

    const result = module._run_matching(
      donationPointer,
      donationCount,
      ngoPointer,
      ngoCount,
      rulePointer,
      ruleCount,
      roadPointer,
      roadCount,
      locationCount,
      nowMinutes,
      Number.isFinite(safetyBufferMinutes) ? safetyBufferMinutes : -1,
      donationResultPointer,
      candidateResultPointer,
    );
    if (result !== 0) {
      throw new Error(`The matching engine failed with code ${result}.`);
    }

    data = view();
    const donationResults = donations.map((donation, index) => {
      const base = donationResultPointer + index * donationResultBytes;
      return {
        donationId: data.getInt32(base, true),
        status: data.getInt32(base + 4, true),
        reason: data.getInt32(base + 8, true),
        unallocatedQuantity: data.getInt32(base + 12, true),
        deadlineAtMinutes: data.getFloat64(base + 16, true),
        estimatedExpiryAtMinutes: data.getFloat64(base + 24, true),
      };
    });
    const candidates = donations.flatMap((donation, donationIndex) =>
      normalizedNgos.map((ngo, ngoIndex) => {
        const base =
          candidateResultPointer +
          (donationIndex * ngoCount + ngoIndex) * candidateResultBytes;
        return {
          donationId: data.getInt32(base, true),
          ngoId: data.getInt32(base + 4, true),
          reason: data.getInt32(base + 8, true),
          travelMinutes: data.getInt32(base + 12, true),
          allocatedQuantity: data.getInt32(base + 16, true),
        };
      }),
    );

    return { donationResults, candidates };
  } finally {
    allocations.forEach((pointer) => module._free(pointer));
  }
}

export async function estimateFoodWindow({
  foodCategory,
  storageState,
  preparedAt,
  ambientTempC = Number.NaN,
  now = Date.now(),
}) {
  const preparedAtMs = Date.parse(preparedAt);
  if (!Number.isFinite(preparedAtMs) || !Number.isFinite(now)) {
    throw new Error("Provide a valid preparation time for the estimate.");
  }
  const temperature =
    ambientTempC === null || String(ambientTempC).trim() === ""
      ? Number.NaN
      : Number(ambientTempC);
  const module = await getEngine();
  const allocations = [];
  try {
    const categoryPointer = writeString(module, foodCategory, allocations);
    const storagePointer = writeString(module, storageState, allocations);
    const expiryPointer = allocate(module, 8, allocations);
    const safeHoursPointer = allocate(module, 8, allocations);
    const remainingHoursPointer = allocate(module, 8, allocations);
    const urgencyPointer = allocate(module, 4, allocations);
    const categoryIdPointer = allocate(module, 4, allocations);
    const result = module._estimate_food_window(
      categoryPointer,
      storagePointer,
      preparedAtMs,
      temperature,
      now,
      expiryPointer,
      safeHoursPointer,
      remainingHoursPointer,
      urgencyPointer,
      categoryIdPointer,
    );
    if (result !== 0) {
      throw new Error("The C engine could not estimate this food window.");
    }
    const data = new DataView(module.HEAPU8.buffer);
    const expiryAt = data.getFloat64(expiryPointer, true);
    return {
      foodCategory:
        foodWindowCategoryNames[data.getInt32(categoryIdPointer, true)] ??
        "rice_grains",
      storageState,
      totalSafeHours: data.getFloat64(safeHoursPointer, true),
      estimatedExpiryAt: new Date(expiryAt).toISOString(),
      remainingHours: data.getFloat64(remainingHoursPointer, true),
      urgency:
        ["critical", "moderate", "stable"][
          data.getInt32(urgencyPointer, true)
        ] || "stable",
    };
  } finally {
    allocations.forEach((pointer) => module._free(pointer));
  }
}

export async function findShortestRoute({
  sourceId,
  destinationId,
  roads,
  locationCount,
}) {
  const module = await getEngine();
  const allocations = [];
  const roadPointer = allocate(module, roads.length * 24, allocations);
  const pathPointer = allocate(module, locationCount * 4, allocations);
  const pathCountPointer = allocate(module, 4, allocations);
  const travelMinutesPointer = allocate(module, 4, allocations);
  const distanceKmPointer = allocate(module, 8, allocations);
  try {
    const data = new DataView(module.HEAPU8.buffer);
    roads.forEach((road, index) => {
      const base = roadPointer + index * 24;
      data.setInt32(base, road.from, true);
      data.setInt32(base + 4, road.to, true);
      data.setInt32(base + 8, road.travelMinutes, true);
      data.setFloat64(base + 16, Number(road.distanceKm), true);
    });
    const result = module._find_shortest_route(
      roadPointer,
      roads.length,
      locationCount,
      sourceId,
      destinationId,
      pathPointer,
      locationCount,
      pathCountPointer,
      travelMinutesPointer,
      distanceKmPointer,
    );
    if (result < 0) {
      throw new Error(`The C route engine failed with code ${result}.`);
    }
    if (result === 0) return null;

    const output = new DataView(module.HEAPU8.buffer);
    const pathCount = output.getInt32(pathCountPointer, true);
    const nodeIds = Array.from({ length: pathCount }, (_, index) =>
      output.getInt32(pathPointer + index * 4, true),
    );
    return {
      nodeIds,
      travelMinutes: output.getInt32(travelMinutesPointer, true),
      distanceKm: output.getFloat64(distanceKmPointer, true),
    };
  } finally {
    allocations.forEach((pointer) => module._free(pointer));
  }
}
