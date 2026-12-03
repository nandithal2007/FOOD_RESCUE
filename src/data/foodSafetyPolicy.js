const FOOD_CATEGORY_RULES = [
  { category: "rice", keywords: ["rice"] },
  { category: "biriyani", keywords: ["biriyani", "biryani"] },
  { category: "cooked meals", keywords: ["cooked meal", "meal", "cooked food"] },
  { category: "curries", keywords: ["curry", "curries", "gravy", "dal", "daal", "lentil"] },
  { category: "kachori", keywords: ["kachori"] },
  { category: "snacks", keywords: ["snack", "samosa", "pakora", "fried"] },
  { category: "bakery", keywords: ["bakery", "bread", "cake", "pastry"] },
  { category: "dairy", keywords: ["dairy", "milk", "curd", "yogurt", "paneer"] },
  { category: "sweets", keywords: ["sweet", "dessert", "laddu", "mithai"] },
  { category: "packaged", keywords: ["packaged", "sealed", "canned"] },
];

const STORAGE_ALIASES = new Map([
  ["ambient", "ambient"],
  ["room temperature", "ambient"],
  ["warm", "warm"],
  ["hot-held", "warm"],
  ["hot held", "warm"],
  ["refrigerated", "refrigerated"],
  ["refrigeration", "refrigerated"],
  ["chilled", "refrigerated"],
  ["cold", "refrigerated"],
  ["frozen", "refrigerated"],
]);

export const DEFAULT_FOOD_CATEGORY = "cooked meals";

export const normalizeFoodCategory = (foodType = "") => {
  const normalized = String(foodType).trim().toLowerCase();
  return (
    FOOD_CATEGORY_RULES.find((rule) =>
      rule.keywords.some((keyword) => normalized.includes(keyword)),
    )?.category || DEFAULT_FOOD_CATEGORY
  );
};

export const normalizeStorageCondition = (storageCondition = "") =>
  STORAGE_ALIASES.get(String(storageCondition).trim().toLowerCase()) ||
  "ambient";

export const createDefaultFoodRules = (now = new Date()) => {
  const reviewedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 366 * 24 * 60 * 60 * 1000).toISOString();
  let id = 100000;

  return FOOD_CATEGORY_RULES.flatMap((rule) =>
    ["ambient", "warm", "refrigerated"].map((storageCondition) => {
      const temperatureRanges = {
        ambient: { minimum: -50, maximum: 70 },
        warm: { minimum: 60, maximum: 100 },
        refrigerated: { minimum: -25, maximum: 5 },
      };
      const range = temperatureRanges[storageCondition];
      return {
        id: id++,
        foodType: rule.category,
        storageCondition,
        handlingRule:
          "Heuristic C-engine estimate based on category, storage, preparation time, and room temperature; inspect the food and conditions.",
        sourceReference:
          "FoodRescue illustrative estimate informed by general FSSAI/WHO food-safety principles; not an official source or certified shelf life.",
        version: "FoodRescue-estimate-1",
        reviewedBy: "FoodRescue demo policy",
        minimumTemperatureC: range.minimum,
        maximumTemperatureC: range.maximum,
        maximumHandlingMinutes: 0,
        reviewedAt,
        effectiveAt: reviewedAt,
        expiresAt,
        verified: false,
        isHeuristic: true,
        isDefault: true,
      };
    }),
  );
};

export const mergeFoodRules = (savedRules = []) => {
  const defaults = createDefaultFoodRules();
  const defaultKeys = new Set(
    defaults.map(
      (rule) => `${rule.foodType}|${rule.storageCondition}`,
    ),
  );
  const savedByKey = new Map(
    savedRules.map((rule) => [
      `${normalizeFoodCategory(rule.foodType)}|${normalizeStorageCondition(
        rule.storageCondition,
      )}`,
      rule,
    ]),
  );
  const mergedDefaults = defaults.map((rule) => {
    const saved = savedByKey.get(
      `${rule.foodType}|${rule.storageCondition}`,
    );
    return saved
      ? {
          ...rule,
          ...saved,
          foodType: rule.foodType,
          storageCondition: rule.storageCondition,
          isDefault: Boolean(saved.isDefault),
          isHeuristic: saved.isDefault
            ? true
            : Boolean(saved.isHeuristic),
          ...(saved.isDefault
            ? {
                minimumTemperatureC: rule.minimumTemperatureC,
                maximumTemperatureC: rule.maximumTemperatureC,
                maximumHandlingMinutes: rule.maximumHandlingMinutes,
                handlingRule: rule.handlingRule,
                reviewedAt: rule.reviewedAt,
                effectiveAt: rule.effectiveAt,
                expiresAt: rule.expiresAt,
                verified: false,
              }
            : {}),
        }
      : rule;
  });
  const customRules = savedRules.filter((rule) => {
    const key = `${normalizeFoodCategory(rule.foodType)}|${normalizeStorageCondition(
      rule.storageCondition,
    )}`;
    return !defaultKeys.has(key);
  });

  return [...mergedDefaults, ...customRules];
};
