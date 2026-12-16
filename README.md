# TheMall iCatalog — Interactive Real Estate Presentation

An interactive Progressive Web App (PWA) designed as a high-end digital presentation catalog for "TheMall iCatalog". Featuring interactive floor plans, dynamic pricing, offline access, and a design philosophy focused on luxury property showcases.

---

## 📖 Table of Contents
1. [Key Features](#-key-features)
2. [Technical Stack](#-technical-stack)
3. [Architecture Overview](#%EF%B8%8F-architecture-overview)
4. [File Structure](#-file-structure)
5. [Getting Started & Local Development](#-getting-started--local-development)
6. [Deployment on Netlify](#-deployment-on-netlify)
7. [Documentation Registry](#-documentation-registry)
8. [Strict Developer Guidelines](#-strict-developer-guidelines)

---

## ✨ Key Features
- **Luxury Brand Aesthetics**: Clean dark-blue and gold accented theme layout with micro-animations.
- **Interactive CAD Floor Plans**: Real-time floor plan maps built on top of high-performance SVG vectors. Users can select units to view properties, areas, categories, and payment options.
- **Interactive Payment Calculator**: Dynamic calculator that retrieves square-meter prices from the database sync layer and computes payments, down payments, and installments.
- **Background Cloud Sync**: Implements Netlify Blobs as a lightweight key-value store, caching data locally to support instant start-up and full offline navigation.
- **Admin Control Dashboard**: Password-protected manager panel to edit unit parameters, plans, base prices, and category tags. Features secure EmailJS 4-digit OTP validation.
- **PWA Capabilities**: Fully installable service worker application. Supports concurrent batch assets precaching and custom installation progress bars.

---

## 🛠️ Technical Stack
- **Frontend**: Vanilla HTML5, Vanilla CSS3 (custom CSS design system with fluid clamps), Vanilla ES6+ JavaScript.
- **Database**: Offline-first local storage cache synchronized with Netlify Blobs.
- **Backend / APIs**: Serverless Netlify Function (`/api/data`) built with `@netlify/blobs`.
- **Security**: EmailJS service for sending verification OTPs during credentials updates.

---

## ⚙️ Architecture Overview

The system runs on a **local-first model**:
- Page loads fetch cached data instantly.
- A silent background thread verifies cloud data updates.
- Service Workers intercept requests and serve cache-first assets to ensure performance.
- Direct edits from the admin portal update the local cache immediately, and then push background writes to Netlify Blobs.

For a detailed walkthrough, read the [ARCHITECTURE.md](file:///Users/apple/Documents/Interactive Catalogs/AI Catalogs/ThaMall-iCatalog/ARCHITECTURE.md) blueprint.

---

## 📂 File Structure

```
├── .env                       # Local environment variables
├── package.json               # Backend dependencies
├── netlify.toml               # Netlify configuration and redirects
├── sw.js                      # Service Worker caching strategy
├── manifest.json              # PWA manifest configurations
├── data.json                  # Fallback catalog seed data
│
├── global.css                 # Theme tokens, font configurations, reset rules
├── global.js                  # PWA standalone mode and drag-to-scroll listeners
├── database.js                # Core local-first sync and database layer
├── nav.js / nav.css           # Swipe-to-navigate engines
│
├── cover.html                 # 1. Entrance Cover page
├── developer.html             # 2. Developer Information showcase page
├── developer.css              # Developer page unique styles
├── mall.html                  # 3. Mall Showcase & Gallery page
├── location.html              # 4. Map & strategic location page
├── g-floor.html               # 5. Interactive Ground Floor plan
├── 1st-floor.html             # 6. Interactive First Floor plan
├── floor.js / floor.css       # Core map polygon click bindings and layout
├── plans.html                 # 7. Interactive Financial Calculator
├── contacts.html              # 8. Contact Details page
├── end.html                   # 9. Closing Page
├── admin.html                 # Standalone Admin Portal dashboard
│
├── assets/                    # High-resolution property renders, logos, CAD files
├── netlify/functions/data.js  # Serverless Blob storage function
└── docs/                      # Technical documentation suite
```

---

## 🚀 Getting Started & Local Development

### Prerequisites
To run the serverless function locally, install the Netlify CLI:
```bash
npm install -g netlify-cli
```

### Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the local serverless stack:
   ```bash
   netlify dev
   ```
   *Note: This command runs the local dev server on port `8888` and maps serverless endpoints under `http://localhost:8888/api/data`.*

---

## ☁️ Deployment on Netlify

When deploying this project to Netlify, configure the environment variables under **Site settings > Environment variables**:

| Variable | Description | Default Value |
|---|---|---|
| `ADMIN_PASSWORD` | Access key for saving admin changes | `admin` |
| `NETLIFY_BLOBS_CONTEXT` | Automatically set by Netlify Blobs API | (Managed by Netlify) |

---

## 📚 Documentation Registry

- [Project.md](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/Project.md) — Product requirements, styling guidelines, and theme tokens.
- [Pages.md](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/Pages.md) — Page layout layouts, key interactivity, and asset mapping.
- [ARCHITECTURE.md](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/ARCHITECTURE.md) — Local-first syncing, network lifecycles, and backend flows.
- [AGENTS.md](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/AGENTS.md) — System instruction guidelines for future code edits.

---

## ⚠️ Strict Developer Guidelines

If you are modifying this codebase using an AI assistant or another program:
1. **Fit-to-Page Constraint**: Do not allow global page scrolling. Pages must fit the device viewport bounds exactly.
2. **Landscape Orientation**: Orientation overlays must block portrait viewing.
3. **No External Libraries**: Do not introduce styling or layout frameworks. Keep styles strictly in clean vanilla CSS.
4. **Data Sync Consistency**: Any changes to units, plans, or prices must go through the global database sync layer (`ThaMallDB.save(data)`) in `database.js`.
