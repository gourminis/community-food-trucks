# Washington State Food Truck & Catering Fleet Platform: Master Architectural Blueprint & Handover Manifesto

**Version:** 4.2.0 (Production Release)  
**Application ID:** `8a3aa6f6-d9aa-48e7-835f-d5f0358fb551`  
**Runtime Environment:** React 19, Vite, Tailwind CSS v4, Express Server (`server.ts` on port 3000), TypeScript  
**Database & Auth:** Firebase Firestore (`ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551`), Firebase Authentication  
**Maps & Geolocation:** Google Maps JavaScript API (Demo Key / Custom Key Loader) & Geocoding Services  
**Charting & Analytics:** Recharts 3.x, SVG Vector Heatmaps, Custom Telemetry  

---

## 1. Executive Platform Summary
The platform is an enterprise-grade Washington State food truck hub, municipal spot scheduling manager, and multi-vendor catering RFP dispatch network serving Seattle, Bellevue, Tacoma, Spokane, Vancouver, Everett, Bellingham, Olympia, and surrounding counties.

The system orchestrates four primary user personas with strict Role-Based Access Control (RBAC):
1. **Public Foodies & Event Clients**: Geolocation truck discovery, live menus, shift schedules, verified reviews, and debounced catering RFP quotes.
2. **Food Truck Owners & Operators**: Fleet management, shift slot bookings, POS sales recording, Washington DOR tax compliance, QR studio, and back-of-house thermal label printer studio.
3. **Location & Venue Hosts**: Property spot setup, daily spot fee management, host approval workflows, and booking calendars.
4. **Super Administrators**: Platform governance, RBAC overrides, AdWords keyword planner, CMS text overrides, site visitor telemetry matrix, and financial ledger payouts.

---

## 2. In-Depth Site Map & Route Hierarchy

| Route Path | Associated Component | RBAC Clearance / Tier | Purpose & Description |
| :--- | :--- | :--- | :--- |
| `/` | `MasterEntryPortal.tsx` | Public / All Users | Platform landing page, high-impact directory entry, and primary portal router. |
| `/explore` | `Home.tsx` | Public / All Users | Interactive Food Truck Near You map with Google Maps markers, filters, and truck list. |
| `/host` / `/host-signup` | `HostPropertyPage.tsx` | Public / Property Hosts | Onboarding portal for property owners wanting to host food trucks. |
| `/register-truck` | `RegisterTruckPage.tsx` | Public / Truck Vendors | Vendor registration flow to join the food truck network. |
| `/locations` | `Locations.tsx` | Public / All Users | Regional food truck pods, breweries, business parks, and municipal parking directory. |
| `/trucks` | `Trucks.tsx` | Public / All Users | Comprehensive searchable food truck directory categorized by cuisine & dietary tags. |
| `/trucks/:truckId` | `TruckDetails.tsx` | Public / All Users | Detailed truck view: live menu, active shift schedules, customer reviews, and direct chat. |
| `/community` / `/feed` | `CommunityFeedPage.tsx` | Public / All Users | Real-time social stream with truck broadcasts, daily specials, and foodie check-ins. |
| `/favorites` | `FavoritesPage.tsx` | Foodie / Authenticated | Saved favorite trucks and bookmarked parking locations. |
| `/profile` / `/foodie` | `FoodieProfilePage.tsx` | Foodie / Authenticated | Foodie consumer account dashboard, review history, and saved event inquiries. |
| `/messenger` | `MessengerDashboard.tsx` | Authenticated Users | Real-time 1-on-1 and group messaging system between foodies, owners, and hosts. |
| `/auth` / `/login` / `/signup` | `AuthPortal.tsx` | Public / Guests | Firebase Authentication sign-in, sign-up, and password recovery portal. |
| `/marketplace` | `MarketplaceLandingPortal.tsx` | Public / All Users | Commercial food truck sales, kitchen equipment, commissary rentals, and spot trade. |
| `/catering` / `/catering/inquire` | `CateringInquiry.tsx` | Public / Event Clients | Interactive catering RFP inquiry builder with headcount estimator and budget calculator. |
| `/catering/view/:token` | `CateringClientPortal.tsx` | Public Client Token | Live public quote portal for event hosts to review truck bids, contracts, and invoices. |
| `/catering/:city` | `CityCateringLandingPage.tsx` | Public / Programmatic SEO | City-specific catering landing pages for 40+ WA cities (Seattle, Bellevue, Tacoma, etc.). |
| `/admin` | `AdminPortal.tsx` | `super_admin` Only | Super Admin Master Control Center: platform settings, bug tracking, CMS studio, AdWords. |
| `/admin/crm` | `CrmAudiencePage.tsx` | `super_admin` Only | Master CRM audience pipeline, automated email/SMS campaigns, and follower marketing. |
| `/admin/analytics` | `AnalyticsDashboard.tsx` | `super_admin` Only | Advanced Recharts analytics, peak-hour rush histograms, and Washington DOR tax diagnostic. |
| `/admin/ledger` / `/portal/ledger` | `LedgerDashboardView.tsx` | `super_admin`, `location_admin`, `truck_owner` | Financial ledger, payout settlement portal, and state/local sales tax reports. |
| `/admin/locations` / `/portal/locations` | `LocationsPortal.tsx` | `location_admin`, `super_admin` | Location Admin Portal: parking lot setup, spot pricing, and shift approval queue. |
| `/portal/location-manager` | `LocationManagerDashboard.tsx` | `location_admin`, `super_admin` | Venue host calendar dashboard, shift bookings, and infractions manager. |
| `/portal` | `OwnerPortal.tsx` | `truck_owner`, `super_admin` | Food Truck Owner Dashboard: menu editor, shift builder, compliance vault, and messaging. |
| `/portal/truck/:truckId` | `TruckDashboard.tsx` | `truck_owner`, `super_admin` | Single-truck management console for live operational status, media, and menu. |
| `/owner/sales-tax-lookup` | `SalesTaxRateLookupTool.tsx` | `truck_owner`, `location_admin`, `super_admin` | Washington DOR tax lookup tool by address or location lat/lng. |
| `/owner/qr-studio` | `QrCodeStudioPage.tsx` | `truck_owner`, `super_admin` | QR code generator and printable signage studio (Flyer Poster, Table Tent, Window Decal). |
| `/owner/label-studio` | `LabelStudioPage.tsx` | `truck_owner`, `super_admin` | Back-of-house kitchen label studio for Avery 5160 & 5163 thermal prep/expiration stickers. |
| `/qr/scan` / `/qr` | `QrRedirectTracker.tsx` | Public Scan Endpoint | Dynamic QR scan tracker with geospatial logging and redirect router. |

---

## 3. Database Schema & Firestore Collections

- **`trucks`**: Truck profiles (name, slug, cuisine, dietaryTags, description, phone, email, rating, location, isLive, menu, photos, socialLinks).
- **`parking_locations`**: Venues, lots, and food pods (address, coordinates, totalSpots, hostContact, dailyRates, rules, ordinances).
- **`shifts`**: Scheduled operating instances (truckId, locationId, date, timeSlot `lunch`/`dinner`/`late-night`, status `confirmed`/`pending`/`completed`, spotFee).
- **`booking_requests`**: Event-driven scheduling requests between trucks and location hosts (`status: 'pending'`).
- **`catering_requests`**: Event catering inquiries (clientName, clientEmail, eventDate, headcount, budget, city, status, quotes).
- **`sales`**: Point-of-sale transactions and invoice records (truckId, clientName, amount, stateTax 6.5%, localTax, total, paymentMethod, status).
- **`reviews`**: Verified customer reviews (truckId, authorName, rating 1-5, comment, isVerified, timestamp).
- **`users`**: Registered user profiles with RBAC roles (`super_admin`, `location_admin`, `truck_owner`, `foodie`).
- **`visitor_sessions`**: High-resolution visitor telemetry sessions (sessionId, visitorToken, role, device, pageViews, dwellTime, mapsApiCallCount).
- **`coupons`**: Promotional vouchers with atomic usage incrementation (`usesCount`, `redemptionHistory`).

---

## 4. Architectural Rules & Code Integrity Standard

1. **Form Debounce Standard**: All text and search inputs use a 300ms debounce buffer before issuing database writes, with instant bypass on explicit submit button clicks.
2. **React Hook Integrity**: All React Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`) are placed strictly at the top level of components before any conditional branches or early returns.
3. **No Native Sandbox Popups**: Standard browser popups (`window.alert()`, `window.confirm()`) are strictly forbidden; in-app modal state is required.
4. **Messenger Safety**: Real-time chat listens passively via `onSnapshot`. Metadata updates (`lastSeen`, `updatedAt`) only write on active user typing or message send.
5. **Print & Canvas Vector Quality**: Print exports (`labelPrintUtil.ts`, `qrExportService.ts`) compute exact single-line text width in points (`doc.getTextWidth()`) with 0.06" inner safety margins to eliminate text clipping.

---

## 5. Handover Instruction & Prompt for Fresh Chat Window

To start a new chat window and immediately lock in the exact context, copy and paste the command below into the new chat prompt:

```text
SYSTEM HANDOVER & CONTEXT LOCK-IN:
You are working on the Washington State Food Truck & Catering Fleet Platform (Applet ID: 8a3aa6f6-d9aa-48e7-835f-d5f0358fb551).
Refer to /PROJECT_BLUEPRINT_AND_HANDOVER.md and /docs/ARCHITECTURE_MANIFESTO.md for full system architecture, database schema, and site map.
The app runs on React 19, Vite, Tailwind v4, Express (server.ts on port 3000), and Firebase Firestore (ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551).
All core modules (Public Map, Owner Portal, Location Manager, Catering RFPs, Kitchen Label Studio, QR Studio, Admin Telemetry) are fully built and compiling with 0 errors.

Please acknowledge that you have locked in this architecture and stand ready for the next feature build or enhancement!
```
