import { deliverySpeedKmh } from "./routePlanner";

const SESSION_CACHE_KEY = "foodrescue.osrm.routes.v1";
const routeCache = new Map();
const pendingRoutes = new Map();

const coordinateKey = (point) =>
  `${Number(point.lat).toFixed(6)},${Number(point.lng).toFixed(6)}`;

const cacheKeyFor = (start, end) =>
  `${coordinateKey(start)};${coordinateKey(end)}`;

const readSessionCache = (key) => {
  try {
    const cache = JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY) || "{}");
    return cache[key] || null;
  } catch {
    return null;
  }
};

const writeSessionCache = (key, value) => {
  try {
    const cache = JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY) || "{}");
    cache[key] = value;
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // The in-memory cache remains available when session storage is disabled.
  }
};

const toPoints = (coordinates) =>
  coordinates
    .filter(
      (coordinate) =>
        Array.isArray(coordinate) &&
        Number.isFinite(coordinate[0]) &&
        Number.isFinite(coordinate[1]),
    )
    .map(([lng, lat]) => ({ lat, lng }));

const parseRoute = (route) => {
  const points = toPoints(route?.geometry?.coordinates || []);
  const distanceKm = Number(route?.distance) / 1000;
  const durationMinutes = Number(route?.duration) / 60;
  if (
    points.length < 2 ||
    !Number.isFinite(distanceKm) ||
    !Number.isFinite(durationMinutes)
  ) {
    return null;
  }
  return { points, distanceKm, durationMinutes };
};

const loadRoadGeometry = async (start, end, key) => {
  const cached = routeCache.get(key) || readSessionCache(key);
  if (cached) {
    routeCache.set(key, cached);
    return cached;
  }
  if (pendingRoutes.has(key)) return pendingRoutes.get(key);

  const request = (async () => {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${start.lng},${start.lat};${end.lng},${end.lat}` +
      "?overview=full&geometries=geojson&alternatives=true";
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`OSRM routing failed with HTTP ${response.status}.`);
      }
      const data = await response.json();
      if (data.code !== "Ok" || !Array.isArray(data.routes) || !data.routes[0]) {
        throw new Error("OSRM did not return a usable road route.");
      }
      const primary = parseRoute(data.routes[0]);
      if (!primary) throw new Error("OSRM returned invalid route geometry.");
      const route = {
        ...primary,
        alternatives: data.routes
          .slice(1)
          .map(parseRoute)
          .filter(Boolean)
          .map((alternative) => alternative.points),
      };
      routeCache.set(key, route);
      writeSessionCache(key, route);
      return route;
    } finally {
      window.clearTimeout(timeoutId);
    }
  })()
    .catch((error) => {
      console.warn("Using the simulated delivery route because OSRM is unavailable.", error);
      return null;
    })
    .finally(() => pendingRoutes.delete(key));
  pendingRoutes.set(key, request);
  return request;
};

export const getRoadRoute = async (start, end, vehicle, configuredSpeedKmh) => {
  const key = cacheKeyFor(start, end);
  const roadRoute = await loadRoadGeometry(start, end, key);
  if (!roadRoute) return null;

  const speedKmh = deliverySpeedKmh(vehicle, configuredSpeedKmh);
  const vehicleAdjustedDuration = roadRoute.durationMinutes * (18 / speedKmh);
  const minimumTravelDuration = (roadRoute.distanceKm / speedKmh) * 60;

  return {
    ...roadRoute,
    durationMinutes: Math.ceil(
      Math.max(vehicleAdjustedDuration, minimumTravelDuration),
    ),
  };
};
