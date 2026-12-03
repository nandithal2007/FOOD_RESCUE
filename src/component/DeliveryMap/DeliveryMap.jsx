import React, { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import DonationExpiry from "./DonationExpiry";
import { RVCE_COORDINATES } from "../../data/foodRescueSimulation";
import {
  deliveryPickupBufferMinutes,
  deliverySpeedKmh,
} from "../../utils/routePlanner";
import { getRoadRoute } from "../../utils/osrmRouting";

const markerIcon = (label, color) =>
  L.divIcon({
    className: "foodrescue-map-icon",
    html: `<span style="--marker-color:${color}">${label}</span>`,
    iconSize: [34, 40],
    iconAnchor: [17, 36],
  });

const pickupIcon = markerIcon("P", "#D4A359");
const ngoIcon = markerIcon("N", "#4ADE80");
const driverIcon = markerIcon("D", "#2563EB");
const campusIcon = markerIcon("RV", "#E5B869");

const earthRadiusKm = 6371;

const distanceBetween = (left, right) => {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(right.lat - left.lat);
  const longitudeDelta = radians(right.lng - left.lng);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(left.lat)) *
      Math.cos(radians(right.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const pointAtProgress = (points, progress) => {
  if (points.length < 2) return points[0] || null;
  const lengths = points.slice(1).map((point, index) =>
    distanceBetween(points[index], point),
  );
  const totalDistance = lengths.reduce((total, length) => total + length, 0);
  if (!totalDistance) return points[points.length - 1];

  let distanceRemaining = Math.min(1, Math.max(0, progress)) * totalDistance;
  for (let index = 0; index < lengths.length; index += 1) {
    if (distanceRemaining <= lengths[index] || index === lengths.length - 1) {
      const ratio = lengths[index]
        ? distanceRemaining / lengths[index]
        : 0;
      return {
        lat: points[index].lat + (points[index + 1].lat - points[index].lat) * ratio,
        lng: points[index].lng + (points[index + 1].lng - points[index].lng) * ratio,
      };
    }
    distanceRemaining -= lengths[index];
  }
  return points[points.length - 1];
};

const splitRouteAtProgress = (points, progress) => {
  if (points.length < 2) {
    return { travelledPoints: points, remainingPoints: points };
  }
  const fraction = Math.min(1, Math.max(0, progress));
  if (fraction <= 0) {
    return {
      travelledPoints: [points[0]],
      remainingPoints: points,
    };
  }
  if (fraction >= 1) {
    return {
      travelledPoints: points,
      remainingPoints: [points[points.length - 1]],
    };
  }

  const segmentLengths = points.slice(1).map((point, index) =>
    distanceBetween(points[index], point),
  );
  const targetDistance =
    segmentLengths.reduce((total, length) => total + length, 0) * fraction;
  let distanceCovered = 0;
  for (let index = 0; index < segmentLengths.length; index += 1) {
    const segmentEnd = distanceCovered + segmentLengths[index];
    if (targetDistance <= segmentEnd || index === segmentLengths.length - 1) {
      const segmentLength = segmentLengths[index];
      const segmentProgress = segmentLength
        ? (targetDistance - distanceCovered) / segmentLength
        : 0;
      const currentPoint = {
        lat:
          points[index].lat +
          (points[index + 1].lat - points[index].lat) * segmentProgress,
        lng:
          points[index].lng +
          (points[index + 1].lng - points[index].lng) * segmentProgress,
      };
      return {
        travelledPoints: [...points.slice(0, index + 1), currentPoint],
        remainingPoints: [currentPoint, ...points.slice(index + 1)],
      };
    }
    distanceCovered = segmentEnd;
  }
  return {
    travelledPoints: points,
    remainingPoints: [points[points.length - 1]],
  };
};

const FitRouteBounds = () => {
  const map = useMap();
  useEffect(() => {
    map.setView([RVCE_COORDINATES.lat, RVCE_COORDINATES.lng], 13, {
      animate: false,
    });
  }, [map]);
  return null;
};

const SvgRouteMap = ({
  points,
  pickup,
  destination,
  driverPoint,
  center,
  travelledPoints,
  remainingPoints,
  hasArrived,
}) => {
  const allPoints = [pickup, destination, driverPoint, center].filter(Boolean);
  if (!points.length || !allPoints.length) {
    return (
      <div className="grid h-full min-h-[300px] place-items-center text-sm text-[#A8B8B2]">
        Route coordinates are unavailable for this delivery.
      </div>
    );
  }
  const latitudes = allPoints.map((point) => point.lat);
  const longitudes = allPoints.map((point) => point.lng);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const project = (point) => ({
    x: 36 + ((point.lng - minLng) / (maxLng - minLng || 1)) * 568,
    y: 324 - ((point.lat - minLat) / (maxLat - minLat || 1)) * 288,
  });
  const travelledRoute = travelledPoints.map(project);
  const remainingRoute = remainingPoints.map(project);
  const point = project(driverPoint);
  const pickupPosition = project(pickup);
  const destinationPosition = project(destination);
  const campusPosition = project(center);

  return (
    <svg
      className="h-full min-h-[300px] w-full rounded-2xl bg-[#10231D]"
      viewBox="0 0 640 360"
      role="img"
      aria-label="Fallback route map showing pickup, driver, and NGO destination"
    >
      <defs>
        <pattern id="map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#CBD5E1" strokeOpacity=".7" />
        </pattern>
      </defs>
      <rect width="640" height="360" fill="#F3F4F6" />
      <rect width="640" height="360" fill="url(#map-grid)" />
      <polyline
        points={travelledRoute.map((item) => `${item.x},${item.y}`).join(" ")}
        fill="none"
        stroke="#6d28d9"
        strokeOpacity=".65"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {!hasArrived && remainingPoints.length > 1 && (
        <>
          <polyline
            points={remainingRoute.map((item) => `${item.x},${item.y}`).join(" ")}
            fill="none"
            stroke="#1e3a8a"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={remainingRoute.map((item) => `${item.x},${item.y}`).join(" ")}
            fill="none"
            stroke="#2563eb"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {points.map((item, index) => (
        <circle key={`route-${index}`} cx={item.x} cy={item.y} r="4" fill="#E5B869" />
      ))}
      <circle cx={pickupPosition.x} cy={pickupPosition.y} r="13" fill="#D4A359" />
      <text x={pickupPosition.x} y={pickupPosition.y + 5} textAnchor="middle" fill="#1E242B" fontSize="13" fontWeight="700">P</text>
      <circle cx={destinationPosition.x} cy={destinationPosition.y} r="13" fill="#4ADE80" />
      <text x={destinationPosition.x} y={destinationPosition.y + 5} textAnchor="middle" fill="#1E242B" fontSize="13" fontWeight="700">N</text>
      <circle cx={point.x} cy={point.y} r="10" fill="#FFFFFF" stroke="#1E242B" strokeWidth="4" />
      <circle cx={campusPosition.x} cy={campusPosition.y} r="17" fill="none" stroke="#E5B869" strokeDasharray="3 3" strokeWidth="2" />
      <text x={campusPosition.x + 14} y={campusPosition.y - 12} fill="#765D0B" fontSize="10" fontWeight="700">RVCE</text>
      <text x="24" y="338" fill="#59616A" fontSize="11">RVCE Bengaluru · simulated road route</text>
    </svg>
  );
};

const DeliveryMap = ({ donation, allocation, ngo, driver }) => {
  const [now, setNow] = useState(Date.now());
  const [manualProgress, setManualProgress] = useState(null);
  const [roadRoute, setRoadRoute] = useState(null);
  const route = allocation.route;
  const points = useMemo(() => route?.points || [], [route?.points]);
  const pickupIndex = route?.pickupIndex || 0;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const pickupPoint = points[pickupIndex];
    const destinationPoint = points[points.length - 1];
    setRoadRoute(null);
    if (!pickupPoint || !destinationPoint || points.length < 2) {
      return () => {
        active = false;
      };
    }

    getRoadRoute(
      pickupPoint,
      destinationPoint,
      driver.vehicle,
      driver.speedKmh,
    ).then((result) => {
      if (active) setRoadRoute(result);
    });
    return () => {
      active = false;
    };
  }, [
    driver.vehicle,
    driver.speedKmh,
    pickupIndex,
    points,
  ]);

  const trackingPoints = useMemo(() => {
    if (!roadRoute) return points;
    return roadRoute.points;
  }, [points, roadRoute]);
  const pickup = roadRoute ? trackingPoints[0] : trackingPoints[pickupIndex];
  const destination = trackingPoints[trackingPoints.length - 1];
  const speedKmh = deliverySpeedKmh(driver.vehicle, driver.speedKmh);
  const routeDistanceKm = roadRoute
    ? roadRoute.distanceKm
    : Number(route?.distanceKm || 0);
  const routeDurationMinutes = roadRoute
    ? roadRoute.durationMinutes
    : (routeDistanceKm / speedKmh) * 60;
  const plannedTravelMinutes = roadRoute
    ? Math.ceil(
        routeDurationMinutes +
          deliveryPickupBufferMinutes(driver.vehicle, "Delivery Assigned"),
      )
    : allocation.plannedTravelMinutes ?? allocation.etaMinutes;
  const elapsedProgress = useMemo(() => {
    if (["Arrived", "Delivered"].includes(allocation.status)) return 1;
    if (!allocation.assignedAt || !plannedTravelMinutes) return 0;
    return Math.min(
      1,
      Math.max(
        0,
        (now - Date.parse(allocation.assignedAt)) /
          (plannedTravelMinutes * 60000),
      ),
    );
  }, [
    allocation.assignedAt,
    allocation.status,
    now,
    plannedTravelMinutes,
  ]);
  const statusHasArrived = ["Arrived", "Delivered"].includes(allocation.status);
  const progress = statusHasArrived ? 1 : manualProgress ?? elapsedProgress;
  const progressPercent = progress * 100;
  const travelFraction = statusHasArrived
    ? 1
    : Math.min(Math.max(progressPercent, 0) / 100, 0.99);
  const distanceKm = Math.max(0, routeDistanceKm * (1 - travelFraction));
  const remainingMinutes =
    travelFraction >= 1
      ? 0
      : Math.ceil(
          routeDurationMinutes * (1 - travelFraction) +
            deliveryPickupBufferMinutes(driver.vehicle, allocation.status),
        );
  const hasArrived =
    statusHasArrived ||
    progressPercent >= 100 ||
    distanceKm <= 0;
  const displayDistanceKm = hasArrived ? 0 : distanceKm;
  const displayRemainingMinutes = hasArrived ? 0 : remainingMinutes;
  const effectiveFraction = hasArrived ? 1 : travelFraction;
  const driverPoint = pointAtProgress(
    trackingPoints,
    effectiveFraction,
  );
  const { travelledPoints, remainingPoints } = splitRouteAtProgress(
    trackingPoints,
    effectiveFraction,
  );
  const etaAt = new Date(now + remainingMinutes * 60000);
  const vehicleGlyph = /van|auto|car/i.test(driver.vehicle) ? "🚐" : "🛵";
  const [tilesFailed, setTilesFailed] = useState(false);
  const [tilesReady, setTilesReady] = useState(false);

  useEffect(() => {
    if (tilesFailed || tilesReady) return undefined;
    const timer = window.setTimeout(() => setTilesFailed(true), 5000);
    return () => window.clearTimeout(timer);
  }, [tilesFailed, tilesReady]);

  if (!route || trackingPoints.length < 2 || !pickup || !destination) {
    return (
      <div className="rounded-2xl border border-[#D4A359]/15 bg-[#183029] p-5 text-sm text-[#A8B8B2]">
        A driver route is not available for this allocation yet.
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#D4A359]/20 bg-[#183029]">
      {!tilesFailed ? (
        <MapContainer
          center={[RVCE_COORDINATES.lat, RVCE_COORDINATES.lng]}
          zoom={13}
          scrollWheelZoom
          className="h-[320px] w-full sm:h-[390px]"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{
              tileerror: () => setTilesFailed(true),
              tileload: () => setTilesReady(true),
            }}
          />
          <FitRouteBounds />
          {travelledPoints.length > 1 && (
            <Polyline
              positions={travelledPoints.map((item) => [item.lat, item.lng])}
              pathOptions={{
                color: "#6d28d9",
                weight: 5,
                opacity: 0.65,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          )}
          {!hasArrived && remainingPoints.length > 1 && (
            <>
              <Polyline
                positions={remainingPoints.map((item) => [item.lat, item.lng])}
                pathOptions={{
                  color: "#1e3a8a",
                  weight: 10,
                  opacity: 0.95,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
              <Polyline
                positions={remainingPoints.map((item) => [item.lat, item.lng])}
                pathOptions={{
                  color: "#2563eb",
                  weight: 6,
                  opacity: 0.95,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            </>
          )}
          {driverPoint && (
            <Marker
              position={[driverPoint.lat, driverPoint.lng]}
              icon={driverIcon}
              zIndexOffset={hasArrived ? 2000 : 1000}
            >
              <Tooltip
                permanent
                direction="top"
                offset={[0, -8]}
                className="route-callout-tooltip"
              >
                {hasArrived
                  ? "Arrived · 0 min · 0.0 km"
                  : `${vehicleGlyph} ${displayRemainingMinutes} min · ${displayDistanceKm.toFixed(1)} km`}
              </Tooltip>
              <Popup>{driver.name} · {allocation.status}</Popup>
            </Marker>
          )}
          <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon}>
            <Popup>Pickup · {donation.location}</Popup>
          </Marker>
          <Marker
            position={[destination.lat, destination.lng]}
            icon={ngoIcon}
          >
            <Popup>Drop-off · {ngo.name}</Popup>
          </Marker>
          <Marker
            position={[RVCE_COORDINATES.lat, RVCE_COORDINATES.lng]}
            icon={campusIcon}
          >
            <Popup>RV College of Engineering · Bengaluru</Popup>
          </Marker>
        </MapContainer>
      ) : (
        <div className="h-[320px] sm:h-[390px]">
          <SvgRouteMap
            points={trackingPoints}
            pickup={pickup}
            destination={destination}
            driverPoint={driverPoint}
            center={RVCE_COORDINATES}
            travelledPoints={travelledPoints}
            remainingPoints={remainingPoints}
            hasArrived={hasArrived}
          />
          <p className="px-4 pb-3 text-xs text-[#A8B8B2]">
            Map tiles are unavailable; showing the route on the offline map.
          </p>
        </div>
      )}

      <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A8B8B2]">
            Delivery in progress
          </p>
          <p className="mt-1 text-lg font-semibold text-[#F5F3EE]">
            {driver.name} · {driver.vehicle}
          </p>
          <p className="mt-1 text-sm text-[#A8B8B2]">
            {allocation.status} · {displayDistanceKm.toFixed(1)} km remaining
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A8B8B2]">
            Estimated NGO arrival
          </p>
          <p className="mt-1 font-editorial text-2xl text-[#E5B869]">
            {hasArrived
              ? "Arrived"
              : etaAt.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
          </p>
          <p className="mt-1 text-sm text-[#A8B8B2]">
            {hasArrived
              ? "Arrived · 0 min remaining"
              : `About ${displayRemainingMinutes} min remaining`}
          </p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A8B8B2]">
            Food expiration
          </p>
          <div className="mt-2">
            <DonationExpiry expiresAt={donation.expiresAt} />
          </div>
        </div>
        <label className="grid gap-2 text-xs text-[#A8B8B2] sm:col-span-2">
          Simulate driver movement
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(progress * 100)}
            onChange={(event) => setManualProgress(Number(event.target.value) / 100)}
            aria-label={`Simulated progress for ${driver.name}`}
            className="range range-warning range-xs"
          />
        </label>
        {manualProgress !== null && (
          <button
            type="button"
            onClick={() => setManualProgress(null)}
            className="btn btn-ghost btn-xs w-fit text-[#E5B869] sm:col-span-2"
          >
            Resume live progress
          </button>
        )}
      </div>
    </section>
  );
};

export default DeliveryMap;
