# Catalog Pages & User Interface Guide

This document lists all interactive pages inside the **TheMall iCatalog** presentation, explaining their layout structure, visual assets, interactive mechanisms, and design constraints.

---

## 1. Page Flow Overview

The catalog is designed to behave like a physical luxury brochure. Swiping horizontally transitions between pages in the following sequence:

```
[Cover Page] ──> [Developer] ──> [Mall Gallery] ──> [Location] ──> [Ground Floor] ──> [1st Floor] ──> [Payment Plans] ──> [Contact Us] ──> [End Page]
```

*Note: The **Admin Panel** (`admin.html`) is a standalone dashboard kept out of the main horizontal swipe sequence.*

---

## 2. Page Specifications

### 1. Cover Page (`cover.html`)
- **Purpose**: Landing experience and PWA installation wrapper.
- **Layout**: Fullscreen centered logo container, sleek dynamic tagline, and entrance call-to-action.
- **Key Interactivity**:
  - Automatically initializes PWA service worker check.
  - Displays a custom pre-caching progress bar on the first visit.
  - Implements the orientation safety block (overlay instructions).
- **Core Assets**:
  - Logo: `/assets/images/MallLogo.webp`
  - Cover background: `/assets/images/MallCoverImage.webp`

### 2. Developer Showcase Page (`developer.html`)
- **Purpose**: Highlighting the developer's real estate credentials.
- **Layout**: 30% left column showcasing developer details; 70% right column displaying high-end design renders.
- **Styling**:
  - Uses glass-morphism overlay cards.
  - Features a watermarked background logo set to 3% opacity.
- **Core Assets**:
  - Developer Logo: `/assets/images/DeveloperLogo.webp`
  - Showcase render: `/assets/images/DeveloperPageImage.webp`

### 3. Mall Showcase (`mall.html`)
- **Purpose**: Visual presentation of the commercial center.
- **Layout**: Split page design:
  - Left gallery section containing a large hero viewport and horizontal thumbnail strip.
  - Right information pane with scrolling animated key amenities cards.
- **Key Interactivity**:
  - Clicking thumbnails swaps the main hero image using a cross-fade transition.
  - Supports swipe and click drag gestures on thumbnails.
- **Core Assets**:
  - Gallery Images: `/assets/images/Mall_images/1.webp` through `8.webp`

### 4. Location Map (`location.html`)
- **Purpose**: Visualizing the strategic geographic location of the mall.
- **Layout**: Full-bleed background map graphic with a floating overlay menu.
- **Key Interactivity**:
  - "Get Directions" button redirects users directly to Google Maps coordinates in a separate browser window.
- **Core Assets**:
  - Location Map image: `/assets/images/Mall-Location-Map.webp`

### 5. Ground Floor Plan (`g-floor.html`) & First Floor Plan (`1st-floor.html`)
- **Purpose**: Interactive floor layouts displaying availability of commercial spaces.
- **Layout**: Left column houses the dynamic unit details card and filter controls; right column contains the map graphic overlaid with interactive SVG polygon coordinates.
- **Key Interactivity**:
  - Clicking any unit on the map highlights its shape and populates its specific details (area, location, active business categories) in the details panel.
  - Color-coded unit availability statuses:
    - **Green**: Available (متاح)
    - **Orange**: Reserved (محجوز)
    - **Red**: Sold (مباع)
  - Unit list can be filtered by active business category tags (e.g. food/retail/office).
  - Quick-link button sends the selected unit code directly to the Payment Calculator page.
- **Core Assets**:
  - Ground floor CAD outline: `/assets/floor_plans/units/g-floor-bg.webp`
  - First floor CAD outline: `/assets/floor_plans/units/1st-floor-bg.webp`

### 6. Interactive Payment Calculator (`plans.html`)
- **Purpose**: Interactive financial calculator for clients to estimate payment plans.
- **Layout**: Top header houses a selector dropdown of mall units; body displays payment option cards.
- **Key Interactivity**:
  - Selects any unit to load its area and location group prices.
  - Dynamic calculations are computed instantly for:
    - Total unit price (Area × Price per square meter for the chosen plan).
    - Downpayment amount based on plan percentage.
    - Annual installment costs.
    - Remaining balance divided into equal monthly installments.
  - Includes a real-time status indicator showing sync connectivity with Netlify Blobs.

### 7. Contact Us (`contacts.html`)
- **Purpose**: Facilitating direct communications.
- **Layout**: Split layout containing quick-contact details alongside the developer's office location.
- **Key Interactivity**:
  - WhatsApp, email, and phone numbers are customized to open externally inside standalone PWA containers.
- **Core Assets**:
  - Developer Map: `/assets/images/Developer-Location-Map.webp`

### 8. End Page (`end.html`)
- **Purpose**: A graceful closing screen for the presentation.
- **Layout**: Luxury dark background containing dual branding logos and a prompt to restart the brochure.

### 9. Admin Management Panel (`admin.html`)
- **Purpose**: A back-office tool to manage units, categories, base prices, and plans.
- **Layout**: Tabbed desktop dashboard interface with responsive grid layouts.
- **Key Features**:
  - Real-time tabular data binding.
  - Add/modify/remove payment plans, positions, and categories.
  - Toggle unit occupancy states.
  - Secure verification: Edits to administrator credentials require EmailJS confirmation using a generated 4-digit OTP code sent to the registered email address.
- **Access Rule**: Automatically redirects to a standard web browser if launched from inside a standalone PWA shell.
