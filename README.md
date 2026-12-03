# FoodRescue

FoodRescue is a React/Vite food-rescue simulation with separate Food Donor and
NGO modes. The active mode and simulation workflow are stored in browser
`localStorage`. This is frontend-only isolation; it does not authorize or
secure any external service.

## Run locally

```sh
npm install
npm run dev
```

The browser calls the custom C engine compiled to WebAssembly. Rebuild the
generated engine after changing its C source; this requires the Emscripten SDK:

```sh
npm run build:engine
npm run build
```

The native C invariants can be checked on Windows with MinGW GCC:

```powershell
gcc -std=c11 -Wall -Wextra -Wpedantic -DFOOD_RESCUE_TEST src/algorithms/foodRescueEngine.c -lm -o food-rescue-engine-test.exe
.\food-rescue-engine-test.exe
```

## Simulation and algorithms

- C computes the illustrative category/storage food window and deadline,
  performs food-rule hash lookups, prioritizes deadlines with a binary min-heap,
  and runs Dijkstra on an adjacency-list graph. It returns route paths and sorts
  feasible NGOs with a custom O(N log N) merge sort before greedy allocation.
  Tie-breakers are ETA ascending, available capacity descending, then NGO ID
  ascending. Partial quantities, unallocated remainder, and rejection reasons
  remain visible.
- Food-window values are heuristic decision support, not FSSAI/WHO-certified
  shelf-life limits or a safety guarantee. NGOs must inspect food at collection
  and receipt. The room-temperature estimate uses the entered temperature;
  fridge/freezer estimates use their selected storage state.
- NGOs, delivery people, locations, capacities, opening hours, and route times
  are simulated local data, not live navigation or traffic. Driver route
  geometry is reconstructed from the C engine's returned node path.
- The default food-rule catalog contains illustrative heuristic entries, not
  verified safety guidance. The configurable safety buffer is a project policy
  (initially zero minutes), not an official FSSAI value. User-entered verified
  rules require source, version, reviewer, temperature range, and date metadata.
- Matching proposals reserve simulated capacity. NGO rejection releases it and
  triggers rematching. An optional, unset-by-default proposal timeout can
  expire pending reservations while the app is open; timed-out NGOs are skipped
  when the donation is rematched. NGOs can assign an available delivery person,
  record pickup/transit/arrival, confirm received quantity and condition, and
  complete delivery.
- The app is a local browser simulation using `localStorage`; it does not
  provide a deployed backend, shared database, transactional reservations, or
  live traffic routing. A browser may request ambient temperature from
  Open-Meteo, but that does not make the simulated road ETAs live.

## Roles

The navbar mode switch controls which role-specific navigation and routes are
available. Donor pages are guarded in Donor Mode; NGO pages are guarded in NGO
Mode, and switching modes redirects away from the previous role's page. These
guards are a user-interface feature only and are not a substitute for
server-side authorization.
