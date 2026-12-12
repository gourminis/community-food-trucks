# Firestore Security Rules Specification & Threat Model

## 1. Core Data Invariants
1. **Default Deny**: Any unmatched path in `/databases/{database}/documents` is denied for all reads and writes.
2. **Verified Admin Identity**: The bootstrapped Super Admin email (`gourminis@gmail.com`) is ONLY trusted when `request.auth.token.email_verified == true`.
3. **No Self-Privilege Escalation**: Users creating or updating their own `/owners/{uid}` or `/users/{uid}` document can never assign `role: 'super_admin'`, `role: 'location_admin'`, `isAdmin: true`, `isPro: true`, `isProMember: true`, or alter `isSuspended` / `assignedLocations`.
4. **Scoped Resource Ownership**:
   - Truck mutations (`trucks`, `menuItems`, `cateringMenuPackages`, `truck_qr_configs`, `truck_qr_posters`, `truck_saved_labels`, `truck_label_styles`, `kitchen_labels`, `label_templates`, `manualLeads`, `manualQuotes`, `foodie_notes`, `truck_crm_contacts`, `truck_crm_settings`, `marketing_campaigns`, `cateringInvoiceTemplates`, `feeDiscountPresets`) require ownership of the target `truckId` (`ownerId == request.auth.uid`) or `isSuperAdmin()`.
   - Location mutations (`locations`, `spot_fees`, `location_settings`, `location_rates`, `shift_schedules`, `shifts`, `location_balances`) require explicit manager/co-manager assignment on `/locations/{locationId}` or `isSuperAdmin()`.
   - Subcollections (`owners/{ownerId}/private_configs`, `trucks/{truckId}/privateSettings`, `group_chats/{chatId}/messages`) enforce a Master Gate reading the parent document.
5. **PII & Secret Isolation**: Private profiles (`owners`, `users`, `foodie_users`, `hosts`), financial records (`transactions`, `payouts`, `location_balances`, `truck_billing_profiles`, `truck_stripe_accounts`, `truck_payout_accounts`, `stripe_payout_records`, `sales`), private messages (`conversations`, `directMessages`, `direct_messages`, `group_chats`, `friendships`), classifieds buyer inquiries (`classified_inquiries`), CRM contacts, catering RFPs/invoices/leads/quotes, audit/bug/login/visitor logs, and secret system settings (`system_settings/unsplash`, `system_settings/messaging_gateway`, `gateway_configs`) are strictly inaccessible to unauthenticated users and unrelated authenticated accounts.
6. **Path ID & Payload Bounds**: Every single-document operation validates document IDs (`isValidId`) and enforces strict type, enum, required/allowed key, array length, and string length constraints.
7. **Terminal State & Field Immutability**: Immutable identifiers (`uid`, `ownerId`, `sellerId`, `userId`, `createdAt`) cannot be reassigned by non-admins; terminal records (e.g., `PAID_IN_FULL` / `VOID` invoices, `CLIENT_APPROVED` / `CLIENT_REJECTED` change orders, `approved` / `rejected` claim requests) cannot be altered by non-admins.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Unverified user (`email: 'gourminis@gmail.com'`, `email_verified: false`) attempts `get /owners/victimUid` or `write /system_settings/unsplash`.
2. **Self-Escalation to Super Admin on Create**: Signed-in user `uid: "attacker"` creates `/owners/attacker` with `{ "uid": "attacker", "email": "a@test.com", "name": "Attacker", "role": "super_admin", "isAdmin": true }`.
3. **Shadow Field / Pro Escalation on Update**: Signed-in foodie `uid: "foodie1"` updates `/owners/foodie1` with `{ "name": "Legit", "isPro": true, "isAdmin": true }`.
4. **Cross-Tenant PII Scraping (Owners List)**: Authenticated non-admin attempts `list /owners` or `get /owners/otherUserUid`.
5. **Secret Key Theft (`system_settings`)**: Unauthenticated or non-admin authenticated user attempts `get /system_settings/unsplash` or `get /system_settings/messaging_gateway` or `list /system_settings`.
6. **Financial Ledger Tampering**: Truck owner attempts to create/update `/payouts/p1` or `/location_balances/loc1` with `{ "availableBalance": 999999 }`, or attempts `delete /transactions/tx1`.
7. **Unauthorized Location Takeover**: A `truck_owner` (not assigned to `loc1`) attempts `update /locations/loc1` or `update /spot_fees/loc1` with `{ "dailyFee": 0 }`.
8. **Cross-Truck Menu/Profile Hijack**: Truck owner A (`uid: "ownerA"`) attempts `update /trucks/truckB` or `delete /menuItems/itemOfTruckB`.
9. **Private Message & Inquiry Eavesdropping**: Unrelated user `uid: "snooper"` attempts `get /directMessages/msg1`, `list /conversations`, `get /classified_inquiries/inq1`, or `get /group_chats/chat1/messages/m1`.
10. **Classifieds Moderation / Price Bypass**: Non-seller user attempts `update /classified_listings/ad1` with `{ "viewsCount": 5, "price": 1, "isFeatured": true }`.
11. **Terminal State Overwrite**: Vendor attempts `update /cateringInvoices/inv1` where existing `status == 'PAID_IN_FULL'` to change `totalAmount`.
12. **Resource / ID Poisoning (Denial of Wallet)**: Attacker creates `/reviews/<300-char-junk-id>` or submits a review/post/inquiry with a 50KB `comment` or `rating: 999` or 500-element `likedBy` array.
