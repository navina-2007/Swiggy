# Campus Pool — Smart Group Food Ordering for Remote Colleges

> **Many orders. 1 rider. 1 trip to the campus Main Gate.**

Campus Pool serves remote (15–30 km) 2nd/3rd tier Chennai-region colleges where solo food delivery is too expensive to make sense. Orders from the **same college** and **same slot** (`12:30 PM` or `7:00 PM`, cutoff **45 minutes** prior) are grouped into **one batch** served by **one delivery partner** on **one Dijkstra-optimised trip** to the college **Main Gate**.

- **Students:** Delivery fees drop from **₹49 → ₹39 → ₹29 → ₹19 → ₹9** (`-₹5` Main Gate discount), plus budget combos under ₹99 / ₹149 / ₹199 and bulk order discounts.
- **Delivery partners:** Multiple orders on one trip, higher earnings per km.
- **Restaurants:** Remote colleges become profitable and serviceable.

> *College names are fictional for demo purposes.*

---

## Core Algorithms & Complexity

| Module | Algorithm | Purpose | Time Complexity |
| :--- | :--- | :--- | :--- |
| `dijkstra.ts` | Binary Min-Heap Dijkstra | Shortest road-graph path between restaurant cluster junctions and the campus Main Gate (plus longer alternative path for comparison). | **O((V + E) log V)** |
| `routing.ts` | Precedence-Constrained NN + 2-Opt over Dijkstra | Orders multi-pickup stops ending at the single Main Gate; computes km saved, minutes saved, and fuel saved (`~40 km/l`, ₹101/L petrol). | **O(S²)** (`S` = stops) |
| `clustering.ts` | Campus-Isolated Agglomerative Clustering | Guarantees orders from different colleges never mix; caps `≤ 3` pickups, `≤ 10 min` prep gap, and tracks veg/non-veg thermal bags separately. | **O(N · K)** typical |
| `pricing.ts` | Dynamic Fee Tiers & Bulk Discounts | Pooled fee `₹49 → ₹9`, solo `1.6× = ₹78`, bulk tiers (`10+ 5%`, `25+ 8%`, `50+ 12%`), rider earnings/km. | **O(1)** |
| `slots.ts` | Cutoff Slot Engine | Only `12:30 PM` and `7:00 PM` (today/tomorrow preorders) with `SLOT_CUTOFF_MIN = 45` and demo clock support. | **O(1)** |

---

## Key Features

- **5 Fictional Chennai-Region Colleges** (single `<Campus name> Main Gate` delivery point each), searchable college dropdown + College ID / roll number on Login & Signup.
- **10 Chennai + 6 Trichy Fictional Restaurants, Cafes & Bakeries** with local compressed WebP photography (`client/public/images/` + `CREDITS.md`), blur placeholders, lazy loading, and graceful fallback illustration.
- **Regional Tamil Nadu Cuisine Sections** (`Kongu`, `Nellai`, `Arcot / Ambur`, `Chettinad`, `Madurai`, `Chennai`) plus a **separate Multi-Cuisine** section.
- **Student Budget Combos** (`Under ₹99 / ₹149 / ₹199`), **Preorders** (edit/cancel before cutoff), and **Bulk / Group Orders** (single batch entry, prep-time warning).
- **Private Voucher Wallet** (Welcome, Batch Fill, Pongal/Festival, Bulk, Student ID, Referral) with strict server-side validation (1 voucher per order) and **strict privacy**: batch screens only show anonymised labels (`Order #1`, `Order #2`), and API tests prove User A cannot read User B's orders or redemptions.
- **Live Tracking + Rider Panel:** Dashed planned route before pickup → solid live shortest path with moving rider marker, faded longer alternative route, fuel/time/km savings chip, and partner earnings per trip vs solo.
- **Profile > Demo controls:** Minimal Demo clock and Simulate rider toggle (Demo Lab has been removed).

---

## Local Setup & Commands

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/health`
- Demo Login: `student@demo.com` / `demo1234`

```bash
npm run typecheck
npm test
npm run build
npm start
```

---

## Deployment (Dockerfile & Render)

- `Dockerfile` performs a multi-stage production build (`dist/` + `dist-server/`) serving both API and SPA from port `4000`.
- `render.yaml` is pre-configured with health check `/api/health`.
- **SQLite Persistence:** On Render's Free tier, ephemeral storage resets on restart and Campus Pool automatically migrates and reseeds cleanly on boot. For persistent data across restarts on paid tiers, mount a disk at `/var/data` and set `DATABASE_PATH=/var/data/campus-pool.db`.
