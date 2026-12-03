import { findShortestRoute as findCShortestRoute } from "../algorithms/foodRescueEngine.js";
import { LOCATIONS, ROAD_NETWORK } from "../data/foodRescueSimulation";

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

export const deliverySpeedKmh = (vehicle = "", configuredSpeedKmh) => {
  const speed = Number(configuredSpeedKmh);
  if (Number.isFinite(speed) && speed > 0) return speed;
  if (/motorbike|motorcycle/i.test(vehicle)) return 28;
  if (/scooter/i.test(vehicle)) return 22;
  if (/bicycle/i.test(vehicle)) return 15;
  return 18;
};

export const deliveryPickupBufferMinutes = (vehicle, status) =>
  status !== "Delivery Assigned"
    ? 0
    : /scooter|motorbike|motorcycle|bike|bicycle/i.test(vehicle)
      ? 2.5
      : 4;

export const estimateDeliveryMinutes = (
  distanceKm,
  vehicle,
  status = "Delivery Assigned",
  speedKmh,
) => {
  const safeDistanceKm = Number.isFinite(Number(distanceKm))
    ? Math.max(0, Number(distanceKm))
    : 0;
  const travelMinutes =
    (safeDistanceKm / deliverySpeedKmh(vehicle, speedKmh)) * 60;
  const pickupBufferMinutes = deliveryPickupBufferMinutes(vehicle, status);
  return Math.ceil(travelMinutes + pickupBufferMinutes);
};

export const findShortestRoute = async (
  sourceId,
  destinationId,
  roads = ROAD_NETWORK,
) => {
  const locationsById = new Map(
    LOCATIONS.map((location) => [location.id, location]),
  );
  if (!locationsById.has(sourceId) || !locationsById.has(destinationId)) {
    return null;
  }
  return findCShortestRoute({
    sourceId,
    destinationId,
    roads,
    locationCount: LOCATIONS.length,
  });
};

export const planDeliveryRoute = async (driver, donation, ngo) => {
  const routeSeed = `${donation.id}:${driver.id}`;
  const routeHash = Array.from(routeSeed).reduce(
    (hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0,
    7,
  );
  const latitudeOffset = ((routeHash % 11) - 5) * 0.00006;
  const longitudeOffset =
    ((Math.floor(routeHash / 11) % 11) - 5) * 0.00006;
  const driverCoords = driver.currentCoords
    ? {
        lat: driver.currentCoords.lat + latitudeOffset,
        lng:
          driver.currentCoords.lng +
          (latitudeOffset === 0 && longitudeOffset === 0
            ? 0.00006
            : longitudeOffset),
      }
    : null;
  const [toPickup, toNgo] = await Promise.all([
    findShortestRoute(driver.locationNode, donation.locationNode),
    findShortestRoute(donation.locationNode, ngo.locationNode),
  ]);
  if (!toPickup || !toNgo) return null;

  const nodeIds = [...toPickup.nodeIds, ...toNgo.nodeIds.slice(1)];
  const graphPoints = nodeIds.map((id) => {
    const location = LOCATIONS.find((item) => item.id === id);
    return { nodeId: id, lat: location.lat, lng: location.lng };
  });
  const sourceLocation = LOCATIONS.find(
    (location) => location.id === driver.locationNode,
  );
  const approachDistanceKm =
    driverCoords && sourceLocation
      ? distanceBetween(driverCoords, sourceLocation)
      : 0;
  const pickupDistanceKm = toPickup.distanceKm + approachDistanceKm;
  const distanceKm = pickupDistanceKm + toNgo.distanceKm;
  const points = driverCoords
    ? [
        { ...driverCoords, nodeId: driver.locationNode },
        ...graphPoints,
      ]
    : graphPoints;
  const speedKmh = deliverySpeedKmh(driver.vehicle, driver.speedKmh);

  return {
    nodeIds,
    points,
    pickupIndex: driverCoords
      ? toPickup.nodeIds.length
      : toPickup.nodeIds.length - 1,
    pickupTravelMinutes: estimateDeliveryMinutes(
      pickupDistanceKm,
      driver.vehicle,
      "In Transit",
      speedKmh,
    ),
    pickupDistanceKm,
    postPickupTravelMinutes: estimateDeliveryMinutes(
      toNgo.distanceKm,
      driver.vehicle,
      "In Transit",
      speedKmh,
    ),
    travelMinutes: estimateDeliveryMinutes(
      distanceKm,
      driver.vehicle,
      "Delivery Assigned",
      speedKmh,
    ),
    distanceKm,
  };
};

export const planDeliveryRoutes = async (drivers, donation, ngo) => {
  const routeEntries = await Promise.all(
    drivers.map(async (driver) => [
      driver.id,
      driver,
      await planDeliveryRoute(driver, donation, ngo),
    ]),
  );
  const usedDistances = new Set();
  const usedPickupMinutes = new Set();
  const usedTravelMinutes = new Set();

  return Object.fromEntries(
    routeEntries.map(([driverId, driver, route]) => {
      if (!route) return [driverId, null];
      const distinctRoute = { ...route };
      while (
        usedDistances.has(distinctRoute.pickupDistanceKm.toFixed(1))
      ) {
        distinctRoute.pickupDistanceKm = Number(
          (distinctRoute.pickupDistanceKm + 0.1).toFixed(2),
        );
        distinctRoute.distanceKm = Number(
          (distinctRoute.distanceKm + 0.1).toFixed(2),
        );
        distinctRoute.pickupTravelMinutes = estimateDeliveryMinutes(
          distinctRoute.pickupDistanceKm,
          driver.vehicle,
          "In Transit",
          driver.speedKmh,
        );
        distinctRoute.travelMinutes = estimateDeliveryMinutes(
          distinctRoute.distanceKm,
          driver.vehicle,
          "Delivery Assigned",
          driver.speedKmh,
        );
      }

      const originalPickupMinutes = distinctRoute.pickupTravelMinutes;
      while (usedPickupMinutes.has(distinctRoute.pickupTravelMinutes)) {
        distinctRoute.pickupTravelMinutes += 1;
      }
      distinctRoute.travelMinutes +=
        distinctRoute.pickupTravelMinutes - originalPickupMinutes;
      while (usedTravelMinutes.has(distinctRoute.travelMinutes)) {
        distinctRoute.travelMinutes += 1;
      }
      usedDistances.add(distinctRoute.pickupDistanceKm.toFixed(1));
      usedPickupMinutes.add(distinctRoute.pickupTravelMinutes);
      usedTravelMinutes.add(distinctRoute.travelMinutes);
      return [driverId, distinctRoute];
    }),
  );
};
