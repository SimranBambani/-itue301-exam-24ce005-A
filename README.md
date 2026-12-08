# SwiftParcel — Regional Courier & Parcel Platform

Full-stack MERN web platform built for **SwiftParcel** to replace phone bookings and spreadsheet tracking with real-time parcel booking, customer tracking, optimistic concurrency control for delivery agents, `node-cache` acceleration, and asynchronous `EventEmitter` background processing.

## Tech Stack

- **Frontend:** React 18, Vite 5, React Router v6 (`React.lazy` + `Suspense`), Context API (`AuthContext`)
- **Backend:** Node.js, Express 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, `node-cache`, custom Node.js `EventEmitter`
- **Database:** MongoDB (`Customer`, `Hub`, `Parcel` collections)

## Project Structure

```text
├── backend/
│   ├── events/parcelEvents.js       # Custom EventEmitter subclass (shared singleton)
│   ├── listeners/notificationListener.js # Async 2s SMS notification listener for parcel-booked
│   ├── middleware/
│   │   ├── authGuard.js             # Custom JWT verification middleware (attaches { id, role })
│   │   ├── authorize.js             # Role-based access control middleware
│   │   ├── errorHandler.js          # Global error handler returning structured JSON (no stack trace)
│   │   ├── notFoundHandler.js       # 404 handler for unknown routes
│   │   ├── requestLogger.js         # Global [METHOD] [PATH] [STATUS] [RESPONSE-TIME ms] logger
│   │   └── validateParcel.js        # Pre-DB POST /parcels body validator
│   ├── models/
│   │   ├── Customer.js              # Collection: Customer (bcrypt pre-save hook + validation)
│   │   ├── Hub.js                   # Collection: Hub (pincode regex, unique name)
│   │   └── Parcel.js                # Collection: Parcel (optimisticConcurrency + charge rule)
│   ├── routes/
│   │   ├── authRoutes.js            # /api/v1/auth/*
│   │   ├── hubRoutes.js             # /api/v1/hubs/*
│   │   ├── parcelRoutes.js          # /api/v1/parcels/*
│   │   └── systemRoutes.js          # /api/v1/health & /api/v1/system/metrics
│   ├── services/cacheService.js     # node-cache wrapper & cache invalidation helpers
│   ├── app.js
│   ├── server.js
│   ├── seed.js
│   └── verify_evidence.js           # Automated API, RBAC, cache & EventEmitter verification
└── frontend/
    └── src/
        ├── components/
        │   ├── NavBar.jsx           # SPA navigation using React Router <Link>
        │   ├── ParcelCard.jsx       # Presentational parcel card with status color-map & onCancel
        │   └── ProtectedRoute.jsx   # Token & role guard
        ├── context/
        │   └── AuthContext.jsx      # Holds { customer, token, role }, login(), logout()
        ├── pages/
        │   ├── LoginPage.jsx        # / (login, customer registration, quick tracker)
        │   ├── BookParcelPage.jsx   # /book (protected, live derived charge calculation)
        │   ├── MyParcelsPage.jsx    # /my-parcels (protected, lists ParcelCard items)
        │   └── AgentPanel.jsx       # /agent (lazy-loaded, role: agent, concurrency guard)
        └── App.jsx
```

## Pricing / Charge Rule

`charge = ₹50 + ₹20 × weightKg` (multiplied by `1.5` for `express`, rounded to the nearest rupee).
Example: `2 kg express = (50 + 40) × 1.5 = ₹135`.

## REST API Endpoints (`/api/v1/`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Server & MongoDB health status |
| `GET` | `/api/v1/system/metrics` | `authGuard` | Live `node-cache` stats & `EventEmitter` logs |
| `POST` | `/api/v1/auth/register` | Public | Register a customer (`bcrypt` hash, ignores client `role`) |
| `POST` | `/api/v1/auth/login` | Public | Verify password, issue 1h JWT containing `id` and `role` |
| `GET` | `/api/v1/auth/me` | `authGuard` | Fetch current authenticated profile |
| `GET` | `/api/v1/hubs` | Public | List hubs (`node-cache` enabled with `X-Cache` header) |
| `POST` | `/api/v1/hubs` | `authGuard`, `authorize('admin')` | Create hub & invalidate hubs cache |
| `PATCH` | `/api/v1/hubs/:id` | `authGuard`, `authorize('agent', 'admin')` | Toggle `isOperational` & invalidate hubs cache |
| `POST` | `/api/v1/parcels` | `authGuard`, `authorize('customer')`, `validateParcel` | Book parcel, compute charge, emit `parcel:booked` |
| `GET` | `/api/v1/parcels/my` | `authGuard`, `authorize('customer')` | List parcels belonging to logged-in customer |
| `GET` | `/api/v1/parcels/track/:trackingId` | Public | Cached parcel tracking lookup |
| `PATCH` | `/api/v1/parcels/:id/cancel` | `authGuard` (Owner only) | Cancel own `booked` parcel (`403` if not owner) |
| `GET` | `/api/v1/parcels` | `authGuard`, `authorize('agent')` | List/filter all parcels for delivery agents |
| `PATCH` | `/api/v1/parcels/:id/status` | `authGuard`, `authorize('agent')` | Move parcel to next/specified status (`__v` check) |

### Richardson Maturity Model Level

This API reaches **Level 2 (Resources, HTTP Verbs, and HTTP Status Codes)** of the Richardson Maturity Model.
It exposes distinct resource URIs (`/api/v1/auth/*`, `/api/v1/hubs/:id`, `/api/v1/parcels/:id/*`) manipulated with proper HTTP verbs (`GET`, `POST`, `PATCH`) and returns semantic status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`), without implementing Level 3 HATEOAS hypermedia controls.

## Running Locally

1. **Start Backend**
   ```bash
   cd backend
   npm install
   npm run seed
   npm run dev
   ```
2. **Start Frontend**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### Seeded Demo Accounts (Password: `Password123`)
- **Customer:** `customer@swiftparcel.in`
- **Delivery Agent:** `agent@swiftparcel.in`
- **Admin:** `admin@swiftparcel.in`

## Measured Evidence

### 1. Lazy-Loaded Bundle Chunk (`npm run build` in `frontend/`)

| Build Configuration | Main JS Bundle Size | Separate `AgentPanel` Chunk |
| :--- | :--- | :--- |
| Before Lazy Loading (eager import) | `186.45 kB` (gzip `59.34 kB`) | None (bundled into main JS) |
| After Lazy Loading (`React.lazy` + `Suspense`) | `182.62 kB` (gzip `58.79 kB`) | `5.01 kB` (gzip `1.91 kB`) (`AgentPanel-B7-CBNUK.js`) |

### 2. In-Memory Caching (`node-cache`, 60s TTL) — `GET /api/v1/hubs`

| Run | Cache `MISS` (MongoDB) | Cache `HIT` (`node-cache`) |
| :--- | :--- | :--- |
| Call 1 | `4.74 ms` (`X-Cache: MISS`) | `1.22 ms` (`X-Cache: HIT`) |
| Call 2 | `2.66 ms` (`X-Cache: MISS`) | `0.95 ms` (`X-Cache: HIT`) |
| Call 3 | `2.49 ms` (`X-Cache: MISS`) | `0.96 ms` (`X-Cache: HIT`) |
| **Average** | **`3.30 ms`** | **`1.04 ms`** |

Cache hits eliminate the MongoDB network round-trip and Mongoose query deserialization by serving serialized hub records directly from in-process RAM, reducing average response time by roughly 3.2× (and server handler time from `~2.3 ms` down to `~0.3 ms`).

### 3. Non-Blocking `EventEmitter` Console Log Evidence (`parcel-booked`)

```text
[NOTIFY] start [2026-12-08T09:35:14.206Z] trackingId=SP-514199-E9A4 destinationCity=Mumbai email=customer@swiftparcel.in
[POST] [/api/v1/parcels] [201] [8.54 ms]
[NOTIFY] done [2026-12-08T09:35:16.212Z] trackingId=SP-514199-E9A4 destinationCity=Mumbai email=customer@swiftparcel.in (2006 ms)
```

`POST /api/v1/parcels` returned HTTP `201` in `8.54 ms` before the 2-second (`2006 ms`) SMS simulation completed.

### 4. Scaling Analysis (3 Backend Instances Behind a Load Balancer)

Running 3 Express instances behind a load balancer breaks stateless service design if state lives inside individual Node.js processes. First, `node-cache` maintains three isolated in-memory caches, so invalidating `'hubs:all'` via `PATCH /api/v1/hubs/:id` on Instance A leaves stale hub data cached on Instances B and C until their TTLs expire; replacing `node-cache` with a shared distributed **Redis** cache ensures consistent reads and single-point invalidation across all instances. Second, an in-process `EventEmitter` only exists in the memory of the instance handling `POST /parcels`, so pending 2-second notifications are lost if that instance crashes or restarts and cannot be load-balanced across workers; replacing it with a persistent external queue/broker such as **BullMQ (Redis)** or **RabbitMQ** keeps API instances completely stateless while guaranteeing durable background delivery.
