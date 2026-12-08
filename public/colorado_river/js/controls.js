// Basemap, 3D Tilt/Trackball, Layer Toggles, Legend Sync & Badge Collision Engine
function changeBasemap(key) {
  basemapLayerKeys.forEach(k => {
    const layerId = `layer-${k}`;
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, 'visibility', k === key ? 'visible' : 'none');
    }
  });

  // Vector reference labels & boundaries ONLY for basemaps that lack built-in labels,
  // with crisp white-on-dark halo styling when Satellite imagery is active.
  const needsLabels = ['esriTerrain', 'esriPhysical', 'esriRelief', 'esriSatellite'].includes(key);
  const isSat = key === 'esriSatellite';
  ['ref-boundary-state', 'ref-boundary-country', 'ref-label-state', 'ref-label-place'].forEach(id => {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', needsLabels ? 'visible' : 'none');
    }
  });
  if (map.getLayer('ref-boundary-state')) {
    map.setPaintProperty('ref-boundary-state', 'line-color', isSat ? 'rgba(255, 255, 255, 0.65)' : '#64748b');
  }
  if (map.getLayer('ref-boundary-country')) {
    map.setPaintProperty('ref-boundary-country', 'line-color', isSat ? 'rgba(255, 255, 255, 0.85)' : '#334155');
  }
  if (map.getLayer('ref-label-state')) {
    map.setPaintProperty('ref-label-state', 'text-color', isSat ? 'rgba(248, 250, 252, 0.90)' : '#475569');
    map.setPaintProperty('ref-label-state', 'text-halo-color', isSat ? 'rgba(15, 23, 42, 0.88)' : 'rgba(248, 245, 238, 0.92)');
  }
  if (map.getLayer('ref-label-place')) {
    map.setPaintProperty('ref-label-place', 'text-color', isSat ? '#ffffff' : '#1e293b');
    map.setPaintProperty('ref-label-place', 'text-halo-color', isSat ? 'rgba(15, 23, 42, 0.90)' : 'rgba(248, 245, 238, 0.92)');
    map.setPaintProperty('ref-label-place', 'text-halo-width', isSat ? 1.8 : 1.6);
  }

  ensurePointLayersOnTop();

  // Sync floating hamburger menu items
  document.querySelectorAll('.basemap-item-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === key);
  });

  // Update integrated attribution in map legend footer
  const baseAttributions = {
    esriNatGeo: 'Tiles &copy; Esri &mdash; National Geographic, USGS, NOAA',
    esriWorldTopo: 'Tiles &copy; Esri &mdash; HERE, Garmin, USGS, EPA',
    esriTerrain: 'Tiles &copy; Esri &mdash; USGS, Esri, NPS',
    esriPhysical: 'Tiles &copy; Esri &mdash; US NPS, USGS',
    esriSatellite: 'Tiles &copy; Esri',
    esriRelief: 'Tiles &copy; Esri &mdash; USGS, METI, NASA',
    openTopo: 'Tiles &copy; USGS The National Map'
  };
  const attribEl = document.getElementById('legend-attribution');
  if (attribEl) {
    const txt = baseAttributions[key] || baseAttributions.esriTerrain;
    attribEl.innerHTML = `${txt} | <a href="https://maplibre.org" target="_blank" rel="noopener">MapLibre</a>`;
  }
}

function selectBasemap(key) {
  changeBasemap(key);
}

function syncPerspectiveState() {
  if (!map) return;
  const currentPitch = map.getPitch();
  const shouldBeTilted = currentPitch > 5;

  if (shouldBeTilted !== isTilted) {
    isTilted = shouldBeTilted;
    if (isTilted) {
      if (!map.getTerrain()) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
      }
    } else {
      if (currentPitch === 0 && map.getTerrain()) {
        map.setTerrain(null);
      }
    }
  }

  updatePerspectiveUI();
}

function updatePerspectiveUI() {
  if (!map) return;
  const currentPitch = Math.round(map.getPitch());
  const tilted = currentPitch > 5;

  // Perspective toggle buttons
  const btn2d = document.getElementById("btn-perspective-2d");
  const btn3d = document.getElementById("btn-perspective-3d");
  if (btn2d) btn2d.classList.toggle("active", !tilted);
  if (btn3d) btn3d.classList.toggle("active", tilted);

  // On-map 3D toggle button in tilt control group
  const map3dBtn = document.getElementById("btn-tilt-mode");
  if (map3dBtn) map3dBtn.classList.toggle("active", tilted);

  // Slider in hamburger menu
  const slider = document.getElementById("tilt-range-slider");
  if (slider && document.activeElement !== slider) {
    slider.value = currentPitch;
  }

  // Tilt status badge
  const badge = document.getElementById("tilt-status-badge");
  if (badge) {
    badge.textContent = tilted ? "3D Active" : "Flat 2D";
  }

  // Preset chips
  const chipFlat = document.getElementById("chip-flat");
  const chipLow = document.getElementById("chip-low");
  const chipSteep = document.getElementById("chip-steep");
  if (chipFlat) chipFlat.classList.toggle("active", currentPitch <= 5);
  if (chipLow) chipLow.classList.toggle("active", currentPitch > 5 && currentPitch <= 45);
  if (chipSteep) chipSteep.classList.toggle("active", currentPitch > 45);
}

function setPitchDegrees(deg) {
  if (!map) return;
  deg = Math.max(0, Math.min(65, deg));
  if (deg > 0) {
    if (!map.getTerrain()) {
      map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
    }
    isTilted = true;
    safeEaseTo(map, {
      pitch: deg,
      bearing: map.getBearing() !== 0 ? map.getBearing() : -8,
      duration: 600
    });
  } else {
    // Return to flat 2D
    safeEaseTo(map, {
      pitch: 0,
      bearing: 0,
      duration: 600
    });
    setTimeout(() => {
      if (map && map.getPitch() === 0) {
        map.setTerrain(null);
        isTilted = false;
        updatePerspectiveUI();
      }
    }, 650);
  }
}

function setPitchFromSlider(val) {
  const deg = parseInt(val, 10) || 0;
  setPitchDegrees(deg);
}

function tiltStep(delta) {
  if (!map) return;
  const currentPitch = map.getPitch();
  let targetPitch;
  if (delta > 0) {
    // Stepping up
    if (currentPitch < 5) {
      targetPitch = 38;
    } else {
      targetPitch = Math.min(65, Math.round((currentPitch + 15) / 5) * 5);
    }
  } else {
    // Stepping down
    if (currentPitch <= 25) {
      targetPitch = 0;
    } else {
      targetPitch = Math.max(0, Math.round((currentPitch - 15) / 5) * 5);
    }
  }
  setPitchDegrees(targetPitch);
}

function setPerspective(mode) {
  if (mode === '3d') {
    setPitchDegrees(map.getPitch() > 10 ? map.getPitch() : 38);
  } else {
    setPitchDegrees(0);
  }
}

function toggleTilt() {
  if (isTilted) {
    setPitchDegrees(0);
  } else {
    setPitchDegrees(38);
  }
}

function toggleMapMenu(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }
  const dropdown = document.getElementById("map-menu-dropdown");
  const btn = document.getElementById("map-menu-btn");
  if (!dropdown) return;

  const isShowing = dropdown.classList.contains("show");
  if (!isShowing) {
    // Both drawers can cleanly coexist side-by-side; Basin Metrics stays open
    openMapMenuVisual();
  } else {
    closeMapMenu();
  }
}

function openMapMenuVisual() {
  const dropdown = document.getElementById("map-menu-dropdown");
  const btn = document.getElementById("map-menu-btn");
  if (dropdown) dropdown.classList.add("show");
  if (btn) btn.classList.add("active");
  document.body.classList.add("map-menu-active");
}

function closeMapMenu() {
  const dropdown = document.getElementById("map-menu-dropdown");
  const btn = document.getElementById("map-menu-btn");
  if (dropdown) dropdown.classList.remove("show");
  if (btn) btn.classList.remove("active");
  document.body.classList.remove("map-menu-active");
}

function initLayersHoverBehavior() {
  // Sticky click-only behavior: dismiss map controls when clicking outside
  document.addEventListener("click", (e) => {
    const dropdown = document.getElementById("map-menu-dropdown");
    const btn = document.getElementById("map-menu-btn");
    if (!dropdown || !dropdown.classList.contains("show")) return;
    if (btn && btn.contains(e.target)) return;
    if (dropdown.contains(e.target)) return;
    closeMapMenu();
  });
}

function switchMapMenuTab(tabName, e) {
  if (e) e.stopPropagation();
  const tabLayers = document.getElementById("tab-btn-layers");
  const tabBasemaps = document.getElementById("tab-btn-basemaps");
  const paneLayers = document.getElementById("pane-layers");
  const paneBasemaps = document.getElementById("pane-basemaps");

  if (tabName === "layers") {
    if (tabLayers) tabLayers.classList.add("active");
    if (tabBasemaps) tabBasemaps.classList.remove("active");
    if (paneLayers) paneLayers.style.display = "flex";
    if (paneBasemaps) paneBasemaps.style.display = "none";
  } else {
    if (tabLayers) tabLayers.classList.remove("active");
    if (tabBasemaps) tabBasemaps.classList.add("active");
    if (paneLayers) paneLayers.style.display = "none";
    if (paneBasemaps) paneBasemaps.style.display = "flex";
  }
}

// Close map menu on click outside or escape key
document.addEventListener("click", (e) => {
  const dropdown = document.getElementById("map-menu-dropdown");
  const btn = document.getElementById("map-menu-btn");
  if (dropdown && dropdown.classList.contains("show")) {
    if (!dropdown.contains(e.target) && (!btn || !btn.contains(e.target))) {
      closeMapMenu();
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const container = document.getElementById("map-menu-container");
    const dropdown = document.getElementById("map-menu-dropdown");
    const btn = document.getElementById("map-menu-btn");
    if (container) container.classList.remove("open");
    if (dropdown) dropdown.classList.remove("show");
    if (btn) btn.classList.remove("active");
  }
});

// Authoritative full basin bounding box (encompassing all Upper & Lower Basin boundaries)
const BASIN_BOUNDS = [
  [-116.65, 31.15], // Southwest: Gulf of California / Salton Sea / Imperial Valley / Sonoran border
  [-105.45, 43.65]  // Northeast: Wind River Range / Green River headwaters WY / Continental Divide
];

// Preset Zoom Navigation with mode-sensitive pitch
// Per user directive: No parabolic zoom-bounce flight curves anywhere.
// instant=true performs jumpTo with zero duration. instant=false uses direct linear easeTo.
function zoomToPreset(preset, instant = false) {
  document.querySelectorAll(".map-preset-btn, .preset-item-btn, .nav-btn").forEach(btn => {
    if (btn.dataset?.preset === preset || btn.getAttribute("onclick")?.includes(`'${preset}'`)) {
      btn.classList.add("active");
    } else if (!btn.classList.contains("law-btn") && !btn.getAttribute("onclick")?.includes("sankey")) {
      btn.classList.remove("active");
    }
  });

  const navMethod = instant ? (opts) => map.jumpTo(opts) : (opts) => safeEaseTo(map, opts);
  const dur = instant ? 0 : 750;

  if (isTilted) {
    // 3D Oblique Perspectives
    switch(preset) {
      case "basin": {
        const cam = map.cameraForBounds(BASIN_BOUNDS, {
          padding: { top: 135, bottom: 45, left: 45, right: 45 },
          bearing: -8
        });
        navMethod({
          center: [cam.center.lng, cam.center.lat + 0.35],
          zoom: cam.zoom,
          pitch: map.getPitch() > 10 ? map.getPitch() : 38,
          bearing: -8,
          duration: dur
        });
        break;
      }
      case "divide":
        navMethod({ center: [-105.9, 39.85], zoom: 9.8, pitch: 56, bearing: -30, duration: dur });
        break;
      case "lees_ferry":
        navMethod({ center: [-111.59, 36.86], zoom: 11.2, pitch: 54, bearing: 40, duration: dur });
        break;
      case "reservoirs":
        navMethod({ center: [-113.2, 36.6], zoom: 7.5, pitch: 50, bearing: -15, duration: dur });
        break;
    }
  } else {
    // Clean, readable top-down 2D mode
    switch(preset) {
      case "basin": {
        const cam = map.cameraForBounds(BASIN_BOUNDS, {
          padding: { top: 45, bottom: 45, left: 45, right: 45 },
          bearing: 0
        });
        navMethod({
          center: cam.center,
          zoom: cam.zoom,
          pitch: 0,
          bearing: 0,
          duration: dur
        });
        break;
      }
      case "divide":
        navMethod({ center: [-105.95, 39.85], zoom: 9.8, pitch: 0, bearing: 0, duration: dur });
        break;
      case "lees_ferry":
        navMethod({ center: [-111.59, 36.86], zoom: 11.2, pitch: 0, bearing: 0, duration: dur });
        break;
      case "reservoirs":
        navMethod({ center: [-113.2, 36.6], zoom: 7.5, pitch: 0, bearing: 0, duration: dur });
        break;
    }
  }
}

// Layer Toggle Handlers
function setLayerVisibility(layerId, isVisible) {
  if (map && map.getLayer(layerId)) {
    map.setLayoutProperty(layerId, 'visibility', isVisible ? 'visible' : 'none');
  }
}

let badgePlacementPending = false;
function queueBadgePlacements() {
  if (badgePlacementPending) return;
  badgePlacementPending = true;
  requestAnimationFrame(() => {
    updateBadgePlacements();
    badgePlacementPending = false;
  });
}

function updateBadgePlacements() {
  if (!map) return;

  const showGauges = document.getElementById('toggle-gauges')?.checked ?? false;
  const showTunnels = document.getElementById('toggle-tunnels')?.checked ?? true;
  const showTunnelBadges = (document.getElementById('toggle-tunnel-badges') || document.getElementById('toggle-tunnelBadges'))?.checked ?? false;
  const showCanals = document.getElementById('toggle-canals')?.checked ?? true;
  const showCanalBadges = (document.getElementById('toggle-canal-badges') || document.getElementById('toggle-canalBadges'))?.checked ?? false;

  const activeMarkers = [];
  if (showGauges && markers.gauges) {
    markers.gauges.forEach(m => activeMarkers.push(m));
  }
  if (showTunnels && showTunnelBadges && markers.tunnels) {
    markers.tunnels.forEach(m => activeMarkers.push(m));
  }
  if (showCanals && showCanalBadges && markers.canals) {
    markers.canals.forEach(m => activeMarkers.push(m));
  }

  // Sort descending by priority so primary sentinel stations (Lees Ferry, Hoover, Cameo) are placed first
  activeMarkers.sort((a, b) => (b._meta?.priority || 0) - (a._meta?.priority || 0));

  const placedBoxes = [];
  const BADGE_WIDTH = 76;
  const BADGE_HEIGHT = 24;
  const PAD_X = 6;
  const PAD_Y = 5;
  const BOX_W = BADGE_WIDTH + PAD_X * 2;
  const BOX_H = BADGE_HEIGHT + PAD_Y * 2;

  // Candidate offsets to test in priority order:
  // 1. Center (0, 0)
  // 2. Direct vertical nudges: Up (-26px), Down (+26px)
  // 3. Direct horizontal nudges: Right (+48px), Left (-48px)
  // 4. Diagonal nudges: Top-Right, Top-Left, Bottom-Right, Bottom-Left
  const candidateOffsets = [
    [0, 0],
    [0, -26],
    [0, 26],
    [48, 0],
    [-48, 0],
    [42, -24],
    [-42, -24],
    [42, 24],
    [-42, 24]
  ];

  const mapBounds = map.getContainer().getBoundingClientRect();
  const screenWidth = mapBounds.width;
  const screenHeight = mapBounds.height;

  for (const marker of activeMarkers) {
    const el = marker.getElement();
    if (!el) continue;

    const lngLat = marker.getLngLat();
    const screenPt = map.project(lngLat);

    // Skip if marker is far outside viewport
    if (screenPt.x < -100 || screenPt.x > screenWidth + 100 || screenPt.y < -100 || screenPt.y > screenHeight + 100) {
      el.style.display = 'none';
      continue;
    }

    let placed = false;
    for (const [dx, dy] of candidateOffsets) {
      const box = {
        x1: screenPt.x + dx - BOX_W / 2,
        x2: screenPt.x + dx + BOX_W / 2,
        y1: screenPt.y + dy - BOX_H / 2,
        y2: screenPt.y + dy + BOX_H / 2
      };

      // Check collision with already placed boxes
      let collision = false;
      for (const p of placedBoxes) {
        if (!(box.x2 <= p.x1 || box.x1 >= p.x2 || box.y2 <= p.y1 || box.y1 >= p.y2)) {
          collision = true;
          break;
        }
      }

      if (!collision) {
        placedBoxes.push(box);
        placed = true;
        el.style.display = '';
        el.style.marginLeft = `${dx}px`;
        el.style.marginTop = `${dy}px`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        break;
      }
    }

    // If no candidate offset fits without overlapping a higher-priority badge:
    // hide the lower-priority badge to prevent any stacking or clutter.
    if (!placed) {
      el.style.display = 'none';
    }
  }
}


let tablePanelHeight = 360;

function toggleTableCollapse() {
  const container = document.getElementById("table-wrap");
  const icon = document.getElementById("collapse-icon");
  const hint = document.getElementById("table-hint");
  if (!container || !icon) return;

  container.classList.toggle("collapsed");
  const isCollapsed = container.classList.contains("collapsed");
  icon.textContent = isCollapsed ? "▲" : "▼";

  if (hint) {
    hint.textContent = isCollapsed
      ? "Hidden by default • Click to expand table & click any row to fly to gauge"
      : "Click any row to fly to its position on the map • Drag top edge to resize";
  }

  if (!isCollapsed) {
    container.style.height = `${tablePanelHeight}px`;
  }
}

function initTableResizer() {
  const resizer = document.getElementById("table-resizer");
  const header = document.getElementById("table-header");
  const container = document.getElementById("table-wrap");
  const collapseBtn = document.getElementById("collapse-btn");
  if (!container) return;

  let isDragging = false;
  let startY = 0;
  let startHeight = 0;
  let hasMoved = false;

  const startDrag = (clientY) => {
    isDragging = true;
    hasMoved = false;
    startY = clientY;
    
    if (container.classList.contains("collapsed")) {
      container.classList.remove("collapsed");
      const icon = document.getElementById("collapse-icon");
      if (icon) icon.textContent = "▼";
      const hint = document.getElementById("table-hint");
      if (hint) hint.textContent = "Click any row to fly to its position on the map • Drag top edge to resize";
    }
    
    startHeight = container.getBoundingClientRect().height || tablePanelHeight || 360;
    container.classList.add("is-resizing");
    if (resizer) resizer.classList.add("dragging");
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
  };

  const doDrag = (clientY) => {
    if (!isDragging) return;
    const dy = startY - clientY;
    if (Math.abs(dy) > 4) {
      hasMoved = true;
    }
    const maxH = Math.round(window.innerHeight * 0.85);
    const newHeight = Math.max(120, Math.min(maxH, startHeight + dy));
    tablePanelHeight = newHeight;
    container.style.height = `${newHeight}px`;
  };

  const endDrag = () => {
    if (!isDragging) return;
    isDragging = false;
    container.classList.remove("is-resizing");
    if (resizer) resizer.classList.remove("dragging");
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  };

  // Mouse Listeners
  if (resizer) {
    resizer.addEventListener("mousedown", (e) => {
      startDrag(e.clientY);
      e.preventDefault();
      e.stopPropagation();
    });
  }

  if (header) {
    header.addEventListener("mousedown", (e) => {
      if (e.target.closest("#collapse-btn")) return;
      startDrag(e.clientY);
    });

    header.addEventListener("click", (e) => {
      if (hasMoved) {
        e.preventDefault();
        e.stopPropagation();
        hasMoved = false;
      } else {
        toggleTableCollapse();
      }
    });
  }

  if (collapseBtn) {
    collapseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTableCollapse();
    });
  }

  window.addEventListener("mousemove", (e) => {
    if (isDragging) {
      doDrag(e.clientY);
      e.preventDefault();
    }
  });

  window.addEventListener("mouseup", () => {
    endDrag();
  });

  // Touch Event Support (iPad / Mobile / Surface)
  if (resizer) {
    resizer.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        startDrag(e.touches[0].clientY);
      }
    }, { passive: false });
  }

  window.addEventListener("touchmove", (e) => {
    if (isDragging && e.touches.length === 1) {
      doDrag(e.touches[0].clientY);
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener("touchend", () => {
    endDrag();
  });
}

// Law of the River Modal Handlers
function openLegalModal() {
  const modal = document.getElementById("legal-modal");
  if (modal) {
    modal.classList.add("active");
  }
}

function closeLegalModal(e) {
  if (e && e.target && e.target.classList.contains("modal-card")) return;
  const modal = document.getElementById("legal-modal");
  if (modal) {
    modal.classList.remove("active");
  }
}

// API & Code Documentation Modal Handlers (Option C)
function openApiModal() {
  const modal = document.getElementById("api-modal");
  if (modal) {
    modal.classList.add("active");
  }
}

function closeApiModal(e) {
  if (e && e.target && e.target.classList.contains("modal-card")) return;
  const modal = document.getElementById("api-modal");
  if (modal) {
    modal.classList.remove("active");
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeLegalModal();
    closeApiModal();
  }
});

function refreshData() {
  const syncElem = document.getElementById("sync-time");
  if (syncElem) syncElem.textContent = "Querying live USGS gauges...";
  loadData(true);
}
function toggleCardCollapse(cardId, bodyId, iconId) {
  const card = document.getElementById(cardId);
  const body = document.getElementById(bodyId);
  const icon = document.getElementById(iconId);
  if (!body) return;
  const isHidden = window.getComputedStyle(body).display === "none";
  body.style.display = isHidden ? "block" : "none";
  if (body.classList.contains("toggle-group")) {
    body.style.display = isHidden ? "flex" : "none";
  }
  if (card) card.classList.toggle("collapsed", !isHidden);
  if (icon) {
    icon.style.transform = "none";
    const svg = icon.querySelector("svg");
    if (svg) {
      // isHidden: true means it was collapsed and is now OPEN -> Up arrow to close
      // isHidden: false means it was open and is now CLOSED -> Down arrow to expand
      svg.style.transform = isHidden ? "rotate(180deg)" : "rotate(0deg)";
    }
  }
}

function toggleLayerPanelCollapse() {
  toggleCardCollapse("layer-card", "layer-toggle-group", "layer-collapse-icon");
}

function toggleLayer(layerName) {
  const kebab = layerName.replace(/([A-Z])/g, '-$1').toLowerCase();
  const camel = layerName.replace(/-([a-z])/g, g => g[1].toUpperCase());
  
  const checkbox = document.getElementById(`toggle-${kebab}`) || document.getElementById(`toggle-${camel}`);
  if (!checkbox) return;
  const isChecked = checkbox.checked;

  const showAllBadges = document.getElementById('toggle-all-badges')?.checked ?? false;

  switch(camel) {
    case "riverNetwork":
      ['river-mainstem', 'river-major', 'river-minor', 'reservoirs'].forEach(id => {
        const cb = document.getElementById(`toggle-${id}`);
        if (cb) { cb.checked = isChecked; toggleLayer(id); }
      });
      break;
    case "riverMainstem":
      setLayerVisibility('rivers-mainstem-glow', isChecked);
      setLayerVisibility('rivers-mainstem-core', isChecked);
      setLayerVisibility('rivers-mainstem-hit', isChecked);
      break;
    case "riverMajor":
      setLayerVisibility('rivers-major-glow', isChecked);
      setLayerVisibility('rivers-major-core', isChecked);
      setLayerVisibility('rivers-major-hit', isChecked);
      break;
    case "riverMinor":
      setLayerVisibility('rivers-minor-glow', isChecked);
      setLayerVisibility('rivers-minor-core', isChecked);
      setLayerVisibility('rivers-minor-hit', isChecked);
      break;
    case "flowHealth":
      toggleFlowHealthLayer(isChecked);
      if (isChecked && cachedNormals && cachedRiverNetwork && cachedMetrics) {
        renderFlowHealthLayer(cachedRiverNetwork, cachedMetrics);
      }
      break;
    case "allBadges":
      markers.gauges.forEach(m => m.getElement().style.display = isChecked ? '' : 'none');
      const tunnelsOn = document.getElementById('toggle-tunnels')?.checked ?? true;
      markers.tunnels.forEach(m => m.getElement().style.display = (tunnelsOn && isChecked) ? '' : 'none');
      const canalsOn = document.getElementById('toggle-canals')?.checked ?? true;
      markers.canals.forEach(m => m.getElement().style.display = (canalsOn && isChecked) ? '' : 'none');
      queueBadgePlacements();
      break;
    case "tunnels":
      setLayerVisibility('tunnels-casing', isChecked);
      setLayerVisibility('tunnels-line', isChecked);
      setLayerVisibility('tunnels-portals-layer', isChecked);
      setLayerVisibility('tunnels-hit-buffer', isChecked);
      markers.tunnels.forEach(m => m.getElement().style.display = (isChecked && showAllBadges) ? '' : 'none');
      queueBadgePlacements();
      break;
    case "canals":
      setLayerVisibility('canals-line', isChecked);
      setLayerVisibility('canals-hit-buffer', isChecked);
      markers.canals.forEach(m => m.getElement().style.display = (isChecked && showAllBadges) ? '' : 'none');
      queueBadgePlacements();
      break;
    case "streamflowGauges":
    case "streamflow-gauges":
      setLayerVisibility('streamflow-gauges-casing', isChecked);
      setLayerVisibility('streamflow-gauges-circle', isChecked);
      setLayerVisibility('streamflow-gauges-hit-buffer', isChecked);
      break;
    case "reservoirs":
      setLayerVisibility('lakes-fill', isChecked);
      setLayerVisibility('lakes-stroke', isChecked);
      markers.reservoirs.forEach(m => m.getElement().style.display = isChecked ? '' : 'none');
      break;
    case "dams":
      setLayerVisibility('dams-layer', isChecked);
      break;
    case "divide":
      setLayerVisibility('divide-line', isChecked);
      setLayerVisibility('divide-line-hit-buffer', isChecked);
      break;
    case "basin":
      setLayerVisibility('basin-line', isChecked);
      setLayerVisibility('basin-line-hit-buffer', isChecked);
      break;
    case "flowArrows":
    case "flow-arrows":
    case "flowDirection":
    case "flow-direction":
    case "gisFlowArrows":
    case "gis-flow-arrows":
      setLayerVisibility('flow-direction-arrows', isChecked);
      setLayerVisibility('gis-flow-arrows', isChecked);
      break;
    case "topologyJunctions":
    case "topology-junctions":
      setLayerVisibility('topology-junctions', isChecked);
      setLayerVisibility('topology-junctions-hit-buffer', isChecked);
      break;
    case "topologySections":
    case "topology-sections":
    case "topologyNodes":
    case "topology-nodes":
    case "gisNodes":
    case "gis-nodes":
      setLayerVisibility('topology-sections-casing', isChecked);
      setLayerVisibility('topology-sections-core', isChecked);
      setLayerVisibility('topology-sections-hit-buffer', isChecked);
      break;
  }
  syncLegendToLayerToggles();
}

function syncLegendToLayerToggles() {
  const isMainstem = document.getElementById('toggle-river-mainstem')?.checked ?? true;
  const isMajor = document.getElementById('toggle-river-major')?.checked ?? true;
  const isMinor = document.getElementById('toggle-river-minor')?.checked ?? true;
  const isReservoirs = document.getElementById('toggle-reservoirs')?.checked ?? true;
  const isDams = document.getElementById('toggle-dams')?.checked ?? true;
  const isDivide = document.getElementById('toggle-divide')?.checked ?? true;
  const isBasin = document.getElementById('toggle-basin')?.checked ?? true;
  const isFlowHealth = document.getElementById('toggle-flow-health')?.checked ?? false;
  const isStations = document.getElementById('toggle-streamflow-gauges')?.checked ?? true;
  const isBadges = document.getElementById('toggle-all-badges')?.checked ?? false;
  const isTunnels = document.getElementById('toggle-tunnels')?.checked ?? true;
  const isCanals = document.getElementById('toggle-canals')?.checked ?? true;
  const isArrows = document.getElementById('toggle-flow-arrows')?.checked ?? false;
  const isJunctions = document.getElementById('toggle-topology-junctions')?.checked ?? false;
  const isSections = document.getElementById('toggle-topology-sections')?.checked ?? false;

  const setDisp = (id, show, displayType = 'flex') => {
    const el = document.getElementById(id);
    if (el) el.style.display = show ? displayType : 'none';
  };

  // 1. Streamflow Volume
  setDisp('legend-item-river-mainstem', isMainstem, 'flex');
  setDisp('legend-item-river-major', isMajor, 'flex');
  setDisp('legend-item-river-minor', isMinor, 'flex');
  const showStreamflowSec = isMainstem || isMajor || isMinor;
  setDisp('legend-sec-streamflow', showStreamflowSec, 'block');

  // 2. Water Infrastructure
  setDisp('legend-item-reservoirs', isReservoirs, 'flex');
  setDisp('legend-item-dams', isDams, 'flex');
  setDisp('legend-item-divide', isDivide, 'flex');
  setDisp('legend-item-basin', isBasin, 'flex');
  setDisp('legend-item-tunnels', isTunnels, 'flex');
  setDisp('legend-item-canals', isCanals, 'flex');
  const showInfraSec = isReservoirs || isDams || isDivide || isBasin || isTunnels || isCanals;
  setDisp('legend-sec-infrastructure', showInfraSec, 'block');

  // 3. Monitoring Stations & Badges
  setDisp('legend-stations-grid', isStations, 'grid');
  setDisp('legend-item-station-streamflow', isStations && (isMainstem || isMajor || isMinor), 'flex');
  setDisp('legend-item-station-reservoirs', isStations && isReservoirs, 'flex');
  setDisp('legend-item-station-tunnels', isStations && isTunnels, 'flex');
  setDisp('legend-item-station-canals', isStations && isCanals, 'flex');
  setDisp('legend-item-flow-badge', isBadges, 'flex');

  // 4. Topology Diagnostics (Each individual item matches its toggle)
  setDisp('legend-item-diag-arrows', isArrows, 'flex');
  setDisp('legend-item-diag-junctions', isJunctions, 'flex');
  setDisp('legend-item-diag-sections-start', isSections, 'flex');
  setDisp('legend-item-diag-sections-boundary', isSections, 'flex');
  const showTopologySec = isArrows || isJunctions || isSections;
  setDisp('topology-diagnostics-legend', showTopologySec, 'block');

  // 5. Flow Health
  setDisp('flow-health-legend', isFlowHealth, 'block');

  // 6. Empty Notice (Shown if all functional layers are turned off)
  const hasAnyVisible = showStreamflowSec || showInfraSec || isStations || isBadges || showTopologySec || isFlowHealth;
  setDisp('legend-empty-notice', !hasAnyVisible, 'block');
}

function syncLegendDiagnosticsVisibility() {
  syncLegendToLayerToggles();
}

// ─── Diagnostics Sync & Toggles (Compatibility Stubs) ──────────────
function toggleQuickGis(type) {
  // Legacy stub - toolbar removed per anti-clutter design rules
}

function syncQuickGisButtons() {
  // Legacy stub - toolbar removed per anti-clutter design rules
}

window.toggleQuickGis = toggleQuickGis;
window.syncQuickGisButtons = syncQuickGisButtons;

// ─── Google Earth Style Trackball Navigation Control ─────────────────────────
function initTrackballNavigation() {
  const wrapper = document.getElementById('trackball-wrapper');
  if (!wrapper || !map) return;

  let isDraggingOrb = false;
  let isDraggingRing = false;
  let startX = 0;
  let startY = 0;
  let startPitch = 0;
  let startBearing = 0;
  let startRingAngle = 0;
  let hasMoved = false;

  // 1. Sync visual trackball & compass orientation to map state
  window.updateTrackball = function() {
    if (!map) return;
    const bearing = map.getBearing();
    const pitch = map.getPitch();

    // Rotate compass ring strictly around (0, 0)
    const ring = document.getElementById('trackball-compass-ring');
    if (ring) {
      ring.setAttribute('transform', `rotate(${-bearing})`);
    }

    // Squash gimbal ellipse with 3D tilt perspective (Google Earth style)
    const ellipse = document.getElementById('trackball-pitch-ellipse');
    if (ellipse) {
      const ry = Math.max(2.2, 10.5 * Math.cos(pitch * Math.PI / 180));
      ellipse.setAttribute('ry', ry);
    }

    // Shift center pivot dot slightly up when tilted
    const pivot = document.getElementById('trackball-center-pivot');
    if (pivot) {
      const dy = (pitch / 65) * 3.5;
      pivot.setAttribute('cy', -dy);
    }
  };

  map.on('rotate', window.updateTrackball);
  map.on('pitch', window.updateTrackball);
  map.on('move', window.updateTrackball);

  // 2. Interactive Trackball Drag (Orbit, Tilt, and Bearing Spin)
  wrapper.addEventListener('pointerdown', (e) => {
    const rect = wrapper.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const distFromCenter = Math.hypot(e.clientX - cx, e.clientY - cy);

    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    startPitch = map.getPitch();
    startBearing = map.getBearing();

    if (distFromCenter < 18) {
      // User grabbed the inner trackball orb -> full 3D trackball orbit & tilt
      isDraggingOrb = true;
    } else {
      // User grabbed the outer compass ring -> bearing rotation
      isDraggingRing = true;
      startRingAngle = Math.atan2(e.clientX - cx, -(e.clientY - cy)) * (180 / Math.PI);
    }

    wrapper.classList.add('grabbing');
    wrapper.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  });

  wrapper.addEventListener('pointermove', (e) => {
    const rect = wrapper.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    if (isDraggingOrb) {
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      if (Math.hypot(deltaX, deltaY) > 2) {
        hasMoved = true;
      }

      // Vertical drag controls pitch (push up to tilt down into 3D horizon, pull down to level 2D)
      const newPitch = Math.max(0, Math.min(65, startPitch - deltaY * 0.55));
      if (newPitch > 0 && !map.getTerrain()) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
      } else if (newPitch === 0 && map.getTerrain()) {
        map.setTerrain(null);
      }
      map.setPitch(newPitch);

      // Horizontal drag orbits camera bearing
      const newBearing = (startBearing - deltaX * 0.55) % 360;
      map.setBearing(newBearing);

      window.updateTrackball();
    } else if (isDraggingRing) {
      const currentAngle = Math.atan2(e.clientX - cx, -(e.clientY - cy)) * (180 / Math.PI);
      const delta = currentAngle - startRingAngle;

      if (Math.abs(delta) > 1.5) {
        hasMoved = true;
      }

      map.setBearing((startBearing - delta) % 360);
      window.updateTrackball();
    }
  });

  const stopDrag = (e) => {
    if (isDraggingOrb || isDraggingRing) {
      isDraggingOrb = false;
      isDraggingRing = false;
      wrapper.classList.remove('grabbing');
      try { wrapper.releasePointerCapture(e.pointerId); } catch (_) {}

      // If clicked without dragging, click near North resets North
      if (!hasMoved) {
        window.resetNorth();
      }
    }
  };

  wrapper.addEventListener('pointerup', stopDrag);
  wrapper.addEventListener('pointercancel', stopDrag);

  // Double-click to reset everything (North-up and flat 2D)
  wrapper.addEventListener('dblclick', () => {
    safeEaseTo(map, { bearing: 0, pitch: 0, duration: 600 });
  });

  // Initial sync
  window.updateTrackball();
}

window.resetNorth = function() {
  if (!map) return;
  safeEaseTo(map, { bearing: 0, duration: 550 });
};

window.toggle3DMode = function() {
  if (!map) return;
  const currentPitch = map.getPitch();
  if (currentPitch >= 8) {
    // Already in 3D -> smoothly reset to flat 2D perspective
    safeEaseTo(map, { pitch: 0, duration: 600 });
  } else {
    // Flat 2D -> engage 3D terrain and pitch camera to 50 degrees
    if (!map.getTerrain()) {
      map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
    }
    safeEaseTo(map, { pitch: 50, duration: 800 });
  }
};

window.stepTilt = function(delta) {
  if (!map) return;
  const curPitch = map.getPitch();
  const targetPitch = Math.max(0, Math.min(65, curPitch + delta));
  if (targetPitch > 0 && !map.getTerrain()) {
    map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
  } else if (targetPitch === 0 && map.getTerrain()) {
    map.setTerrain(null);
  }
  safeEaseTo(map, { pitch: targetPitch, duration: 400 });
};

// ==========================================================================
// Mobile & Desktop Collapsible Sidebar & Responsive UI Handlers
// ==========================================================================
window.toggleSidebar = function() {
  const panel = document.getElementById('sidebar-panel');
  const backdrop = document.getElementById('sidebar-backdrop');
  const btn = document.getElementById('sidebar-toggle-btn') || document.getElementById('sidebar-expand-tab');
  const arrow = document.getElementById('sidebar-tab-arrow');
  if (!panel) return;

  const isSlideDrawer = panel.classList.contains('drawer-open') || 
                        window.getComputedStyle(panel).position === 'fixed' || 
                        document.getElementById('sidebar-expand-tab') !== null;

  if (isSlideDrawer) {
    const isOpen = panel.classList.contains('drawer-open') || panel.classList.contains('mobile-open');
    if (!isOpen) {
      if (typeof closeMapMenu === 'function') closeMapMenu();
      panel.classList.add('drawer-open');
      panel.classList.add('mobile-open');
      panel.classList.remove('desktop-collapsed');
      if (backdrop) backdrop.classList.add('show');
      if (btn) btn.classList.add('active');
      if (arrow) arrow.textContent = '▶';
      document.body.classList.add('sidebar-drawer-active');
    } else {
      panel.classList.remove('drawer-open');
      panel.classList.remove('mobile-open');
      if (backdrop) backdrop.classList.remove('show');
      if (btn) btn.classList.remove('active');
      if (arrow) arrow.textContent = '◀';
      document.body.classList.remove('sidebar-drawer-active');
    }
  } else {
    // Desktop flex layout toggling (map.html standalone view)
    const isCollapsed = panel.classList.contains('desktop-collapsed');
    if (isCollapsed) {
      panel.classList.remove('desktop-collapsed');
      if (btn) btn.classList.add('active');
      if (arrow) arrow.textContent = '▶';
    } else {
      panel.classList.add('desktop-collapsed');
      if (btn) btn.classList.remove('active');
      if (arrow) arrow.textContent = '◀';
    }
  }

  // Trigger MapLibre resize smoothly after transition
  setTimeout(() => {
    if (map) map.resize();
  }, 300);
};

window.closeSidebar = function() {
  const panel = document.getElementById('sidebar-panel');
  const backdrop = document.getElementById('sidebar-backdrop');
  const btn = document.getElementById('sidebar-toggle-btn') || document.getElementById('sidebar-expand-tab');
  const arrow = document.getElementById('sidebar-tab-arrow');
  if (panel) {
    panel.classList.remove('drawer-open');
    panel.classList.remove('mobile-open');
    if (!document.getElementById('sidebar-expand-tab')) {
      panel.classList.add('desktop-collapsed');
    }
  }
  if (backdrop) {
    backdrop.classList.remove('show');
  }
  if (btn) {
    btn.classList.remove('active');
  }
  if (arrow) {
    arrow.textContent = '◀';
  }
  document.body.classList.remove('sidebar-drawer-active');

  setTimeout(() => {
    if (map) map.resize();
  }, 300);
};

window.toggleLegend = function() {
  const legend = document.getElementById('map-legend');
  if (!legend) return;
  const isCollapsed = legend.classList.toggle('collapsed');
  // Sync mobile-expanded for backwards compatibility
  legend.classList.toggle('mobile-expanded', !isCollapsed);

  const toggleBtn = legend.querySelector('.legend-header-toggle');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  }
  try {
    localStorage.setItem('co_river_legend_collapsed', isCollapsed ? '1' : '0');
  } catch (e) {}
};

window.toggleLegendMobile = window.toggleLegend;

