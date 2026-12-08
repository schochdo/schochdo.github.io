// Global Map State, Chart.js Defaults, Highlighting, Hover Priorities & Basemap Style
// Colorado River Basin Water Infrastructure & Hydrology Dashboard
// Powered by MapLibre GL JS with 3D DEM Terrain Option & Top-Down 2D Default

// ============================================================================
// Global Chart.js Visual Defaults (Edward Tufte / Editorial Standard)
// ============================================================================
if (typeof Chart !== 'undefined') {
  Chart.defaults.font.family = "'Inter', -apple-system, sans-serif";
  Chart.defaults.color = '#334155';
  Chart.defaults.borderColor = '#cbd5e1';
  Chart.defaults.animation = false;
  Chart.defaults.animations = false;
  Chart.defaults.transitions = false;

  if (Chart.defaults.scale && Chart.defaults.scale.grid) {
    Chart.defaults.scale.grid.color = '#e2e8f0';
  }
  if (Chart.defaults.scales) {
    if (Chart.defaults.scales.linear && Chart.defaults.scales.linear.grid) {
      Chart.defaults.scales.linear.grid.color = '#e2e8f0';
    }
    if (Chart.defaults.scales.category && Chart.defaults.scales.category.grid) {
      Chart.defaults.scales.category.grid.color = '#e2e8f0';
    }
  }

  if (Chart.defaults.plugins && Chart.defaults.plugins.tooltip) {
    const tt = Chart.defaults.plugins.tooltip;
    tt.backgroundColor = 'rgba(255, 255, 255, 0.98)';
    tt.titleColor = '#0f172a';
    tt.bodyColor = '#334155';
    tt.footerColor = '#64748b';
    tt.borderColor = '#cbd5e1';
    tt.borderWidth = 1;
    tt.cornerRadius = 3;
    tt.padding = 10;
    tt.usePointStyle = true;
    tt.boxWidth = 8;
    tt.boxHeight = 8;
    tt.boxPadding = 6;
  }

  // Dismiss Chart.js tooltips when tapping/clicking outside the chart canvas (fixes sticky popups on iPad/touch)
  document.addEventListener('pointerdown', (e) => {
    if (typeof Chart === 'undefined' || !Chart.instances) return;
    const instances = Array.isArray(Chart.instances) ? Chart.instances : Object.values(Chart.instances);
    instances.forEach((chart) => {
      if (!chart || !chart.canvas || chart.canvas.contains(e.target)) return;
      if (chart.tooltip && chart.tooltip.getActiveElements().length > 0) {
        chart.setActiveElements([]);
        chart.tooltip.setActiveElements([], { x: 0, y: 0 });
        chart.update('none');
      }
    });
  }, { passive: true });
}

let map;
let isTilted = false; // Default to clean, readable 2D top-down mode

// Marker and station registry
const markers = {
  gauges: [],
  tunnels: [],
  canals: [],
  reservoirs: []
};
let stationMarkers = {};
window.stationMarkers = stationMarkers;
let tooltipPopup;
let activeFeaturePopup = null;
let selectedReachId = null;
let selectedConduit = { type: null, id: null };
let selectedReservoirName = null;
let flashInterval = null;

function highlightSelectedReach(reachId) {
  selectedReachId = reachId || null;
  if (!map) return;
  const filter = selectedReachId ? ['==', ['get', 'reach'], selectedReachId] : ['==', ['get', 'reach'], ''];
  if (map.getLayer('rivers-selected-highlight-casing')) {
    map.setFilter('rivers-selected-highlight-casing', filter);
  }
  if (map.getLayer('rivers-selected-highlight-core')) {
    map.setFilter('rivers-selected-highlight-core', filter);
  }
}

function highlightSelectedConduit(type, id) {
  selectedConduit = { type: type || null, id: id || null };
  if (!map) return;
  const canalFilter = (type === 'canal' && id) ? ['==', ['get', 'id'], id] : ['==', ['get', 'id'], ''];
  const tunnelFilter = (type === 'tunnel' && id) ? ['==', ['get', 'id'], id] : ['==', ['get', 'id'], ''];
  
  if (map.getLayer('canals-selected-highlight-casing')) {
    map.setFilter('canals-selected-highlight-casing', canalFilter);
  }
  if (map.getLayer('canals-selected-highlight-core')) {
    map.setFilter('canals-selected-highlight-core', canalFilter);
  }
  if (map.getLayer('tunnels-selected-highlight-casing')) {
    map.setFilter('tunnels-selected-highlight-casing', tunnelFilter);
  }
  if (map.getLayer('tunnels-selected-highlight-core')) {
    map.setFilter('tunnels-selected-highlight-core', tunnelFilter);
  }
}

function highlightSelectedReservoir(gnisName) {
  selectedReservoirName = gnisName || null;
  if (!map) return;
  const filter = selectedReservoirName ? ['==', ['get', 'GNIS_NAME'], selectedReservoirName] : ['==', ['get', 'GNIS_NAME'], ''];
  if (map.getLayer('lakes-selected-highlight-fill')) {
    map.setFilter('lakes-selected-highlight-fill', filter);
  }
  if (map.getLayer('lakes-selected-highlight-stroke')) {
    map.setFilter('lakes-selected-highlight-stroke', filter);
  }
}

function flashFeatureHighlight(type) {
  if (flashInterval) {
    clearInterval(flashInterval);
    flashInterval = null;
  }
  let step = 0;
  flashInterval = setInterval(() => {
    step++;
    const opacity = (step % 2 === 1) ? 0.2 : 0.95;
    if (type === 'canal' && map.getLayer('canals-selected-highlight-casing')) {
      map.setPaintProperty('canals-selected-highlight-casing', 'line-opacity', opacity);
    } else if (type === 'tunnel' && map.getLayer('tunnels-selected-highlight-casing')) {
      map.setPaintProperty('tunnels-selected-highlight-casing', 'line-opacity', opacity);
    } else if (type === 'lake' && map.getLayer('lakes-selected-highlight-fill')) {
      map.setPaintProperty('lakes-selected-highlight-fill', 'fill-opacity', opacity * 0.9);
      if (map.getLayer('lakes-selected-highlight-stroke')) {
        map.setPaintProperty('lakes-selected-highlight-stroke', 'line-opacity', opacity);
      }
    }
    if (step >= 6) {
      clearInterval(flashInterval);
      flashInterval = null;
      if (type === 'canal' && map.getLayer('canals-selected-highlight-casing')) {
        map.setPaintProperty('canals-selected-highlight-casing', 'line-opacity', 0.95);
      } else if (type === 'tunnel' && map.getLayer('tunnels-selected-highlight-casing')) {
        map.setPaintProperty('tunnels-selected-highlight-casing', 'line-opacity', 0.95);
      } else if (type === 'lake') {
        if (map.getLayer('lakes-selected-highlight-fill')) map.setPaintProperty('lakes-selected-highlight-fill', 'fill-opacity', 0.85);
        if (map.getLayer('lakes-selected-highlight-stroke')) map.setPaintProperty('lakes-selected-highlight-stroke', 'line-opacity', 1.0);
      }
    }
  }, 220);
}

function clearReachHighlight() {
  if (flashInterval) {
    clearInterval(flashInterval);
    flashInterval = null;
  }
  highlightSelectedReach(null);
  highlightSelectedConduit(null, null);
  highlightSelectedReservoir(null);
}

function showFeaturePopup(popup, lngLat) {
  if (!map || !popup) return popup;
  if (tooltipPopup && tooltipPopup.isOpen()) {
    tooltipPopup.remove();
    currentTooltipHtml = null;
    activeHoverSource = null;
  }
  if (activeFeaturePopup && activeFeaturePopup.isOpen() && activeFeaturePopup !== popup) {
    const oldPopup = activeFeaturePopup;
    activeFeaturePopup = popup;
    oldPopup.remove();
  } else {
    activeFeaturePopup = popup;
  }
  popup.on('close', () => {
    if (activeFeaturePopup === popup) {
      activeFeaturePopup = null;
      clearReachHighlight();
    }
  });
  if (lngLat) {
    popup.setLngLat(lngLat);
  }
  popup.addTo(map);
  return popup;
}

let activeHoverSource = null;
let currentTooltipHtml = null;
let hoverDismissTimer = null;

const HOVER_PRIORITIES = {
  'dams': 100,
  'dams-layer': 100,
  'dams-hit-buffer': 100,
  'streamflow-gauges': 90,
  'streamflow-gauges-hit-buffer': 90,
  'gauge-badge': 90,
  'tunnels': 80,
  'tunnels-hit-buffer': 80,
  'tunnels-portals-layer': 80,
  'tunnel-badge': 80,
  'canals': 70,
  'canals-hit-buffer': 70,
  'canal-badge': 70,
  'rivers': 60,
  'rivers-mainstem-hit': 60,
  'rivers-major-hit': 60,
  'rivers-minor-hit': 60,
  'lakes': 50,
  'lakes-fill': 50,
  'divide-line-hit-buffer': 40,
  'basin-line-hit-buffer': 30
};

function showHoverTooltip(html, lngLat, sourceKey) {
  if (!tooltipPopup || !map) return;

  const key = sourceKey || 'default';
  const newPriority = HOVER_PRIORITIES[key] || 10;
  const currentPriority = activeHoverSource ? (HOVER_PRIORITIES[activeHoverSource] || 10) : 0;

  // If a higher-priority feature is already being hovered, do not let lower layers overwrite it
  if (activeHoverSource && newPriority < currentPriority) {
    return;
  }

  if (hoverDismissTimer) {
    clearTimeout(hoverDismissTimer);
    hoverDismissTimer = null;
  }

  activeHoverSource = key;

  if (map.getCanvas()) map.getCanvas().style.cursor = 'pointer';

  if (currentTooltipHtml !== html) {
    tooltipPopup.setHTML(html);
    currentTooltipHtml = html;
  }
  tooltipPopup.setLngLat(lngLat);
  if (!tooltipPopup.isOpen()) {
    tooltipPopup.addTo(map);
  }
}

function hideHoverTooltip(sourceKey) {
  // If a specific source is exiting, ignore dismissal if another feature is currently active
  if (sourceKey && activeHoverSource && sourceKey !== activeHoverSource) {
    return;
  }

  // Grace debounce allows seamless cursor motion between adjacent hit-boxes without strobe blinking
  if (hoverDismissTimer) clearTimeout(hoverDismissTimer);
  const delay = sourceKey ? 45 : 0;
  hoverDismissTimer = setTimeout(() => {
    activeHoverSource = null;
    currentTooltipHtml = null;
    if (map && map.getCanvas()) map.getCanvas().style.cursor = '';
    if (tooltipPopup && tooltipPopup.isOpen()) {
      tooltipPopup.remove();
    }
  }, delay);
}

function hasHigherPriorityFeature(point, layerIds) {
  if (!map) return false;
  const existingLayers = layerIds.filter(id => map.getLayer(id));
  if (!existingLayers.length) return false;
  try {
    const bbox = [[point.x - 7, point.y - 7], [point.x + 7, point.y + 7]];
    const hits = map.queryRenderedFeatures(bbox, { layers: existingLayers });
    return hits && hits.length > 0;
  } catch (err) {
    return false;
  }
}

let cachedGeography = null;
let cachedRiverNetwork = null;
let cachedLakes = null;
let cachedPowellContours = null;
let cachedNormals = null;
let cachedMetrics = null;
let activeMetrics = null;
window.cachedMetrics = null;
window.activeMetrics = null;

function getActivePowellElevation() {
  const p = (cachedMetrics?.reservoirs || activeMetrics?.reservoirs)?.find(r => r.id === 'lake_powell');
  return (p && p.elevation_ft) ? p.elevation_ft : 3574.0;
}

function getClosestPowellContourElevation(targetElev) {
  const slices = [3490, 3510, 3530, 3550, 3570, 3590, 3610, 3630, 3650, 3670, 3700];
  let closest = slices[0];
  let minDiff = Math.abs(targetElev - closest);
  for (const s of slices) {
    const diff = Math.abs(targetElev - s);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }
  return closest;
}

function updatePowellActiveLayers(metrics) {
  if (!map || !map.getLayer('lake-powell-active-pool')) return;
  const targetElev = metrics?.reservoirs?.find(r => r.id === 'lake_powell')?.elevation_ft || getActivePowellElevation();
  const closestSlice = getClosestPowellContourElevation(targetElev);
  try {
    map.setFilter('lake-powell-active-pool', ['==', ['get', 'pool_elev_ft'], closestSlice]);
    if (map.getLayer('lake-powell-active-stroke')) {
      map.setFilter('lake-powell-active-stroke', ['==', ['get', 'pool_elev_ft'], closestSlice]);
    }
  } catch (err) {
    console.warn('Error updating Powell active contour layers:', err);
  }
}

// Basemap configurations: default to Terrain with Labels (Esri World Terrain Base + Reference Overlay)
const basemapLayerKeys = [
  'esriTerrain', 'esriNatGeo', 'esriWorldTopo', 'esriPhysical',
  'esriSatellite', 'esriRelief', 'openTopo'
];

// Harmonized Satellite protocol: serves Esri Clarity true-color mosaic at z <= 11
// (avoiding Esri TerraColor's saturated orange z <= 11 tint) and modern high-res
// Esri World Imagery (Maxar/NAIP) at z >= 12 so 3D perspective quadtrees never show
// an orange-to-olive tile cliff across the z=11/12 LOD boundary.
if (typeof maplibregl !== 'undefined' && typeof maplibregl.addProtocol === 'function') {
  maplibregl.addProtocol('esri-sat-harmonized', async (params, abortController) => {
    const m = params.url.match(/^esri-sat-harmonized:\/\/(\d+)\/(\d+)\/(\d+)/);
    if (!m) throw new Error('Invalid satellite tile URL: ' + params.url);
    const z = Number(m[1]), y = Number(m[2]), x = Number(m[3]);
    const targetUrl = z <= 11
      ? `https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
      : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    const resp = await fetch(targetUrl, { signal: abortController ? abortController.signal : undefined });
    if (!resp.ok) throw new Error(`Satellite tile HTTP ${resp.status}`);
    return { data: await resp.arrayBuffer() };
  });
}

const initialStyle = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    'terrain-dem': {
      type: 'raster-dem',
      tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
      tileSize: 512,
      encoding: 'terrarium',
      maxzoom: 14
    },
    'basemap-esriNatGeo': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Tiles &copy; Esri &mdash; National Geographic, USGS, NOAA'
    },
    'basemap-esriWorldTopo': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Tiles &copy; Esri &mdash; HERE, Garmin, USGS, EPA'
    },
    'basemap-esriTerrain': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 13,
      attribution: 'Tiles &copy; Esri &mdash; USGS, Esri, NPS'
    },
    'basemap-esriPhysical': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 8,
      attribution: 'Tiles &copy; Esri &mdash; US NPS, USGS'
    },
    'basemap-esriSatellite': {
      type: 'raster',
      tiles: ['esri-sat-harmonized://{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Tiles &copy; Esri'
    },
    'basemap-esriRelief': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 23,
      attribution: 'Tiles &copy; Esri &mdash; USGS, METI, NASA'
    },
    'basemap-openTopo': {
      type: 'raster',
      tiles: ['https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Tiles &copy; USGS The National Map'
    },
    'basemap-vector-labels': {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet'
    }
  },
  layers: [
    // Solid sandstone base prevents stale 3D terrain FBO textures while raster tiles load
    { id: 'basemap-background', type: 'background', paint: { 'background-color': '#ebe5d8' } },
    // Terrain with Labels active by default
    { id: 'layer-esriTerrain', type: 'raster', source: 'basemap-esriTerrain', layout: { visibility: 'visible' } },
    { id: 'layer-esriNatGeo', type: 'raster', source: 'basemap-esriNatGeo', layout: { visibility: 'none' } },
    { id: 'layer-esriWorldTopo', type: 'raster', source: 'basemap-esriWorldTopo', layout: { visibility: 'none' } },
    { id: 'layer-esriSatellite', type: 'raster', source: 'basemap-esriSatellite', layout: { visibility: 'none' } },
    { id: 'layer-openTopo', type: 'raster', source: 'basemap-openTopo', layout: { visibility: 'none' } },
    // Crisp vector boundaries & billboard place labels (never draped/stretched on 3D terrain)
    {
      id: 'ref-boundary-state',
      type: 'line',
      source: 'basemap-vector-labels',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      layout: { visibility: 'visible', 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#64748b', 'line-width': 1.0, 'line-dasharray': [3, 2], 'line-opacity': 0.55 }
    },
    {
      id: 'ref-boundary-country',
      type: 'line',
      source: 'basemap-vector-labels',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      layout: { visibility: 'visible', 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#334155', 'line-width': 1.4, 'line-opacity': 0.75 }
    },
    {
      id: 'ref-label-state',
      type: 'symbol',
      source: 'basemap-vector-labels',
      'source-layer': 'place',
      minzoom: 4,
      maxzoom: 9,
      filter: ['==', ['get', 'class'], 'state'],
      layout: {
        visibility: 'visible',
        'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.18,
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9.5, 8, 12.5]
      },
      paint: {
        'text-color': '#475569',
        'text-halo-color': 'rgba(248, 245, 238, 0.92)',
        'text-halo-width': 1.6
      }
    },
    {
      id: 'ref-label-place',
      type: 'symbol',
      source: 'basemap-vector-labels',
      'source-layer': 'place',
      minzoom: 5,
      filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false],
      layout: {
        visibility: 'visible',
        'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
        'text-font': ['match', ['get', 'class'], 'city', ['literal', ['Noto Sans Bold']], ['literal', ['Noto Sans Regular']]],
        'text-max-width': 8,
        'text-size': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'city', 11, 9.5], 12, ['match', ['get', 'class'], 'city', 15.5, 12.5]]
      },
      paint: {
        'text-color': '#1e293b',
        'text-halo-color': 'rgba(248, 245, 238, 0.92)',
        'text-halo-width': 1.6
      }
    }
  ]
};

