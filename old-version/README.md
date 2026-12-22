# Campus Pool — Smart Group Food Ordering for Remote Colleges

> **Order together. Pay less. Eat sooner.**

Campus Pool is a production-style, student-only group food ordering web application built for remote college campuses (15–30 km outside city food hubs). Instead of riders making dozens of expensive solo round trips, Campus Pool shapes student demand into scheduled campus slots, clusters nearby restaurant pickups, optimises multi-stop routes, and drops delivery fees from **₹49 → ₹9** as a batch fills up.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React 18 + Vite + TypeScript"]
    UI["Tailwind + shadcn/ui + Framer Motion"]
    State["Zustand + TanStack Query"]
    Map["Leaflet + OpenStreetMap"]
    Charts["Recharts"]
  end

  subgraph Server["Node 20 + Express + TypeScript"]
    API["REST API (/api/*, Zod, JWT httpOnly)"]
    Algos["Pure DSA Engine (Cluster, NN+2-opt, Pricing)"]
    Sim["Virtual Rider Simulator + SSE Broadcaster"]
    DB["SQLite (better-sqlite3, WAL mode)"]
  end

  Client <-->|JSON / Cookies| API
  Sim -->|SSE 1s updates + 20s heartbeat| Client
  API --> Algos
  API --> DB
  Sim --> DB
```

---

## Core Algorithms & Complexity

All algorithms live as pure, unit-tested TypeScript functions inside `server/src/algorithms/`:

| Module | Algorithm | Constraints & Behavior | Time Complexity |
| :--- | :--- | :--- | :--- |
| `clustering.ts` | Haversine Agglomerative Clustering | Groups by `(campusId, slotTime)`; enforces `≤ 3` pickups/trip, `≤ 10 min` prep gap, `≤ 3 km` radius, batch capacity (`10`), and separates veg/non-veg packing bags. | **O(N · K)** typical (`O(N²)` worst-case), where `N` = orders, `K` = active clusters |
| `routing.ts` | Precedence-Constrained Nearest-Neighbour + 2-Opt | Builds a feasible multi-pickup, multi-drop tour ensuring every restaurant pickup occurs **before** its corresponding campus drop, then refines edges via precedence-preserving 2-opt swaps. | NN: **O(S²)**; 2-Opt: **O(I · S²)** where `S` = stops per batch (`≤ 6`), `I` = convergence iterations |
| `riderAssignment.ts` | Greedy Cost Matching | Evaluates the 8-rider virtual pool minimizing `distance(rider, firstPickup) + 2 × currentLoad`. | **O(R)** where `R` = virtual rider pool size |
| `pricing.ts` | Stepped Fill-Ratio Tiers | `<20%`: ₹49, `20–40%`: ₹39, `40–60%`: ₹29, `60–80%`: ₹19, `80–100%`: ₹9; `-₹5` for campus drop points; Solo = `1.6 × ₹49` (₹78). | **O(1)** |
| `batching.ts` | Window-Capped State Machine | `OPEN → LOCKED → PREPARING → PICKED_UP → EN_ROUTE → ARRIVED → DELIVERED` (or `CANCELLED` → Solo upgrade if below min size). | **O(1)** |

---

## Quick Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Optional: copy environment template
cp .env.example .env

# 3. Start frontend + backend together (auto-migrates & auto-seeds SQLite)
npm run dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:4000/api/health`
- **Demo Account:** `student@demo.com` / `demo1234` (or click **1-Click Demo Student Login** on `/login`)

### Running Tests & Production Build

```bash
# Run unit & API integration tests (Vitest)
npm test

# Typecheck client & server
npm run typecheck

# Build production bundle & run single-origin server
npm run build
npm start
```

---

## Deploying to Render (Free Tier)

1. Push this repository to GitHub/GitLab.
2. In Render Dashboard, choose **New → Blueprint** (or **New Web Service**) and point to this repo (`render.yaml` is pre-configured).
3. Render automatically runs `npm install && npm run build` and starts `npm start`, serving both `/api` and the built React `dist/` from one URL.
4. **SQLite Persistence Note:**
   - On Render's **Free** tier, ephemeral storage resets on redeploy/restart and Campus Pool automatically recreates and seeds the database cleanly on boot.
   - On paid tiers (Starter+), mount a Persistent Disk at `/var/data` and set `DATABASE_PATH=/var/data/campus-pool.db`.
5. **Cold-Start Note:** Render free instances spin down after inactivity and may take **30–60 seconds** to cold-start on the first request.

---

## 5-Minute Live Demo Script

1. **Landing & Savings Calculator (`/`):** Watch the animated phone batch fill up, slide the weekly orders calculator, and click **See the demo (1-click)**.
2. **Home & Live Batches (`/app`):** Inspect the `8:00 PM` filling batch (`6/10` orders). Click **+2 Peers** to watch the circular ring fill and fee drop live.
3. **Menu & Checkout (`/app/restaurants/rest-1` → `/app/cart`):** Add Biryani with custom spice/portion options, review the stepped fee bar (`₹49 → ₹9`), pick a campus drop point (`-₹5`), apply coupon `FIRSTPOOL`, and pay via mock UPI.
4. **Live Tracking & Speed Control (`/app/orders/:id/track`):** Toggle **Demo Speed** in the sidebar to `60x` and click **Simulate Peers Joining (+3)** to lock the batch, assign a virtual rider, compute the optimised multi-stop Leaflet route, and animate the rider smoothly to delivery in under 30 seconds.
5. **Group Order (`/app/groups`):** Open code `EXAM1030` or create a new occasion cart, share the invite code, and lock as host.
6. **Demo Lab (`/app/demo-lab`):** Slide orders up to `80`, run simulation, compare baseline vs pooled Recharts metrics, and press **Play** on Step-Through Algorithm Mode.

---

## Screenshots & Acceptance Checklist

- [x] Signup → OTP → Onboarding → Search → Restaurant → Cart → Join Batch → Pay → Live Tracking → Delivered → Rate
- [x] Real-time SSE fee updates, countdowns, and moving Leaflet rider along NN + 2-opt route
- [x] Demo Lab baseline vs pooled metrics + step-through animation + JSON export
- [x] Group orders, rewards leaderboard, printable PDF receipts, dark mode, 360px–1440px responsive UI
- [x] Vitest suite passing for algorithms & REST API + single-origin `npm start` production build
