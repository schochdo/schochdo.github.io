let allNodes = [];
let cachedNormals = null;
let cachedHierarchy = null;
let viewMode = 'grouped'; // 'grouped' or 'flat'
let activeCategory = 'all'; // 'all', 'compact', 'upper_mainstem', 'lower_mainstem', 'diversions', 'reservoirs'
let sortColumn = 'order';
let sortAsc = true;

const REACH_GROUPS = [
  {
    id: 'compact',
    title: '1922 Compact Divide Reach (Lee Ferry)',
    subtitle: 'Legal division point between Upper and Lower Basin allocations (USGS #09380000)',
    dotColor: 'bg-sky-500',
    textColor: 'text-sky-900',
    bgColor: 'bg-sky-50/70 border-sky-200'
  },
  {
    id: 'upper_mainstem',
    title: 'Upper Basin Mainstem & Tributaries',
    subtitle: 'High-altitude snowmelt reaches across Colorado, Wyoming, Utah & New Mexico',
    dotColor: 'bg-blue-600',
    textColor: 'text-blue-900',
    bgColor: 'bg-blue-50/70 border-blue-200'
  },
  {
    id: 'lower_mainstem',
    title: 'Lower Basin Regulated Deliveries',
    subtitle: 'Regulated mainstem releases below Hoover, Davis, Parker & Imperial Dams',
    dotColor: 'bg-emerald-600',
    textColor: 'text-emerald-900',
    bgColor: 'bg-emerald-50/70 border-emerald-200'
  },
  {
    id: 'diversions',
    title: 'Trans-Mountain Tunnels & Conveyance Canals',
    subtitle: 'Continental Divide exports and interstate agricultural/municipal diversion canals',
    dotColor: 'bg-amber-600',
    textColor: 'text-amber-900',
    bgColor: 'bg-amber-50/70 border-amber-200'
  },
  {
    id: 'reservoirs',
    title: 'Storage Reservoirs & Impoundments',
    subtitle: 'Federal storage buffers (CRSP & Lower Basin) buffering annual droughts',
    dotColor: 'bg-purple-600',
    textColor: 'text-purple-900',
    bgColor: 'bg-purple-50/70 border-purple-200'
  }
];

function todayKey() {
  const now = new Date();
  return `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getHistoricalNormal(siteId) {
  if (!cachedNormals?.sites) return null;
  const site = cachedNormals.sites[siteId];
  if (!site) return null;
  return site[todayKey()] ?? null;
}

function formatTimestamp(isoString) {
  if (!isoString) return "No Data";
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
      const [y, m, d] = isoString.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d, 12, 0, 0);
      const isDiffYear = y !== new Date().getFullYear();
      return dateObj.toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', ...(isDiffYear ? { year: 'numeric' } : {})
      }) + " (Daily)";
    }
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "No Data";
    const isDiffYear = d.getFullYear() !== new Date().getFullYear();
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', ...(isDiffYear ? { year: 'numeric' } : {}),
      hour: 'numeric', minute: '2-digit'
    });
  } catch (e) {
    return "No Data";
  }
}

function getPortalInfo(item) {
  if (!item) return null;
  const id = String(item.id || item.gauge_id || item.station_id || '');
  const name = String(item.name || '').toLowerCase();

  // 1. Exact Reservoir IDs first (prevents "(Hoover Dam)" etc. in reservoir names from matching dam tailrace rules)
  const resUrls = {
    lake_powell: {
      name: 'USBR UC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/919/dashboard.html#storage/',
      label: 'USBR Lake Powell (Site 919)'
    },
    lake_mead: {
      name: 'USBR LC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/921/dashboard.html#storage/',
      label: 'USBR Lake Mead (Site 921)'
    },
    flaming_gorge: {
      name: 'USBR UC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/917/dashboard.html#storage/',
      label: 'USBR Flaming Gorge Reservoir (Site 917)'
    },
    navajo_reservoir: {
      name: 'USBR UC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/920/dashboard.html#storage/',
      label: 'USBR Navajo Reservoir (Site 920)'
    },
    lake_mohave: {
      name: 'USBR LC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/922/dashboard.html#storage/',
      label: 'USBR Lake Mohave (Site 922)'
    },
    blue_mesa: {
      name: 'USBR UC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/913/dashboard.html#storage/',
      label: 'USBR Blue Mesa Reservoir (Site 913)'
    },
    lake_havasu: {
      name: 'USBR LC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/923/dashboard.html#storage/',
      label: 'USBR Lake Havasu (Site 923)'
    },
    dillon_reservoir: {
      name: 'Colorado DWR',
      url: 'https://dwr.state.co.us/Tools/Stations/DILRESCO',
      label: 'CDSS Dillon Reservoir (DILRESCO)'
    },
    lake_granby: {
      name: 'Colorado DWR',
      url: 'https://dwr.state.co.us/Tools/Stations/GRARESCO',
      label: 'CDSS Lake Granby (GRARESCO)'
    },
    green_mountain: {
      name: 'USBR UC',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/2000/dashboard.html#storage/',
      label: 'USBR Green Mountain Reservoir (Site 2000)'
    },
    homestake_reservoir: {
      name: 'Colorado DWR',
      url: 'https://dwr.state.co.us/Tools/Stations/HOMRESCO',
      label: 'CDSS Homestake Reservoir (HOMRESCO)'
    }
  };
  if (resUrls[id]) return resUrls[id];

  if (id === 'USBR-DAVIS' || id === 'USBR_DAVIS' || id === '09423000' || name.includes('davis dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Operations (Davis Dam) ↗'
    };
  }
  if (id === 'USBR-HOOVER' || id === 'USBR_HOOVER' || id === '09421500' || name.includes('hoover dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Operations (Hoover Dam) ↗'
    };
  }
  if (id === 'USBR-PARKER' || id === 'USBR_PARKER' || id === '09427520' || name.includes('parker dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Operations (Parker Dam) ↗'
    };
  }
  if (id === '09527700' || name.includes('all-american')) {
    return {
      name: 'USGS NWIS',
      url: 'https://waterdata.usgs.gov/monitoring-location/09527700/#parameterCode=00060',
      label: 'USGS NWIS #09527700'
    };
  }
  if (id === '09424150' || name.includes('colorado river aqueduct')) {
    return {
      name: 'USGS NWIS',
      url: 'https://waterdata.usgs.gov/monitoring-location/09424150/#parameterCode=00060',
      label: 'USGS NWIS #09424150'
    };
  }
  if (id === '09426650' || name.includes('central arizona project')) {
    return {
      name: 'USGS NWIS',
      url: 'https://waterdata.usgs.gov/monitoring-location/09426650/#parameterCode=00060',
      label: 'USGS NWIS #09426650'
    };
  }
  if (/^\d{8}$/.test(id)) {
    return {
      name: 'USGS NWIS',
      url: `https://waterdata.usgs.gov/monitoring-location/${id}/#parameterCode=00060`,
      label: `USGS NWIS #${id}`
    };
  }
  if (id.endsWith('CO') || id.endsWith('TUNCO') || id.endsWith('DIVCO') || name.includes('front range tunnels') || name.includes('trans-mountain')) {
    const stationId = (id.endsWith('CO') || id.endsWith('TUNCO') || id.endsWith('DIVCO')) ? id : 'ROBTUNCO';
    return {
      name: 'Colorado DWR',
      url: `https://dwr.state.co.us/Tools/Stations/${encodeURIComponent(stationId)}?params=DISCHRG`,
      label: `CDSS #${stationId}`
    };
  }
  return null;
}

function getStationHierarchy(nodeId, defaultType) {
  if (cachedHierarchy?.stations?.[nodeId]) {
    return cachedHierarchy.stations[nodeId];
  }
  // Dynamic fallback calculation from historical normals
  let rbi = null;
  if (cachedNormals?.sites?.[nodeId]) {
    const days = cachedNormals.sites[nodeId];
    const sortedDays = Object.keys(days).sort();
    const vals = sortedDays.map(k => days[k]);
    const totalQ = vals.reduce((a, b) => a + b, 0);
    if (totalQ > 0) {
      let diffSum = 0;
      for (let i = 1; i < vals.length; i++) {
        diffSum += Math.abs(vals[i] - vals[i - 1]);
      }
      rbi = Math.round((diffSum / totalQ) * 10000) / 10000;
    }
  }

  let regime = 'Storage Buffer';
  let badge_class = 'bg-stone-100 text-slate-600 border-stone-300';
  if (rbi !== null) {
    if (rbi < 0.045) {
      regime = 'Regulated';
      badge_class = 'bg-emerald-100 text-emerald-800 border-emerald-300';
    } else if (rbi < 0.150) {
      regime = 'Snowmelt';
      badge_class = 'bg-sky-100 text-sky-800 border-sky-300';
    } else {
      regime = 'Flashy';
      badge_class = 'bg-amber-100 text-amber-900 border-amber-300';
    }
  }

  let tier_code = 'tributary_gage';
  let tier_label = 'Tributary Gage';
  let tier_rank = 3;
  if (nodeId === '09380000') {
    tier_code = 'compact_sentinel';
    tier_label = '1922 Compact Point';
    tier_rank = 1;
  } else if (['09095500', '09070500', '09163500', '09180500', '09234500', '09260050', '09261000', '09315000', '09152500', '09180000', '09379500', '09421500', 'USBR_HOOVER', 'USBR-HOOVER', '09423000', 'USBR_DAVIS', 'USBR-DAVIS', '09427520', 'USBR_PARKER', 'USBR-PARKER', '09429100', '09429500'].includes(nodeId)) {
    tier_code = 'basin_sentinel';
    tier_label = 'Key Reference Gage';
    tier_rank = 2;
  } else if (defaultType === 'diversion_tunnel') {
    tier_code = 'export_tunnel';
    tier_label = 'Trans-Divide Tunnel';
    tier_rank = 4;
  } else if (defaultType === 'diversion_canal') {
    tier_code = 'conveyance_canal';
    tier_label = 'Conveyance Canal';
    tier_rank = 5;
  } else if (defaultType === 'reservoir') {
    tier_code = 'storage_reservoir';
    tier_label = 'Storage Reservoir';
    tier_rank = 6;
  }

  return {
    tier_code,
    tier_label,
    tier_rank,
    rbi,
    regime,
    badge_class
  };
}

function getTierBadgeClass(tierCode) {
  switch (tierCode) {
    case 'compact_sentinel':
      return 'bg-indigo-100 text-indigo-900 border-indigo-300 font-black';
    case 'basin_sentinel':
      return 'bg-sky-100 text-sky-900 border-sky-300 font-bold';
    case 'tributary_gage':
      return 'bg-stone-100 text-slate-700 border-stone-200 font-medium';
    case 'export_tunnel':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
    case 'conveyance_canal':
      return 'bg-teal-100 text-teal-900 border-teal-300 font-bold';
    case 'storage_reservoir':
      return 'bg-purple-100 text-purple-900 border-purple-300 font-bold';
    default:
      return 'bg-stone-100 text-slate-700 border-stone-200 font-medium';
  }
}

function renderFlashinessCell(node) {
  if (node.rbi !== null && node.rbi !== undefined) {
    return `
      <div class="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span class="font-bold tabular-nums text-slate-800 text-[11px]">${node.rbi.toFixed(4)}</span>
        <span class="text-[9.5px] px-1.5 py-0.5 rounded font-bold border ${node.badge_class}">${node.regime}</span>
      </div>
    `;
  }
  return `<span class="text-[10.5px] text-slate-500 font-medium whitespace-nowrap">${node.regime || 'Storage Buffer'}</span>`;
}

async function overlayLiveUsgs(metrics) {
  const usgsIds = [
    ...(metrics.streamflows || []).map(s => String(s.id)),
    ...(metrics.canals || []).map(c => String(c.id))
  ].filter(id => /^\d{8}$/.test(id) && id !== '09424150' && id !== '09426650' && id !== '09522000');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const usgsPromise = window.USGSClient.fetchInstantaneous(usgsIds, {
      parameterCd: '00060',
      chunkSize: 25,
      timeoutMs: 15000
    });
    const cdssUrl = 'https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrystation/?format=json&abbrev=ADATUNCO,BOUTUNCO,MOFTUNCO,ROBTUNCO,HOMTUNCO,TWITUNCO';
    const cdssPromise = fetch(cdssUrl, { headers: { 'Accept': 'application/json' }, signal: controller.signal })
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null);

    const [usgsResult, cdssData] = await Promise.all([usgsPromise, cdssPromise]);
    clearTimeout(timeoutId);

    const liveById = {};
    for (const obs of (usgsResult?.observations || [])) {
      if (obs.param === '00060') {
        const isCond = window.USGSClient?.isConditionStatus ? window.USGSClient.isConditionStatus(obs.dataStatus) : false;
        liveById[obs.siteCode] = {
          flow_cfs: (obs.value != null && !isCond && obs.dataStatus !== 'offline') ? obs.value : null,
          timestamp: obs.dateTime,
          age_hours: obs.ageHours,
          data_status: obs.dataStatus
        };
      }
    }

    for (const row of (cdssData?.ResultList || [])) {
      if (row.parameter !== 'DISCHRG' || row.measValue == null) continue;
      const val = parseFloat(row.measValue);
      if (!Number.isNaN(val) && val >= 0 && row.abbrev) {
        const tsStr = row.measDateTime || new Date().toISOString();
        const ageHours = (Date.now() - new Date(tsStr).getTime()) / (1000 * 3600);
        liveById[String(row.abbrev)] = {
          flow_cfs: Math.round(val * 10) / 10,
          timestamp: tsStr,
          age_hours: Math.round(ageHours * 10) / 10,
          data_status: ageHours <= 6 ? 'live' : 'daily'
        };
      }
    }

    let updated = 0;
    for (const arr of [metrics.streamflows || [], metrics.canals || [], metrics.tunnels || []]) {
      for (const item of arr) {
        const live = liveById[String(item.id)];
        if (live) {
          item.flow_cfs = live.flow_cfs;
          item.timestamp = live.timestamp;
          item.age_hours = live.age_hours;
          item.data_status = live.data_status;
          updated++;
        }
      }
    }
    return updated;
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn('Live USGS overlay skipped:', err.message);
    return 0;
  }
}

async function fetchData(forceLive = false) {
  const syncLabel = document.getElementById('sync-label');
  syncLabel.textContent = forceLive ? 'Querying Live USGS...' : 'Loading...';
  try {
    const [metricsRes, normalsRes, hierarchyRes] = await Promise.all([
      fetch('./data/latest_metrics.json?t=' + Date.now()),
      fetch('./data/historical_normals.json?t=' + Date.now()).catch(() => null),
      fetch('./data/station_hierarchy.json?t=' + Date.now()).catch(() => null)
    ]);

    if (!metricsRes.ok) throw new Error('Failed to load latest_metrics.json');
    const metrics = await metricsRes.json();
    if (normalsRes && normalsRes.ok) {
      cachedNormals = await normalsRes.json();
    }
    if (hierarchyRes && hierarchyRes.ok) {
      cachedHierarchy = await hierarchyRes.json();
    }

    buildNodeList(metrics);
    updateKpis(metrics);
    applyFilters();

    const snapTs = formatTimestamp(metrics.fetched_at);
    syncLabel.textContent = 'Syncing Live USGS...';
    const liveCount = await overlayLiveUsgs(metrics);
    if (liveCount > 0) {
      buildNodeList(metrics);
      updateKpis(metrics);
      applyFilters();
      const nowTs = formatTimestamp(new Date().toISOString());
      syncLabel.textContent = `Live USGS (${liveCount}) · ${nowTs}`;
    } else {
      syncLabel.textContent = `Snapshot: ${snapTs} (6h)`;
    }
  } catch (err) {
    console.error('Error fetching data:', err);
    syncLabel.textContent = 'Reload Failed';
  }
}

function buildNodeList(metrics) {
  allNodes = [];

  // 1. Streamflow Gages
  (metrics.streamflows || []).forEach((s, idx) => {
    const norm = getHistoricalNormal(s.id);
    let healthStatus = 'unmonitored';
    let healthPct = null;
    if (norm && norm > 0 && s.flow_cfs != null) {
      healthPct = Math.round((s.flow_cfs / norm) * 100);
      if (healthPct >= 150) healthStatus = 'abundant';
      else if (healthPct >= 90) healthStatus = 'normal';
      else if (healthPct >= 50) healthStatus = 'below';
      else if (healthPct >= 25) healthStatus = 'low';
      else healthStatus = 'critical';
    }

    let groupId = 'upper_mainstem';
    let groupName = 'Upper Basin Mainstem';
    let order = 100 + idx;

    if (s.id === '09380000') {
      groupId = 'compact';
      groupName = '1922 Compact Divide';
      order = 10;
    } else if (['09402000', '09415000', '09421500', 'USBR_HOOVER', 'USBR-HOOVER', '09423000', 'USBR_DAVIS', 'USBR-DAVIS', '09426000', '09427520', 'USBR_PARKER', 'USBR-PARKER', '09429100', '09429490', '09474000', '09520500', '09522000', '09498500', '09511300'].includes(s.id)) {
      groupId = 'lower_mainstem';
      groupName = 'Lower Basin Deliveries';
      order = 200 + idx;
    }

    const isCond = window.USGSClient?.isConditionStatus ? window.USGSClient.isConditionStatus(s.data_status) : false;
    const isOffline = s.flow_cfs == null || s.data_status === 'offline' || isCond;
    const isDelayed = s.data_status === 'delayed';
    const condLabel = window.USGSClient?.formatConditionLabel ? window.USGSClient.formatConditionLabel(s.data_status) : 'Offline';
    const shortMd = s.timestamp && !isNaN(new Date(s.timestamp).getTime())
      ? new Date(s.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
      : '';
    const readingStr = isOffline 
      ? `<span class="${isCond ? 'text-slate-600' : 'text-rose-600'} font-semibold">${condLabel}</span>`
      : `${s.flow_cfs.toLocaleString()} cfs${isDelayed ? ` <span class="text-[10px] text-amber-700 font-semibold">(Delayed${shortMd ? ' · ' + shortMd : ''})</span>` : ''}`;

    let noteText = s.notes || (
      s.id === '09380000' ? "Statutory Lee Ferry Compact boundary (1922 Treaty)" :
      s.id === '09070500' ? "Administers 1902 Shoshone Hydroelectric Plant call (1,250 cfs senior / 1,408 cfs total non-consumptive right) at Glenwood Canyon entrance" :
      s.id === '09085100' ? "Mainstem below Shoshone Power Plant tailrace return & Roaring Fork confluence" :
      (s.provider === 'USBR' ? "USBR Lower Colorado Hourly Hydroelectric Release" : "USGS NWIS Real-Time Discharge")
    );
    if (isCond) {
      noteText = `USGS ${condLabel} — discharge suppressed (${formatTimestamp(s.timestamp)})`;
    } else if (isOffline) {
      noteText = `Station Offline (Last reported: ${formatTimestamp(s.timestamp)})`;
    }

    const hier = getStationHierarchy(s.id, 'streamflow');

    allNodes.push({
      id: s.id,
      name: s.name,
      type: "streamflow",
      tier_code: hier.tier_code,
      tier_label: hier.tier_label,
      tier_rank: hier.tier_rank,
      rbi: hier.rbi,
      rbi_sort: (hier.rbi !== null && hier.rbi !== undefined) ? hier.rbi : -999,
      regime: hier.regime,
      badge_class: hier.badge_class,
      groupId: groupId,
      groupName: groupName,
      order: order,
      reading: readingStr,
      reading_num: s.flow_cfs != null ? s.flow_cfs : -1,
      norm_cfs: norm,
      health_pct: healthPct,
      health_status: healthStatus,
      notes: noteText,
      timestamp: s.timestamp,
      lat: s.lat,
      lon: s.lon
    });
  });

  // 2. Trans-Mountain Diversion Tunnels
  (metrics.tunnels || []).forEach((t, idx) => {
    const hier = getStationHierarchy(t.id, 'diversion_tunnel');
    allNodes.push({
      id: t.id,
      name: t.name,
      type: "diversion_tunnel",
      tier_code: hier.tier_code,
      tier_label: hier.tier_label,
      tier_rank: hier.tier_rank,
      rbi: hier.rbi,
      rbi_sort: (hier.rbi !== null && hier.rbi !== undefined) ? hier.rbi : -999,
      regime: hier.regime,
      badge_class: hier.badge_class,
      groupId: "diversions",
      groupName: "Trans-Mountain Tunnels",
      order: 300 + idx,
      reading: t.flow_cfs === 0 ? "0.0 cfs (Winter Shutdown)" : `${(t.flow_cfs || 0).toLocaleString()} cfs`,
      reading_num: t.flow_cfs,
      norm_cfs: null,
      health_pct: null,
      health_status: 'unmonitored',
      notes: t.notes || t.destination || "Continental Divide Export (CDSS)",
      timestamp: t.timestamp,
      lat: t.lat,
      lon: t.lon
    });
  });

  // 3. Conveyance Canals
  (metrics.canals || []).forEach((c, idx) => {
    const isOffline = c.flow_cfs == null || c.data_status === 'offline';
    const isDelayed = c.data_status === 'delayed';
    const isDiscontinued = c.id === '09424150';
    const shortMd = c.timestamp && !isNaN(new Date(c.timestamp).getTime())
      ? new Date(c.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
      : '';
    const readingStr = isOffline
      ? (isDiscontinued
          ? `<span class="text-slate-600 font-semibold">Discontinued</span> <span class="text-[10px] text-slate-500 font-normal">(~1,298 cfs est. avg)</span>`
          : `<span class="text-rose-600 font-semibold">Offline</span>`)
      : `${c.flow_cfs.toLocaleString()} cfs${isDelayed ? ` <span class="text-[10px] text-amber-700 font-semibold">(Monthly${shortMd ? ' · ' + shortMd : ''})</span>` : ''}`;

    let noteText = c.destination || "Lower Basin Conveyance Canal";
    if (isOffline && isDiscontinued) {
      noteText = `Live USGS gage discontinued Sep 2022 · ~1,298 cfs estimated annual avg (0.94 MAF/yr, 2000–2024 USBR)`;
    } else if (isOffline) {
      noteText = `Telemetry Offline (Last: ${formatTimestamp(c.timestamp)})`;
    } else if (isDelayed) {
      noteText = `Monthly USGS Daily-Value Publication (Last: ${formatTimestamp(c.timestamp)})`;
    }

    const hier = getStationHierarchy(c.id, 'diversion_canal');

    allNodes.push({
      id: c.id,
      name: c.name,
      type: "diversion_canal",
      tier_code: hier.tier_code,
      tier_label: hier.tier_label,
      tier_rank: hier.tier_rank,
      rbi: hier.rbi,
      rbi_sort: (hier.rbi !== null && hier.rbi !== undefined) ? hier.rbi : -999,
      regime: hier.regime,
      badge_class: hier.badge_class,
      groupId: "diversions",
      groupName: "Conveyance Canals",
      order: 350 + idx,
      reading: readingStr,
      reading_num: c.flow_cfs != null ? c.flow_cfs : -1,
      norm_cfs: null,
      health_pct: null,
      health_status: 'unmonitored',
      notes: noteText,
      timestamp: c.timestamp,
      lat: c.lat,
      lon: c.lon
    });
  });

  // 4. Reservoirs
  const sortedRes = [...(metrics.reservoirs || [])].sort((a, b) => {
    const capA = Number(a.capacity_af) || 0;
    const capB = Number(b.capacity_af) || 0;
    return capB - capA;
  });

  sortedRes.forEach((r, idx) => {
    const pct = (r.capacity_pct !== undefined && r.capacity_pct !== null) 
      ? r.capacity_pct 
      : ((r.storage_af / r.capacity_af) * 100);
    const hier = getStationHierarchy(r.id, 'reservoir');

    allNodes.push({
      id: r.id,
      name: r.name,
      type: "reservoir",
      tier_code: hier.tier_code,
      tier_label: hier.tier_label,
      tier_rank: hier.tier_rank,
      rbi: hier.rbi,
      rbi_sort: -1000,
      regime: hier.regime,
      badge_class: hier.badge_class,
      groupId: "reservoirs",
      groupName: "Storage Reservoirs",
      order: 400 + idx,
      reading: `${pct.toFixed(1)}% (${Math.round(r.storage_af / 1000).toLocaleString()}k AF)`,
      reading_num: r.storage_af,
      norm_cfs: null,
      health_pct: null,
      health_status: 'unmonitored',
      notes: r.feet_below_full ? `${r.feet_below_full} ft down (Elev: ${r.elevation_ft ? r.elevation_ft.toLocaleString() : 'N/A'} ft)` : `Elevation: ${r.elevation_ft ? r.elevation_ft.toLocaleString() : 'N/A'} ft`,
      timestamp: r.timestamp,
      lat: r.lat,
      lon: r.lon
    });
  });
}

function updateKpis(metrics) {
  const elTotal = document.getElementById('stat-total-nodes'); if (elTotal) elTotal.textContent = allNodes.length;
  const elStream = document.getElementById('stat-streamflow-count'); if (elStream) elStream.textContent = metrics.streamflows?.length || 0;
  const elDivCount = document.getElementById('stat-diversion-count'); if (elDivCount) elDivCount.textContent = (metrics.tunnels?.length || 0) + (metrics.canals?.length || 0);
  const elResCount = document.getElementById('stat-reservoir-count'); if (elResCount) elResCount.textContent = metrics.reservoirs?.length || 0;

  // Update category pill counts
  let sentinelsCount = 0;
  const counts = { compact: 0, upper_mainstem: 0, lower_mainstem: 0, diversions: 0, reservoirs: 0 };
  allNodes.forEach(n => {
    if (counts[n.groupId] !== undefined) counts[n.groupId]++;
    if (n.tier_rank <= 2) sentinelsCount++;
  });
  const elAll = document.getElementById('count-all'); if (elAll) elAll.textContent = allNodes.length;
  const elCompact = document.getElementById('count-compact'); if (elCompact) elCompact.textContent = counts.compact;
  const elSentinels = document.getElementById('count-sentinels'); if (elSentinels) elSentinels.textContent = sentinelsCount;
  const elUpper = document.getElementById('count-upper'); if (elUpper) elUpper.textContent = counts.upper_mainstem;
  const elLower = document.getElementById('count-lower'); if (elLower) elLower.textContent = counts.lower_mainstem;
  const elDiv = document.getElementById('count-div'); if (elDiv) elDiv.textContent = counts.diversions;
  const elRes = document.getElementById('count-res'); if (elRes) elRes.textContent = counts.reservoirs;
}

function setViewMode(mode) {
  viewMode = mode;
  const btnGrouped = document.getElementById('btn-view-grouped');
  const btnFlat = document.getElementById('btn-view-flat');
  if (btnGrouped && btnFlat) {
    if (mode === 'grouped') {
      btnGrouped.className = 'px-2.5 py-1 text-xs font-bold rounded-[2px] bg-white text-slate-900 shadow-xs transition';
      btnFlat.className = 'px-2.5 py-1 text-xs font-semibold rounded-[2px] text-slate-600 hover:text-slate-900 transition';
    } else {
      btnGrouped.className = 'px-2.5 py-1 text-xs font-semibold rounded-[2px] text-slate-600 hover:text-slate-900 transition';
      btnFlat.className = 'px-2.5 py-1 text-xs font-bold rounded-[2px] bg-white text-slate-900 shadow-xs transition';
    }
  }
  applyFilters();
}

function setCategoryFilter(cat) {
  activeCategory = cat;
  const pillKeys = ['all', 'compact', 'sentinels', 'upper_mainstem', 'lower_mainstem', 'diversions', 'reservoirs'];
  pillKeys.forEach(k => {
    const btn = document.getElementById('pill-' + k);
    if (!btn) return;
    if (k === cat) {
      btn.className = 'px-2.5 py-1 text-xs font-bold rounded-[2px] bg-stone-900 text-white transition';
    } else {
      btn.className = 'px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-stone-100 text-stone-700 hover:bg-stone-200 border border-stone-300/80 transition';
    }
  });
  applyFilters();
}

function resetAllFilters() {
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  const typeEl = document.getElementById('type-filter');
  if (typeEl) typeEl.value = 'all';
  const hierEl = document.getElementById('hierarchy-filter');
  if (hierEl) hierEl.value = 'all';
  const flashEl = document.getElementById('flashiness-filter');
  if (flashEl) flashEl.value = 'all';
  const healthEl = document.getElementById('health-filter');
  if (healthEl) healthEl.value = 'all';
  setCategoryFilter('all');
}

function handleSearchChange() {
  applyFilters();
}

function applyFilters() {
  const q = document.getElementById('search-input').value.toLowerCase().trim();
  const typeFilter = document.getElementById('type-filter').value;
  const hierarchyFilter = document.getElementById('hierarchy-filter')?.value || 'all';
  const flashinessFilter = document.getElementById('flashiness-filter')?.value || 'all';
  const healthFilter = document.getElementById('health-filter').value;

  const isFiltered = q !== '' || typeFilter !== 'all' || hierarchyFilter !== 'all' || flashinessFilter !== 'all' || healthFilter !== 'all' || activeCategory !== 'all';
  const resetBtn = document.getElementById('btn-reset-filters');
  if (resetBtn) resetBtn.style.display = isFiltered ? 'inline-flex' : 'none';

  let filtered = allNodes.filter(node => {
    if (activeCategory === 'sentinels') {
      if (node.tier_rank > 2) return false;
    } else if (activeCategory !== 'all' && node.groupId !== activeCategory) {
      return false;
    }
    if (typeFilter !== 'all' && node.type !== typeFilter) return false;
    if (hierarchyFilter !== 'all' && node.tier_code !== hierarchyFilter) return false;
    if (flashinessFilter !== 'all' && node.regime !== flashinessFilter) return false;
    if (healthFilter !== 'all' && node.health_status !== healthFilter) return false;
    if (q) {
      const match = node.name.toLowerCase().includes(q) ||
                    node.id.toLowerCase().includes(q) ||
                    node.groupName.toLowerCase().includes(q) ||
                    (node.tier_label && node.tier_label.toLowerCase().includes(q)) ||
                    (node.regime && node.regime.toLowerCase().includes(q)) ||
                    node.notes.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    let valA = a[sortColumn];
    let valB = b[sortColumn];
    if (valA === undefined || valA === null) valA = '';
    if (valB === undefined || valB === null) valB = '';
    if (typeof valA === 'string') {
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    return sortAsc ? valA - valB : valB - valA;
  });

  renderTable(filtered);
}

function sortTable(col) {
  if (sortColumn === col) {
    sortAsc = !sortAsc;
  } else {
    sortColumn = col;
    sortAsc = true;
  }
  applyFilters();
}

function renderRowHtml(node) {
  const portal = getPortalInfo(node);
  const portalLink = portal 
    ? `<a href="${portal.url}" target="_blank" rel="noopener" class="text-sky-600 hover:text-sky-800 font-semibold ml-1.5" title="Open official ${portal.name} portal">↗</a>` 
    : '';

  let healthHtml = '<span class="text-slate-400 text-[11px]">—</span>';
  if (node.norm_cfs) {
    let badgeColor = 'bg-stone-100 text-slate-700';
    if (node.health_status === 'abundant') badgeColor = 'bg-blue-100 text-blue-800 font-bold';
    else if (node.health_status === 'normal') badgeColor = 'bg-sky-100 text-sky-800 font-semibold';
    else if (node.health_status === 'below') badgeColor = 'bg-amber-100 text-amber-800 font-semibold';
    else if (node.health_status === 'low') badgeColor = 'bg-red-100 text-red-800 font-semibold';
    else if (node.health_status === 'critical') badgeColor = 'bg-red-200 text-red-900 font-bold';

    healthHtml = `
      <div class="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span class="text-[10px] px-1.5 py-0.5 rounded ${badgeColor} font-semibold tabular-nums">
          ${node.health_pct}%
        </span>
        <span class="text-[10.5px] text-slate-500 tabular-nums">(${node.norm_cfs.toLocaleString()} mean)</span>
      </div>
    `;
  }

  const showReachSub = (viewMode === 'flat' || activeCategory !== 'all');
  return `
    <tr class="hover:bg-sky-50/50 transition cursor-default">
      <td class="px-2.5 py-2 font-medium text-slate-900 leading-snug">
        <div>${node.name}${portalLink}</div>
        ${showReachSub ? `<div class="text-[10px] text-slate-400 font-normal mt-0.5">${node.groupName}</div>` : ''}
      </td>
      <td class="px-2 py-2 tabular-nums text-slate-600 text-[11px] whitespace-nowrap">
        ${node.id}
      </td>
      <td class="px-2 py-2 whitespace-nowrap">
        <span class="inline-flex items-center text-[10px] px-2 py-0.5 rounded border ${getTierBadgeClass(node.tier_code)}">
          ${node.tier_label}
        </span>
      </td>
      <td class="px-2.5 py-2 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums text-[12px]">
        ${node.reading}
      </td>
      <td class="px-2 py-2 whitespace-nowrap">
        ${healthHtml}
      </td>
      <td class="px-2 py-2 whitespace-nowrap">
        ${renderFlashinessCell(node)}
      </td>
      <td class="px-2.5 py-2 text-slate-500 text-[11px] leading-snug max-w-[230px] truncate hover:whitespace-normal" title="${node.notes}">
        ${node.notes}
      </td>
      <td class="px-2 py-2 text-slate-500 text-[11px] whitespace-nowrap tabular-nums">
        ${formatTimestamp(node.timestamp)}
      </td>
      <td class="px-2 py-2 text-center whitespace-nowrap">
        <button onclick="showStationOnMap('${node.id}')" class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-stone-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 font-semibold transition border border-stone-200 cursor-pointer shadow-2xs" title="Fly to this station on the interactive map">
          <span>Map ↗</span>
        </button>
      </td>
    </tr>
  `;
}

function renderTable(nodes) {
  const tbody = document.getElementById('telemetry-rows');
  document.getElementById('visible-count').textContent = nodes.length;
  document.getElementById('total-count').textContent = allNodes.length;

  if (nodes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-slate-400">No stations match the current filter criteria.</td></tr>`;
    return;
  }

  if (viewMode === 'flat' || activeCategory !== 'all') {
    tbody.innerHTML = nodes.map(renderRowHtml).join('');
    return;
  }

  // Grouped by Hydrologic Reach Mode
  let html = '';
  REACH_GROUPS.forEach(group => {
    const groupNodes = nodes.filter(n => n.groupId === group.id);
    if (groupNodes.length === 0) return;

    // Calculate aggregate flow or storage
    let summaryText = '';
    if (group.id === 'reservoirs') {
      const totalStorageAf = groupNodes.reduce((acc, cur) => acc + (cur.reading_num || 0), 0);
      summaryText = `Combined Storage: ${(totalStorageAf / 1e6).toFixed(2)} MAF`;
    } else {
      const totalFlowCfs = groupNodes.reduce((acc, cur) => acc + (cur.reading_num || 0), 0);
      summaryText = `Current Reach Flow: ${totalFlowCfs.toLocaleString()} cfs`;
    }

    html += `
      <tr class="${group.bgColor} border-y border-stone-200">
        <td colspan="9" class="px-2.5 py-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full ${group.dotColor}"></span>
              <span class="text-xs font-black uppercase tracking-wider ${group.textColor}">${group.title}</span>
              <span class="text-[11px] text-slate-500 font-medium">(${groupNodes.length} nodes)</span>
              <span class="text-[11px] text-slate-400 italic hidden md:inline">• ${group.subtitle}</span>
            </div>
            <div class="text-xs font-bold tabular-nums ${group.textColor}">
              ${summaryText}
            </div>
          </div>
        </td>
      </tr>
    `;

    html += groupNodes.map(renderRowHtml).join('');
  });

  tbody.innerHTML = html;
}

// Navigation between tabs / standalone windows
function showStationOnMap(stationId) {
  if (window.parent && window.parent !== window && typeof window.parent.focusMapStation === 'function') {
    window.parent.focusMapStation(stationId);
  } else if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'focusStation', stationId: stationId }, '*');
  } else {
    window.location.href = `./?tab=map&station=${encodeURIComponent(stationId)}`;
  }
}

function backToWorkspace(e) {
  if (window.parent && window.parent !== window && typeof window.parent.setTab === 'function') {
    if (e) e.preventDefault();
    window.parent.setTab('overview');
  }
}

function exportDatabaseCsv() {
  if (!allNodes || allNodes.length === 0) return;
  const headers = ['Station ID', 'Station Name', 'Type', 'Group / Reach', 'Current Value', 'Normal Flow (cfs)', 'Health Pct (%)', 'Health Status', 'Gaging Priority Rank', 'Gaging Category', 'RBI Score', 'Flashiness Regime', 'Latitude', 'Longitude', 'Official Portal URL'];
  const rows = allNodes.map(n => {
    const portal = getPortalInfo(n);
    return [
      `"${n.id}"`,
      `"${(n.name || '').replace(/"/g, '""')}"`,
      `"${n.type}"`,
      `"${(n.groupName || '').replace(/"/g, '""')}"`,
      n.reading_num !== undefined ? n.reading_num : '',
      n.norm_cfs || '',
      n.health_pct || '',
      `"${n.health_status || ''}"`,
      n.tier_rank || '',
      `"${n.tier_label || ''}"`,
      n.rbi !== undefined && n.rbi !== null ? n.rbi : '',
      `"${n.regime || ''}"`,
      n.lat !== undefined ? n.lat : '',
      n.lon !== undefined ? n.lon : '',
      `"${portal ? portal.url : ''}"`
    ].join(',');
  });
  const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent([headers.join(','), ...rows].join('\n'));
  const link = document.createElement('a');
  link.setAttribute('href', csvContent);
  link.setAttribute('download', 'colorado_river_basin_facility_database.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportDatabaseJson() {
  if (!allNodes || allNodes.length === 0) return;
  const jsonContent = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(allNodes, null, 2));
  const link = document.createElement('a');
  link.setAttribute('href', jsonContent);
  link.setAttribute('download', 'colorado_river_basin_facility_database.json');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function openSchemaModal() {
  const modal = document.getElementById('schema-modal');
  if (modal) modal.classList.remove('hidden');
}

function closeSchemaModal() {
  const modal = document.getElementById('schema-modal');
  if (modal) modal.classList.add('hidden');
}

// Detect iframe embed
if (window.self !== window.top) {
  document.body.classList.add('in-iframe');
}

// Initialize on page load
const urlParams = new URLSearchParams(window.location.search);
const initialCat = urlParams.get('category');
if (initialCat) {
  activeCategory = initialCat;
}
fetchData().then(() => {
  if (initialCat) setCategory(initialCat);
});
