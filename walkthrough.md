# Security Summary

**Reviewed Files**: 6 (`firestore.rules`, `firebase-blueprint.json`, `src/firebase.tsx`, `src/services/userService.ts`, `src/pages/AuthPortal.tsx`, `server.ts`)
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Open Public Read/Write Rules | `firestore.rules` | 58–568 | Almost every collection (110+ paths) allowed unrestricted `if true` reads and writes by unauthenticated visitors, exposing PII, financial ledgers, messages, and admin configs. | High | Fixed | Replaced all open `if true` rules with least-privilege authentication, ownership, role, and schema validation checks across all 116 collections and subcollections. |
| Unverified Admin Email Check | `firestore.rules` | 31 | The Super Admin check matched `request.auth.token.email` without verifying `email_verified == true`. | High | Fixed | Required `request.auth.token.email_verified == true` whenever matching the Super Admin email address or client emails. |
| Self-Service Role & Pro Escalation | `firestore.rules` | 60, 74 | Any caller could write `role: 'super_admin'`, `isAdmin: true`, or `isPro: true` to `/owners/{uid}` or `/users/{uid}`. | High | Fixed | Restricted self-registration to non-privileged roles (`foodie` / `truck_owner`) with `isAdmin == false` and locked `role`, `isAdmin`, `isPro`, `isProMember`, `isSuspended`, and `assignedLocations` on user updates. |
| Overbroad Location Manager Role | `firestore.rules` | 51 | `isLocationManager()` granted location management permissions to every `truck_owner` across all venues. | High | Fixed | Scoped `isLocationManager(locationId)` strictly to assigned managers/co-managers listed on that specific location document (or Super Admin). |
| Exposed Private Configs & API Keys | `firestore.rules` | 64, 109, 341, 385 | `system_settings` (holding Unsplash/gateway keys), `gateway_configs`, `owners/*/private_configs`, and `trucks/*/privateSettings` were publicly readable and writable. | High | Fixed | Restricted secret config collections to Super Admin only (allowing only named public UI config docs via `get`) and enforced owner-only Master Gate checks on private subcollections. |
| Cross-Tenant CRM, Billing & Messaging Exposure | `firestore.rules` | 171–311, 536–568 | Financial ledgers, Stripe payout records, catering invoices/leads/quotes, private chats, and classifieds inquiries were open to any reader/writer. | High | Fixed | Enforced strict per-owner, per-truck, per-participant, or verified-client-email access controls on both `get` and `list` operations. |
| Missing Collection Rule (`catering_rfp_messages`) | `firestore.rules` | 265 | Active collection `catering_rfp_messages` used by `PrivateChatManager.ts` had no explicit match block. | Medium | Fixed | Added an explicit participant- and owner-scoped rule block with message validation. |
| Unbounded Payloads & Missing ID Validation | `firestore.rules` | 17–568 | Writes had no document ID regex checks or field type, enum, string length, or array size limits. | Medium | Fixed | Applied `isValidId()` on single-document operations and entity validation helpers (`isValidOwnerProfile`, `isValidTruck`, `isValidReview`, `isValidCateringRequest`, `isValidClassifiedListing`, etc.) on all writes. |
| Terminal State & Counter Tampering | `firestore.rules` | 240, 269, 562 | Paid/void invoices, decided change orders, and public listing view/inquiry counters could be arbitrarily overwritten. | Medium | Fixed | Locked terminal statuses (`PAID_IN_FULL`, `VOID`, `CLIENT_APPROVED`, `CLIENT_REJECTED`, `ACCEPTED`, `DECLINED`) against non-admin edits and enforced monotonic `+1` increments on listing counters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Default-Deny Catch-All | `firestore.rules` | First rule block denies all unmatched paths (`allow read, write: if false;`). |
| Static Rules Linting | `eslint.config.mjs` | Configured `@firebase/eslint-plugin-security-rules`; `npx eslint firestore.rules` passes with 0 errors and 0 warnings. |
| Live Rules Deployment | `firestore.rules` | Deployed directly to the project's Firestore database via Firebase Rules deployment. |
| Server-Side Follow-Up Note | `server.ts`, `src/server/authMiddleware.ts` | Server routes currently use the unauthenticated client Firestore SDK and trust `x-user-*` headers; migrate privileged backend operations to verified Firebase ID token checks or client-authenticated calls before enabling public traffic on those API routes. |

## PoC Verification

### 1. Unverified Admin Email Spoofing & Self-Privilege Escalation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation / Unverified Email Trust |
| Impact | High |
| Affected File | `firestore.rules:90-100, 324-345` |
| Test Scenario | (A) Unverified token `{ email: 'gourminis@gmail.com', email_verified: false }` requests `get /owners/victimUid`; (B) Signed-in user `uid: 'u1'` writes `{ role: 'super_admin', isAdmin: true, isPro: true }` to `/owners/u1`. |

#### How It Was Fixed
Required `request.auth.token.email_verified == true` inside `isSuperAdmin()` and added `isNonPrivilegedOwnerCreate()` plus `affectedKeys().hasOnly(...)` allowlisting on `/owners/{ownerId}` create and update blocks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unverified request arrives at `match /owners/{ownerId}` `allow get` | Evaluates `isOwner(ownerId)` (`false`) then `isSuperAdmin()` |
| 2 | `isSuperAdmin()` checks `request.auth.token.email_verified == true` | Evaluates to `false`; falls back to DB role lookup which is also `false` -> **Denied** |
| 3 | User `u1` attempts `create` or `update` on `/owners/u1` with `isAdmin: true` | `isNonPrivilegedOwnerCreate()` and `affectedKeys().hasOnly(...)` both evaluate to `false` -> **Denied** |

#### Conclusion
**Fix Verified** - Neither unverified email spoofing nor self-assigned role/admin/Pro writes can grant elevated privileges.

### 2. Cross-Tenant PII, Secret Key, and Financial Ledger Access
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control / Sensitive Data Exposure |
| Impact | High |
| Affected File | `firestore.rules:597-645, 725-755, 1170-1180` |
| Test Scenario | Unauthenticated or non-owner user attempts `get /system_settings/unsplash`, `list /owners`, `list /manualLeads`, or `update /location_balances/loc1`. |

#### How It Was Fixed
Removed all `allow read, write: if true` rules on private/financial/admin collections, isolated `system_settings` to an explicit non-secret allowlist for `get` (with Super Admin required for secrets and all writes), and scoped `list` and `update` rules to verified ownership (`isTruckOwner`, `isLocationManager`, or `isSuperAdmin`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-admin requests `get /system_settings/unsplash` | `'unsplash'` is not in `['trading_card_config', 'mobile_layout', 'mobile_builder_config']` and `isSuperAdmin()` is `false` -> **Denied** |
| 2 | Truck Owner A requests `list /manualLeads` unfiltered or for Truck B | `isTruckOwner(existing().get('truckId', ''))` fails for any doc not owned by Owner A -> **Denied** |
| 3 | Unassigned user requests `update /location_balances/loc1` | `isLocationManager('loc1')` verifies explicit manager/co-manager assignment on `/locations/loc1`, returning `false` -> **Denied** |

#### Conclusion
**Fix Verified** - Private settings, API credentials, CRM leads, and financial balances are isolated to authorized owners, assigned managers, and Super Admins.
