---
title: "Colorado Bustang Transit Dashboard"
date: "2026-09-01"
tags: ["GTFS-Realtime", "Leaflet", "Transit Telemetry", "Python", "OpenStreetMap", "Web GIS"]
featured: true
order: 2
summary: "Real-time operations map and arrival board for Colorado's Bustang bus system, parsing public RTD/GTFS-Realtime feeds for vehicle positions, delays, route replay, and stop schedules."
techStack: "Leaflet · GTFS-Realtime · Python · OpenStreetMap"
thumbnail: "/images/bustang_network_map.png"
heroImage: "/images/bustang_network_map.png"
liveUrl: "https://transit-dashboard-ap50.onrender.com"
githubUrl: "https://github.com/schochdo/schochdo.github.io"
category: "real-time"
---

Live transit dashboard and map tracking Colorado's Bustang intercity bus network.

### Features
- **Live Vehicle Positions**: Bus locations and headings parsed directly from GTFS-Realtime protocol buffer feeds.
- **Stop Search & Departures**: Statewide stop lookup with arrival predictions, delay tracking, and trip replay.
- **Open Mapping Stack**: Built with Leaflet and OpenStreetMap/CARTO basemaps.
