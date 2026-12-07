---
title: "Snow Globe — 3D Alpine Terrain Atlas"
date: "2026-12-02"
tags: ["Cartography", "MapLibre GL", "React", "TypeScript", "3D Terrain", "Open-Meteo", "WebGL2"]
featured: true
order: 1
summary: "Open-source, client-side alpine terrain atlas and 60fps 3D flight engine covering 5,905 ski areas worldwide with 30-meter global elevation modeling and summit-calibrated meteorology."
techStack: "MapLibre GL JS • React 19 • TypeScript • Tailwind CSS"
thumbnail: "/images/snowglobe.png"
heroImage: "/images/snowglobe.png"
category: "environmental"
liveUrl: "https://schochdo.github.io/SnowGlobe/"
githubUrl: "https://github.com/schochdo/SnowGlobe"
---

An open-source, 100% client-side alpine terrain atlas and 3D flight engine covering **5,905 ski areas worldwide** with 30-meter global elevation modeling, deterministic trail network topology, and live summit-calibrated meteorology.

### Features & Architecture
- **3D Global Hypsometry & Flight Engine**: Spherical perspective globe with continuous 30-meter Mapterhorn DEM elevation modeling and a 60fps keyboard, trackpad, and multi-touch flight engine with predictive terrain clearance.
- **Deterministic Trail & Lift Cartography**: 299,000+ vector features classified via a 3-tier topological pipeline into downhill runs, Nordic cross-country trails, and backcountry touring routes.
- **Summit-Calibrated Live Meteorology**: Real-time 7-day snowfall forecasts, freezing level heights, and wind gusts from Open-Meteo, evaluated at each mountain's surveyed summit elevation.
- **Zero-Backend Static Distribution**: Pre-classified GeoJSON datasets and custom client-side DEM slope/aspect protocols served directly over GitHub Pages.
