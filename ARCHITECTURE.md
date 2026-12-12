# SMART AMBULANCE SYSTEM — Architecture & Phase Plan

> **Tagline:** "Faster Response. Smarter Coordination. Saving Lives."
> **Emergency Notice:** If this is a life-threatening emergency, also call **112 / 108**.
> **Demo Disclaimer:** Simulated ambulance GPS positions, hospital bed/ICU counts, OTP delivery, and Aadhaar Demo Verification are clearly marked **DEMO DATA** for demonstration purposes and are not connected to live 108 fleets, real hospital databases, or official UIDAI services.

---

## 1. High-Level System Architecture

```
+-------------------------------------------------------------------+
|                     React + Vite + Tailwind CSS                   |
|  Landing | User (Red) | Driver (Blue) | Hospital (Teal) | Admin   |
|  Leaflet + OpenStreetMap + OSRM | Recharts | Socket.IO Client     |
|  Centralized i18n (English / Hindi) | Context State & Auth        |
+-------------------------------+-----------------------------------+
                                | HTTPS / REST (Axios + JWT)
                                | WebSockets (Socket.IO)
+-------------------------------v-----------------------------------+
|                Node.js + Express.js + Socket.IO                   |
|  Helmet | Rate Limiter | Input Validation | RBAC | Audit Logger   |
|  Services: Allocation | Pricing | Hospital Rec | Fraud | OTP/Demo |
+-------------------------------+-----------------------------------+
                                | Mongoose ODM
+-------------------------------v-----------------------------------+
|       MongoDB (MONGODB_URI or Automatic In-Memory Fallback)       |
|  15+ Collections with GeoJSON 2dsphere & Compound Indexes         |
+-------------------------------------------------------------------+
```

---

## 2. Complete Folder Structure

```text
smart-ambulance-system/
├── package.json                 # Root helper scripts (dev, build, seed, test)
├── ARCHITECTURE.md              # System architecture, DB schema, & role flows
├── README.md                    # Setup, demo credentials, API & deployment guide
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── .env
│   └── src/
│       ├── index.js             # Server bootstrap + Socket.IO attachment
│       ├── app.js               # Express middleware, security, routes, error handler
│       ├── config/
│       │   ├── env.js
│       │   └── db.js            # MongoDB connection + mongodb-memory-server fallback
│       ├── models/              # 16 Mongoose models covering all required collections
│       │   ├── User.js
│       │   ├── Admin.js
│       │   ├── Driver.js
│       │   ├── Ambulance.js
│       │   ├── Hospital.js
│       │   ├── HospitalFacility.js
│       │   ├── EmergencyRequest.js
│       │   ├── Trip.js
│       │   ├── TripStatusLog.js
│       │   ├── MedicalHistory.js
│       │   ├── Rating.js
│       │   ├── Complaint.js
│       │   ├── Warning.js
│       │   ├── Notification.js
│       │   ├── PaymentAndFine.js
│       │   ├── AuditLog.js
│       │   └── SystemConfig.js  # Configurable fare, surcharge, cancellation & penalty rates
│       ├── middleware/
│       │   ├── auth.js          # JWT + RBAC + verification checks
│       │   ├── rateLimit.js
│       │   └── errorHandler.js
│       ├── services/
│       │   ├── aadhaarService.js
│       │   ├── otpService.js
│       │   ├── pricingService.js
│       │   ├── allocationService.js
│       │   ├── hospitalService.js
│       │   ├── fraudService.js
│       │   ├── notificationService.js
│       │   ├── auditService.js
│       │   ├── simulationService.js
│       │   └── seedService.js
│       ├── routes/
│       │   ├── auth.routes.js
│       │   ├── user.routes.js
│       │   ├── driver.routes.js
│       │   ├── hospital.routes.js
│       │   ├── admin.routes.js
│       │   ├── rating.routes.js
│       │   ├── complaint.routes.js
│       │   ├── notification.routes.js
│       │   └── public.routes.js
│       ├── sockets/
│       │   └── socketHandler.js
│       └── tests/
│           └── api.smoke.test.js
└── client/
    ├── package.json
    ├── index.html
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── index.css
        ├── i18n/
        │   ├── en.js
        │   ├── hi.js
        │   └── LanguageContext.jsx
        ├── context/
        │   ├── AuthContext.jsx
        │   ├── SocketContext.jsx
        │   └── ToastContext.jsx
        ├── api/
        │   └── client.js
        ├── utils/
        │   ├── audioAlert.js    # Web Audio API emergency siren chime for drivers
        │   ├── formatters.js
        │   └── pdfReport.js     # Client-side clean PDF report generator (jsPDF)
        ├── components/
        │   ├── common/
        │   │   ├── AadhaarSection.jsx
        │   │   ├── ConfirmModal.jsx
        │   │   ├── EmptyState.jsx
        │   │   ├── InvoiceModal.jsx
        │   │   ├── NotificationBell.jsx
        │   │   ├── OtpVerifyBox.jsx
        │   │   ├── RatingStars.jsx
        │   │   └── StatusTimeline.jsx
        │   ├── layout/
        │   │   └── DashboardLayout.jsx
        │   └── map/
        │       └── AmbulanceMap.jsx
        └── pages/
            ├── LandingPage.jsx
            ├── auth/
            │   └── AuthPortalPage.jsx
            ├── public/
            │   └── SharedTrackingPage.jsx
            ├── user/
            │   └── UserPortal.jsx
            ├── driver/
            │   └── DriverPortal.jsx
            ├── hospital/
            │   └── HospitalPortal.jsx
            └── admin/
                └── AdminPortal.jsx
```

---

## 3. Database Schema & Indexing Design

| Collection | Purpose | Key Relations & Indexes |
|---|---|---|
| `users` | Patient / emergency requester accounts, masked Aadhaar, contacts | Unique `email`, `phone`; `status` |
| `admins` | Controlled administrator accounts (no public registration) | Unique `email`; `role` |
| `drivers` | Ambulance driver accounts, licence/RC verification, warnings/fines | Unique `email`, `phone`, `drivingLicenceNumber`; `verificationStatus`, `availabilityStatus` |
| `ambulances` | Fleet vehicles (BLS/ALS), equipment checklist, GeoJSON location | `driverId` -> Driver; `2dsphere` index on `location`; `status`, `type` |
| `hospitals` | Hospital accounts, category (Gov/Private), GeoJSON location | Unique `email`, `registrationNumber`; `2dsphere` index on `location`; `verificationStatus` |
| `hospitalfacilities` | Bed/ICU/ventilator/specialty counts + `lastUpdatedAt` + `updatedBy` | `hospitalId` -> Hospital (unique); `emergencyDepartmentOpen` |
| `emergencyrequests` | SOS requests, priority, pickup location, fare quote, fraud flags | `userId` -> User, `assignedDriverId`, `assignedAmbulanceId`, `recommendedHospitalId`; `2dsphere` on `pickupLocation`; `status`, `createdAt` |
| `trips` | Active & completed trips, 6-step status, route summary, share token | `requestId`, `userId`, `driverId`, `ambulanceId`, `hospitalId`; `shareToken` |
| `tripstatuslogs` | Immutable audit trail of every trip status transition | `tripId` -> Trip, `updatedByRole`, `timestamp` |
| `medicalhistories` | Blood group, allergies, conditions, explicit sharing consent per trip | `userId` -> User (unique) |
| `ratings` | Trip-verified ratings for driver, ambulance service, hospital | `tripId`, `userId`, `driverId`, `hospitalId` (unique per trip+targetType) |
| `complaints` | User/driver/hospital complaints, admin investigation remarks, outcome | `tripId`, `submittedById`, `againstId`, `status` |
| `warnings` | Formal warnings & fines issued by Admin to drivers or users | `targetId`, `targetRole`, `complaintId`, `issuedByAdminId` |
| `notifications` | Real-time & persisted portal alerts | `recipientId`, `recipientRole`, `isRead`, `createdAt` |
| `paymentsandfines` | Fare breakdown, demo payment status, cancellation fees, fines | `requestId`, `tripId`, `userId`, `type`, `status` |
| `auditlogs` | Sensitive admin & system security actions | `actorId`, `actorRole`, `action`, `createdAt` |
| `systemconfigs` | Editable fare rates, priority surcharges, cancellation fees, penalties | `key: 'fare_rules'` |

---

## 4. Role-Based Application Flow

1. **Landing Page (`/`)**: Displays project intro, 112/108 notice, system workflow, and 4 role cards (User, Driver, Hospital, Admin) linking to `/auth/:role`.
2. **Authentication (`/auth/:role`)**:
   - Email/Phone + Password (plus Driving Licence Number for Drivers) with password visibility toggle.
   - Mock OTP verification (for registration, forgot password, and optional Admin 2FA).
   - Privacy-preserving Aadhaar Demo Verification (stores only `XXXX-XXXX-<last4>` + consent + `Pending` / `Verified (Demo)` / `Rejected`).
   - Admin registration is disabled publicly; Admin accounts are provisioned via controlled seed/CLI setup.
3. **Emergency SOS & Dispatch Flow**:
   - User clicks **SOS** -> detects GPS / manual pickup -> selects emergency type, priority (`Normal`, `High`, `Critical`), optional "Book for someone else" & medical consent -> views **recommended ambulances & estimated fare** (Critical requests never blocked by payment) -> confirms.
   - Fraud monitor evaluates patterns (flags only, never auto-punishes).
   - Allocation engine picks best verified `Available` ambulance (distance + equipment + BLS/ALS match + ETA) -> sends real-time Socket.IO popup + audible chime to Driver with countdown timer.
   - Driver accepts (if rejected/timed out, auto-reassigns to next eligible driver or notifies user) -> updates 6-step timeline (`Request Accepted` -> `On the Way` -> `Reached Pickup Location` -> `Patient Onboard` -> `Reached Hospital` -> `Trip Completed`).
   - Hospital receives incoming ambulance alert with ETA & basic info (medical history only if user explicitly consented) -> accepts/rejects -> prepares ED.
   - On completion, ambulance automatically returns to `Available` (unless driver toggled `Offline`), trip invoice & rating unlock.
4. **Admin Control Panel**:
   - Monitors KPIs, Recharts analytics, and live Leaflet map.
   - Verifies Driver licences/RC and Hospital registration docs.
   - Investigates Complaints and Suspicious SOS flags before issuing warnings, fines, or suspensions.
   - Configures Fares & Fines (audited), broadcasts announcements, and exports CSV/PDF reports.
