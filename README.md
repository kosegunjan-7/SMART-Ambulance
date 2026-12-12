# SMART AMBULANCE SYSTEM

> **Tagline:** *"Faster Response. Smarter Coordination. Saving Lives."*
> **Emergency Notice:** If this is a life-threatening emergency, also call **112 / 108**.

A full-stack MERN + Socket.IO + Leaflet/OSRM + Recharts emergency ambulance booking, intelligent dispatch, live tracking, and hospital coordination platform with four dedicated role-based portals (**User**, **Ambulance Driver**, **Hospital**, and **Admin**).

---

## Disclaimer (Demo Mode)
- Simulated ambulance GPS coordinates, hospital bed/ICU counts, mock OTPs, and mock Aadhaar verification are clearly labeled **DEMO DATA**.
- The mock Aadhaar workflow stores **only the masked last 4 digits** (`XXXX-XXXX-1234`), requires explicit user consent, and is **not official UIDAI verification**.
- This system does not claim live access to 108 ambulance fleets or external hospital bed databases.

---

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Leaflet + OpenStreetMap + OSRM Routing, Recharts, jsPDF (PDF export), Socket.IO Client, Centralized English/Hindi i18n.
- **Backend:** Node.js, Express.js, Socket.IO, Mongoose ODM, MongoDB (with automatic `mongodb-memory-server` fallback if no local MongoDB daemon is running), JWT, bcryptjs, Helmet, Express Rate Limit, Express Validator.

---

## Quick Setup & Run Instructions

### 1. Install Dependencies
```bash
# From smart-ambulance-system/
npm run install:all
```

### 2. Configure Environment (`server/.env`)
`server/.env` is preconfigured for local development (`PORT=5000`, `USE_IN_MEMORY_DB_FALLBACK=true`).
If you have a local MongoDB instance or MongoDB Atlas cluster, update `MONGODB_URI` in `server/.env`.

### 3. Start Backend & Frontend
Open two terminals inside `smart-ambulance-system/`:
```bash
# Terminal 1 — Backend API + Socket.IO + Demo Seed (http://localhost:5000)
npm run dev:server

# Terminal 2 — React Vite Frontend (http://localhost:5173)
npm run dev:client
```

### 4. Run Automated Backend Smoke Tests
```bash
npm run test:server
```

### 5. Build Frontend for Production
```bash
npm run build:client
```

---

## Demo Accounts (Pre-Seeded Fictional Data)
Each login portal also includes a **"Quick Fill Demo Account"** button.

| Role | Email / Login Identifier | Password | Notes |
|---|---|---|---|
| **User (Patient)** | `aarav.user@demo.local` | `Demo@1234` | Has saved medical history & emergency contacts |
| **Driver (Approved ALS)** | `vikram.driver@demo.local` or `DL-01-DEMO-202601` | `Demo@1234` | Approved, assigned `DL-01-AMB-1001` (ALS) |
| **Driver (Approved BLS)** | `rajesh.driver@demo.local` or `DL-02-DEMO-202602` | `Demo@1234` | Approved, assigned `DL-01-AMB-1002` (BLS) |
| **Driver (Pending)** | `suresh.driver@demo.local` | `Demo@1234` | Pending Admin document verification |
| **Hospital (Approved)** | `metro.hospital@demo.local` | `Demo@1234` | Metro Apex Trauma & Cardiac Center (Demo) |
| **Hospital (Approved, Stale)** | `janata.hospital@demo.local` | `Demo@1234` | Intentionally >6h timestamp to demonstrate stale data warning |
| **Admin** | `admin@smartambulance.demo` | `Admin@1234` | Controlled access (no public registration) |

---

## Production Deployment Notes
1. Set strong `JWT_SECRET` and `ADMIN_SETUP_KEY` in production environment variables.
2. Set `USE_IN_MEMORY_DB_FALLBACK=false` and point `MONGODB_URI` to a managed MongoDB replica set (with GeoJSON `2dsphere` indexes enabled).
3. Serve the built `client/dist` static assets behind Nginx/CDN or Express static hosting with HTTPS/WSS enabled for Browser Geolocation and Socket.IO.
