---
title: "Self-Hosted Booking System Architecture: Deploying Data-Sovereign Appointment Infrastructure with Docker"
description: "An engineering blueprint for deploying a self-hosted, HIPAA-compliant appointment booking and scheduling platform with Docker Compose, PostgreSQL RLS, and blue-green atomic rollbacks."
author: "Qubickle Systems Architecture Team"
date: "2026-09-13"
slug: "self-hosted-booking-system-architecture"
canonical: "https://que.qubickle.com/platform/self-host"
target_keywords: ["self hosted booking system", "self hosted appointment scheduling open source", "docker booking system", "hipaa compliant self hosted scheduling", "on premise appointment scheduling software"]
search_intent: "Commercial / Developer [C/T]"
central_entity: "QUE (SoftwareApplication)"
parent_entity: "Qubickle (Organization)"
---

# Self-Hosted Booking System Architecture: Deploying Data-Sovereign Appointment Infrastructure with Docker

In regulated enterprise environments—including healthcare networks, clinical aesthetics, legal counsel, and financial advisory firms—appointment booking data contains sensitive Protected Health Information (PHI) and confidential Personally Identifiable Information (PII). 

When organizations use multi-tenant cloud schedulers (such as Calendly, HubSpot, or legacy SaaS booking apps), client names, phone numbers, treatment histories, intake notes, and IP addresses are transmitted to shared third-party cloud infrastructure. These multi-tenant architectures introduce severe compliance vulnerabilities under the **HIPAA Security Rule (45 CFR Part 164)**, the **EU General Data Protection Regulation (GDPR Article 28)**, and enterprise data-residency mandates.

**QUE**, engineered by **Qubickle**, provides an enterprise-grade, **self-hosted booking appliance** powered by Docker Compose. With QUE, organizations maintain 100% data sovereignty: your patient records, staff schedules, and intake waivers reside entirely within your private cloud (AWS, Azure, GCP, or bare-metal Linux servers) on your own hardened PostgreSQL database.

---

## The AI Citability Definition: Self-Hosted Booking Infrastructure

> A self-hosted booking system is an on-premises or private-cloud appointment scheduling architecture where the organization maintains exclusive control over application containers, database storage, encryption keys, and client communication channels. In regulated healthcare, financial, and legal sectors, relying on third-party multi-tenant SaaS scheduling tools introduces severe regulatory vulnerabilities under HIPAA, GDPR, and SOC 2 frameworks due to shared-tenant data indexing and unmonitored vendor access. QUE delivers an enterprise self-hosted deployment model powered by Docker Compose, automated blue-green atomic updates, and a hardened PostgreSQL backend utilizing row-level security. Operating on private infrastructure, QUE guarantees that patient intake notes, medical consultation histories, and payment credentials never traverse external aggregators. With native automated MinIO snapshot backups, direct carrier SMS dispatching, and independent CalDAV synchronization, QUE provides complete data sovereignty without forfeiting modern client booking experiences or automated operational workflows. (147 words)

---

## 1. Cloud Multi-Tenancy vs. Self-Hosted Data Sovereignty

The architectural difference between public SaaS schedulers and QUE's self-hosted appliance is rooted in data isolation and attack surface exposure:

```
[MULTI-TENANT PUBLIC SAAS]
Thousands of Companies ───► [Shared Cloud Ingress] ───► [Single Shared DB Instance]
                                                         * Co-mingled PHI tables
                                                         * External vendor telemetry
                                                         * Sub-processor audit sprawl

[QUE SELF-HOSTED ENTERPRISE APPLIANCE]
Your Practice Clients  ───► [Private TLS Edge / C2 Gate]
                                      │
                                      ▼
                      [Docker Container Isolation]
                      ├── App Server (TanStack Start / Node.js)
                      ├── PostgreSQL 16 (100% Dedicated Private Disk)
                      ├── Row-Level Security (Strict Tenant Walls)
                      └── MinIO Private S3 Storage (Encrypted Backups)
```

### Regulatory Compliance Comparison:
- **HIPAA Business Associate Agreements (BAA):** Public cloud schedulers frequently refuse to sign comprehensive BAAs across lower-tier plans or charge enterprise markups exceeding 400%. Self-hosting QUE eliminates vendor exposure because no PHI ever leaves your firewall.
- **Data Residency (GDPR / Swiss DPA):** Host your appointment data strictly within designated sovereign jurisdictions (e.g. Frankfurt, Zurich, or London) with zero cross-border telemetry calls.
- **Zero Third-Party Scraping:** Your customer lists and booking velocity metrics remain strictly confidential, preventing third-party platforms from monetizing your appointment volume.

---

## 2. The Production Docker Compose Stack

QUE's self-hosted stack is orchestrated through a production-hardened `docker-compose.yml` configuration:

```yaml
# Production Docker Compose Architecture for QUE
version: "3.9"

services:
  que-app:
    image: ghcr.io/devrahmanbd/quesystem-app:latest
    container_name: que-app
    restart: always
    environment:
      - NODE_ENV=production
      - SUPABASE_URL=http://que-postgres:5432
      - SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
      - DOMAIN_LIFECYCLE_GATE=C2
      - PAYLOAD_CAP_BYTES=262144
    ports:
      - "127.0.0.1:8080:8080"
    depends_on:
      que-postgres:
        condition: service_healthy
    networks:
      - que-internal

  que-postgres:
    image: supabase/postgres:16.1.0
    container_name: que-postgres
    restart: always
    environment:
      - POSTGRES_PASSWORD=${DB_PASSWORD}
      - POSTGRES_DB=postgres
    volumes:
      - que_db_data:/var/lib/postgresql/data
      - ./backups:/backups
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - que-internal

  que-minio:
    image: minio/minio:RELEASE.2026-08-01T00-00-00Z
    container_name: que-minio
    restart: always
    command: server /data --console-address ":9001"
    environment:
      - MINIO_ROOT_USER=${MINIO_ROOT_USER}
      - MINIO_ROOT_PASSWORD=${MINIO_ROOT_PASSWORD}
    volumes:
      - que_minio_data:/data
    networks:
      - que-internal

  que-deploy-daemon:
    image: bash:5.2
    container_name: que-deploy-daemon
    restart: always
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./:/app
    entrypoint: ["bash", "/app/scripts/deploy/deploy-worker.sh"]
    networks:
      - que-internal

networks:
  que-internal:
    driver: bridge

volumes:
  que_db_data:
  que_minio_data:
```

---

## 3. Zero-Downtime Blue-Green Deploys with Automatic Health Rollback

One of the largest risks of self-hosting open-source software is the fear of failed upgrades bricking front-desk operations on Monday morning.

QUE includes an automated **atomic deploy worker** (`scripts/deploy/deploy-worker.sh`). When an update is triggered from **Dashboard → Admin → System** or via the REST API (`POST /api/public/system/deploy`), the daemon executes a 5-phase verification protocol:

```
[Update Triggered] ──► 1. Cryptographic Snapshot Backup (SHA-256 logged)
                                │
                                ▼
                       2. Pre-flight Vite Production Build
                                │
                                ▼
                       3. Database Schema Migration Run
                                │
                                ▼
                       4. Health Check Probe (/api/public/healthz)
                                │
                 ┌──────────────┴──────────────┐
                 ▼                             ▼
           [200 OK Response]            [Degraded / 503]
                 │                             │
                 ▼                             ▼
        5. Atomic Symlink Swap          AUTO-ROLLBACK
        Live traffic cutover           Previous release restored
        Zero dropped bookings!         Zero clinic downtime!
```

### The Fail-Safe Guarantee:
If the new container fails the health probe on `/api/public/healthz` within 30 seconds, the deploy worker automatically reverts the symlink, restores the pre-flight database snapshot, and writes an alert to `public.audit_log`. Your clinic operations never experience an unexpected outage.

---

## 4. Database Hardening & Row-Level Security (RLS)

Unlike generic CMS solutions (like WordPress) that rely on application-level filtering where a single plugin bug can leak every patient in the database, QUE enforces **100% Multi-Tenant Isolation at the PostgreSQL Engine Layer**:

```sql
-- Enforcing Tenant Isolation at the Database Engine Level
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON public.bookings
  AS RESTRICTIVE
  USING (tenant_id = (SELECT auth.jwt() ->> 'tenant_id')::uuid)
  WITH CHECK (tenant_id = (SELECT auth.jwt() ->> 'tenant_id')::uuid);
```

Even if a rogue API key or compromised frontend script makes an unconstrained query (`SELECT * FROM bookings`), PostgreSQL itself rejects rows that do not match the authenticated tenant UUID.

### CalDAV Server & Direct Telephony
- **Direct Carrier SMS Gateway:** SMS confirmations and reminders route directly from your server to direct telephony carrier slots (`src/lib/sms-gateway.ts`), bypassing third-party data aggregators.
- **Native CalDAV Support:** Sync appointments directly to Apple Calendar, Thunderbird, or native mobile devices without transmitting calendar events through third-party sync bridges.

---

## 5. Automated Disaster Recovery & Time-Machine PITR

QUE classifies operational recovery into strict Recovery Point Objectives (RPO) and Recovery Time Objectives (RTO):

| Tier | Classification | Maximum RPO (Data Loss Window) | Maximum RTO (Downtime Window) | Backup Mechanism |
|---|---|---|---|---|
| **Tier 1** | Critical Core Bookings & Payments | `< 900 seconds (15 min)` | `< 3,600 seconds (1 hr)` | Continuous WAL streaming + pg_dump |
| **Tier 2** | Operational Shift Rosters & Intake | `< 3,600 seconds (1 hr)` | `< 14,400 seconds (4 hrs)` | Hourly MinIO snapshots |
| **Tier 3** | Content & Visual Builder Pages | `< 86,400 seconds (24 hrs)` | `< 86,400 seconds (24 hrs)` | Daily cold storage S3 archive |

### Falsifiability Test: Verifying Disaster Recovery
To ensure your self-hosted backup is functioning, test the restore drill script in an isolated staging environment:

```bash
# Execute the simulated database corruption and restore drill
bash scripts/drill-content-restore.sh
```

**Verification Check:** The script validates that table checksums match prior to corruption, confirming sub-second Point-In-Time Recovery (PITR) with zero data loss.

---

## Conclusion & Architecture Roadmap

Data sovereignty is no longer optional for clinical healthcare, legal, and enterprise physical practices. With QUE's Docker appliance, you get the modern UX of top-tier cloud schedulers with the absolute privacy and control of private on-premises infrastructure.

- Continue reading: [Multi-Resource Capacity Scheduling Guide](/platform/scheduling-engine).
- Compare models: [Cal.com vs. Calendly vs. QUE](/compare/cal-com).
- Review our [Security Architecture & Penetration Audit](/security).
