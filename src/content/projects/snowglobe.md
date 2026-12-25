---
title: "Snow Globe"
date: "2026-12-02"
tags: ["Cartography", "MapLibre GL", "React", "TypeScript", "3D Terrain", "Open-Meteo", "WebGL2"]
featured: true
order: 1
summary: "3D terrain atlas of 4,336 ski areas worldwide combining 30-meter elevation data, classified trail networks, and 7-day summit snowfall forecasts from Open-Meteo."
techStack: "MapLibre GL · React · TypeScript · Open-Meteo"
thumbnail: "/images/snowglobe.png"
heroImage: "/images/snowglobe.png"
category: "environmental"
liveUrl: "https://snowglobe.schochdo.workers.dev/"
githubUrl: "https://github.com/schochdo/SnowGlobe"
---

Client-side 3D ski area atlas covering 4,336 resorts worldwide with 30-meter elevation data, classified trail networks, and summit weather forecasts.

### Features
- **3D Terrain & Navigation**: Spherical globe with 30-meter DEM elevation shading and keyboard, trackpad, and touch camera controls.
- **Trail & Lift Networks**: Vector trail and lift layers classified into downhill runs, Nordic tracks, and backcountry routes.
- **Summit Weather**: 7-day snowfall forecasts, freezing levels, and wind gusts from Open-Meteo evaluated at each resort's summit elevation.
- **Static Delivery**: Pre-processed GeoJSON and client-side slope/aspect tiles served over Cloudflare Workers.
