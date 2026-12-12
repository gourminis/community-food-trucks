# Condensed Book Spots Workspace & Side-by-Side Location Matrix

Redesign the Book Spots workspace and its calendar toolbar into a high-density, single-viewport booking experience where owners can compare every parking hub, shift, and open stall side-by-side without scrolling through stacked banners or duplicate controls.

## User Review & Critical Decisions

> [!IMPORTANT]
> The plan below incorporates all three design preferences confirmed during discovery. Please review the layout, toolbar cleanup, and interaction model before we proceed with implementation.

- **Confirmed Scope**: Redesign the **Book Spots workspace and calendar toolbar only**, keeping the Owner Portal header and Quick Tiles bar intact.
- **Confirmed Layout**: Replace the 4-step stacked cards and gradient banner with a **dense side-by-side table comparing all locations and spots** at once.
- **Confirmed Toolbar & Picker Cleanup**: **Hide Grid Calendar–only controls** (month stepper, date range picker, multi-truck toggle, and calendar legend checkboxes) while in Spot Matrix mode, and **remove duplicate truck pickers** by syncing directly with the Owner Portal's active truck selection.

---

## 1. Overview & Core Concept

- **What It Does**: Transforms the spot booking experience from a vertically sprawling 4-step wizard (banner → truck cards → location cards → date/shift cards → dark parking lot map) into a streamlined, context-aware toolbar paired with an interactive side-by-side Location & Spot Matrix table.
- **Target Audience / Persona**: Food truck owners and fleet operators who regularly check multiple parking hubs across upcoming days and want to spot open stalls, compare daily rates, and reserve a spot in 1–2 clicks.
- **Key Value**: Cuts vertical chrome by over 60%, eliminates redundant truck selectors and irrelevant Grid Calendar controls, and brings all parking hubs, shift windows, stall statuses, and pricing above the fold on a single desktop viewport.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Instant Above-the-Fold Scan**: Opening **Book Spots** shows a single slim toolbar row (mode switch between Spot Matrix and Grid Calendar + essential actions) immediately followed by a compact date strip and the full Location & Spot Matrix table.
2. **Pick a Date in One Click**: Owners tap `Today`, `Tomorrow`, `Sat`, `Sun`, any day in the compact 14-day strip (each day shows aggregate open spot count across all hubs), or jump to any future date via the inline date picker.
3. **Compare All Locations & Spots Side-by-Side**: Every parking hub appears as a compact horizontal row showing its name/address, active shift selector (when multiple shifts exist for that day), clickable stall buttons (`#1`, `#2`, `#3`, ...), daily rate, and a direct booking action.
4. **Select & Reserve Without Scrolling**: Clicking any open stall selects that location, shift, and spot simultaneously and updates the slim confirmation bar directly beneath the matrix (with optional booking notes, dynamic pricing formula toggle, and one-click confirmation). Owners can also click a row's direct `Book` action to reserve immediately.
5. **Conflict, Lock & Super Admin Override Handling**:
   - If the active truck already has an overlapping booking for that date/shift, a concise inline conflict banner explains the existing booking and disables conflicting bookings.
   - Locations without manager-created shifts clearly display a `Locked` status; Super Admins retain an inline `Override Lock` control right inside that location's row with explicit re-lock support.
   - The `Configure Shifts` button opens the existing custom shift configuration modal for any selected location.

### Visual Identity & Theme

- **Aesthetic Direction**: High-density SaaS operations table — crisp, utilitarian, scannable, and free of decorative hero gradients, oversized emoji banners, and nested "cards within cards."
- **Color Palette & Mood (60-30-10 Discipline, Full Light & Dark Mode Pairing)**:
  - *60% Dominant Neutral Canvas*: Clean white (`bg-white dark:bg-slate-900`) and subtle slate canvas (`bg-slate-50 dark:bg-slate-950`) with 1px hairline borders (`border-slate-200 dark:border-slate-800`).
  - *30% Structural Surfaces*: Muted table header tint (`bg-slate-50/80 dark:bg-slate-900/80`), subtle row hover highlights, and quiet metadata text (`text-slate-500 dark:text-slate-400`).
  - *10% Semantic Action & Status Accents*: Emerald (`#16A34A`) strictly for open/selected stalls and primary booking confirmation; Amber (`#D97706`) for active shift emphasis or Super Admin override warnings; Crimson (`#DC2626`) for taken/blocked/conflict states. Every status pairs color with explicit text labels and/or functional icons (never color alone).
- **Typography & Hierarchy**:
  - Preserves the application's configured sans-serif type system with clear size discipline (14px–15px section/row titles, 12px–13px table cells and controls, 11px quiet metadata).
  - Strictly enforces `font-mono tabular-nums` on all spot numbers, shift time windows, spot availability counts, and daily fee figures so columns align cleanly without layout jitter.
  - Zero-pill metadata discipline: static hub addresses, shift times, and rate types render as clean unboxed text with `·` separators rather than stacked capsule badges.
- **Component Styling & Layout**:
  - Single-elevation flat surfaces with subtle 1px hairlines — eliminating heavy drop shadows, thick outer card frames, and nested card wrappers.
  - Compact table rows (`min-h-[56px]`, responsive horizontal scroll or clean mobile stacked rows on narrow screens) with single-line controls (`whitespace-nowrap shrink-0`).
  - Consistent button padding (`px-3 py-1.5` for compact matrix controls, `px-4 py-2` for primary booking actions) and touch-friendly target sizing.

### Interactive Feedback & Motion

- Fast 150ms transitions on stall selection, shift tab switches, and row hover states (compositor-friendly opacity/color/border transitions — no bouncy icons or pulsing pings).
- Immediate inline confirmation and error banners directly above the matrix when a booking succeeds or fails, with explicit dismiss controls.
- Clear empty states when all locations are filtered out (`Open Only` filter returns 0 hubs) with a 1-click `Show All Locations` reset button.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Context-Aware Calendar Toolbar**
  - *Chosen Approach*: Keep Row 1 of the Calendar & Spot Booking toolbar minimal (Title, `Spot Matrix` / `Grid Calendar` segmented toggle, and compact actions) and render Row 2 (Month stepper, Date Range picker, Truck selector, Both Trucks switch, and Grid layer checkboxes) **only** when `Grid Calendar` mode is active.
  - *Why*: In Spot Matrix mode, month navigation and calendar overlay checkboxes do nothing and consume ~52px of prime above-the-fold height.
  - *Alternatives Considered*: Disabling Row 2 controls visually while keeping them rendered — rejected because it preserves vertical clutter without adding utility.

- **Decision 2: Single Source of Truth for Active Truck**
  - *Chosen Approach*: Pass the active truck ID from the Owner Portal / Calendar dashboard directly into the Spot Matrix, removing the Step 1 truck picker card and the redundant toolbar truck dropdown in Spot Matrix mode. Show a quiet inline active-truck status readout (e.g., `Booking for Gourminis · Free Lunch Shift` or `Booked This Shift`) in the matrix header bar. If the parent dashboard is set to `ALL` trucks (from Grid view), automatically resolve to the owner's primary/last selected truck so booking always targets a concrete truck.
  - *Why*: Eliminates the 3x duplicate truck selectors visible in the screenshot while preserving live shift-conflict feedback for the active truck.
  - *Alternatives Considered*: Keeping a compact truck dropdown inside the matrix bar — skipped per confirmed user preference to remove duplicate truck pickers.

- **Decision 3: Per-Location Shift Selection Inside the Matrix**
  - *Chosen Approach*: Compute available manager-created shifts (plus Ghost/Super Admin override fallback shifts) per location for the selected date, storing an optional per-location active shift override map so owners can compare Lunch vs. Dinner stalls across different locations simultaneously.
  - *Why*: Different parking hubs can run different shift schedules on the same day; per-row shift switching lets owners inspect every hub without losing context.
  - *Alternatives Considered*: A single global shift dropdown for all locations — rejected because custom location shifts (e.g., Breakfast Blitz vs. Lunch) vary by hub.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Layout Diagram

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Owner Portal Shell (Unchanged: Sidebar + Top Header + Quick Tiles Bar)     │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │ activeTruckId, ownerId
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Calendar & Spot Booking Toolbar (Context-Aware)                            │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ Row 1 (Always): [Spot Matrix | Grid Calendar]    [Clean][GCal][Print]  │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ Row 2 (Grid Calendar ONLY): [Month Nav][Date Range][Truck][Checkboxes] │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │ viewMode === 'visual_picker'
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Condensed Spot Matrix Workspace (Single-Elevation Container)               │
│                                                                            │
│ 1. Date & Filter Command Strip                                             │
│    [Today][Tomorrow][Sat][Sun] | [14-Day Compact Strip] | [Jump Date]      │
│    Active Truck Status · [Search Hubs] [Open Only] [+ Configure Shifts]    │
│                                                                            │
│ 2. Side-by-Side Location & Spot Matrix Table                               │
│    ┌─────────────────┬──────────────────┬────────────────────┬──────┬────┐ │
│    │ Parking Hub     │ Shift & Hours    │ Stalls (Tap Spot)  │ Rate │Act │ │
│    ├─────────────────┼──────────────────┼────────────────────┼──────┼────┤ │
│    │ Broadview Tap.. │ [Lunch 11–2:30]  │ [#1 Open][#2 Taken]│ $50  │Book│ │
│    │ Expedia Group   │ No shifts (Lock) │ Locked [Override*] │ —    │ —  │ │
│    │ Gateway 112     │ [Lunch] [Dinner] │ [#1 ✓][#2 Open]    │ $45  │Book│ │
│    │ Starbucks Ctr   │ No shifts (Lock) │ Locked [Override*] │ —    │ —  │ │
│    └─────────────────┴──────────────────┴────────────────────┴──────┴────┘ │
│                                                                            │
│ 3. Compact Booking Summary & Confirmation Footer                           │
│    [Selected Truck → Hub · Spot # · Date · Shift · $Rate (Breakdown)]      │
│    [Optional Note Input]                         [Confirm & Book Spot #N]  │
└────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
  Existing Services: scheduleService · shiftScheduleService · locationService
                     bookableSpotService · platformSettingsService (Firestore)
```

### Data Model & State

- **Props & Synced State**:
  - `activeTruckId` passed from the Calendar dashboard (synced with Owner Portal's top/sidebar truck selector), resolving to a concrete `Truck` object for conflict checking and reservation creation.
  - Existing live subscriptions (`shiftScheduleService.subscribeShiftSchedules`) and platform pricing policy (`platformSettingsService.getPricingPolicy`) remain untouched.
- **Matrix-Derived View Models**:
  - **Per-Location Row Model** (memoized across `localLocations`, `liveShiftSchedules`, `schedules`, `selectedDateIso`, `shiftByLocationMap`, and `overrideByLocationMap`): computes each location's available shift groups, active shift, stall list, per-stall status (`open` | `taken` with occupant name & shift | `blocked`), daily fee, pricing breakdown, and lock/ghost state.
  - **14-Day Aggregate Availability**: each day tile in the compact date strip computes total open spots across all visible hubs on that date (filtered by current search query if active) so owners immediately see which upcoming days have open availability.
  - **Selection State**: `selectedLocationId`, `selectedSpotNumber`, `shiftByLocationMap` (active shift key per location), `overrideByLocationMap` (Super Admin lock override per location for the active date, reset whenever the date changes), `searchQuery`, and `onlyOpenLocations` boolean filter.

### Interactive Component & State Mapping

- **Mode Switch (`Spot Matrix` ↔ `Grid Calendar`)**: Toggles `viewMode`; immediately collapses or reveals Row 2 of the calendar toolbar.
- **Date Controls (`Today`/`Tomorrow`/`Sat`/`Sun`, 14-Day Strip, Native Date Input)**: Updates `selectedDateIso`, resets per-location Super Admin overrides, and recomputes all location row shift groups and stall availabilities in real time.
- **Search & `Open Only` Toggle**: Filters visible location rows client-side with zero network calls; displays a clean empty-state row with reset button if no rows match.
- **In-Row Shift Selector**: Updates `shiftByLocationMap[locationId]`, refreshes that row's stall tiles and rate, and selects that location if it becomes the active booking target.
- **In-Row Stall Click (`#1`, `#2`, ...)**: Sets `selectedLocationId`, aligns the active shift, sets `selectedSpotNumber`, and updates the bottom booking confirmation bar immediately.
- **In-Row `Book` / Footer `Confirm & Book Spot` Action**: Runs full validation (past-date guard, lock/override guard, active truck overlap conflict guard, stall availability guard), calls `scheduleService.createSchedule(...)`, shows inline success feedback, resets notes/override, and invokes `onBookingCreated()`.
- **Super Admin `Override Lock` / `Re-Lock`**: Toggles `overrideByLocationMap[locationId]` for that specific hub on the current date, unlocking fallback Lunch/Dinner/Full Day shift groups and stalls inside that row while preserving explicit audit flags on booking submission.
- **`Configure Shifts` Action (Toolbar & Per-Row Button)**: Selects the target location and opens the existing Shift Configuration Modal (`handleCreateLocationShift`, `handleDeleteLocationShift`) backed by `locationService.updateLocation`.
