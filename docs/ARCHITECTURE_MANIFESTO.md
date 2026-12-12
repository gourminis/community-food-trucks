# PRODUCTION FOOD TRUCK PLATFORM ARCHITECTURE & FEATURE MANIFESTO
**System Release Standard: v4.2.0-Enterprise • Production Source of Truth**

---

## 1. CORE SYSTEM INTENT & ARCHITECTURE CRITERIA

### 1.1 Technology Stack & Architectural Baseline
* **Frontend Runtime & View Layer**: React 19 with strict TypeScript typing across all components, schemas, and service interfaces.
* **Build Engine & Bundler**: Vite with ES module pipeline running strictly on `localhost:3000` in development (`npm run dev` running `tsx server.ts`) and serving static assets via Express in production.
* **Design & Styling Engine**: Tailwind CSS v4 featuring CSS variables, utility-first responsiveness, zero-pill typographic discipline, and 60-30-10 color allocation.
* **Database & Persistence Engine**: Native Google Cloud Firestore (`ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551`) with real-time snapshot listeners (`onSnapshot`) and debounced write pipelines.

### 1.2 Communication & Print Vector Architecture
* **Native System Client Bridges**: `mailto:` for customer quotes and invoice sharing; `sms:` for instant mobile dispatch and order notifications.
* **Back-of-House Thermal Label Maker Studio (`LabelStudioPage.tsx`)**: High-precision vector label engine (`labelPrintUtil.ts`) supporting Avery 5160 (30-up) and 5163 (10-up) sheets with dynamic character font scaling (`doc.getTextWidth()`) and 0.06" inner safety margins to eliminate text clipping.
* **In-Memory & Canvas QR Signage Studio (`QrCodeStudioPage.tsx`)**: Client-side canvas QR code generation for Flyer Posters, Table Tents, Window Decals, and Mini Cards.

---

## 2. GLOBAL MASTER ROUTING MATRIX & SITE MAP

| Route Path | Display Name | Technical Purpose & Access Level |
| :--- | :--- | :--- |
| `/` | **Master Portal Entry** | Multi-role platform entry point and portal switcher. |
| `/explore` | **Food Trucks Near You** | Interactive Google Maps viewport with live truck pins, distance calculation, and search filters. |
| `/host` / `/host-signup` | **Host Property Portal** | Property owner onboarding to host food truck parking spots. |
| `/register-truck` | **Register Food Truck** | Vendor onboarding flow to join the food truck network. |
| `/locations` | **Food Truck Locations** | Regional business park, brewery, and municipal pod directory. |
| `/trucks` | **Food Truck Directory** | Searchable food truck catalog with cuisine, dietary (GF, Vegan, Halal), and rating filters. |
| `/trucks/:truckId` | **Truck Details** | Live truck profile, menu items, operating shift schedule, and customer reviews. |
| `/community` / `/feed` | **Community Feed** | Live social broadcast stream for vendor updates, daily specials, and check-ins. |
| `/favorites` | **Favorites** | Saved favorite food trucks and parking locations for registered foodies. |
| `/profile` / `/foodie` | **Foodie Dashboard** | Consumer account hub, review history, and saved event inquiries. |
| `/messenger` | **Live Messenger** | Real-time chat interface between foodies, food truck owners, and venue hosts. |
| `/auth` / `/login` | **Authentication** | Firebase Auth login, registration, and role switching. |
| `/marketplace` | **Marketplace** | Classified board for commercial trucks, kitchen equipment, and commissary rentals. |
| `/catering` | **Catering & Events RFP** | Multi-step catering inquiry builder, headcount estimator, and instant quote calculator. |
| `/catering/view/:token` | **Public Quote Portal** | Public client event portal to review truck proposals, contracts, and invoices. |
| `/catering/:city` | **City Catering SEO** | Programmatic landing pages for 40+ Washington State cities. |
| `/admin` | **Master Admin Portal** | Super Admin control center, platform overrides, AdWords planner, and CMS text studio. |
| `/admin/crm` | **CRM Audience Portal** | Master CRM audience pipeline, follower broadcast lists, and email/SMS triggers. |
| `/admin/analytics` | **Analytics & Tax Hub** | Recharts analytics, peak-hour rush histograms, and Washington DOR sales tax diagnostic. |
| `/admin/ledger` | **Financial Ledger** | Sales transaction ledger, revenue settlement, and tax reporting (`super_admin`, `location_admin`, `truck_owner`). |
| `/portal/locations` | **Location Admin Portal** | Venue parking lot manager, spot pricing, and shift approval queue. |
| `/portal` | **Truck Owner Portal** | Owner dashboard: menu management, shift builder, compliance vault, and square/stripe sync. |
| `/owner/sales-tax-lookup` | **Tax Rate Lookup Tool** | Washington State DOR sales tax rate lookup by address or lat/lng. |
| `/owner/qr-studio` | **Print Signage Studio** | Custom QR code generator and printable signage studio (Flyer Poster, Table Tent, Window Decal). |
| `/owner/label-studio` | **Kitchen Label Studio** | Thermal label printer studio for Avery 5160 & 5163 prep/expiration stickers. |
| `/qr/scan` | **QR Redirect Tracker** | Dynamic QR code scan tracking and geospatial audit router. |

---

## 3. RIGID RBAC ROLE MATRIX & PERMISSIONS

- **SUPER ADMIN (`role: 'super_admin'`)**: Absolute read/write clearance across all collections, CMS overrides, AdWords keyword planner, site visitor telemetry, and global tax diagnostics.
- **LOCATION ADMIN (`role: 'location_admin'`)**: Management of assigned parking locations, spot pricing, host rules, and shift approval queues.
- **TRUCK OWNER (`role: 'truck_owner'`)**: Operational management of owned trucks, menus, shift bookings, POS sales recording, QR codes, and thermal labels.
- **FOODIE (`role: 'foodie'`)**: Public browsing, saved favorites, submitting verified reviews, and submitting catering RFPs.

---

## 4. CODEBASE INTEGRITY RULES

1. **Form Debounce**: All input-bound text and search handlers maintain a 300ms debounce buffer before issuing database writes.
2. **Hook Integrity**: All React Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`) are placed at the absolute top of the component layout prior to any conditional checks or early returns.
3. **No Native Sandbox Popups**: Standard browser popups (`window.alert`, `window.confirm`) are strictly prohibited; in-app modal state is used instead.
4. **Messenger Safety**: Live messaging interfaces passively read streams via `onSnapshot` and never perform idle write updates on mount.
