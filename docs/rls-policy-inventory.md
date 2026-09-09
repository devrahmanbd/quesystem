# Row-Level Security (RLS) Policy Inventory

This document provides a comprehensive audit of the Row-Level Security (RLS) policies implemented in the QUE system as of **Phase 13 (Tenant Isolation Proof)**. The system utilizes Supabase RLS to enforce multi-tenant isolation at the database layer, supplemented by application-layer checks in `src/lib/company-access.ts`.

## 1. Security Philosophy
The QUE security model operates on a **Fail-Closed** principle:
- All tables have RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
- Policies are scoped by `company_id` (tenant) or `user_id` (actor).
- **Public access** is strictly limited to discovery (e.g., resolving a company by domain) and submission (e.g., creating a booking).
- **Tenant access** is granted only to verified members of that specific company via the `public.is_company_member(company_id, user_id)` helper function.
- **Super Admin access** is restricted to system-wide maintenance tables and global observability.

## 2. Core Tenant Isolation Matrix

| Table Category | Isolation Level | Primary Policy Mechanism |
| :--- | :--- | :--- |
| **Transactional** (Bookings, Appointments) | **Strict Tenant** | `is_company_member(company_id, auth.uid())` |
| **Organizational** (Companies, Members) | **Strict Tenant** | `owner_id = auth.uid()` OR `is_company_member` |
| **Resources** (Services, Locations, Staff) | **Tenant + Public Read** | `SELECT` if published; `ALL` if member |
| **Security/Audit** (Security Events) | **Super Admin Only** | `has_role(auth.uid(), 'super_admin')` |
| **System** (Observability, Platform Settings) | **Super Admin Only** | `has_role(auth.uid(), 'super_admin')` |

## 3. Detailed Policy Inventory (Sampling)

The following table summarizes the protection status of high-risk tables identified during the Phase 13 audit.

| Table | Status | Key Policies |
| :--- | :--- | :--- |
| `bookings` | ✅ **Full** | `bookings company read`, `bookings company manage`, `customer reads own` |
| `companies` | ✅ **Full** | `companies owner update`, `Public resolve by domain` |
| `company_members` | ✅ **Full** | `members self read`, `members owner manage` |
| `security_events` | ✅ **Full** | **Super Admin Only** (Anon revoked, Member revoked) |
| `services` | ✅ **Full** | `services public read`, `services owner manage` |
| `staff_members` | ✅ **Full** | `staff owner manage`, `staff self update` |
| `payment_accounts` | ⚠️ **Partial** | `members manage payment accounts` (Lacks strict tenant scope in USING) |
| `customer_accounts` | ⚠️ **Partial** | `customer manages own` (Lacks company-level access for staff) |

## 4. Identified Gaps & Remediation

### 4.1. Unscoped Payment Accounts
**Risk:** The `payment_accounts` table policies use `members manage payment accounts` without a strict `company_id` check in the `USING` clause in some migration versions.
**Remediation:** Phase 14 will refactor these policies to use explicit `company_id` equality checks. Application-layer `requireCompanyAccess` currently prevents cross-tenant leaks in the dashboard.

### 4.2. Missing Schema Policies
**Risk:** Tables like `event_types`, `integrations_config`, and `domain_configurations` were identified in application code but lack corresponding RLS policies in the current migration history.
**Remediation:** These tables will be hardened in Phase 17 (Custom Domains) and Phase 22 (API/SDK).

### 4.3. Security Event Audit Trail
**New in Phase 13:** The `security_events` table is the first table to implement **Super Admin Only** RLS. Even tenant owners cannot see their own security event trail, preventing an attacker who gains owner access from "wiping their tracks" in the audit log.

## 5. Maintenance
This inventory is updated every 5 phases of the **TODO-PHASES-1-12.md** hardening program. The next full audit is scheduled for **Phase 18**.
