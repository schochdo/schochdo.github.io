// Colorado River Basin Water Infrastructure & Hydrology Dashboard Entrypoint
// Modules in web/js/ must be loaded prior to this file.

function initMap() {
  try {
    // Default: clean 2D top-down orientation fit perfectly to the Upper and Lower Basin extents
    map = new maplibregl.Map({
      container: 'map',
      style: initialStyle,
      bounds: [[-116.65, 31.15], [-105.45, 43.65]],
      fitBoundsOptions: {
        padding: { top: 45, bottom: 45, left: 45, right: 45 },
        duration: 0,
        animate: false
      },
      pitch: 0,
      bearing: 0,
      minZoom: 4.5,
      maxZoom: 18.5,
      maxPitch: 80,
      attributionControl: false
    });
    window.map = map;
  } catch (mapErr) {
    console.warn("MapLibre WebGL canvas initialization warning:", mapErr);
    map = null;
    window.map = null;
  }

  // Pitch & orientation navigation controls
  if (map) {
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');

    // Shared hover tooltip popup (Non-blocking transparent to pointer events, offset clear of river lines)
    tooltipPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'map-hover-tooltip',
      offset: {
        top: [0, 28],
        bottom: [0, -28],
        left: [28, 0],
        right: [-28, 0],
        'top-left': [24, 24],
        'top-right': [-24, 24],
        'bottom-left': [24, -24],
        'bottom-right': [-24, -24]
      }
    });

    const canvas = map.getCanvas ? map.getCanvas() : null;
    if (canvas) {
      canvas.setAttribute('tabindex', '0');
      canvas.style.outline = 'none';
    }

    if (map.getContainer()) {
      map.getContainer().setAttribute('tabindex', '0');
      map.getContainer().addEventListener('mouseleave', () => {
        hideHoverTooltip();
      });
      map.getContainer().addEventListener('mouseenter', () => {
        window.focus();
        if (map && map.getCanvas) {
          const c = map.getCanvas();
          if (c && typeof c.focus === 'function') c.focus();
        }
      });
    }

    // 60 FPS 3D Game-Engine Keyboard Flight Controller - activated immediately on map creation
    if (typeof initKeyboardFlight === 'function') {
      window.keyboardFlightCleanup = initKeyboardFlight(map, {
        onPitchChange: (p) => {
          if (p > 5 && !map.getTerrain()) {
            map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
          } else if (p === 0 && map.getTerrain()) {
            map.setTerrain(null);
          }
          if (typeof window.updateTrackball === 'function') window.updateTrackball();
        },
        onBearingChange: () => {
          if (typeof window.updateTrackball === 'function') window.updateTrackball();
        }
      });
    }

    // Google Earth Style Trackball Navigation - initialized immediately
    if (typeof initTrackballNavigation === 'function') {
      initTrackballNavigation();
    }

    window.addEventListener('load', () => {
      window.focus();
      if (map && map.getCanvas) {
        const c = map.getCanvas();
        if (c && typeof c.focus === 'function') c.focus();
      }
    });

    map.on('click', (e) => {
      if (e.originalEvent && e.originalEvent._handled) return;
      clearReachHighlight();
      if (activeFeaturePopup && activeFeaturePopup.isOpen()) {
        activeFeaturePopup.remove();
        activeFeaturePopup = null;
      }
    });

    map.on('load', () => {
      if (isTilted) {
        map.setTerrain({
          source: 'terrain-dem',
          exaggeration: 1.5
        });
      }

      loadData();
      initTableResizer();
      initLayersHoverBehavior();
      if (window.location.search.includes('expand_table=1')) {
        toggleTableCollapse();
      }
      if (window.location.search.includes('expand_sidebar=1')) {
        ['outflows', 'reservoirs', 'front-range'].forEach(prefix => {
          const body = document.getElementById(`${prefix}-body`);
          if (body && window.getComputedStyle(body).display === 'none') {
            toggleCardCollapse(`${prefix}-card`, `${prefix}-body`, `${prefix}-collapse-icon`);
          }
        });
      }
    if (window.location.search.includes('show_tunnels=1')) {
      const toggle = document.getElementById("toggle-tunnels");
      if (toggle) {
        toggle.checked = true;
        toggleLayer("tunnels");
      }
      map.jumpTo({ center: [-105.9, 39.9], zoom: 9.6 });
    }
    if (window.location.search.includes('3d=1')) {
      isTilted = true;
      if (!map.getTerrain()) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
      }
      map.jumpTo({ pitch: 42, bearing: -8 });
      updatePerspectiveUI();
      zoomToPreset('basin', true);
    }
    if (window.location.search.includes('open_menu=1')) {
      toggleMapMenu();
    }
    if (window.location.search.includes('zoom_to=socal')) {
      map.jumpTo({ center: [-115.0, 33.1], zoom: 7.2 });
    }
    if (window.location.search.includes('show_canals=1')) {
      const toggle = document.getElementById("toggle-canals");
      if (toggle) {
        toggle.checked = true;
        toggleLayer("canals");
      }
      map.jumpTo({ center: [-115.0, 32.78], zoom: 10 });
    }
    if (window.location.search.includes('zoom_to=lees_ferry')) {
      map.jumpTo({ center: [-111.588, 36.864], zoom: 7.8 });
    }
    if (window.location.search.includes('zoom_to=confluence')) {
      map.jumpTo({ center: [-109.878, 38.19], zoom: 10.5 });
    }
    if (window.location.search.includes('zoom_to=lake_powell')) {
      map.jumpTo({ center: [-111.48, 36.94], zoom: 10 });
    }
    if (window.location.search.includes('flow_direction=1') || window.location.search.includes('flow_arrows=1')) {
      const toggle = document.getElementById("toggle-flow-arrows") || document.getElementById("toggle-gis-flow-arrows");
      if (toggle) {
        toggle.checked = true;
        toggleLayer("flowArrows");
      }
    }
    if (window.location.search.includes('topology_junctions=1') || window.location.search.includes('confluences=1')) {
      const toggle = document.getElementById("toggle-topology-junctions");
      if (toggle) {
        toggle.checked = true;
        toggleLayer("topologyJunctions");
      }
    }
    if (window.location.search.includes('topology_sections=1') || window.location.search.includes('gis_nodes=1')) {
      const toggle = document.getElementById("toggle-topology-sections");
      if (toggle) {
        toggle.checked = true;
        toggleLayer("topologySections");
      }
    }
    syncLegendToLayerToggles();
  });

  map.on('move', queueBadgePlacements);
  map.on('zoom', queueBadgePlacements);
  map.on('resize', queueBadgePlacements);
  map.on('pitch', syncPerspectiveState);
  map.on('movestart', () => hideHoverTooltip());
  map.on('zoomstart', () => hideHoverTooltip());
  }

  // Always kick off hydrology and geography ingestion immediately
  loadData();
  initLayersHoverBehavior();
}

// Initialize legend collapsed/expanded state
function initLegendState() {
  const legend = document.getElementById('map-legend');
  if (!legend) return;
  let shouldCollapse = false;
  if (window.innerWidth <= 900 || window.innerHeight <= 700) {
    shouldCollapse = true;
  } else {
    try {
      shouldCollapse = localStorage.getItem('co_river_legend_collapsed') === '1';
    } catch (e) {}
  }
  if (shouldCollapse) {
    legend.classList.add('collapsed');
    legend.classList.remove('mobile-expanded');
  } else {
    legend.classList.remove('collapsed');
    legend.classList.add('mobile-expanded');
  }
  const toggleBtn = legend.querySelector('.legend-header-toggle');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', String(!shouldCollapse));
  }
  syncLegendToLayerToggles();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLegendState);
} else {
  initLegendState();
}

// Window resize listener to keep MapLibre updated & handle transitions
window.addEventListener('resize', () => {
  if (map) {
    map.resize();
  }
  if (window.innerWidth > 900) {
    const backdrop = document.getElementById('sidebar-backdrop');
    const panel = document.getElementById('sidebar-panel');
    if (panel) panel.classList.remove('mobile-open');
    if (backdrop) backdrop.classList.remove('show');
    document.body.classList.remove('sidebar-drawer-active');
  }
});


if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    initMap();
  });
} else {
  initMap();
}

