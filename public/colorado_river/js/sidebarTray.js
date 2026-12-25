// Sidebar Analytics, Gage Tray, Search/Filter & Facility Ledger Popups
function updateSidebar(metrics) {
  // 1. Where Is the Water Going? (Major Basin Outflows & Diversions) - Bar Chart
  const tunnelsExport = (metrics.tunnels || [])
    .filter(t => t.id && t.id.endsWith("TUNCO"))
    .reduce((sum, t) => sum + (t.flow_cfs || 0), 0);
  
  const aacObj = (metrics.canals || []).find(c => c.id === "09527700") || (metrics.streamflows || []).find(s => s.id === "09527700");
  const aacFlow = (aacObj && aacObj.flow_cfs != null && aacObj.data_status !== 'offline') ? aacObj.flow_cfs : null;

  const craObj = (metrics.canals || []).find(c => c.id === "09424150");
  const craFlow = (craObj && craObj.flow_cfs != null && craObj.data_status !== 'offline') ? craObj.flow_cfs : null;

  const capObj = (metrics.canals || []).find(c => c.id === "09426650") || (metrics.streamflows || []).find(s => s.id === "09426650");
  const capFlow = (capObj && capObj.flow_cfs != null && capObj.data_status !== 'offline') ? capObj.flow_cfs : null;

  const cacObj = (metrics.canals || []).find(c => c.id === "09522000") || (metrics.streamflows || []).find(s => s.id === "09522000");
  const cacFlow = (cacObj && cacObj.flow_cfs != null && cacObj.data_status !== 'offline') ? cacObj.flow_cfs : null;

  const leesObj = (metrics.streamflows || []).find(s => s.id === "09380000");
  const leesFlow = (leesObj && leesObj.flow_cfs != null && leesObj.data_status !== 'offline') ? leesObj.flow_cfs : null;

  const flowChartElem = document.getElementById("flow-dest-chart");
  if (flowChartElem) {
    const formatShortMonthDay = (ts) => {
      if (!ts) return '';
      const d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    };
    const delayedTag = (obj) => {
      if (!obj || obj.data_status !== 'delayed') return null;
      const md = formatShortMonthDay(obj.timestamp);
      return md ? `Monthly · ${md}` : 'Delayed';
    };
    const validFlows = [tunnelsExport, aacFlow, craFlow, capFlow, cacFlow, leesFlow].filter(v => v != null && v > 0);
    const maxFlow = Math.max(...validFlows, 1000);
    const makeBar = (name, flow, color, label1, label2, center, zoomLevel, meta, conduitType, conduitId, statusLabel = null) => {
      const isOffline = flow == null;
      const isDiscontinued = conduitId === '09424150';
      const pct = isOffline ? 0 : Math.max(2, (flow / maxFlow) * 100);
      const portal = getPortalInfo(meta || { name: name });
      const portalLink = portal ? `<a href="${portal.url}" target="_blank" rel="noopener" title="Open official ${portal.name}" onclick="event.stopPropagation();" style="margin-left:6px; color:${color}; text-decoration:none; font-size:12px; font-weight:800;">↗</a>` : '';
      const offlineText = isDiscontinued ? 'Discontinued 2022 (~1,298 cfs est. avg)' : 'Telemetry Offline';
      const valDisplay = isOffline 
        ? `<span class="flow-bar-val" style="color: #64748b; font-size: 11px; font-weight: 700;">${offlineText}</span>`
        : `<span class="flow-bar-val" style="color: ${color}">${Math.round(flow).toLocaleString()} cfs ${statusLabel ? `<span style="font-size:10px; font-weight:600; color:#8a4b1f;">(${statusLabel})</span>` : ''}</span>`;
      return `
        <div class="flow-bar-row interactive" onclick="handleConduitCardClick('${conduitType}', '${conduitId}', [${center[0]}, ${center[1]}], ${zoomLevel || 9})" title="Click to view and highlight ${name}">
          <div class="flow-bar-labels">
            <span class="flow-bar-name">${name}${portalLink} <span class="flow-bar-sub">(${label1})</span></span>
            ${valDisplay}
          </div>
          <div class="flow-bar-track">
            <div class="flow-bar-fill" style="width: ${pct}%; background-color: ${isOffline ? '#94a3b8' : color};"></div>
          </div>
        </div>
      `;
    };

    flowChartElem.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 8px;">
        ${makeBar("Lees Ferry", leesFlow, "var(--color-primary)", "Upper \u2192 Lower Basin", "", [-111.587, 36.865], 9.5, { id: "09380000", name: "Lees Ferry" }, 'reach', 'lees_ferry')}
        ${makeBar("All-American Canal", aacFlow, "var(--color-emerald)", "Imperial Valley Ag", "", [-114.467, 32.883], 9, { id: "09527700", name: "All-American Canal" }, 'canal', '09527700')}
        ${makeBar("Canal Alimentador Central", cacFlow, "var(--color-emerald)", "1944 Treaty (Mexico)", "", [-114.729, 32.705], 9, { id: "09522000", name: "Canal Alimentador Central" }, 'canal', '09522000', delayedTag(cacObj))}
        ${makeBar("Central AZ Project", capFlow, "var(--color-emerald)", "AZ Municipal/Ag", "", [-114.111, 34.289], 9, { id: "09426650", name: "Central Arizona Project" }, 'canal', '09426650', delayedTag(capObj))}
        ${makeBar("CO River Aqueduct", craFlow, "var(--color-emerald)", "Urban Export", "", [-114.162, 34.314], 9, { id: "09424150", name: "Colorado River Aqueduct" }, 'canal', '09424150')}
        ${makeBar("Front Range Tunnels", tunnelsExport, "var(--color-primary)", "6 Live CO Tunnels", "", [-105.7, 39.8], 8.5, { id: "ROBTUNCO", name: "Front Range Tunnels" }, 'tunnel', 'ROBTUNCO')}
      </div>
    `;
  }

  // 2. Major Storage Reservoirs Panel (Separated into Basin-Wide vs. Front Range & Denver)
  // Sorted descending by reservoir size in AF (capacity) within each category
  const getResCapacity = r => Number(r.capacity_af) || (r.storage_af && r.capacity_pct ? (r.storage_af / (r.capacity_pct / 100)) : 0) || 0;
  const allRes = metrics.reservoirs || [];
  const systemRes = allRes.filter(r => r.category !== 'front_range').sort((a, b) => getResCapacity(b) - getResCapacity(a));
  const frontRangeRes = allRes.filter(r => r.category === 'front_range').sort((a, b) => getResCapacity(b) - getResCapacity(a));

  // Basin System Summary
  const sysTotalCap = systemRes.reduce((sum, r) => sum + (r.capacity_af || (r.storage_af / (r.capacity_pct / 100))), 0);
  const sysTotalStorage = systemRes.reduce((sum, r) => sum + (r.storage_af || 0), 0);
  const sysPct = sysTotalCap > 0 ? ((sysTotalStorage / sysTotalCap) * 100).toFixed(1) : "28.9";

  const badgeElem = document.getElementById("basin-storage-badge");
  if (badgeElem) {
    badgeElem.textContent = `${sysPct}% Full`;
    badgeElem.style.border = "none";
    if (sysPct < 25) {
      badgeElem.style.background = "#fef2f2";
      badgeElem.style.color = "#dc2626";
    } else if (sysPct < 50) {
      badgeElem.style.background = "#fef3c7";
      badgeElem.style.color = "#b45309";
    } else {
      badgeElem.style.background = "#ecfeff";
      badgeElem.style.color = "#0891b2";
    }
  }

  const summaryElem = document.getElementById("basin-storage-summary");
  if (summaryElem) {
    summaryElem.innerHTML = `System Total: <strong>${(sysTotalStorage / 1e6).toFixed(2)}M AF</strong> of ${(sysTotalCap / 1e6).toFixed(2)}M AF Total Capacity`;
  }

  // Front Range Summary
  const frTotalCap = frontRangeRes.reduce((sum, r) => sum + (Number(r.capacity_af) || (r.storage_af && r.capacity_pct ? (r.storage_af / (r.capacity_pct / 100)) : 0) || 0), 0);
  const frTotalStorage = frontRangeRes.reduce((sum, r) => sum + (Number(r.storage_af) || 0), 0);
  const frPct = frTotalCap > 0 ? ((frTotalStorage / frTotalCap) * 100).toFixed(1) : "45.0";

  const frBadgeElem = document.getElementById("fr-storage-badge");
  if (frBadgeElem) {
    frBadgeElem.textContent = `${frPct}% Full`;
    frBadgeElem.style.border = "none";
    frBadgeElem.style.background = frPct < 25 ? "#fef2f2" : (frPct < 50 ? "#fef3c7" : "#ecfeff");
    frBadgeElem.style.color = frPct < 25 ? "#dc2626" : (frPct < 50 ? "#b45309" : "#0891b2");
  }

  const frSummaryElem = document.getElementById("fr-storage-summary");
  if (frSummaryElem) {
    if (frTotalCap > 0) {
      frSummaryElem.innerHTML = `Total West Slope Storage: <strong>${Math.round(frTotalStorage / 1e3).toLocaleString()}k AF</strong> of ${Math.round(frTotalCap / 1e3).toLocaleString()}k AF Capacity`;
    } else {
      frSummaryElem.innerHTML = `Headwater Storage &bull; West Slope Trans-Mountain Sources`;
    }
  }

  const renderResCardList = (containerId, list) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = "";
    list.forEach(r => {
      const pct = Number(r.capacity_pct) || 0;
      const statusClass = pct < 25 ? 'crit' : (pct < 50 ? 'warn' : 'good');
      const row = document.createElement("div");
      row.className = "res-row";
      row.title = `Click to fly to ${r.name}`;
      
      const cleanName = r.name.split('(')[0].trim();
      const subLabel = r.operator ? `${r.operator} &bull; ${r.river}` : (r.river || (r.name.match(/\(([^)]+)\)/)?.[1] || 'Major Storage'));

      const capAf = r.capacity_af || (r.storage_af / (pct / 100));
      const storageStr = r.storage_af >= 1e6 ? `${(r.storage_af / 1e6).toFixed(2)}M AF` : `${Math.round(r.storage_af / 1e3).toLocaleString()}k AF`;
      const capStr = capAf >= 1e6 ? `${(capAf / 1e6).toFixed(2)}M AF` : `${Math.round(capAf / 1e3).toLocaleString()}k AF`;

      const elevText = r.elevation_ft ? `Elev: ${Math.round(r.elevation_ft).toLocaleString()} ft` : (r.stage_ft ? `Stage: ${r.stage_ft} ft` : '');
      const downText = r.feet_below_full != null ? `<span style="color:#b45309;font-weight:600;"> &bull; ${r.feet_below_full} ft down</span>` : '';

      const portal = getPortalInfo(r);
      const portalLink = portal 
        ? `<a href="${portal.url}" target="_blank" rel="noopener" title="Open official ${portal.name}" onclick="event.stopPropagation();" style="margin-left:6px; color:#0284c7; text-decoration:none; font-size:11px; font-weight:800;">↗</a>`
        : '';

      row.innerHTML = `
        <div class="res-row-head">
          <span class="res-row-name">${cleanName}${portalLink}</span>
          <span class="res-row-val ${statusClass}">${pct}%</span>
        </div>
        <div class="res-row-sub">
          <span>${subLabel}</span>
          <span><strong>${storageStr}</strong> of ${capStr}</span>
        </div>
        <div class="res-row-sub" style="font-size: 10px; color: var(--text-muted); margin-top: 2px;">
          <span>${elevText}${downText}</span>
          <span>${formatTimestamp(r.timestamp)}</span>
        </div>
        <div class="progress-track" style="height: 5px; margin-top: 5px;">
          <div class="progress-fill ${statusClass}" style="width: ${Math.min(100, Math.max(2, pct))}%;"></div>
        </div>
      `;
      row.onclick = () => {
        handleReservoirCardClick(r);
      };
      container.appendChild(row);
    });
  };

  renderResCardList("reservoir-list", systemRes);
  renderResCardList("front-range-res-list", frontRangeRes);
}

// Map Gage Tray State & Logic
let trayGageNodes = [];
let activeTrayCategory = 'all';
let trayFilterQuery = '';

window.toggleMapGageTray = function(forceOpen) {
  const tray = document.getElementById("map-gage-tray");
  const arrow = document.getElementById("tray-handle-arrow");
  const strip = document.getElementById("tray-handle-strip");
  if (!tray) return;
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : tray.classList.contains("collapsed");
  if (shouldOpen) {
    tray.classList.remove("collapsed");
    tray.classList.add("expanded");
    document.body.classList.add("map-gage-tray-expanded");
    const mc = document.getElementById("map-container");
    if (mc) mc.classList.add("tray-expanded");
    if (arrow) arrow.textContent = "▼";
    if (strip) strip.setAttribute("aria-expanded", "true");
    if (window.innerHeight < 720) {
      const legend = document.getElementById("map-legend");
      if (legend && !legend.classList.contains("collapsed")) {
        window.toggleLegend();
      }
    }
  } else {
    tray.classList.remove("expanded");
    tray.classList.add("collapsed");
    document.body.classList.remove("map-gage-tray-expanded");
    const mc = document.getElementById("map-container");
    if (mc) mc.classList.remove("tray-expanded");
    if (arrow) arrow.textContent = "▲";
    if (strip) strip.setAttribute("aria-expanded", "false");
  }
};

window.onTraySearchFocus = function() {
  const tray = document.getElementById("map-gage-tray");
  if (tray && tray.classList.contains("collapsed")) {
    window.toggleMapGageTray(true);
  }
};

window.clearTraySearch = function() {
  const input = document.getElementById("tray-search-input");
  if (input) {
    input.value = "";
    input.focus();
  }
  const clearBtn = document.getElementById("tray-search-clear");
  if (clearBtn) clearBtn.style.display = "none";
  window.handleTraySearch("");
};

window.handleTraySearch = function(query) {
  trayFilterQuery = (query || '').toLowerCase().trim();
  const clearBtn = document.getElementById("tray-search-clear");
  if (clearBtn) {
    clearBtn.style.display = (query && query.length > 0) ? "flex" : "none";
  }
  if (trayFilterQuery.length > 0) {
    const tray = document.getElementById("map-gage-tray");
    if (tray && tray.classList.contains("collapsed")) {
      window.toggleMapGageTray(true);
    }
  }
  renderTrayRows();
};

window.filterTrayCategory = function(category) {
  activeTrayCategory = category;
  ['all', 'sentinel', 'streamflow', 'diversion', 'reservoir'].forEach(cat => {
    const btn = document.getElementById(`tpill-${cat}`);
    if (btn) {
      if (cat === category) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });
  renderTrayRows();
};

window.openDedicatedLedger = function() {
  if (window.parent && window.parent !== window && typeof window.parent.setTab === 'function') {
    window.parent.setTab('telemetry');
  } else {
    window.open('./telemetry.html', '_blank');
  }
};

function getTraySentinelTier(node) {
  if (node.id === "09380000") {
    return { label: "1922 Compact Point", isSentinel: true, badge: "background:#e0e7ff; color:#3730a3; border:1px solid #c7d2fe; font-weight:800;" };
  }
  const basinSentinels = ['09095500', '09070500', '09163500', '09180500', '09234500', '09260050', '09261000', '09315000', '09152500', '09180000', '09379500', '09421500', 'USBR_HOOVER', 'USBR-HOOVER', '09423000', 'USBR_DAVIS', 'USBR-DAVIS', '09427520', 'USBR_PARKER', 'USBR-PARKER', '09429100', '09429500'];
  if (basinSentinels.includes(node.id)) {
    return { label: "Key Reference Gage", isSentinel: true, badge: "background:#ebe4d6; color:#2b5c8f; border:1px solid #cfc8ba; font-weight:700;" };
  }
  if (node.type === 'diversion_tunnel') {
    return { label: "Export Tunnel", isSentinel: false, badge: "background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; font-weight:700;" };
  }
  if (node.type === 'diversion_canal') {
    return { label: "Delivery Canal", isSentinel: false, badge: "background:#f0fdfa; color:#115e59; border:1px solid #99f6e4; font-weight:700;" };
  }
  if (node.type === 'reservoir') {
    return { label: "Storage Reservoir", isSentinel: false, badge: "background:#faf5ff; color:#6b21a8; border:1px solid #e9d5ff; font-weight:700;" };
  }
  return { label: "Tributary Gage", isSentinel: false, badge: "background:#f2ede2; color:#4f463a; border:1px solid #cfc8ba; font-weight:500;" };
}

function renderTrayRows() {
  const tbody = document.getElementById("tray-table-rows");
  if (!tbody) return;

  const filtered = trayGageNodes.filter(node => {
    if (activeTrayCategory === 'sentinel' && !node.isSentinel) return false;
    if (activeTrayCategory === 'streamflow' && node.type !== 'streamflow') return false;
    if (activeTrayCategory === 'diversion' && !node.type.startsWith('diversion')) return false;
    if (activeTrayCategory === 'reservoir' && node.type !== 'reservoir') return false;

    if (trayFilterQuery) {
      const match = node.name.toLowerCase().includes(trayFilterQuery) ||
                    node.id.toLowerCase().includes(trayFilterQuery) ||
                    node.tier.label.toLowerCase().includes(trayFilterQuery) ||
                    node.type.toLowerCase().includes(trayFilterQuery);
      if (!match) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px; color:#94a3b8;">No facilities match "${trayFilterQuery}"</td></tr>`;
    return;
  }

  // Event delegation: Bind single click handler on tbody once (no inline onclicks)
  if (!tbody._hasDelegatedClick) {
    tbody.addEventListener('click', (e) => {
      if (e.target.closest('a')) return; // Allow portal links to open without map pan
      const row = e.target.closest('tr[data-station-id]');
      if (!row) return;
      const id = row.dataset.stationId;
      const lat = parseFloat(row.dataset.lat);
      const lon = parseFloat(row.dataset.lon);
      flyToNode(id, lat, lon);
    });
    tbody._hasDelegatedClick = true;
  }

  tbody.innerHTML = filtered.map(node => {
    const portal = getPortalInfo(node);
    const portalLink = portal 
      ? `<a href="${portal.url}" target="_blank" rel="noopener" title="Open official ${portal.name}" onclick="event.stopPropagation();" style="margin-left:5px; color:#0284c7; text-decoration:none; font-weight:700;">↗</a>`
      : '';

    return `
      <tr data-station-id="${node.id}" data-lat="${node.lat}" data-lon="${node.lon}" style="cursor:pointer;" title="Click row to fly to ${node.name.replace(/"/g, '&quot;')} on map">
        <td style="font-weight:600; color:#0f172a;">${node.name}${portalLink}</td>
        <td style="font-family:monospace; color:#64748b; font-size:11px; white-space:nowrap;">${node.id}</td>
        <td><span style="display:inline-block; padding:1px 6px; border-radius:3px; font-size:10px; ${node.tier.badge}">${node.tier.label}</span></td>
        <td><span class="type-pill ${node.type}">${node.type.replace('_', ' ')}</span></td>
        <td style="text-align:right; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap;">${node.reading}</td>
      </tr>
    `;
  }).join('');
}

function populateTelemetryTable(metrics) {
  const allNodes = [
    ...metrics.streamflows.map(s => {
      let b = "Upper Basin";
      if (s.id === "09380000") b = "Upper/Lower Divide";
      else if (["09402000", "09415000", "09426000", "09429100", "09466500", "09469500", "09474000", "09512165", "09514100", "09519800", "09520500", "09498500", "09511300"].includes(s.id)) b = "Lower Basin";
      const trayCond = window.USGSClient?.isConditionStatus && window.USGSClient.isConditionStatus(s.data_status)
        ? `${window.USGSClient.formatConditionLabel(s.data_status)} (USGS)`
        : 'Telemetry Offline';
      const readingStr = s.flow_cfs != null ? `${s.flow_cfs.toLocaleString()} cfs` : trayCond;
      return {
        id: s.id,
        name: s.name,
        type: "streamflow",
        basin: b,
        reading: readingStr,
        notes: "USGS NWIS Real-Time Gauge",
        timestamp: s.timestamp,
        lat: s.lat,
        lon: s.lon
      };
    }),
    ...metrics.tunnels.map(t => ({
      id: t.id,
      name: t.name,
      type: "diversion_tunnel",
      basin: "Continental Divide",
      reading: t.flow_cfs != null ? (t.flow_cfs === 0 ? "0.0 cfs (Winter Shutdown)" : `${t.flow_cfs.toLocaleString()} cfs`) : "Offline",
      notes: t.destination,
      timestamp: t.timestamp,
      lat: t.lat,
      lon: t.lon
    })),
    ...(metrics.canals || []).map(c => {
      const md = c.timestamp && !isNaN(new Date(c.timestamp).getTime())
        ? new Date(c.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
        : '';
      const cReading = c.flow_cfs != null
        ? (c.data_status === 'delayed' && md ? `${c.flow_cfs.toLocaleString()} cfs (Monthly · ${md})` : `${c.flow_cfs.toLocaleString()} cfs`)
        : (c.id === '09424150' ? 'Discontinued 2022 (~1,298 cfs est. avg)' : 'Telemetry Offline');
      return {
        id: c.id,
        name: c.name,
        type: "diversion_canal",
        basin: "Lower Basin Conveyance",
        reading: cReading,
        notes: c.destination,
        timestamp: c.timestamp,
        lat: c.lat,
        lon: c.lon
      };
    }),
    ...[...(metrics.reservoirs || [])].sort((a, b) => {
      const catA = a.category === 'front_range' ? 1 : 0;
      const catB = b.category === 'front_range' ? 1 : 0;
      if (catA !== catB) return catA - catB;
      const capA = Number(a.capacity_af) || 0;
      const capB = Number(b.capacity_af) || 0;
      return capB - capA;
    }).map(r => ({
      id: r.id,
      name: r.name,
      type: "reservoir",
      basin: r.category === "front_range" ? "Front Range Storage" : (["lake_powell", "flaming_gorge", "navajo", "blue_mesa"].includes(r.id) ? "Upper Basin Storage" : "Lower Basin Storage"),
      reading: `${(r.capacity_pct !== undefined && r.capacity_pct !== null) ? r.capacity_pct : ((r.storage_af / r.capacity_af) * 100).toFixed(1)}% (${Math.round((r.storage_af || 0) / 1000).toLocaleString()}k AF)`,
      notes: r.feet_below_full ? `${r.feet_below_full} ft down (Elev: ${r.elevation_ft ? r.elevation_ft.toLocaleString() : 'N/A'} ft)` : `Elevation: ${r.elevation_ft ? r.elevation_ft.toLocaleString() : 'N/A'} ft`,
      timestamp: r.timestamp,
      lat: r.lat,
      lon: r.lon
    }))
  ];

  // Update counts on map
  const countElem = document.getElementById("node-count");
  if (countElem) countElem.textContent = allNodes.length;
  const trayCountElem = document.getElementById("tray-node-count");
  if (trayCountElem) trayCountElem.textContent = allNodes.length;

  // Enrich nodes with sentinel tier
  trayGageNodes = allNodes.map(node => {
    const tier = getTraySentinelTier(node);
    return {
      ...node,
      tier: tier,
      isSentinel: tier.isSentinel
    };
  });

  // Render tray rows
  renderTrayRows();

  // Populate legacy table if present using DocumentFragment batching and event delegation
  const tbody = document.getElementById("telemetry-rows");
  if (!tbody) return;

  const fragment = document.createDocumentFragment();
  allNodes.forEach(node => {
    const portal = getPortalInfo(node);
    const portalLink = portal 
      ? `<a href="${portal.url}" target="_blank" rel="noopener" title="Open official ${portal.name}" onclick="event.stopPropagation();" style="margin-left:6px; color:#0284c7; text-decoration:none; font-size:12px; font-weight:700;">↗</a>`
      : '';

    const tr = document.createElement("tr");
    tr.dataset.stationId = node.id;
    tr.dataset.lat = node.lat;
    tr.dataset.lon = node.lon;
    tr.style.cursor = "pointer";
    tr.innerHTML = `
      <td><strong>${node.name}</strong>${portalLink}</td>
      <td><span class="type-pill ${node.type}">${node.type.replace('_', ' ')}</span></td>
      <td>${node.basin}</td>
      <td><strong>${node.reading}</strong></td>
      <td style="color:#64748b;font-size:11px;">${node.notes}</td>
      <td style="color:#64748b;font-size:11px;white-space:nowrap;">${formatTimestamp(node.timestamp)}</td>
    `;
    fragment.appendChild(tr);
  });
  tbody.replaceChildren(fragment);

  if (!tbody._hasDelegatedClick) {
    tbody.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const row = e.target.closest("tr[data-station-id]");
      if (row) {
        flyToNode(row.dataset.stationId, parseFloat(row.dataset.lat), parseFloat(row.dataset.lon));
      }
    });
    tbody._hasDelegatedClick = true;
  }
}

function flyToNode(id, lat, lon) {
  if (typeof window.focusMapStation === 'function') {
    window.focusMapStation(id);
    return;
  }
  safeFlyTo(map, {
    center: [lon, lat],
    zoom: 10.5,
    pitch: isTilted ? 48 : 0,
    bearing: isTilted ? -10 : 0,
    duration: 1500,
    essential: true
  });
  if (stationMarkers[id]) {
    setTimeout(() => {
      showFeaturePopup(stationMarkers[id].popup, [lon, lat]);
    }, 1500);
  }
}

let lastFocusedStationId = null;

function highlightActiveStationRow(stationId) {
  const trayTbody = document.getElementById("tray-table-rows");
  if (trayTbody) {
    const prev = trayTbody.querySelector('tr.active-station-row');
    if (prev && prev.dataset.stationId === stationId) return;
    if (prev) prev.classList.remove('active-station-row');
    const target = trayTbody.querySelector(`tr[data-station-id="${stationId}"]`);
    if (target) {
      target.classList.add('active-station-row');
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

window.focusMapStation = function(stationId) {
  if (!stationId) return;
  if (!map) {
    window._pendingFocusStation = stationId;
    return;
  }

  // Idempotent guard: avoid redundant re-flying if already focused and open
  if (lastFocusedStationId === stationId && activeFeaturePopup && activeFeaturePopup.isOpen()) {
    return;
  }
  lastFocusedStationId = stationId;
  highlightActiveStationRow(stationId);

  // 1. Close secondary popovers if open
  if (typeof closeMapMenu === 'function') closeMapMenu();
  if (activeFeaturePopup && activeFeaturePopup.isOpen()) {
    activeFeaturePopup.remove();
    activeFeaturePopup = null;
  }

  const metrics = activeMetrics || cachedMetrics;

  // 2. Reservoir Match
  if (metrics?.reservoirs) {
    const res = metrics.reservoirs.find(r => r.id === stationId);
    if (res) {
      handleReservoirCardClick(res);
      return;
    }
  }

  // 3. Diversion Canal Match
  if (metrics?.canals) {
    const can = metrics.canals.find(c => c.id === stationId);
    if (can) {
      handleConduitCardClick('canal', can.id, [can.lon, can.lat], 10.5);
      return;
    }
  }

  // 4. Diversion Tunnel Match
  if (metrics?.tunnels) {
    const tun = metrics.tunnels.find(t => t.id === stationId);
    if (tun) {
      handleConduitCardClick('tunnel', tun.id, [tun.lon, tun.lat], 10.5);
      return;
    }
  }

  // 5. In stationMarkers registry (active USGS streamflow gauges or tunnels)
  if (stationMarkers && stationMarkers[stationId]) {
    const entry = stationMarkers[stationId];
    if (map) {
      safeFlyTo(map, {
        center: [entry.lon, entry.lat],
        zoom: 11,
        pitch: isTilted ? 45 : 0,
        duration: 700,
        essential: true
      });
    }
    setTimeout(() => {
      if (map) showFeaturePopup(entry.popup, [entry.lon, entry.lat]);
    }, 350);
    return;
  }

  // 6. In metrics streamflows (if marker not indexed in stationMarkers yet)
  if (metrics?.streamflows) {
    const stm = metrics.streamflows.find(s => s.id === stationId);
    if (stm) {
      if (map) {
        safeFlyTo(map, {
          center: [stm.lon, stm.lat],
          zoom: 11,
          pitch: isTilted ? 45 : 0,
          duration: 700,
          essential: true
        });
      }
      setTimeout(() => {
        const popup = stationMarkers?.[stm.id]?.popup || new maplibregl.Popup({ offset: 12 }).setHTML(formatGaugePopup(stm));
        if (map) showFeaturePopup(popup, [stm.lon, stm.lat]);
      }, 350);
      return;
    }
  }

  // 7. In cachedGeography dams
  if (cachedGeography?.dams) {
    const dam = cachedGeography.dams.find(d => d.id === stationId || d.name === stationId);
    if (dam) {
      if (map) {
        safeFlyTo(map, {
          center: [dam.lon, dam.lat],
          zoom: 12,
          pitch: isTilted ? 45 : 0,
          duration: 700,
          essential: true
        });
      }
      return;
    }
  }
};

window.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'focusStation') {
    window.focusMapStation(e.data.stationId);
  }
});

function handleConduitCardClick(type, id, center, zoomLevel) {
  if (!map) return;
  highlightActiveStationRow(id);
  // Keep Basin Metrics open while flying and highlighting target
  if (typeof closeMapMenu === 'function') {
    closeMapMenu();
  }

  // 2. Fly to target conduit/gauge
  safeFlyTo(map, {
    center: center,
    zoom: zoomLevel || 9.5,
    pitch: isTilted ? 45 : 0,
    duration: 700,
    essential: true
  });

  // 3. Highlight and flash the conduit/reach
  if (type === 'reach') {
    highlightSelectedReach(id);
  } else if (type === 'canal' || type === 'tunnel') {
    highlightSelectedConduit(type, id);
    flashFeatureHighlight(type);
  }

  // 4. Open feature detail popup
  setTimeout(() => {
    if (stationMarkers[id]) {
      showFeaturePopup(stationMarkers[id].popup, center);
    } else if (type === 'canal' && cachedGeography?.tunnels) {
      const canalFeat = cachedGeography.tunnels.find(t => t.id === id);
      if (canalFeat) {
        showFeaturePopup(new maplibregl.Popup({ offset: 8 }).setHTML(formatCanalPopupHtml(canalFeat)), center);
      }
    }
  }, 450);
}

function handleReservoirCardClick(r) {
  if (!map) return;
  if (r.id) highlightActiveStationRow(r.id);
  // Keep Basin Metrics open while flying and highlighting target
  if (typeof closeMapMenu === 'function') {
    closeMapMenu();
  }

  // 2. Fly to reservoir location
  if (r.lat && r.lon) {
    safeFlyTo(map, {
      center: [r.lon, r.lat],
      zoom: 10.2,
      pitch: isTilted ? 42 : 0,
      duration: 700,
      essential: true
    });
  }

  // 3. Match reservoir to NHD lake GNIS name and trigger flashing highlight
  const cleanName = r.name.split('(')[0].trim();
  const lakeGNIS = findMatchingLakeGNIS(cleanName);
  if (lakeGNIS) {
    highlightSelectedReservoir(lakeGNIS);
    flashFeatureHighlight('lake');
  }

  // 4. Open reservoir detail popup
  setTimeout(() => {
    const popupHtml = formatReservoirDetailPopup(r, cleanName);
    const popup = new maplibregl.Popup({ offset: 8 }).setHTML(popupHtml);
    showFeaturePopup(popup, [r.lon, r.lat]);
  }, 450);
}

function findMatchingLakeGNIS(cleanName) {
  if (!cachedLakes?.features) return cleanName;
  const match = cachedLakes.features.find(f => {
    const gnis = f.properties?.GNIS_NAME || f.properties?.name || '';
    return gnis.toLowerCase().includes(cleanName.toLowerCase()) || 
           cleanName.toLowerCase().includes(gnis.toLowerCase());
  });
  return match?.properties?.GNIS_NAME || match?.properties?.name || cleanName;
}

function formatCanalPopupHtml(t) {
  const isOffline = t.data_status === 'offline' || t.status === 'offline' || t.flow_cfs == null;
  const flowVal = Number(t.flow_cfs || 0);
  const portal = getPortalInfo(t);
  const isDelayed = t.data_status === 'delayed' || t.status === 'delayed';

  let singleSentenceNote = '';
  if (t.historical_note) {
    singleSentenceNote = t.historical_note.split('. ')[0];
    if (!singleSentenceNote.endsWith('.')) singleSentenceNote += '.';
  }

  const dataHtml = `
    <div style="padding: 2px;">
      <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border:1px solid #cfc8ba; padding:1px 5px; border-radius:2px; display:inline-block; margin-bottom:3px;">Major Conveyance Canal</div>
      <strong style="font-size:13.5px; color:#0f172a; display:block;">${t.name}</strong>
      <span style="font-size:11px; color:#2b5c8f; font-weight:600;">${t.operator || ''}</span>
      ${isOffline 
        ? `<div style="margin: 5px 0; padding: 5px 8px; background:#fef2f2; border-radius:3px; border:1px solid #fecaca; display:flex; justify-content:space-between; align-items:baseline;">
             <span style="font-size:11px; color:#991b1b; font-weight:600;">Status:</span>
             <span style="font-size:12px; font-weight:700; color:#dc2626;">Offline (Gage Discontinued)</span>
           </div>`
        : `<div style="margin: 5px 0; padding: 5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
             <span style="font-size:11px; color:#5c5346; font-weight:600;">Current Diversion:</span>
             <span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} cfs ${isDelayed ? '<span style="font-size:9.5px; color:#b45309;">(Delayed)</span>' : ''}</span>
           </div>`
      }
      <div style="font-size:11px; line-height:1.4; color:#3e3226; margin-top:4px;">
        <strong>Destination:</strong> ${t.destination || t.to}<br>
        <strong>Length:</strong> ${t.length_miles} miles<br>
        ${t.timestamp ? `<strong>Measured:</strong> ${formatTimestamp(t.timestamp)}<br>` : ''}
        ${singleSentenceNote ? `<div style="margin-top:4px; font-size:10.5px; color:#5c5346;">${singleSentenceNote}</div>` : ''}
      </div>
      ${formatPortalHtml(portal, '#2b5c8f')}
    </div>
  `;
  const cleanCName = (t.name || '').replace(/["\\]/g, '');
  const isDvStation = t.id === "09522000" || t.id === "09426650" || t.id === "09424150";
  const apiSpec = isOffline
    ? null
    : buildUsgsFlowApiSpec(t.id, cleanCName, {
        isDaily: isDvStation,
        codeTitle: t.id === "09522000" ? `USGS / CILA Border Station #${t.id}` : `USGS Canal #${t.id}`,
        notes: t.id === "09522000" ? "1944 Treaty international diversion monitoring at Morelos Dam." : "Major conveyance canal monitoring."
      });

  return formatTabbedPopup({
    dataHtml,
    ...(apiSpec || {})
  });
}

function formatReservoirDetailPopup(matchRes, cleanName) {
  const portal = getPortalInfo(matchRes || { name: cleanName });
  const dataHtml = `
    <div style="padding:2px;">
      <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; padding:1px 5px; border-radius:2px; display:inline-block; margin-bottom:3px;">Major Storage Reservoir</div>
      <strong style="font-size:13.5px; color:#0f172a; display:block;">${matchRes.name}</strong>
      <span style="font-size:11px; color:#5c5346; font-weight:600;">${matchRes.river || ''}</span>
      <div style="margin: 5px 0; padding: 6px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba;">
        <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:3px;">
          <span style="font-size:11px; color:#5c5346; font-weight:600;">Current Storage:</span>
          <span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${matchRes.capacity_pct}% <span style="font-size:10.5px; font-weight:600; color:#5c5346;">Full</span></span>
        </div>
        <div style="height:5px; background:#cfc8ba; border-radius:2px; overflow:hidden;">
          <div style="width:${Math.min(100, matchRes.capacity_pct)}%; height:100%; background:${matchRes.capacity_pct < 25 ? '#ef4444' : (matchRes.capacity_pct < 50 ? '#f59e0b' : '#0891b2')};"></div>
        </div>
      </div>
      <div style="font-size:11px; color:#3e3226; line-height:1.45;">
        <strong>Elevation:</strong> ${matchRes.elevation_ft ? matchRes.elevation_ft.toLocaleString() + ' ft' : 'USBR'}<br>
        <strong>Volume Stored:</strong> ${Math.round(matchRes.storage_af).toLocaleString()} Acre-Feet<br>
        <strong>Active Capacity:</strong> ${Math.round(matchRes.capacity_af || 0).toLocaleString()} Acre-Feet<br>
        <strong>Operational Role:</strong> ${matchRes.role || 'Basin Storage'}
      </div>
      ${formatPortalHtml(portal, '#2b5c8f')}
    </div>
  `;
  const apiSpec = buildReservoirApiSpec(matchRes);
  return formatTabbedPopup({
    dataHtml,
    ...(apiSpec || {})
  });
}

