# goTrip — Calm AI Trip Companion

A map-first, grounded AI travel planner built with **Next.js 15**, **TypeScript**, **Tailwind CSS v4**, and **MapLibre GL JS** using a golden-ratio (φ ≈ 1.618) editorial design system and free open APIs.

The original Streamlit wireframe is preserved under [`legacy/`](./legacy).

## Key Features

- **Grounded Planning (Zero Invented Coordinates):** Candidates are fetched from Geoapify / OpenStreetMap Overpass first. The LLM (Groq primary → Gemini Flash fallback) curates and schedules real candidate IDs.
- **Golden-Ratio Split Workspace:** `38.2%` draggable day timeline (`@dnd-kit`) paired with a `61.8%` interactive MapLibre GL JS canvas (`OpenFreeMap Positron`) with live pin/card sync and route polylines.
- **Weather & FX Aware:** Live forecasts via **Open-Meteo** (flags rainy outdoor stops with indoor swap prompts) and live local-to-home currency conversion via **Frankfurter** (ECB).
- **Contextual Diff-Edit Drawer (`Cmd/Ctrl+K`):** Proposes Before/After itinerary changes with explicit Apply/Discard confirmation.
- **Zero-Backend Sharing & Exports:** Local-first draft storage, read-only share links (`/s/[slug]`), `.ics` calendar export, and clean editorial `@media print` PDF view (`/trips/[id]/print`).

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

> Works out of the box with zero API keys (using OpenStreetMap Nominatim + Overpass + OSRM + Open-Meteo + Frankfurter + Wikimedia Commons + grounded heuristic scheduling). Adding free `GROQ_API_KEY` and/or `GEMINI_API_KEY` enables full AI curation and natural-language diff edits.

## Free API Environment Variables

See [`.env.example`](./.env.example):

- `GROQ_API_KEY` — Primary LLM (`llama-3.3-70b-versatile`, free tier)
- `GEMINI_API_KEY` — Automatic LLM fallback (`gemini-2.5-flash`, free tier)
- `GEOAPIFY_API_KEY` — Optional faster geocoding & POI search (3,000 req/day free)
- `OPENROUTESERVICE_API_KEY` — Optional routing & ETAs (2,000 req/day free)
- `UNSPLASH_ACCESS_KEY` — Optional high-res landmark photography
- `OSM_CONTACT_EMAIL` — Contact email included in Nominatim `User-Agent`

## Commands

```bash
npm run typecheck   # TypeScript verification
npm run build       # Production build
npm run start       # Serve production build
```
