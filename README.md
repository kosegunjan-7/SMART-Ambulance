# SMART AMBULANCE SYSTEM

> **Tagline:** *"Faster Response. Smarter Coordination. Saving Lives."*
> **Emergency Notice:** If this is a life-threatening emergency, also call **112 / 108**.

A full-stack MERN + Socket.IO + Leaflet/OSRM + i18next emergency & planned ambulance booking, category-aware dispatch, live tracking, and Indore/India hospital coordination platform with four dedicated role-based portals (**User**, **Ambulance Driver**, **Hospital**, and **Admin**).

---

## System & Data Notes
- Hospital locations in Indore use verified coordinates from **OpenStreetMap Nominatim**. Hospital registration status (`Approved` / `Pending`) is tracked separately from independent facility verification (`Verified by Admin` / `Pending Verification` / `Flagged for Review`), with last-updated timestamps and staff identity audit history.
- The Aadhaar verification section validates 12-digit formatting, stores **only the masked last 4 digits** (`XXXX-XXXX-1234`) with explicit user consent, and is a **development verification workflow** (not connected to official UIDAI APIs).
- This platform is an independent coordination system and does not claim live telemetry access to external 108 fleets unless integrated via authorized institutional APIs.

---

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Leaflet + OpenStreetMap + OSRM Routing, Recharts, jsPDF (PDF export), Socket.IO Client, `i18next` + `react-i18next` (**10 languages:** English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi).
- **Backend:** Node.js, Express.js, Socket.IO, Mongoose ODM, MongoDB (with automatic `mongodb-memory-server` fallback if local MongoDB is not running), JWT, bcryptjs, Helmet, Express Rate Limit, Express Validator.

---

## Quick Setup & Run Instructions

### 1. Install Dependencies
```bash
# From smart-ambulance-system/
npm run install:all
```

### 2. Configure Environment (`server/.env`)
`server/.env` is preconfigured for local development (`PORT=5000`, `USE_IN_MEMORY_DB_FALLBACK=true`, `HOSPITAL_SEARCH_RADII_KM=5,10,20`).
If you have a local MongoDB instance or MongoDB Atlas cluster, update `MONGODB_URI` in `server/.env`.

### 3. Start Backend & Frontend
Open two terminals inside `smart-ambulance-system/` (on Windows PowerShell, use `npm.cmd` if `.ps1` scripts are restricted):
```bash
# Terminal 1 — Backend API + Socket.IO + Indore Seed (http://localhost:5000)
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

## Pre-Seeded Indore Accounts

| Role | Email / Phone / Driving Licence | Password | Notes |
|---|---|---|---|
| **User (Patient)** | `aarav.sharma@patient.in` or `+91-9826000101` | `Pass@1234` | Vijay Nagar, Indore — medical history & emergency contacts |
| **User (Patient 2)** | `priya.nair@patient.in` or `+91-9826000102` | `Pass@1234` | Old Palasia, Indore |
| **Driver (Approved ALS)** | `vikram.driver@ambulance.in`, `+91-9826000201`, or `MP-09-202601` | `Pass@1234` | Assigned `MP-09-AMB-1001` (ALS, Vijay Nagar, Indore) |
| **Driver (Approved BLS)** | `rajesh.driver@ambulance.in`, `+91-9826000202`, or `MP-09-202602` | `Pass@1234` | Assigned `MP-09-AMB-1002` (BLS, Rajwada, Indore) |
| **Driver (Approved ALS 2)** | `mahesh.indore@ambulance.in`, `+91-9826000203`, or `MP-09-202603` | `Pass@1234` | Assigned `MP-09-AMB-1003` (ALS, Palasia, Indore) |
| **Driver (Approved BLS 2)** | `deepak.indore@ambulance.in`, `+91-9826000204`, or `MP-09-202604` | `Pass@1234` | Assigned `MP-09-AMB-1004` (BLS, Bhawarkuan, Indore) |
| **Driver (Pending)** | `suresh.driver@ambulance.in` or `MP-09-202699` | `Pass@1234` | Pending Admin verification (`MP-09-AMB-1099`) |
| **Hospital (Govt, Approved)** | `myhospital.indore@hospital.in` or `+91-731-2527301` | `Pass@1234` | Maharaja Yeshwantrao Hospital (MY Hospital) — Authorized staff: `Dr. Ashok Thakur` / `Dr. Duty Medical Officer` |
| **Hospital (Private, Approved)** | `bombay.indore@hospital.in` or `+91-731-2558866` | `Pass@1234` | Bombay Hospital Indore — Authorized staff: `Dr. Sandeep Verma` / `Dr. Duty Medical Officer` |
| **Hospital (Pending)** | `ashadeep.indore@hospital.in` | `Pass@1234` | Ashadeep Hospital (Pending Admin verification) |
| **Admin** | `admin@smartambulance.in` or `+91-9000000001` | `Admin@1234` | Controlled access (no public admin registration) |

---

## Production Deployment Notes
1. Set strong `JWT_SECRET` and `ADMIN_SETUP_KEY` in production environment variables.
2. Set `USE_IN_MEMORY_DB_FALLBACK=false` and point `MONGODB_URI` to a managed MongoDB replica set (with GeoJSON `2dsphere` indexes enabled).
3. Serve the built `client/dist` static assets behind Nginx/CDN or Express static hosting with HTTPS/WSS enabled for Browser Geolocation and Socket.IO.
