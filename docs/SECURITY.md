# 🛡️ MyTravel Security Guide (`SECURITY.md`)

> **Secure code. Trusted products.**  
> Security practices, configurations, and Malaysia PDPA guidelines for keeping **MyTravel** and our travellers safe.

---

## 01 · Purpose
This document defines the mandatory security practices, privacy controls, and architectural guardrails protecting the **MyTravel** application (Ionic 8 · Angular 20 · Capacitor 8 · Firebase 13), Malaysia transit/tourism datasets, and traveller identities. It applies to **all contributors—both human developers and AI coding agents**.

---

## 02 · Core Principles
- [x] **Security by design, not an afterthought:** Every route, Firestore collection, and client form enforces authorization and schema validation before deployment.
- [x] **Principle of least privilege:** Anonymous/guest sessions access public transit & tourism read paths only; administrative curation (`/admin`) requires verified `admin` role authorization.
- [x] **Protect user data & Malaysia PDPA (2010 / 2024 Amendment) compliance:** Strictly enforce Data Minimization—raw 12-digit MyKad NRIC and Passport numbers are **never** persisted to Firestore or `localStorage`.
- [x] **Validate all inputs & external requests:** Enforce client + server (`firestore.rules`) type, length, and enum bounds on every write.
- [x] **Keep dependencies & infrastructure updated:** Audit production dependencies via `npm audit --omit=dev` and automated Mac mini M1 CDP + 6-Phase Security sweeps on every commit.
- [x] **Transparency & user control:** Clearly explain why verification attributes are requested and clear local session state on sign-out.

---

## 03 · Authentication & Authorization
- [x] **Managed Authentication Provider:** Uses **Firebase Authentication** (Email/Password + Google OAuth 2.0 with `Cross-Origin-Opener-Policy: same-origin-allow-popups`).
- [x] **Strong Password Policy:** Minimum **8 characters** enforced on client registration (`login.page.ts`) and Firebase Auth password policy.
- [x] **Role-Based Access Control (RBAC):**
  - Client route guard (`src/app/guards/admin-auth.guard.ts`) blocks unauthenticated or non-admin navigation to `/admin`, redirecting to `/login`.
  - Server-side `firestore.rules` enforces `isAdmin()` (`request.auth.token.admin == true` or admin-provisioned `users/{uid}.role == 'admin'`) and locks `role`, `uid`, and `createdAt` as immutable on client writes.
- [x] **Anti-Tampering Bounds:** `ecoPoints` deltas are server-capped per write in `firestore.rules` (`<= +500`) to block client score spoofing.

---

## 04 · Environment & Secrets
- [x] **Template Separation:** Non-sensitive configuration keys are documented in `.env.example`; real secrets, service-account keys (`serviceAccountKey.json`), and `.env` files are gitignored.
- [x] **Firebase Browser Key Scoping:** Because Firebase Web `apiKey` identifiers are public-by-design, restrict the key in **Google Cloud Console → APIs & Services → Credentials** to exact HTTP Referrers (`localhost`, `mytravel-app-84442.web.app`, `mytravel-app-84442.firebaseapp.com`) and minimal required Firebase APIs.
- [x] **Environment Isolation:** Use separate Firebase projects for staging/development vs. production releases before public launch.

---

## 05 · Data Protection (PDPA & XSS Defense)
- [x] **Zero Raw National ID Storage:** `AuthService` validates MyKad (JPN format) / Passport (ICAO format) transiently in memory and persists **only** `maskedIdNumber` (e.g., `******-10-5678`), `birthState`, and `isVerified`. `firestore.rules` explicitly rejects any document containing `idNumber`.
- [x] **No PII in `localStorage`:** Only non-sensitive guest UI preferences are cached locally and cleared immediately upon `logout()`.
- [x] **DOM XSS Prevention:** Avoid raw `innerHTML` and Angular `bypassSecurityTrust*` APIs; enforce Content-Security-Policy (`object-src 'none'; base-uri 'self'`).
- [x] **Encryption in Transit & at Rest:** All Firebase Auth, Firestore, and tile endpoints enforce HTTPS/TLS 1.3; Firestore encrypts data at rest via AES-256.

---

## 06 · API & Backend Security
- [x] **Hardened `firestore.rules`:** Default deny-all (`allow read, write: if false`) with per-collection `hasOnlyAllowedFields(...)` schema validation across `users`, `stamps`, `pois`/`attractions`, `events`, `community_posts`, `verifications`, and `community_reports`.
- [x] **HTTP Security Headers (`firebase.json`):**
  - `Content-Security-Policy`: restricts `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`.
  - `X-Content-Type-Options: nosniff` & `X-Frame-Options: DENY`.
  - `Referrer-Policy: strict-origin-when-cross-origin`.
  - `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.
- [x] **Abuse & Rate Limiting:** Pair Firebase Auth rate limits with **Firebase App Check** (reCAPTCHA Enterprise on Web / Play Integrity & App Attest on Capacitor mobile).

---

## 07 · Dependencies & Infrastructure
- [x] **Continuous Automated Security & CDP QA:** Every commit on `DT0072/MyTravel-app` is automatically audited on Mac mini M1 (`mytravel_qa_agent.py`) via Chrome DevTools Protocol + Cloudflare 6-Phase Security checks + `npm audit --omit=dev`.
- [x] **WCAG 2.1 AA Accessible Defaults:** Pinch-to-zoom remains unlocked (`user-scalable` enabled) and semantic titles/labels are verified across all 12 routes.

---

## 08 · Incident Reporting
- **Private Disclosure Only:** Do **not** open public GitHub issues for security vulnerabilities or PII exposures.
- **How to Report:** Contact the project maintainer privately at `security@mytravel-malaysia.app` (or direct maintainer channel) with:
  1. Affected route, service file, or Firestore collection.
  2. Clear step-by-step reproduction proof-of-concept.
  3. Potential impact on traveller data or transit integrity.
- **Response SLA:** Critical reports are triaged within **24 hours** and patched within **72 hours**.
