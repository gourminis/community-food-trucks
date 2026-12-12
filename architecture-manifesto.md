# CODEBASE MANIFESTO & ARCHITECTURE SPECIFICATION

---

## 1. Tech Stack & Core Operational Paradigm
- **Frontend**: React 18 SPA, Vite, TypeScript, Tailwind CSS.
- **Backend/Persistence**: Firebase v10+ (Firestore & Authentication).
- **Styling**: Utility-first CSS via Tailwind. Strict "No Native Popups" rule.
- **Production Standard**: No mock data. Every component must actively query/mutate Firestore.

---

## 2. Exact File Mapping & Core Responsibilities

| File Path | Core Role & Architecture Responsibilities |
| :--- | :--- |
| `src/services/truckService.ts` | **Fleet Registry Service**: Manages `/trucks` collection. Primary CRUD for truck profiles, cuisine types, branding assets, and overall reputation metrics. |
| `src/services/reviewSyncService.ts` | **Reputation Engine**: Synchronizes verified reviews from Google Places and Yelp Fusion. Manages `/reviews` collection and updates aggregate truck ratings. |
| `src/services/cateringService.ts` | **Catering & RFP Engine**: Manages event inquiries, dispatches, proposal bidding, and automatic quote/invoice generation. When a customer accepts a proposal contract (`awardBidToTruck` / `awardBidDirectly`), it updates status to `AWARDED`, generates invoices, triggers dispatch/award notifications, and automatically syncs the event to the food truck's calendar of booked spots (`booking_requests`) so it appears in the food truck's private booking schedule. |
| `src/services/bookingRequestService.ts` | **Event-Driven Request Service**: Manages `/booking_requests`. Handles spot booking status transitions and allocations. Excludes private events/catering RFPs (`requestType === 'rfp_catering_inquiry'`) from location admin booking requests inbox and notification toasts. |
| `src/services/scheduleService.ts` | **Shift & Calendar Engine**: Manages confirmed calendar schedules in `/schedules`. Validates dates and handles automated cleanup of past shifts. |
| `src/services/qrCodeService.ts` | **Dynamic QR & Poster Gallery Studio Service**: Manages `/truck_qr_configs` and `/truck_qr_posters`. Generates high-resolution branded QR codes, rasterized marketing poster snapshots, configurable per-poster GPS attribution modes (`auto_all`, `active_shift`, `assigned_location`, `device_gps`, `saved_foodie_gps`), and trackable scan redirect URLs (`/qr/scan?truckId=...&posterId=...&geoMode=...`). |
| `src/services/qrAnalyticsService.ts` | **QR Scan Telemetry & Backend Analytics Engine**: Synchronizes with Express `/api/qr/scan`, `/api/qr/analytics`, and `/api/qr/reset-scans` endpoints (with automatic client-side Firestore `setDoc(..., { merge: true })` resilience). Records physical camera scan events in `/qr_scans` with multi-tier GPS coordinate attribution (`device_gps`, `saved_foodie_gps` from Locations GPS search or Foodie Profile, `assigned_location`, `active_shift` via `/schedules` + `/locations`, and `ip_geolocation`), atomically incrementing scan counters on both `/truck_qr_configs` and `/truck_qr_posters`. |
| `src/services/foodieGpsCacheService.ts` | **Foodie & Locations GPS Search Persistence Engine**: Persists and retrieves user GPS search coordinates (`Locations.tsx`, `SmartCityFilterBar.tsx`) and Foodie Profile neighborhood/location preferences (`FoodieProfile.tsx`, `/users/{uid}`) across `localStorage` and Firestore so QR code scans can automatically reuse saved Foodie/search coordinates. |
| `src/pages/QrRedirectTracker.tsx` | **Trackable QR Scan Redirect Endpoint (`/qr/scan`)**: Actively prompts the customer's device for live GPS location (`navigator.geolocation`) with an interactive 1-tap GPS check-in card or automatically reuses saved Foodie Profile / Locations GPS Search coordinates (`foodieGpsCacheService`) before performing SPA or external destination redirect. |
| `src/components/admin/QrAnalyticsDashboard.tsx` | **Unified Scan Analytics & Poster Metrics Engine**: Merged analytics dashboard supporting global, per-truck, and per-poster filtering (`initialPoster` / slide-over drawer mode), Active Poster Context Banner, 4-mode Live GPS Scan Simulator, and two-step Reset Scans counter controls. |
| `src/components/admin/QrScanGeospatialMap.tsx` | **Geospatial Physical QR Scan Heat Map**: Multi-provider open-source interactive map (`OpenStreetMap Standard`, `Esri World Street`, `Esri Satellite`, `OpenTopoMap`) with multi-mode GPS attribution filters (`Device GPS`, `Foodie / Search GPS`, `Active Shift`, `Assigned Venue`), concentric thermal heat rings, live scan count pin badges, and fly-to hotspot selector pills. |
| `src/components/trucks/EmbeddedQrCodeStudio.tsx` | **Interactive Printable Signage & QR Studio**: Format-accurate live designer for Window Decals (6"x6"), Foldable Table Tents (4"x6"), Full-Page Posters (8.5"x11"), and Counter Mini Cards (3.5"x2") with 1-click saving to the QR Poster Gallery and instant live test scan verification. |
| `src/components/trucks/QrPosterGalleryView.tsx` | **QR Studio Poster Gallery & Asset Manager**: Dedicated gallery for saved marketing posters supporting per-poster QR tracking asset toggles, `+1 Scan` live test verification, reloading designs into the Studio, PNG/PDF export, duplication, and a slide-over drawer rendering the full unified `QrAnalyticsDashboard` when clicking any poster's scan metrics. |
| `src/components/owner/OwnerReviewSyncTab.tsx` | **Reputation Dashboard**: UI for managing connected review platforms, syncing live feedback, and purging sample/ghost review data. |
| `src/components/owner/OwnerCateringBiddingTab.tsx` | **Catering Dispatch Console**: Interface for vendors to view dispatched RFPs, submit detailed bids, and track awarded catering events. |
| `src/services/quotaFallbackService.ts` | **Resilience Interceptor**: Catches `resource-exhausted` errors and switches to deterministic session-based caches to maintain app availability. |
| `src/services/unifiedTaxLookupMiddleware.ts` | **Unified Destination Tax Verification Engine**: Standardizes delivery addresses with USPS CASS (Stage 1) and queries live WA DOR WebGIS/proxy endpoints (Stage 2) with fail-safe statutory matrix fallbacks. Enforces destination-based tax calculations across all quote and invoice workflows. |
| `src/components/catering/CateringInvoiceModal.tsx` | **Catering Invoice & Quote Price Summary Modal**: Interactive agreement & invoice generator with real-time destination sales tax auto-verification on modal mount, inline address editing controls, live tax rate recalculation, and printable/PDF export capabilities. |
| `src/pages/LocationsPortal.tsx` | **Location Admin Portal**: Property host & location manager control panel for reviewing, approving, and assigning parking stalls to booking requests. |
| `src/components/notifications/LocationAdminNotificationToast.tsx` | **Location Admin Notification Toast**: Real-time toast for incoming spot booking requests that routes location admins directly to the inbox approval control panel (`/admin/locations?tab=inbox`). |
| `src/context/ThemeContext.tsx` | **Global Theme Engine**: Manages light and dark mode state with automatic OS preference detection (`prefers-color-scheme: dark`), manual `localStorage` override persistence, and root `<html>` `.dark` class synchronization. |
| `src/components/common/ThemeToggle.tsx` | **Top Nav Theme Toggle**: Two-state Light/Dark switch rendered in the main public top navigation bar (`Navigation.tsx`). |

---

## 3. Mandatory State, Hook & Execution Rules

### A. React Hook Invariant
- **Top-Level Placement**: Never place hooks inside conditionals, loops, or after early returns.
- **Dependency Exhaustion**: All dependencies must be declared to prevent stale closure bugs.

### B. Sandbox & IFrame Compatibility
- **Zero Native Popups**: `window.confirm()` and `window.alert()` are strictly forbidden (blocked by sandbox).
- **Two-Step State Action**: Destructive actions must use React state toggles (e.g., "Delete" -> "Confirm Delete" with a 6s reset).
- **Inline Notifications**: outcomes must use inline banners/toasts with auto-dismissal.

---

## 4. Firestore Schema & Entity Relationships

### Collection: `trucks`
- **`id`** `[string]`: Unique identifier.
- **`ownerId`** `[string]`: References `users.uid`.
- **`rating`** / **`reviewCount`**: Aggregated reputation scores (Google + Yelp + Local).
- **`googlePlaceId`** / **`yelpBusinessId`**: External platform keys for review synchronization.
- **`reviewWidgetId`** `[string]`: External review integration key. Can be a simple ID (e.g. Elfsight UUID) or a full HTML/Script embed code block.

### Collection: `reviews`
- **`id`** `[string]`: Prefixed by source (`google_`, `yelp_`, `local_`).
- **`truckId`** `[string]`: FK to `trucks`.
- **`source`** `['google' | 'yelp' | 'local']`: Origin of feedback.
- **`rating`** `[number]`: 1-5 integer/float.
- **`comment`** `[string]`: User feedback text (max 2000 chars).
- **`isVerified`** `[boolean]`: Flag for authentic platform-synced reviews.

### Collection: `catering_requests` (RFPs)
- **`id`** `[string]`: RFP ID.
- **`clientEmail`** `[string]`: Contact point for event host.
- **`status`** `['PENDING' | 'DISPATCHED' | 'AWARDED' | 'CLOSED']`.
- **`budgetAmount`** `[number]`: Total or per-person event budget.

### Collection: `booking_requests`
- **`truckId`** / **`locationId`**: Relational keys.
- **`targetDate`** `[string]`: Operating date (YYYY-MM-DD).
- **`status`** `['pending' | 'approved' | 'rejected' | 'cancelled']`.
- **`parkingLocationNumber`**: Assigned stall/spot index.

### Collection: `truck_qr_posters`
- **`id`** `[string]`: Unique saved marketing poster / QR asset ID (`poster_<timestamp>_<hash>`).
- **`truckId`** / **`truckName`** `[string]`: Associated food truck identifiers.
- **`posterTitle`** `[string]`: Custom campaign name for gallery & analytics attribution.
- **`signTemplate`** `['window_decal' | 'table_tent' | 'flyer_poster' | 'mini_card']`: Print layout format.
- **`presetType`** `['menu' | 'review' | 'catering' | 'custom']`: Scan destination preset.
- **`isTrackingAsset`** `[boolean]`: Controls whether the poster routes through `/qr/scan?...&posterId=...` for individual scan tracking.
- **`scanUrl`** / **`destinationUrl`** `[string]`: Generated QR target URLs.
- **`previewDataUrl`** / **`qrDataUrl`** `[string]`: Rasterized poster preview and QR code image data URLs.
- **`totalScans`** `[number]`: Real-time scan counter incremented by `qrAnalyticsService.recordScan`.

---

## 5. Workflow Transitions
1. **RFP to Bid**: `catering_requests` are dispatched -> vendors submit to `catering_bids`.
2. **Booking to Schedule**: `booking_requests` are approved -> confirmed records generated in `/schedules`.
3. **External Sync & Stacked Review Widget Boxes (Owner Control & Granular Public Display Toggles)**: Configuration, embed code inputs, and widget management controls are strictly restricted to the Truck Owner Control Panel (`OwnerReviewSyncTab.tsx` / `ReviewLoader.jsx`) and never appear on the public truck profile. In the owner control panel, truck owners have granular toggle switches (`showGoogleWidgetOnProfile`, `showYelpWidgetOnProfile`) to choose whether the live Google and/or Yelp review widgets appear on their public truck profile page (`TruckReviewsSection.tsx`). When toggled on, the public profile renders only the clean customer-facing live review widgets with zero configuration UI; when toggled off, no widget container is rendered. Internal community foodie reviews remain fully intact as the native review core.
4. **Layout & ResizeObserver Lifecycle Hardening**: Global `ResizeObserver` error interception in `index.html` and `main.tsx` suppresses benign browser-level layout cycle notifications (`ResizeObserver loop completed with undelivered notifications`), and all component observers (`labelAutoscale`, `VectorLabelCanvas`, `CustomLabelDesigner`) schedule DOM mutations through `requestAnimationFrame` with proper cancellation tokens.
5. **Destination Sales Tax Resolution & Invoice Auto-Sync**: The platform strictly enforces destination-based sales tax calculations for catering quotes and invoices (`CateringInvoiceModal`, `RapidQuoteCompilerModal`). On modal mount and address mutation, the system invokes `verifyAddressTaxUnified` (combining CASS standardization, WA DOR live API, statutory matrix fallbacks, and boundary corridor rules like 134th Ave SE border corridor yielding 10.3% / Loc 1700). Unless a manual tax lock (`taxRateManualOverride`) is specified, the invoice dynamically refreshes to the verified destination rate, updates all financial totals, and synchronizes to persistent storage on save.
6. **QR Signage Studio & Trackable Poster Gallery Workflow**: Vendors design custom printable signage (`EmbeddedQrCodeStudio`) across four distinct templates (`window_decal`, `table_tent`, `flyer_poster`, `mini_card`) and save snapshots to the dedicated `truck_qr_posters` collection (`QrPosterGalleryView`). Each saved poster can be toggled on/off as an active Tracked QR Asset with a unique `posterId` embedded in its `/qr/scan` redirect URL, enabling per-poster scan telemetry, conversion analytics, duplication, PDF/PNG export, and 1-click reloading into the Studio.


## QR SCAN ROUTING & OWNER LEAD CAPTURE ARCHITECTURE SYNC (UPDATED)

### 1. Live Menu Scan Routing
- Route: `/trucks/:truckId?qr_action=menu#menu`
- Behavior: Telemetry logged via `/qr/scan`, auto-scrolls directly to the Menu Offerings section (`id="menu"`), highlighting the digital menu.

### 2. Leave Review Scan & Moderation Pipeline
- Route: `/trucks/:truckId/review` (`TruckQrReviewCapturePage`)
- Behavior: Dedicated, branded customer review capture interface with 1-5 star interactive rating, one-tap compliment highlights, favorite dish picker, and comment input.
- Moderation Queue: Reviews submitted from QR scans default to `moderationStatus: 'pending_approval'`. They are held privately in the Truck Owner Portal (`OwnerReviewSyncTab`) until the truck owner clicks **Approve & Publish** (which updates the public rating and count) or **Delete**.

### 3. Book Catering Scan & Exclusive Lead Capture
- Route: `/catering?truck=:truckId&source=qr` (`ExclusiveTruckQrCateringForm`)
- Behavior: Direct, single-page catering inquiry branded specifically for that food truck with confidentiality guarantees.
- Lead Protection: Captured leads are stored with `leadSource: 'qr_scan'` and displayed in the Truck Owner Portal's dedicated **Private QR Leads** tab (`OwnerCateringBiddingTab` & `ManualLeadsPipelineTab`). Leads are 100% private and never broadcast or shared with competing trucks.

### 4. Custom URL Forwarding Bridge
- Route: `/qr/scan?preset=custom&dest=...`
- Behavior: Automatically normalizes custom URLs (e.g. `instagram.com/mytruck` -> `https://instagram.com/mytruck`), logs scan telemetry, and displays a dedicated External Destination Bridge with direct navigation and a one-click new-window link for 100% reliable opening across browsers and iframe environments.
