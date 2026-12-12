# Bellevue Food Trucks (BFT) Platform — Master Architecture Blueprint

## 1. System Overview & Core Mission
**Bellevue Food Trucks** is an enterprise-grade, all-in-one mobile food vendor ecosystem and regional hub booking marketplace designed specifically for King County / Pacific Northwest mobile culinary operators, property managers, municipal administrators, and diners.

The platform provides:
1. **Public Discovery & Community**: Real-time GPS truck map, live schedule feeds, dietary filters, community feed, foodie reviews, and loyalty XP rewards.
2. **Catering RFP & Dispatch Engine**: Multi-truck quote bidding, client event vaults, automated invoices, PDF briefs, calendar sync, and interactive change orders.
3. **Multi-Tenant Vendor Portal**: Single-tenant truck management, Square POS integration, Washington Department of Revenue (WA DOR) automated sales tax lookup, King County health compliance vault, Stripe subscription billing, and multi-channel social posting.
4. **Regional Hub Marketplace**: Event-driven parking slot bookings, slot capacity management, and fee collection for property managers.
5. **Master Site Administration**: Complete cross-tenant authority, role-based access control (RBAC) matrix, accounting ledgers, tax diagnostics, telemetry bug tracking, and real-time login audit logs.

---

## 2. Technical Stack & Infrastructure
* **Frontend**: React 18 SPA, TypeScript, Vite, Tailwind CSS v4, Lucide React icons, React Router v6, React Helmet Async (SEO / OpenGraph metadata).
* **Backend & Server**: Express server with Vite middleware mounted in development (`server.ts` running on port 3000).
* **Database & Persistence**: Firebase Firestore (`ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551`) with offline caching, quota resilience fallback, and strict security rules.
* **Authentication**: Firebase Authentication (Google OAuth Popup, Email/Password, Token Re-validation, Incognito Detection).
* **Third-Party Integrations**:
  * **Square Merchant API**: POS sync, invoice sync, and OAuth token management.
  * **Stripe Checkout & Billing**: Standard and PRO vendor membership plans ($49/mo), platform transaction fee splits.
  * **WA Department of Revenue (DOR) GIS API**: Real-time sales tax rate lookup by physical address and King County jurisdiction coding.
  * **Google Maps & Directions**: Static map rendering, geocoding, and one-click turn-by-turn navigation.

---

## 3. Multi-Tier RBAC & Access Control
| Role Key | Name | Access Level & Scope | Key Portals & URLs |
| :--- | :--- | :--- | :--- |
| `super_admin` | Master Site Admin | Tier 1: Full CRUD on all trucks, locations, users, tax settings, ledgers, and telemetry audit logs. Hard-linked to `gourminis@gmail.com`. | `/admin`, `/admin/analytics`, `/admin/ledger` |
| `location_admin` | Regional Hub Manager | Tier 2: Authority over assigned parking hubs (e.g. Bellevue Downtown Park, City Plaza, Spring District), slot capacity, and schedule approvals. | `/admin/locations`, `/portal/location-manager` |
| `truck_owner` | Food Truck Operator | Tier 3: Strict single-tenant view of owned food trucks, menu management, catering bids, Square POS, compliance vault, and Stripe billing. | `/portal`, `/portal/truck/:truckId`, `/portal/ledger` |
| `foodie` | Consumer / Diner | Tier 4: Foodie profile, favorites, community feed posts, XP leaderboard, arrival notifications, and event RFP tracking. | `/profile`, `/favorites`, `/community`, `/feed`, `/messenger` |

---

## 4. Firestore Database Schema & Collections

### A. `owners` / `foodie_users` (User Profiles)
* `uid`: string (Primary Key)
* `email`: string
* `name`: string
* `role`: `'super_admin' | 'location_admin' | 'truck_owner' | 'foodie'`
* `assignedLocations`: string[] (Hub IDs assigned to location admin)
* `isPro`: boolean (PRO Membership status)
* `squareConfig`: Object (Merchant ID, access token, locations)
* `foodiePreferences`: Object (Dietary restrictions, favorite cuisines, notifications)
* `createdAt`, `updatedAt`: Timestamp

### B. `trucks` (Food Truck Profiles)
* `id`: string (Unique slug/UUID)
* `ownerId`: string (User UID of truck owner)
* `name`: string
* `cuisine`: string
* `description`: string
* `phone`, `email`, `website`, `instagram`, `twitter`: string
* `socialLinks`: Object
* `mediaVault`: Array of media assets (photos, exterior, closeups)
* `taxJurisdictionCode`: string (e.g. `1704` for Bellevue)
* `squareLocationId`: string
* `rating`: number, `reviewCount`: number

### C. `locations` (Regional Hubs & Parking Lots)
* `id`: string
* `name`: string
* `address`: string
* `neighborhood`: string
* `coordinates`: `{ lat: number, lng: number }`
* `totalSlots`: number
* `slotPricing`: Object (Day-of-week rates)
* `managerUid`: string

### D. `booking_requests` & `schedules`
* `id`: string
* `truckId`: string
* `locationId`: string
* `date`: string (YYYY-MM-DD, past dates blocked)
* `startTime`, `endTime`: string
* `status`: `'pending' | 'confirmed' | 'rejected' | 'cancelled'`
* `parkingLocationNumber`: number | null
* `feeAmount`: number

### E. `catering_requests` & `catering_bids`
* `id`: string
* `clientName`, `clientEmail`, `clientPhone`: string
* `eventDate`: string
* `guestCount`: number
* `budgetTotal`: number
* `locationAddress`: string
* `status`: `'open' | 'bidding' | 'confirmed' | 'completed' | 'cancelled'`
* `quoteToken`: string (Secure public vault access token)
* `selectedBidId`: string | null

### F. `login_history` (Real-Time Auth Telemetry)
* `id`: string
* `uid`: string
* `email`: string
* `name`: string
* `role`: UserRole
* `authMethod`: `'google' | 'email_password' | 'apple' | 'session_refresh'`
* `status`: `'success' | 'failed' | 'stale_purged' | 'incognito_purged'`
* `browser`, `os`: string
* `isIncognito`: boolean
* `timestamp`: Timestamp

### G. `financial_ledger`
* `id`: string
* `entryType`: `'catering_payment' | 'slot_booking_fee' | 'pro_subscription' | 'payout'`
* `grossAmount`: number
* `platformFee`: number
* `taxAmount`: number
* `netAmount`: number
* `status`: `'settled' | 'pending' | 'refunded'`
* `timestamp`: Timestamp

---

## 5. Architectural Guardrails & Enforced Rules
1. **FORM DEBOUNCE (300ms)**: All form inputs modifying Firestore data must use a 300ms debounce utility before persisting, bypassed immediately on explicit "Submit" clicks.
2. **MESSENGER LEAK PREVENTION**: Real-time chat views passively read data using `onSnapshot`. `updatedAt`/`lastSeen` metadata is written exclusively on explicit user keystroke or click, never on passive mount.
3. **EVENT-DRIVEN BOOKINGS**: Schedule requests write to `booking_requests` collection defaulting to `pending`. Past dates are validated and blocked.
4. **REACT HOOK DISCIPLINE**: All React hooks (`useState`, `useEffect`, `useMemo`, `useCallback`) are mounted at the absolute top of every component before early returns.
5. **SANDBOX LIMITS**: Standard browser `window.alert()` and `window.confirm()` are prohibited. Native two-step click confirmations are used.
6. **INCOGNITO & SESSION VERIFICATION**: Unconfirmed sessions opened in incognito/private windows or stale tokens older than 24 hours trigger immediate `signOut(auth)` and purge local storage/session storage caches.
