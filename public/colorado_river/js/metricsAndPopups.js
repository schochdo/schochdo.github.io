// Flow Health Overlay, Station Popups & Reservoir/Streamflow Metric Rendering
// ─── Flow Health Overlay ──────────────────────────────────────────────────────
// Returns today's "MM-DD" key for looking up historical normals
function todayKey() {
  const now = new Date();
  return `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// Returns the historical daily-mean for a USGS site ID on today's date
function getHistoricalNormal(siteId) {
  if (!cachedNormals?.sites) return null;
  const site = cachedNormals.sites[siteId];
  if (!site) return null;
  return site[todayKey()] ?? null;
}

// Color scale: critically low → low → below-normal → normal → abundant (ColorBrewer RdYlBu standard)
function flowHealthColor(pctOfNormal) {
  if (pctOfNormal === null || pctOfNormal === undefined) return '#0284c7';  // fallback / unmonitored baseline
  if (pctOfNormal >= 150) return '#1d4ed8';  // abundant — deep water blue
  if (pctOfNormal >= 90)  return '#0284c7';  // normal — water blue
  if (pctOfNormal >= 50)  return '#d97706';  // below normal — warm ochre
  if (pctOfNormal >= 25)  return '#ea580c';  // low — terracotta
  return '#b2182b';                           // critically low — deep oxblood
}

// Label for the health status
function flowHealthLabel(pct) {
  if (pct === null || pct === undefined) return 'Baseline';
  if (pct >= 150) return 'Abundant';
  if (pct >= 90)  return 'Normal';
  if (pct >= 50)  return 'Below Normal';
  if (pct >= 25)  return 'Low Flow';
  return 'Critically Low';
}

// Build / update the flow-health layer colors directly on continuous river network
function renderFlowHealthLayer(riverNetwork, metrics) {
  const isChecked = document.getElementById('toggle-flow-health')?.checked ?? false;
  toggleFlowHealthLayer(isChecked);
}

function toggleFlowHealthLayer(show) {
  if (!map) return;

  const coreColor = show ? [
    'case',
    ['==', ['get', 'reach_type'], 'submerged_path'], '#0369a1',
    ['==', ['get', 'reach_type'], 'ungaged'], '#648299',
    ['coalesce', ['get', 'health_color'], '#0284c7']
  ] : [
    'case',
    ['==', ['get', 'reach_type'], 'ungaged'], '#648299',
    '#0284c7'
  ];

  const glowColor = show ? [
    'case',
    ['==', ['get', 'reach_type'], 'submerged_path'], 'rgba(0,0,0,0)',
    ['==', ['get', 'reach_type'], 'ungaged'], 'rgba(100,130,153,0.22)',
    ['coalesce', ['get', 'health_color'], '#38bdf8']
  ] : [
    'case',
    ['==', ['get', 'reach_type'], 'ungaged'], 'rgba(100,130,153,0.22)',
    '#38bdf8'
  ];

  // Apply colors directly to the existing river layers without dimming anything
  ['rivers-mainstem-core', 'rivers-major-core', 'rivers-minor-core'].forEach(id => {
    if (map.getLayer(id)) {
      map.setPaintProperty(id, 'line-color', coreColor);
      map.setPaintProperty(id, 'line-opacity', 0.95);
    }
  });

  ['rivers-mainstem-glow', 'rivers-major-glow'].forEach(id => {
    if (map.getLayer(id)) {
      map.setPaintProperty(id, 'line-color', glowColor);
      map.setPaintProperty(id, 'line-opacity', 0.65);
      map.setPaintProperty(id, 'line-blur', 1.5);
    }
  });

  if (map.getLayer('rivers-minor-glow')) {
    map.setPaintProperty('rivers-minor-glow', 'line-color', glowColor);
    map.setPaintProperty('rivers-minor-glow', 'line-opacity', 0.55);
    map.setPaintProperty('rivers-minor-glow', 'line-blur', 1.2);
  }

  // Remove or hide legacy separate rivers-health layers if present
  if (map.getLayer('rivers-health-glow')) {
    map.setLayoutProperty('rivers-health-glow', 'visibility', 'none');
  }
  if (map.getLayer('rivers-health-core')) {
    map.setLayoutProperty('rivers-health-core', 'visibility', 'none');
  }

  // Show/hide health legend in map
  const leg = document.getElementById('flow-health-legend');
  if (leg) leg.style.display = show ? 'block' : 'none';

  syncLegendToLayerToggles();
  ensurePointLayersOnTop();
}

// ─── End Flow Health Overlay ─────────────────────────────────────────────────

function formatGaugePopup(s) {
  const isLeesFerry = s.id === "09380000";
  const isShoshone = s.id === "09070500";
  const hasFlow = s.flow_cfs != null && Number.isFinite(Number(s.flow_cfs));
  const condLabel = window.USGSClient?.formatConditionLabel ? window.USGSClient.formatConditionLabel(s.data_status) : 'Offline';
  const norm = getHistoricalNormal(s.id);
  let healthBadgeHtml = '';
  if (hasFlow && norm && norm > 0) {
    const pct = Math.round((s.flow_cfs / norm) * 100);
    const color = flowHealthColor(pct);
    const label = flowHealthLabel(pct);
    healthBadgeHtml = `
      <div style="margin: 5px 0; padding: 4px 8px; background:#f2ede2; border:1px solid #cfc8ba; border-radius:3px; display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:10px; color:#5c5346; font-weight:600;">vs. Hist. Daily Avg:</span>
        <span style="font-size:12px; font-weight:800; color:${color}; font-variant-numeric:tabular-nums;">${pct}% <span style="font-size:10px; font-weight:600;">(${label})</span></span>
      </div>
      <div style="font-size:9.5px; color:#786e60; margin-bottom:5px;">Avg today: ${Math.round(norm).toLocaleString()} cfs</div>
    `;
  }

  const portal = getPortalInfo(s);
  const isUsbr = s.id.startsWith('USBR') || s.provider === 'USBR' || (s.name && s.name.includes('USBR'));
  const isCdss = s.id.endsWith('CO') || s.id.endsWith('TUNCO') || s.id.endsWith('DIVCO') || s.provider === 'CDWR';
  
  let portalUrl = portal ? portal.url : null;
  if (!portalUrl) {
    if (/^\d{8}$/.test(s.id)) {
      portalUrl = `https://waterdata.usgs.gov/monitoring-location/${s.id}/#parameterCode=00060`;
    } else if (isUsbr) {
      portalUrl = 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html';
    } else if (isCdss) {
      portalUrl = `https://dwr.state.co.us/Tools/Stations/${encodeURIComponent(s.id)}?params=DISCHRG`;
    } else {
      portalUrl = 'https://waterdata.usgs.gov/nwis';
    }
  }

  const typeBadge = isUsbr
    ? '<span style="font-size:9.5px; font-weight:700; color:#2f5744; background:#eaece6; border:1px solid #9cb0a4; padding:1px 5px; border-radius:2px;">USBR Dam Release</span>'
    : (isCdss
        ? '<span style="font-size:9.5px; font-weight:700; color:#8a4b1f; background:#f2ede2; border:1px solid #cfc8ba; padding:1px 5px; border-radius:2px;">CDSS Diversion Tunnel</span>'
        : '<span style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; padding:1px 5px; border-radius:2px;">USGS Gage</span>');

  const dataHtml = `
    <div style="padding: 2px;">
      <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
        ${typeBadge}
        ${isLeesFerry ? '<span style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border: 1px solid #cfc8ba; padding:1px 5px; border-radius:2px;">1922 Compact Divide</span>' : ''}
        ${isShoshone ? '<span style="font-size:9.5px; font-weight:700; color:#9a3412; background:#f2ede2; border: 1px solid #cfc8ba; padding:1px 5px; border-radius:2px;">1902 Shoshone Call (1,250 cfs)</span>' : ''}
      </div>
      <strong style="font-size:13px; color:#0f172a; line-height:1.3; display:block;">${s.name}</strong>
      <div style="margin: 5px 0; padding: 5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
        <span style="font-size:11px; color:#5c5346; font-weight:600;">Discharge:</span>
        ${hasFlow
          ? `<span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${Number(s.flow_cfs).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#5c5346;">cfs</span></span>`
          : `<span style="font-size:13px; font-weight:700; color:#64748b;">${condLabel} (USGS)</span>`}
      </div>
      ${healthBadgeHtml}
      ${isShoshone ? `
      <div style="margin: 5px 0; padding: 5px 8px; background:#f5f2eb; border-left:2.5px solid #c26d2d; border-radius:2px; font-size:10.5px; color:#334155; line-height:1.4;">
        <strong style="color:#0f172a;">Shoshone Power Plant Water Right:</strong> Benchmarks the non-consumptive <strong>1902 call (1,250 cfs senior / 1,408 cfs total)</strong> in Glenwood Canyon, regulating upstream Front Range trans-mountain tunnel diversions.
      </div>` : ''}
      <div style="font-size:11px; color:#4f463a; line-height:1.45;">
        <strong>Station ID:</strong> <a href="${portalUrl}" target="_blank" rel="noopener"${portal?.name ? ` title="${portal.name.replace(/"/g, '&quot;')}"` : ''} style="color:#2b5c8f; text-decoration:none; font-weight:600;">#${s.id} ↗</a><br>
        <strong>Measured:</strong> ${formatTimestamp(s.timestamp)}
      </div>
    </div>
  `;

  const cleanName = (s.name || '').replace(/["\\]/g, '');
  let apiSpec = null;

  if (isUsbr) {
    apiSpec = buildUsbrHourlyApiSpec(s.id || s.name, cleanName);
  } else if (isCdss) {
    apiSpec = buildCdwrTunnelApiSpec(s.id, cleanName);
  } else {
    apiSpec = buildUsgsFlowApiSpec(s.id, cleanName);
  }

  return formatTabbedPopup({
    dataHtml,
    ...(apiSpec || {})
  });
}

function formatReservoirStationPopup(r) {
  const cleanResName = (r.name || 'Reservoir').replace(/["\\]/g, '');
  const portal = getPortalInfo(r);
  const isFrontRange = r.category === 'front_range' || (r.id && ['lake_granby', 'dillon_reservoir', 'green_mountain', 'homestake_reservoir'].includes(r.id));
  const capacityPct = (r.capacity_pct !== undefined && r.capacity_pct !== null) ? r.capacity_pct : Math.round(((r.storage_af || 0) / (r.capacity_af || 1)) * 100);
  const elevText = r.elevation_ft ? `${Number(r.elevation_ft).toLocaleString()} ft` : 'USBR Records';
  const storageAfText = r.storage_af ? `${Math.round(r.storage_af).toLocaleString()} AF` : (r.storage_maf ? `${r.storage_maf.toFixed(2)}M AF` : 'Teletype Reported');
  const capAfText = r.capacity_af ? `${Math.round(r.capacity_af).toLocaleString()} AF` : 'Authoritative Capacity';

  const dataHtml = `
    <div style="padding: 2px;">
      <span style="font-size:10px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border:1px solid #cfc8ba; padding:2px 6px; border-radius:2px; display:inline-block; margin-bottom:4px;">
        Major Storage Reservoir
      </span>
      <strong style="font-size:13.5px; color:#0f172a; display:block;">${cleanResName}</strong>
      <div style="font-size:11px; color:#5c5346; font-weight:600; margin-bottom:6px;">${r.river || 'Colorado River Basin'} &bull; ${r.operator || (isFrontRange ? 'Denver Water / Northern' : 'USBR')}</div>
      <div style="margin: 6px 0; padding: 6px 8px; background:#f2ede2; border-radius:6px; border:1px solid #cfc8ba;">
        <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:4px;">
          <span style="font-size:11px; color:#4f463a; font-weight:600;">Current Storage:</span>
          <span style="font-size:15px; font-weight:800; color:#2b5c8f;">${capacityPct}% <span style="font-size:11px; font-weight:600; color:#5c5346;">Full</span></span>
        </div>
        <div style="height:6px; background:#cfc8ba; border-radius:3px; overflow:hidden;">
          <div style="width:${Math.min(100, capacityPct)}%; height:100%; background:${capacityPct < 25 ? '#ef4444' : (capacityPct < 50 ? '#f59e0b' : '#0891b2')};"></div>
        </div>
      </div>
      <div style="font-size:11px; color:#4f463a; line-height:1.5;">
        <strong>Surface Elevation:</strong> ${elevText}<br>
        <strong>Volume Stored:</strong> ${storageAfText}<br>
        <strong>Active Capacity:</strong> ${capAfText}<br>
        <strong>Operational Role:</strong> ${r.role || 'System Storage &amp; Regulation'}<br>
        <strong>Last Synced:</strong> ${formatTimestamp(r.timestamp)}
      </div>
      ${formatPortalHtml(portal, '#2b5c8f')}
    </div>
  `;

  const apiSpec = buildReservoirApiSpec(r);
  return formatTabbedPopup({
    dataHtml,
    ...(apiSpec || {})
  });
}

function renderMetrics(metrics) {
  // Clear previous CFS markers
  Object.values(markers).forEach(arr => {
    arr.forEach(m => m.remove());
    arr.length = 0;
  });
  stationMarkers = {};

  const showBadges = document.getElementById('toggle-all-badges')?.checked ?? false;
  const showTunnels = document.getElementById('toggle-tunnels')?.checked ?? false;
  const showCanals = document.getElementById('toggle-canals')?.checked ?? false;
  const showReservoirs = document.getElementById('toggle-reservoirs')?.checked ?? true;

  // 1. Streamflow Gauges (Compact CFS Badges) - Hidden by default for minimal clarity
  metrics.streamflows.forEach(s => {
    const isLeesFerry = s.id === "09380000";
    const highlightClass = isLeesFerry ? "lees-badge" : "";

    const hasFlow = s.flow_cfs != null && Number.isFinite(Number(s.flow_cfs));
    const condLabel = window.USGSClient?.formatConditionLabel ? window.USGSClient.formatConditionLabel(s.data_status) : 'Offline';
    const el = document.createElement('div');
    el.className = 'cfs-marker-wrap';
    el.innerHTML = hasFlow
      ? `<div class="cfs-badge gauge ${highlightClass}"><span class="cfs-val">${Number(s.flow_cfs).toLocaleString()}</span> <span class="cfs-unit">cfs</span></div>`
      : `<div class="cfs-badge gauge ${highlightClass}" style="opacity:0.85;"><span class="cfs-val" style="color:#64748b;">${condLabel}</span></div>`;

    const popupHtml = formatGaugePopup(s);
    const popup = new maplibregl.Popup({ offset: 12 }).setHTML(popupHtml);

    popup.on('open', () => {
      if (tooltipPopup && tooltipPopup.isOpen()) tooltipPopup.remove();
      if (activeFeaturePopup && activeFeaturePopup !== popup && activeFeaturePopup.isOpen()) {
        activeFeaturePopup.remove();
      }
      activeFeaturePopup = popup;
    });
    popup.on('close', () => {
      if (activeFeaturePopup === popup) activeFeaturePopup = null;
    });

    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
    });

    el.addEventListener('mouseenter', () => {
      const norm = getHistoricalNormal(s.id);
      let healthText = '';
      if (norm && norm > 0 && s.flow_cfs != null) {
        const pct = Math.round((Number(s.flow_cfs) / norm) * 100);
        const color = flowHealthColor(pct);
        healthText = `<span style="font-size:11px; font-weight:700; color:${color}; margin-left:6px;">(${pct}% of Normal)</span>`;
      }
      showHoverTooltip(`
        <div style="font-family:'Inter',sans-serif; min-width: 190px; line-height:1.4;">
          <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; text-transform:uppercase; letter-spacing:0.04em;">USGS GAGE</div>
          <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${s.name}</strong>
          <div style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums; margin:3px 0;">
            ${hasFlow
              ? `${Number(s.flow_cfs).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#5c5346;">cfs</span> ${healthText}`
              : `<span style="font-size:13px; font-weight:700; color:#64748b;">${condLabel} (USGS)</span>`}
          </div>
          <div style="font-size:10.5px; color:#5c5346;">Station ID: #${s.id}</div>
        </div>
      `, [s.lon, s.lat], 'gauge-badge');
    });

    el.addEventListener('mouseleave', () => {
      hideHoverTooltip('gauge-badge');
    });

    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([s.lon, s.lat])
      .setPopup(popup)
      .addTo(map);

    marker._meta = {
      id: s.id,
      name: s.name,
      flow_cfs: s.flow_cfs,
      priority: isLeesFerry ? 1000 : (
        s.id === "09421500" ? 850 : // Colorado R below Hoover Dam
        s.id === "09315000" ? 800 : // Green River at Green River UT
        s.id === "09379500" ? 750 : // San Juan River at Bluff UT
        s.id === "09095500" ? 720 : // Colorado R near Cameo CO
        s.id === "09522000" ? 700 : // Colorado R at Imperial Dam
        s.id === "09180500" ? 680 : // Colorado R near Cisco UT
        s.id === "09402500" ? 650 : // Colorado R above Diamond Creek / Grand Canyon
        s.id === "09070500" ? 600 : // Colorado R near Dotsero CO
        s.id === "09163500" ? 590 : // Colorado R near State Line
        s.id === "09261000" ? 580 : // Green River near Jensen UT
        s.id === "09234500" ? 570 : // Green River near Greendale UT
        s.id === "09521100" ? 550 : // Colorado R at Yuma
        s.id === "09128000" ? 540 : // Gunnison River below Gunnison Tunnel
        s.id === "09355500" ? 530 : // San Juan River near Archuleta NM
        s.id === "09427520" ? 520 : // Colorado R below Parker Dam
        s.id === "09058000" ? 510 : // Colorado River near Kremmling CO
        s.id === "09423000" ? 500 : // Colorado R below Davis Dam
        (s.flow_cfs >= 1000 ? 400 : 200)
      )
    };

    if (!showBadges) {
      marker.getElement().style.display = 'none';
    }

    markers.gauges.push(marker);
    stationMarkers[s.id] = { marker, popup, lat: s.lat, lon: s.lon, type: 'streamflow' };
  });

  // 2. Trans-Mountain Tunnels & Conveyance Canals Badges
  const allDiversions = [...(metrics.tunnels || []), ...(metrics.canals || [])];
  allDiversions.forEach(t => {
    const isFrontRange = t.id && t.id.endsWith("TUNCO");
    const diversionBadge = isFrontRange ? "Trans-Mountain Diversion Tunnel" : "Major Conveyance Canal";
    const geoMatch = (cachedGeography?.tunnels || []).find(gt => gt.id === t.id);
    const lengthVal = t.length_miles || geoMatch?.length_miles || (t.id === "09426650" ? 336.0 : (t.id === "09424150" ? 242.0 : 82.0));
    const lengthText = isFrontRange ? `${lengthVal} miles under Divide` : `${lengthVal} miles`;
    const fromVal = t.from || geoMatch?.from || "Lake Havasu / Parker Dam";
    const toVal = t.to || geoMatch?.to || t.destination;
    const fromText = isFrontRange ? `<strong>West Portal:</strong> ${fromVal}` : `<strong>Intake:</strong> ${fromVal}`;
    const toText = isFrontRange ? `<strong>East Portal:</strong> ${toVal}` : `<strong>Terminus:</strong> ${toVal}`;
    const badgeClass = isFrontRange ? "tunnel-badge" : "canal-badge";

    const flowVal = Number(t.flow_cfs || 0);
    const flowText = (t.flow_cfs != null && !isNaN(t.flow_cfs)) ? Number(t.flow_cfs).toLocaleString() : 'Offline';
    const isDelayedCanal = t.data_status === 'delayed' || t.status === 'delayed';
    const flowDisplayHtml = (t.flow_cfs != null && !isNaN(t.flow_cfs))
      ? `${Number(t.flow_cfs).toLocaleString()} <span style="font-size:11px; font-weight:600; color:#5c5346;">cfs</span>${isDelayedCanal ? ' <span style="font-size:9.5px; font-weight:700; color:#b45309;">(Monthly USGS — Delayed)</span>' : ''}`
      : `<span style="font-size:13px; font-weight:700; color:#5c5346;">Offline (Discontinued)</span>`;

    const el = document.createElement('div');
    el.className = 'cfs-marker-wrap';
    el.innerHTML = `<div class="cfs-badge ${badgeClass}"><span class="cfs-val">${flowText}</span> <span class="cfs-unit">${t.flow_cfs != null ? 'cfs' : ''}</span></div>`;

    const portal = getPortalInfo(t);
    const dataHtml = `
      <div style="padding: 2px;">
        <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px;">
          <span style="font-size:10px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border:1px solid #cfc8ba; padding:2px 6px; border-radius:4px;">${diversionBadge}</span>
        </div>
        <strong style="font-size:13px; color:#0f172a; line-height:1.35; display:block;">${t.name}</strong>
        <div style="font-size:11px; color:#5c5346; font-weight:600; margin-bottom:6px;">${t.operator || ''}</div>
        <div style="margin: 6px 0; padding: 8px 10px; background:#f2ede2; border-radius:6px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
          <span style="font-size:11px; color:#4f463a; font-weight:600;">Diverted Flow:</span>
          <span style="font-size:16px; font-weight:800; color:#2b5c8f;">${flowDisplayHtml}</span>
        </div>
        <div style="font-size:11px; color:#4f463a; line-height:1.5;">
          <strong>Destination:</strong> ${t.destination}<br>
          <strong>Length:</strong> ${lengthText}<br>
          ${fromText}<br>
          ${toText}<br>
          <strong>Last Measured:</strong> ${formatTimestamp(t.timestamp, { isMonthly: t.id === '09426650' || t.id === '09522000' })}
        </div>
        ${formatPortalHtml(portal, '#2b5c8f')}
      </div>
    `;

    const cleanTName = t.name.replace(/["\\]/g, '');
    const isDvCanal = t.id === "09522000" || t.id === "09426650" || t.id === "09424150";
    const isCanalOffline = t.data_status === 'offline' || t.status === 'offline' || t.flow_cfs == null;
    const apiSpec = isFrontRange
      ? buildCdwrTunnelApiSpec(t.id, cleanTName, 'Trans-mountain diversion monitoring under Continental Divide.')
      : (isCanalOffline
          ? null
          : buildUsgsFlowApiSpec(t.id, cleanTName, {
              isDaily: isDvCanal,
              codeTitle: t.id === "09522000" ? `USGS / CILA Border Station #${t.id}` : `USGS Canal #${t.id}`,
              notes: 'Major conveyance canal monitoring.'
            }));

    const popupHtml = formatTabbedPopup({
      dataHtml,
      ...(apiSpec || {})
    });

    const popup = new maplibregl.Popup({ offset: 12 }).setHTML(popupHtml);

    popup.on('open', () => {
      if (tooltipPopup && tooltipPopup.isOpen()) tooltipPopup.remove();
      if (activeFeaturePopup && activeFeaturePopup !== popup && activeFeaturePopup.isOpen()) {
        activeFeaturePopup.remove();
      }
      activeFeaturePopup = popup;
    });
    popup.on('close', () => {
      if (activeFeaturePopup === popup) activeFeaturePopup = null;
    });

    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
    });

    el.addEventListener('mouseenter', () => {
      const flowVal = Number(t.flow_cfs || 0);
      showHoverTooltip(`
        <div style="font-family:'Inter',sans-serif; min-width: 220px; max-width: 290px;">
          <span style="font-size:10px;font-weight:700;color:#2b5c8f;background:#ebe4d6;padding:2px 6px;border-radius:4px;display:inline-block;margin-bottom:4px;">${diversionBadge}</span>
          <strong style="font-size:13.5px;color:#0f172a;display:block;">${t.name}</strong>
          <div style="margin: 6px 0; padding: 6px 10px; background:#f2ede2; border-radius:6px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
            <span style="font-size:11px; color:#5c5346; font-weight:600;">Discharge:</span>
            <span style="font-size:16px; font-weight:800; color:#2b5c8f;">${flowVal.toLocaleString()} cfs</span>
          </div>
          <div style="font-size:11px;color:#4f463a;">${isFrontRange ? 'Front Range Trans-Divide' : (t.operator || '')}</div>
        </div>
      `, [t.lon, t.lat], badgeClass);
    });

    el.addEventListener('mouseleave', () => {
      hideHoverTooltip(badgeClass);
    });

    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([t.lon, t.lat])
      .setPopup(popup)
      .addTo(map);

    marker._meta = {
      id: t.id,
      name: t.name,
      flow_cfs: t.flow_cfs,
      priority: isFrontRange ? 600 : 620
    };

    if (isFrontRange) {
      const showTunnels = document.getElementById('toggle-tunnels')?.checked ?? true;
      const showTunnelBadges = (document.getElementById('toggle-tunnel-badges') || document.getElementById('toggle-tunnelBadges'))?.checked ?? false;
      if (!showTunnels || !showTunnelBadges) marker.getElement().style.display = 'none';
      markers.tunnels.push(marker);
    } else {
      const showCanals = document.getElementById('toggle-canals')?.checked ?? true;
      const showCanalBadges = (document.getElementById('toggle-canal-badges') || document.getElementById('toggle-canalBadges'))?.checked ?? false;
      if (!showCanals || !showCanalBadges) marker.getElement().style.display = 'none';
      markers.canals.push(marker);
    }

    stationMarkers[t.id] = { marker, popup, lat: t.lat, lon: t.lon, type: isFrontRange ? 'diversion_tunnel' : 'diversion_canal' };
  });

  // 3. Storage Reservoirs: Register station markers and popups for 1:1 map & station registry parity
  (metrics.reservoirs || []).forEach(r => {
    const popupHtml = formatReservoirStationPopup(r);
    const popup = new maplibregl.Popup({ offset: 12 }).setHTML(popupHtml);
    popup.on('open', () => {
      if (tooltipPopup && tooltipPopup.isOpen()) tooltipPopup.remove();
      if (activeFeaturePopup && activeFeaturePopup !== popup && activeFeaturePopup.isOpen()) {
        activeFeaturePopup.remove();
      }
      activeFeaturePopup = popup;
    });
    popup.on('close', () => {
      if (activeFeaturePopup === popup) activeFeaturePopup = null;
    });
    stationMarkers[r.id] = { popup, lat: r.lat, lon: r.lon, type: 'reservoir', data: r };
  });

  // 4. Native WebGL Point Layer for All Monitoring Stations (98 Stations: 79 Streamflows, 4 Tunnels, 4 Canals, 11 Reservoirs)
  const allStationFeatures = [];

  (metrics.streamflows || []).forEach(s => {
    allStationFeatures.push({
      type: 'Feature',
      properties: {
        id: s.id,
        name: s.name,
        station_type: 'streamflow',
        type_label: 'USGS Streamflow Gage',
        flow_cfs: s.flow_cfs,
        timestamp: s.timestamp
      },
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] }
    });
  });

  (metrics.tunnels || []).forEach(t => {
    allStationFeatures.push({
      type: 'Feature',
      properties: {
        id: t.id,
        name: t.name,
        station_type: 'diversion_tunnel',
        type_label: 'Trans-Mountain Diversion Tunnel',
        flow_cfs: t.flow_cfs,
        timestamp: t.timestamp
      },
      geometry: { type: 'Point', coordinates: [t.lon, t.lat] }
    });
  });

  (metrics.canals || []).forEach(c => {
    allStationFeatures.push({
      type: 'Feature',
      properties: {
        id: c.id,
        name: c.name,
        station_type: 'diversion_canal',
        type_label: 'Major Conveyance Canal',
        flow_cfs: c.flow_cfs,
        timestamp: c.timestamp
      },
      geometry: { type: 'Point', coordinates: [c.lon, c.lat] }
    });
  });

  // Reservoir polygons (lakes-fill) natively handle hover & click popups with full storage,
  // elevation, capacity, and portal links — no redundant red station dots on open water.

  // Verified open-water coordinates inside each reservoir polygon (well clear of concrete dam walls)
  const RESERVOIR_POOL_COORDS = {
    lake_mead: [-114.39229, 36.2809],
    lake_powell: [-110.70466, 37.4225],
    flaming_gorge: [-109.54026, 41.18343],
    lake_mohave: [-114.66197, 35.54308],
    navajo_reservoir: [-107.45626, 36.92654],
    blue_mesa: [-107.31661, 38.45873],
    lake_havasu: [-114.37924, 34.50664],
    lake_granby: [-105.85482, 40.1544],
    dillon_reservoir: [-106.05599, 39.6],
    green_mountain: [-106.26386, 39.86254],
    homestake_reservoir: [-106.46748, 39.35742]
  };

  // Snap streamflow gages onto their actual river LineString (and walk downstream along the
  // river channel if within ~0.9 km of a dam face) so dots never sit on a hillside or dam wall.
  const damList = (typeof cachedGeography !== 'undefined' && cachedGeography?.dams) ? cachedGeography.dams : [];
  const riverFeats = (typeof cachedRiverNetwork !== 'undefined' && cachedRiverNetwork?.features)
    ? cachedRiverNetwork.features.filter(rf => rf.properties?.reach_type !== 'submerged_path' && rf.geometry?.type === 'LineString' && rf.geometry.coordinates.length >= 2)
    : [];

  const MIN_DAM_CLEARANCE_DEG = 0.0085; // ~0.95 km along-river clearance off dam face

  allStationFeatures.forEach(feat => {
    const stType = feat.properties?.station_type;
    const stId = feat.properties?.id;

    // 1. Place reservoir station dots cleanly inside open reservoir water
    if (stType === 'reservoir' && stId && RESERVOIR_POOL_COORDS[stId]) {
      const [rlon, rlat] = RESERVOIR_POOL_COORDS[stId];
      feat.geometry.coordinates = [rlon, rlat];
      if (stationMarkers[stId]) {
        stationMarkers[stId].lon = rlon;
        stationMarkers[stId].lat = rlat;
        if (stationMarkers[stId].marker) stationMarkers[stId].marker.setLngLat([rlon, rlat]);
      }
      return;
    }

    // 2. Snap streamflow gages onto the nearest river polyline and keep clear of dam faces along-channel
    if (stType !== 'streamflow' || riverFeats.length === 0) return;
    const coords = feat.geometry?.coordinates;
    if (!coords || coords.length < 2) return;
    const [origLon, origLat] = coords;

    // Prefer a reach explicitly tagged with this gage; otherwise nearest reach
    const candidateReaches = riverFeats.filter(rf => String(rf.properties?.gauge_id) === String(stId));
    const searchSet = candidateReaches.length > 0 ? candidateReaches : riverFeats;

    let bestDist = Infinity;
    let bestLine = null;
    let bestSegIdx = 0;
    let bestPt = [origLon, origLat];
    const cosLat = Math.cos(origLat * Math.PI / 180);

    for (const rf of searchSet) {
      const line = rf.geometry.coordinates;
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, ay] = line[i];
        const [bx, by] = line[i + 1];
        const dx = (bx - ax) * cosLat;
        const dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((origLon - ax) * cosLat * dx + (origLat - ay) * dy) / l2));
        const px = ax + t * (bx - ax);
        const py = ay + t * (by - ay);
        const d = Math.hypot((px - origLon) * cosLat, py - origLat);
        if (d < bestDist) {
          bestDist = d;
          bestLine = line;
          bestSegIdx = i;
          bestPt = [px, py];
        }
      }
    }

    if (bestLine && bestDist < 0.05) {
      let [lon, lat] = bestPt;
      // Check if this on-river point is too close to any dam wall; if so, walk downstream along bestLine
      const nearDam = damList.find(d => d.lon != null && d.lat != null && Math.hypot((lon - d.lon) * cosLat, lat - d.lat) < MIN_DAM_CLEARANCE_DEG);
      if (nearDam) {
        let cur = [lon, lat];
        for (let i = bestSegIdx + 1; i < bestLine.length; i++) {
          const nxt = bestLine[i];
          const segDist = Math.hypot((nxt[0] - cur[0]) * cosLat, nxt[1] - cur[1]);
          const nxtDamDist = Math.hypot((nxt[0] - nearDam.lon) * cosLat, nxt[1] - nearDam.lat);
          if (nxtDamDist >= MIN_DAM_CLEARANCE_DEG && segDist > 1e-9) {
            // Binary search exact clearance point along segment cur -> nxt
            let lo = 0, hi = 1;
            for (let k = 0; k < 10; k++) {
              const mid = 0.5 * (lo + hi);
              const mx = cur[0] + mid * (nxt[0] - cur[0]);
              const my = cur[1] + mid * (nxt[1] - cur[1]);
              if (Math.hypot((mx - nearDam.lon) * cosLat, my - nearDam.lat) < MIN_DAM_CLEARANCE_DEG) lo = mid;
              else hi = mid;
            }
            lon = cur[0] + hi * (nxt[0] - cur[0]);
            lat = cur[1] + hi * (nxt[1] - cur[1]);
            break;
          }
          cur = nxt;
          lon = cur[0];
          lat = cur[1];
        }
      }
      feat.geometry.coordinates = [lon, lat];
      if (stationMarkers[stId]) {
        stationMarkers[stId].lon = lon;
        stationMarkers[stId].lat = lat;
        if (stationMarkers[stId].marker) stationMarkers[stId].marker.setLngLat([lon, lat]);
      }
    }
  });

  const gaugesGeoJSON = {
    type: 'FeatureCollection',
    features: allStationFeatures
  };

  if (!map.getSource('streamflow-gauges')) {
    map.addSource('streamflow-gauges', { type: 'geojson', data: gaugesGeoJSON });

    const showGauges = document.getElementById('toggle-streamflow-gauges')?.checked ?? true;

    // 1. Casing / border circle (high-contrast white halo with subtle outline)
    map.addLayer({
      id: 'streamflow-gauges-casing',
      type: 'circle',
      source: 'streamflow-gauges',
      layout: {
        'visibility': showGauges ? 'visible' : 'none'
      },
      paint: {
        'circle-color': '#ffffff',
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          4, ['coalesce', ['get', 'casing_radius'], 5.0],
          7, ['+', ['coalesce', ['get', 'casing_radius'], 5.0], 1.5],
          10, ['+', ['coalesce', ['get', 'casing_radius'], 5.0], 3.5],
          13, ['+', ['coalesce', ['get', 'casing_radius'], 5.0], 6.0]
        ],
        'circle-stroke-color': '#0f172a',
        'circle-stroke-width': 1.0,
        'circle-opacity': 0.95
      }
    });

    // 2. Core colored dot matching the legend (blue streamflows, cyan tunnels, emerald canals, crimson reservoirs)
    map.addLayer({
      id: 'streamflow-gauges-circle',
      type: 'circle',
      source: 'streamflow-gauges',
      layout: {
        'visibility': showGauges ? 'visible' : 'none'
      },
      paint: {
        'circle-color': [
          'coalesce',
          ['get', 'circle_color'],
          [
            'match', ['get', 'station_type'],
            'streamflow', '#0284c7',
            'diversion_tunnel', '#0891b2',
            'diversion_canal', '#059669',
            'reservoir', '#dc2626',
            '#0284c7'
          ]
        ],
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          4, ['coalesce', ['get', 'circle_radius'], 3.5],
          7, ['+', ['coalesce', ['get', 'circle_radius'], 3.5], 1.5],
          10, ['+', ['coalesce', ['get', 'circle_radius'], 3.5], 3.5],
          13, ['+', ['coalesce', ['get', 'circle_radius'], 3.5], 5.5]
        ],
        'circle-opacity': 1.0
      }
    });

    // 3. Generous hit buffer for interactive hover & click
    map.addLayer({
      id: 'streamflow-gauges-hit-buffer',
      type: 'circle',
      source: 'streamflow-gauges',
      layout: {
        'visibility': showGauges ? 'visible' : 'none'
      },
      paint: {
        'circle-radius': 18,
        'circle-opacity': 0.0001
      }
    });

    map.on('mousemove', 'streamflow-gauges-hit-buffer', (e) => {
      if (!e.features.length) return;
      map.getCanvas().style.cursor = 'pointer';
      const g = e.features[0].properties;
      let headerKicker = 'USGS GAGE';
      let kickerBg = '#0369a1';
      let metricRow = '';

      if (g.station_type === 'reservoir') {
        headerKicker = 'STORAGE RESERVOIR STATION';
        kickerBg = '#2b5c8f';
        metricRow = `
          <div style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums; margin:3px 0;">
            ${g.capacity_pct != null ? g.capacity_pct + '% Full' : ''} 
            ${g.storage_af ? `<span style="font-size:10.5px; font-weight:600; color:#5c5346;">(${Math.round(Number(g.storage_af)).toLocaleString()} AF)</span>` : ''}
          </div>
        `;
      } else if (g.station_type === 'diversion_tunnel') {
        headerKicker = 'TRANS-MOUNTAIN DIVERSION TUNNEL';
        kickerBg = '#0891b2';
        metricRow = `
          <div style="font-size:15px; font-weight:800; color:#0891b2; font-variant-numeric:tabular-nums; margin:3px 0;">
            ${Number(g.flow_cfs || 0).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span>
          </div>
        `;
      } else if (g.station_type === 'diversion_canal') {
        headerKicker = 'MAJOR CONVEYANCE CANAL';
        kickerBg = '#059669';
        metricRow = `
          <div style="font-size:15px; font-weight:800; color:#059669; font-variant-numeric:tabular-nums; margin:3px 0;">
            ${Number(g.flow_cfs || 0).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span>
          </div>
        `;
      } else {
        headerKicker = 'USGS STREAMFLOW GAGE';
        kickerBg = '#0369a1';
        const norm = getHistoricalNormal(g.id);
        let healthText = '';
        if (norm && norm > 0 && g.flow_cfs != null) {
          const pct = Math.round((Number(g.flow_cfs) / norm) * 100);
          const color = flowHealthColor(pct);
          healthText = `<span style="font-size:11px; font-weight:700; color:${color}; margin-left:6px;">(${pct}% of Normal)</span>`;
        }
        metricRow = `
          <div style="font-size:15px; font-weight:800; color:#0284c7; font-variant-numeric:tabular-nums; margin:3px 0;">
            ${Number(g.flow_cfs).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span> ${healthText}
          </div>
        `;
      }

      showHoverTooltip(`
        <div style="font-family:'Inter',sans-serif; min-width: 190px; line-height:1.4;">
          <div style="font-size:9.5px; font-weight:700; color:${kickerBg}; text-transform:uppercase; letter-spacing:0.04em;">${headerKicker}</div>
          <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${g.name}</strong>
          ${metricRow}
          <div style="font-size:10.5px; color:#64748b;">Station ID: #${g.id}</div>
        </div>
      `, e.lngLat, 'streamflow-gauges');
    });

    map.on('mouseleave', 'streamflow-gauges-hit-buffer', () => {
      hideHoverTooltip('streamflow-gauges');
    });

    map.on('click', 'streamflow-gauges-hit-buffer', (e) => {
      if (e.originalEvent && e.originalEvent._handled) return;
      if (!e.features.length) return;
      if (e.originalEvent) e.originalEvent._handled = true;
      const g = e.features[0].properties;
      highlightActiveStationRow(g.id);
      const entry = stationMarkers[g.id];
      if (entry && entry.popup) {
        showFeaturePopup(entry.popup, [entry.lon, entry.lat]);
        if (g.station_type === 'reservoir') {
          const cleanName = (g.name || '').split('(')[0].trim();
          const lakeGNIS = findMatchingLakeGNIS(cleanName);
          if (lakeGNIS) {
            highlightSelectedReservoir(lakeGNIS);
            flashFeatureHighlight('lake');
          }
        }
      }
    });
  } else {
    map.getSource('streamflow-gauges').setData(gaugesGeoJSON);
  }

  ensurePointLayersOnTop();
}

