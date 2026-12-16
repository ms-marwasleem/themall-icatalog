# Architecture & Data Flow Documentation

This document provides a comprehensive technical overview of the **TheMall iCatalog** Progressive Web App (PWA). It covers the data synchronization layer, service worker caching strategy, offline-first mechanisms, and backend integration.

---

## 1. System Architecture Overview

The system is designed as a **Local-First, Cloud-Synced PWA**. It operates entirely offline using locally cached assets and datasets, and dynamically synchronizes with a cloud storage backend (Netlify Blobs) when an internet connection is available.

```mermaid
graph TD
    subgraph Client Browser
        UI[HTML Pages & UI] <--> DB_JS[(database.js Sync Layer)]
        DB_JS <--> LS[(localStorage Cache)]
        SW[sw.js Service Worker] <--> Cache[(Cache Storage)]
        UI <--> SW
    end

    subgraph Network / Cloud
        SW <--> Netlify_CDN[Netlify CDN / static files]
        DB_JS <--> Netlify_Func[Netlify Function: data.js]
        Netlify_Func <--> Blobs[(Netlify Blobs Key-Value)]
    end
```

---

## 2. Data Synchronization Layer (`database.js`)

The `ThaMallDB` module (located in [database.js](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/database.js)) acts as the single source of truth for the catalog data (pricing, units status, payment plans).

### Read Strategy (Load Flow)
1. **Instant Render**: When `ThaMallDB.load()` is called, it immediately retrieves the local cache from `localStorage` (`tha_mall_admin_data`) and returns it (latency: ~0ms).
2. **Background Sync**: A silent, rate-limited (max once every 10 seconds) background sync runs in parallel:
   - It performs an active `ping()` to check for server availability.
   - If online, it fetches the latest data from `/.netlify/functions/data`.
   - If the remote version is newer (compared via `_savedAt` timestamps), it overwrites the local cache and fires a custom window event (`thaMallRemoteUpdate`) to reload the UI dynamically across pages.

### Write Strategy (Save Flow)
1. **Local Update**: When an administrator saves changes (via the Admin Panel), `database.js` immediately updates `localStorage` and bumps the `_version` and `_savedAt` properties.
2. **Cloud Write**:
   - If online, the sync layer sends a `POST` request to `/api/data` containing the entire catalog payload.
   - The request contains the `X-Admin-Key` header for authentication.
   - If the write succeeds, the service worker is notified via `postMessage` to broadcast the change to all open tabs.
   - If offline, the write fails gracefully, notifying the user that updates are preserved locally but not synced to the cloud.

---

## 3. Service Worker & Caching Strategy (`sw.js`)

The Service Worker ([sw.js](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/sw.js)) guarantees offline capabilities and minimizes loading latency by pre-caching assets.

### Pre-caching Queue & Concurrency
- During the `install` phase, a list of static files (HTML, CSS, JS, WebP images, and fonts) is downloaded.
- To prevent network starvation and speed up installation, downloads are managed by a **parallel worker pool** with a concurrency limit of `5` simultaneous downloads.
- Installation progress is sent to active client pages using a `BroadcastChannel` (`pwa_precache_channel`) or a `postMessage` fallback, allowing the UI to display a loading progress bar.

### Fetch Routing Strategy
- **Static Assets & Shell Pages**: Cached using a **Cache-First** strategy. It returns cached resources immediately and only queries the network if an asset is missing.
- **Dynamic Data Files**: Requests to `/data.json` or `/api/data` are routed through a **Network-First** strategy with cache-busting parameters (`_t` timestamps). If the network is unreachable, it falls back to the locally cached response and appends an `X-From-SW-Cache: true` header to indicate offline state.
- **Excluded Routes**: The Admin Panel (`/admin.html`) and active ping checks are never cached to ensure they remain secure and accurate.

---

## 4. Backend Cloud Store (`netlify/functions/data.js`)

The backend is built as a serverless Netlify function ([netlify/functions/data.js](file:///Users/apple/Documents/Interactive%20Catalogs/AI%20Catalogs/ThaMall-iCatalog/netlify/functions/data.js)) mapping to `/api/data`.

### Capabilities
- **GET Request**:
  - Attempts to retrieve the catalog data from **Netlify Blobs** (key: `catalog-data`).
  - If empty or unreachable, it falls back to serving the static `/data.json` file from the host origin or the local project directory.
- **POST Request**:
  - Validates the `X-Admin-Key` header against the `ADMIN_PASSWORD` environment variable.
  - On authorization success, it saves the JSON payload to the Netlify Blobs store.
- **CORS Handling**:
  - Implements CORS preflight (`OPTIONS` request) responding with allowed headers (`Content-Type`, `X-Admin-Key`) and methods (`GET, POST, OPTIONS`).

---

## 5. Catalog Schema (`data.json`)

The structural contract for catalog data is defined as:

```json
{
  "plans": [
    { "id": "p1", "name": "الخطة الأولى", "years": 5, "down": 10, "yearly": 0 }
  ],
  "categories": ["مطعم", "محل", "مكتب"],
  "positions": ["ارضي / خارجي", "ارضي / داخلي", "اول علوي / خارجي", "اول علوي / داخلي"],
  "units": {
    "G-01": { 
      "code": "G-01", 
      "area": 52, 
      "position": "ارضي / خارجي", 
      "categories": ["محل"], 
      "status": "متاح" 
    }
  },
  "prices": {
    "ارضي / خارجي": { "p1": 115000 }
  },
  "_savedAt": "2026-05-20T11:19:37.000Z",
  "_version": 1
}
```

---

## 6. Device Standalone Mode Detection

To maintain a true catalog experience, the application checks if it is running as a standalone PWA using:
```javascript
const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
                  || window.matchMedia('(display-mode: fullscreen)').matches 
                  || window.navigator.standalone === true;
```
If Standalone Mode is active:
- External links (WhatsApp, maps, external websites) are intercepted and forced to open in new windows (`_blank` with `noopener, noreferrer`) to prevent the PWA sandbox from crashing or navigating away from the catalog.
- The Admin Panel (`admin.html`) redirects standalone users to open the link in a standard web browser for secure file saving and proper file downloads.
