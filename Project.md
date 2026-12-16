# Project Specifications: Interactive Real Estate Catalog

This document outlines the core product specifications, design systems, UX guidelines, and technical rules for the **TheMall iCatalog** Progressive Web App.

---

## 1. Product Vision & Goal

Build a **fullscreen, highly interactive real estate presentation catalog** that operates like a premium digital brochure. It must *not* look or feel like a standard scrollable website. Instead, it must offer the tactile feel of flipping through a physical, luxury property brochure.

---

## 2. Design System & Style Guide

### Theme Palette (Luxury Light & Dark Accent)
- **Primary Blue**: `#060c33` (used for luxury backgrounds, headers, and primary branding)
- **Accent Gold**: `#dfa843` (used for borders, active elements, indicators, and buttons)
- **Light Text**: `#F5F5F5` (used on dark cards and headers)
- **Dark Text**: `#313131` (used on light pages and copy blocks)
- **Base Background**: `#F9F9F9` (used for clean, spacious canvas areas)
- **Card Styling**: Modern glass-morphism overlays with subtle linear gold borders and box shadows.

### Typography
- **Primary Arabic Font**: `Al-Jazeera Arabic` / `IBM Plex Sans Arabic` (supporting RTL and correct ligatures)
- **English Headings Font**: `BW Glenn sans` / `Outfit`
- **English Body Font**: `Pluto` / `Outfit`
- **Typography Sizing**: Set using responsive fluid formulas (CSS `clamp`) to fit content exactly to the viewport without breaking layout rules.

---

## 3. Strict Layout Constraints ("Fit-to-Page")

Future edits or additions by any program or AI must strictly adhere to the following rules:

1. **Single-Screen Boundaries**: Every presentation page must fit entirely within the viewport of the user's screen (Desktop, Tablet, or Mobile).
2. **Zero Page Scrolling**: No global vertical or horizontal scrolling is allowed (`overflow: hidden` on `html` and `body` tags).
3. **Element-Level Scrolling**: Scrolling is allowed *only* inside specific nested components (e.g. text detail blocks, unit list tables, category selectors, image thumbnail bars) using the `.scrollable-element` class.
4. **Smart Element Scaling**: All layout containers, photos, tables, and typography size rules must adapt dynamically to ensure they never overflow the viewport boundaries.
5. **No Collisions / Overlaps**: Elements must maintain clear padding, margins, and professional space. Under no circumstances should buttons, map coordinates, or copy text overlap.
6. **Landscape Orientation Lock**: The catalog is designed exclusively for landscape viewports. If portrait mode is detected, a mandatory animated overlay instruction must prevent catalog access until the device is rotated.

---

## 4. Interaction & UX Rules

- **Page Transitions**: Swiping left/right or clicking menu items triggers clean slide transitions (`slide-in-left` or `slide-in-right`).
- **Touch Gestures**: The navigation engine captures swipes and drag actions natively, while ignoring them on maps, scrollbars, and select boxes to prevent interaction conflicts.
- **Micro-Animations**: Incorporate subtle hover transitions, active state highlights, and rotation icons to give components a responsive feel.

---

## 5. Technology Stack & Rules

- **Core Stack**: Vanilla HTML5, Vanilla CSS3, and ES6+ JavaScript. No build frameworks are used.
- **Language Support**: Default language is Arabic (RTL support, text orientation, right-to-left layout alignment). Secondary fallback language is English.
- **PWA Capabilities**: Service Worker caching allows full offline usage. PWA manifests support installation across iOS and Android devices.
