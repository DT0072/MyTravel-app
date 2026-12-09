# MyTravel

![Angular](https://img.shields.io/badge/Angular-20-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![Ionic](https://img.shields.io/badge/Ionic-8-3880FF?style=for-the-badge&logo=ionic&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-13-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9.4-199900?style=for-the-badge&logo=leaflet&logoColor=white)

**Unified Responsive Web & Mobile Application for Nationwide Tourism Discovery and Real-Time Public Transport Integration in Malaysia (Visit Malaysia 2026).**

MyTravel is a cross-platform smart-tourism Progressive Web App (PWA) and Capacitor mobile application built with Ionic 8, Angular 20, Firebase 13, Leaflet, and Malaysia's official Open Data GTFS transit feeds (`api.data.gov.my`). It connects nationwide attraction discovery across all 13 states and 3 federal territories with multimodal public-transport routing (RAPTOR + live GPS vehicle telemetry), a Xiaohongshu/Instagram-inspired traveler community, bilingual English/Bahasa Melayu support, WCAG 2.2 accessibility controls, a 16-state Digital Passport, and an Admin CMS.

## Screenshots

<p align="center">
  <img src="src/assets/home_1.png" alt="MyTravel home screen" width="240" />
  <img src="src/assets/home_2.png" alt="MyTravel second home screen" width="240" />
  <img src="src/assets/mytravel/transit-map.png" alt="MyTravel transit map" width="240" />
</p>

<p align="center">
  <img src="src/assets/mytravel/wira-ui.png" alt="Wira guide UI" width="240" />
  <img src="src/assets/mytravel/manja-ui.png" alt="Manja guide UI" width="240" />
  <img src="src/assets/App-logo.png" alt="MyTravel logo" width="240" />
</p>

## Key Features

- **Nationwide Explore Dashboard (`Tab 1`)**: 214+ attractions across all 16 Malaysian states & federal territories, state spotlight pills, multi-photo swipeable galleries, bilingual Web Speech API audio heritage read-aloud (`en-MY` / `ms-MY`), 6 curated rail trails, Upcoming Events & Webinars, and Tourism Malaysia News & Media synced live from Firestore.
- **Multimodal Public Transport Navigation (`Tab 2`)**: Offline-capable RAPTOR journey planner (0–2 transfers across Rapid KL Rail/BRT/Bus & KTMB), live GTFS-Realtime vehicle positions rendered on an interactive Leaflet + OpenStreetMap map, step-by-step transit timelines, active navigation lock mode, and one-tap Google Maps directions handoff.
- **Traveler Community & Moderation (`Tab 3`)**: Xiaohongshu/Instagram-inspired discovery grid & feed, creator profiles, follow/following, saved bookmarks, post composer & editor, checkpoint verification missions, travel notices, and News & Media bridge.
- **Profile, Digital Passport & Accessibility (`Tab 4`)**: Firebase Authentication (Email/Password + Google OAuth), 16-state Digital Passport with auto-unlock on trip completion, Eco-Points & Rewards redemption, and WCAG-aligned accessibility controls (Standard/Large/Extra large text scaling, High Contrast, Reduce Motion, Underline Links, Wheelchair-accessible route prioritization, and instant EN/BM switching).
- **Admin CMS (`/admin`)**: Role-protected moderation & publishing console for Location Verification, Tourism Malaysia News & Media CMS, Bilingual Heritage Stories editor, Community Moderation, and Scout Submissions.
- **Real-Time Cloud Sync & PWA Offline Resilience**: Live Firestore `onSnapshot()` listeners across `attdatas`, `malaysia_pois`, `eventdatas`, `tourism_news`, `community_posts`, and `travel_notices`, backed by a bundled offline JSON seed, `localStorage` catalog cache, and a production Service Worker (`src/mytravel-sw.js`).

## System Architecture

```mermaid
flowchart TB
  subgraph Ingestion["Automated Tourism Data Pipeline"]
    CRAWL["S.E.B.A.S.T.I.A.N. Harvester & Distiller\n(Tourism Malaysia, State Boards, Wikivoyage)"]
    GTFS_BUILD["tools/build_gtfs_bundle.py\n(Ported from qiphy/JomNaik2)"]
  end

  subgraph Cloud["Cloud Services & Open Data APIs"]
    FS[("Cloud Firestore\nattdatas · malaysia_pois · eventdatas\ntourism_news · community_posts · users")]
    AUTH["Firebase Authentication\n(Email/Password & Google OAuth)"]
    GOV_RT["api.data.gov.my\nGTFS-Realtime Protobuf\n(Prasarana & KTMB)"]
    GOV_ST["api.data.gov.my\nGTFS-Static ZIP Feeds"]
    OSM["OpenStreetMap Tiles\n(tile.openstreetmap.org)"]
    GMAPS["Google Maps URLs API\n(External Turn-by-Turn Handoff)"]
  end

  subgraph App["MyTravel Client (Ionic 8 + Angular 20 + Capacitor 8 PWA)"]
    TDS["TourismDataService\n(Real-Time onSnapshot + Offline Cache)"]
    NAV["NavigationService + GtfsRaptorService\n(Pareto RAPTOR 0–2 Transfers)"]
    RT["GtfsRealtimeService\n(Zero-Dependency Protobuf Decoder)"]
    MAP["LiveTransitMapComponent\n(Leaflet 1.9.4)"]
    TABS["Explore · Navigate · Community · Profile · Admin CMS"]
    SW["Service Worker (mytravel-sw.js) & LocalStorage"]
  end

  CRAWL --> FS
  GOV_ST --> GTFS_BUILD --> NAV
  FS <-->|Real-time onSnapshot| TDS
  AUTH <--> TABS
  GOV_RT -->|Protobuf Binary| RT --> MAP
  OSM --> MAP
  TDS --> TABS
  TDS --> NAV
  NAV --> MAP
  NAV --> GMAPS
  TABS <--> SW
```

## APIs, Open-Source Libraries, Repositories & Data Sources (Citations)

This section documents every third-party API, open-source package, GitHub repository, algorithm, and public data source integrated into MyTravel for academic transparency and Final Year Project (FYP) examination reference.

### 1. External APIs & Open Data Feeds

| Service / API | Endpoint / Protocol | Where Used | Purpose |
|---|---|---|---|
| **Malaysia Open Data GTFS-Realtime API** (DOSM / JDN) | `https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana/?category=rapid-bus-kl`<br>`https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana/?category=rapid-bus-mrtfeeder`<br>`https://api.data.gov.my/gtfs-realtime/vehicle-position/ktmb/` | [gtfs-realtime.service.ts](src/app/services/gtfs-realtime.service.ts) | Live GPS positions and speeds of Rapid KL buses, MRT feeder buses, and KTMB trains, decoded client-side via a custom zero-dependency Protobuf wire reader. |
| **Malaysia Open Data GTFS-Static API** (DOSM / JDN) | `https://api.data.gov.my/gtfs-static/prasarana?category=rapid-rail-kl`<br>`https://api.data.gov.my/gtfs-static/prasarana?category=rapid-bus-mrtfeeder`<br>`https://api.data.gov.my/gtfs-static/prasarana?category=rapid-bus-kl`<br>`https://api.data.gov.my/gtfs-static/ktmb` | [tools/build_gtfs_bundle.py](tools/build_gtfs_bundle.py) | Official Prasarana & KTMB schedules compiled into `src/assets/gtfs/raptor_klang_valley.json` for fast offline-capable RAPTOR routing. |
| **Firebase Cloud Firestore** | Real-time `onSnapshot`, `getDocs`, `setDoc`, `addDoc`, `deleteDoc` | [firebase.service.ts](src/app/services/firebase.service.ts), [tourism-data.service.ts](src/app/services/tourism-data.service.ts), [passport.service.ts](src/app/services/passport.service.ts), [tab3.page.ts](src/app/tab3/tab3.page.ts) | Real-time NoSQL cloud database storing attractions (`attdatas`, `malaysia_pois`), events (`eventdatas`), news (`tourism_news`), community posts/comments/reports, verifications, user profiles, and Digital Passport stamps, protected by [firestore.rules](firestore.rules). |
| **Firebase Authentication** | Email/Password & Google OAuth (`GoogleAuthProvider`, `signInWithPopup`) | [auth.service.ts](src/app/services/auth.service.ts), [admin-auth.guard.ts](src/app/guards/admin-auth.guard.ts) | Traveler sign-in, session persistence, and role-based access control (RBAC) for `/admin`. |
| **OpenStreetMap Raster Tile API** | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | [live-transit-map.component.ts](src/app/components/live-transit-map/live-transit-map.component.ts) | Interactive base map tiles rendered inside Leaflet (© OpenStreetMap contributors, ODbL). |
| **Google Maps URLs API** | `https://www.google.com/maps/dir/?api=1&...` | [tab1.page.ts](src/app/tab1/tab1.page.ts), [tab2.page.ts](src/app/tab2/tab2.page.ts) | Deep-link handoff to external Google Maps for turn-by-turn transit/walking navigation. |
| **Wikimedia Commons / Wikipedia / Wikivoyage API** | `https://en.wikivoyage.org/w/api.php`, `https://commons.wikimedia.org` | Data enrichment & crawler pipeline | Open-licensed (CC BY-SA / Public Domain) destination photography and heritage background extracts. |

### 2. Web Platform & Native Device APIs

| Standard / API | Where Used | Purpose |
|---|---|---|
| **Web Speech API (`window.speechSynthesis`)** | [tab1.page.ts](src/app/tab1/tab1.page.ts) | Bilingual (`en-MY` / `ms-MY`) audio heritage story read-aloud inside destination details. |
| **W3C Geolocation API (`navigator.geolocation`)** | [tab2.page.ts](src/app/tab2/tab2.page.ts) | Detects user coordinates to auto-select the nearest Malaysian transit hub. |
| **Web Share API & Clipboard API** (`navigator.share`, `navigator.clipboard`) | [tab1.page.ts](src/app/tab1/tab1.page.ts), [tab3.page.ts](src/app/tab3/tab3.page.ts) | Native sharing and clipboard fallback for destinations, community tips, and travel notices. |
| **Service Worker API & Web App Manifest** | [app.component.ts](src/app/app.component.ts), [mytravel-sw.js](src/mytravel-sw.js), [manifest.webmanifest](src/manifest.webmanifest) | Progressive Web App (PWA) installability and offline asset/catalog caching. |
| **Web Storage API (`localStorage`)** | [app-state.service.ts](src/app/services/app-state.service.ts), [tourism-data.service.ts](src/app/services/tourism-data.service.ts), [accessibility-preferences.service.ts](src/app/services/accessibility-preferences.service.ts) | Persists offline destination catalog (up to 600 POIs), user journey state, and accessibility preferences. |

### 3. Open-Source GitHub Repositories, Libraries & Algorithms

| Project / Library | Version / License | Repository / Reference | Role in MyTravel |
|---|---|---|---|
| **JomNaik2** (`qiphy/JomNaik2`) | Open Source | https://github.com/qiphy/JomNaik2 | `tools/build_gtfs_bundle.py` is ported from `jomnaik/tool/build_offline_router.py` to compile Malaysia's `api.data.gov.my` GTFS-Static feeds into a compact JSON timetable bundle for client-side RAPTOR routing. |
| **RAPTOR Algorithm** (Delling, Pajor & Werneck, 2015) | Academic Algorithm | Delling et al., *"Round-Based Public Transit Routing"*, *Transportation Science*, 49(3), 591–604 | Multi-round Pareto-optimal public-transit routing (0–2 transfers) implemented in [gtfs-raptor.service.ts](src/app/services/gtfs-raptor.service.ts). |
| **Angular** | `^20.0.0` (MIT) | https://github.com/angular/angular | Core SPA framework, reactive routing, dependency injection, and forms. |
| **Ionic Framework & Ionicons** | `^8.0.0` / `^7.0.0` (MIT) | https://github.com/ionic-team/ionic-framework<br>https://github.com/ionic-team/ionicons | Mobile-first UI shell, tab navigation, adaptive layout primitives, and vector iconography. |
| **Capacitor** | `8.0.0` (MIT) | https://github.com/ionic-team/capacitor | Native iOS/Android runtime bridge (`app`, `haptics`, `keyboard`, `status-bar`). |
| **Firebase JS SDK** | `^13.0.0` (Apache-2.0) | https://github.com/firebase/firebase-js-sdk | Client SDK for Cloud Firestore and Firebase Authentication. |
| **Leaflet** | `^1.9.4` (BSD-2-Clause) | https://github.com/Leaflet/Leaflet | Lightweight interactive mapping, multi-route polylines, station markers, and live vehicle overlays. |
| **RxJS** | `~7.8.0` (Apache-2.0) | https://github.com/ReactiveX/rxjs | Reactive state streams (`BehaviorSubject`, `Observable`) across all services and tabs. |
| **TypeScript** | `~5.9.0` (Apache-2.0) | https://github.com/microsoft/TypeScript | End-to-end static typing across services, models, and UI templates. |
| **Playwright Core** | `^1.65.1` (Apache-2.0) | https://github.com/microsoft/playwright | Automated headless browser QA and responsive layout verification. |
| **Karma, Jasmine & ESLint** | MIT | https://github.com/jasmine/jasmine<br>https://github.com/angular-eslint/angular-eslint | Unit testing and static code quality enforcement. |
| **Glisse** (`0kzh/glisse`) | `1.0.2` (MIT) | https://github.com/0kzh/glisse | MIT-licensed Liquid Glass design & interaction concepts adapted into Angular-native CSS (`prefers-reduced-transparency`, `prefers-contrast: more` in [global.scss](src/global.scss)) and the standalone [glass-press.directive.ts](src/app/shared/directives/glass-press.directive.ts) (`[appGlassPress]` pointer-tracking highlight and elastic press physics, without adding a React dependency). |

### 4. Official Tourism & Content Sources

- **Tourism Malaysia** (`https://www.tourism.gov.my`, `https://www.malaysia.travel`, `https://data.tourism.gov.my`) — Visit Malaysia 2026 campaign news, webinars, events, and destination references.
- **Ministry of Tourism, Arts and Culture Malaysia (MOTAC)** (`https://www.motac.gov.my`) — Press releases and national tourism initiatives.
- **State Tourism Promotion Boards**: Penang Global Tourism (`https://mypenang.gov.my`), Tourism Selangor (`https://tourismselangor.my`), Sabah Tourism Board (`https://www.sabahtourism.com`), Sarawak Tourism Board (`https://sarawaktourism.com`), Tourism Perak (`https://www.tourismperakmalaysia.com`).
- **Companion Data Pipeline (`S.E.B.A.S.T.I.A.N.`)**: Automated crawler and distillation pipeline that ingests official tourism portals and Wikivoyage extracts and writes structured POI documents to Cloud Firestore (`attdatas` / `malaysia_pois`), automatically synchronized into MyTravel via live `onSnapshot()` listeners.

### 5. Sample Report Citations (APA 7th Edition)

- Delling, D., Pajor, T., & Werneck, R. F. (2015). Round-based public transit routing. *Transportation Science*, *49*(3), 591–604. https://doi.org/10.1287/trsc.2014.0534
- Jabatan Digital Negara & Department of Statistics Malaysia. (2026). *Malaysia Open Data API: GTFS Static and GTFS Realtime (Prasarana & KTMB)*. https://api.data.gov.my
- qiphy. (2025). *JomNaik2: Offline Malaysian public transit router* [Computer software]. GitHub. https://github.com/qiphy/JomNaik2
- Agafonkin, V. (2023). *Leaflet: An open-source JavaScript library for mobile-friendly interactive maps* (Version 1.9.4) [Computer software]. https://leafletjs.com
- OpenStreetMap contributors. (2026). *OpenStreetMap* [Map data]. https://www.openstreetmap.org
- Google LLC. (2026). *Firebase JavaScript SDK* (Version 13.0.0) [Computer software]. https://firebase.google.com
- Tourism Malaysia. (2026). *Visit Malaysia 2026 official portal, media releases, and events*. https://www.tourism.gov.my
- Zhang, K. (2026). *Glisse: Apple Liquid Glass for the web* (Version 1.0.2) [Computer software]. GitHub. https://github.com/0kzh/glisse

## Tech Stack

- **Frontend**: Angular 20, Ionic 8, TypeScript 5.9, SCSS, RxJS 7.8
- **Mobile & PWA**: Capacitor 8, Service Worker (`mytravel-sw.js`), Web App Manifest
- **Backend & Auth**: Firebase 13 (Cloud Firestore + Firebase Authentication + Firebase Hosting)
- **Maps & Transit**: Leaflet 1.9.4, OpenStreetMap, GTFS-Static RAPTOR, GTFS-Realtime Protobuf (`api.data.gov.my`)
- **Testing & Quality**: Karma, Jasmine, ESLint, Playwright Core

## Getting Started

### Prerequisites

- Node.js (LTS) & npm
- Python 3 (optional, for rebuilding the offline GTFS RAPTOR bundle)
- Firebase CLI (`npx firebase-tools`) for deploying Firestore rules or hosting

### Install dependencies

```bash
npm install
```

### Run locally

```bash
npm start
# or
ionic serve
```

### Rebuild the Malaysian GTFS-Static RAPTOR timetable bundle

```bash
python3 tools/build_gtfs_bundle.py
```

### Deploy Firestore Security Rules

```bash
npx firebase-tools login
npx firebase-tools use mytravel-app-84442
npx firebase-tools deploy --only firestore:rules
```

### Build, Test & Lint

```bash
npm run lint
npm run build
npm test
```

## Project Structure

- `src/app/tab1` — Explore dashboard, state spotlights, multi-photo galleries, audio stories, curated rail trails, events/webinars, and Tourism Malaysia News & Media
- `src/app/tab2` — Multimodal RAPTOR journey planner, live GTFS-RT service status, interactive Leaflet map, and active navigation
- `src/app/tab3` — Xiaohongshu/Instagram-inspired community feed, creator profiles, post composer, checkpoint verifications, and travel notices
- `src/app/tab4` — Profile, Eco-Points, 16-state Digital Passport, seasonal challenges, rewards, and WCAG accessibility settings
- `src/app/admin` — Role-protected Admin CMS (Location Verification, News & Media CMS, Heritage Stories CMS, Community Moderation)
- `src/app/profile-section` — Profile subsections (contributions, journey history, saved destinations, settings, privacy, help)
- `src/app/services` — `TourismDataService`, `NavigationService`, `GtfsRaptorService`, `GtfsRealtimeService`, `AuthService`, `PassportService`, `AppStateService`, `AccessibilityPreferencesService`, `FirebaseService`
- `src/app/components/live-transit-map` — Reusable Leaflet + OSM + GTFS-RT live vehicle map component
- `tools/build_gtfs_bundle.py` — Official Malaysia GTFS-Static RAPTOR bundle builder (ported from `qiphy/JomNaik2`)
- `firestore.rules` — Schema-validated, PDPA-hardened Firestore security rules

## Author

Kelvin Kan Chuan Jie
