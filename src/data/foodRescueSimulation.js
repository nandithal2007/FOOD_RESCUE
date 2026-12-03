export const RVCE_COORDINATES = { lat: 12.9237, lng: 77.4987 };

export const PICKUP_LOCATIONS = [
  {
    id: 0,
    name: "RVCE Main Canteen & Food Court",
    lat: 12.9237,
    lng: 77.4987,
  },
  {
    id: 1,
    name: "RVCE Cauvery & Krishna Hostel Mess",
    lat: 12.9225,
    lng: 77.5002,
  },
  {
    id: 2,
    name: "Pattanagere Metro Station Hub",
    lat: 12.9248,
    lng: 77.5065,
  },
  {
    id: 3,
    name: "Rajarajeshwari Nagar (RR Nagar) Community Kitchen",
    lat: 12.9279,
    lng: 77.515,
  },
  {
    id: 4,
    name: "Kengeri Satellite Town Food Hub",
    lat: 12.9141,
    lng: 77.4845,
  },
];

export const NGO_LOCATIONS = [
  {
    id: 5,
    name: "Kengeri Annapoorna Seva Trust",
    lat: 12.9125,
    lng: 77.486,
  },
  {
    id: 6,
    name: "RR Nagar Arogya & Meal Shelter",
    lat: 12.9288,
    lng: 77.5182,
  },
  {
    id: 7,
    name: "Nayandahalli Community Food Bank",
    lat: 12.9415,
    lng: 77.5256,
  },
  {
    id: 8,
    name: "Uttarahalli Hope Kitchen",
    lat: 12.9068,
    lng: 77.5402,
  },
];

export const LOCATIONS = [...PICKUP_LOCATIONS, ...NGO_LOCATIONS];

// Road estimates are simulated Bengaluru surface-road distances and travel times.
export const ROAD_NETWORK = [
  { from: 0, to: 1, distanceKm: 0.25, travelMinutes: 4 },
  { from: 0, to: 2, distanceKm: 1.1, travelMinutes: 8 },
  { from: 1, to: 2, distanceKm: 0.85, travelMinutes: 7 },
  { from: 2, to: 3, distanceKm: 1.2, travelMinutes: 10 },
  { from: 3, to: 6, distanceKm: 0.45, travelMinutes: 5 },
  { from: 3, to: 7, distanceKm: 2.4, travelMinutes: 16 },
  { from: 6, to: 7, distanceKm: 2.1, travelMinutes: 15 },
  { from: 0, to: 4, distanceKm: 2.3, travelMinutes: 14 },
  { from: 1, to: 4, distanceKm: 2.5, travelMinutes: 15 },
  { from: 4, to: 5, distanceKm: 0.3, travelMinutes: 4 },
  { from: 5, to: 0, distanceKm: 2.1, travelMinutes: 13 },
  { from: 5, to: 8, distanceKm: 6.4, travelMinutes: 27 },
  { from: 6, to: 8, distanceKm: 4.2, travelMinutes: 20 },
  { from: 7, to: 8, distanceKm: 5.2, travelMinutes: 24 },
];
