// Timestamp Formatting & Authoritative Station/Dam/Reservoir Portal Links
function formatTimestamp(isoString, opts = {}) {
  if (!isoString) return "Timestamp unavailable";
  try {
    // If it's a date-only string like "2026-09-30", parse with local midday to prevent UTC day-rollback
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
      const [y, m, d] = isoString.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d, 12, 0, 0);
      return dateObj.toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric'
      }) + (opts.isMonthly ? ' <span style="color:#b45309; font-weight:700;">(Monthly USGS Reporting)</span>' : " (Daily Close)");
    }
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "Timestamp unavailable";
    
    const now = new Date();
    const isDifferentYear = d.getFullYear() !== now.getFullYear();
    const ageHours = (now.getTime() - d.getTime()) / (1000 * 3600);

    const formatted = opts.isMonthly
      ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(isDifferentYear ? { year: 'numeric' } : {}) })
      : d.toLocaleString('en-US', {
          month: 'short', day: 'numeric',
          ...(isDifferentYear ? { year: 'numeric' } : {}),
          hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
        });

    if (opts.isMonthly) {
      return `${formatted} <span style="color:#b45309; font-weight:700;">(Monthly USGS Batch)</span>`;
    }
    if (ageHours > 24 * 90) {
      return `${formatted} <span style="color:#b91c1c; font-weight:700;">(Inactive Station / Historical)</span>`;
    }
    if (ageHours > 72) {
      return `${formatted} <span style="color:#b45309; font-weight:700;">(Delayed Telemetry)</span>`;
    }
    return formatted;
  } catch (e) {
    return "Timestamp unavailable";
  }
}

// ─── Authoritative Water Data Portal Link Helper ────────────────────────────
function getPortalInfo(item) {
  if (!item) return null;
  const id = String(item.id || item.gauge_id || item.station_id || '');
  const name = String(item.name || '').toLowerCase();

  // Check exact Reservoir IDs first so "(Hoover Dam)" etc. in reservoir names don't hit dam tailrace rules
  const exactResUrls = {
    lake_powell: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/919/dashboard.html#storage/', label: 'USBR Lake Powell Dashboard' },
    lake_mead: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/921/dashboard.html#storage/', label: 'USBR Lake Mead Dashboard' },
    flaming_gorge: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/917/dashboard.html#storage/', label: 'USBR Flaming Gorge Reservoir Dashboard' },
    navajo_reservoir: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/920/dashboard.html#storage/', label: 'USBR Navajo Reservoir Dashboard' },
    lake_mohave: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/922/dashboard.html#storage/', label: 'USBR Lake Mohave Dashboard' },
    blue_mesa: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/913/dashboard.html#storage/', label: 'USBR Blue Mesa Reservoir Dashboard' },
    lake_havasu: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/923/dashboard.html#storage/', label: 'USBR Lake Havasu Dashboard' },
    dillon_reservoir: { name: 'Colorado DWR / CDSS', url: 'https://dwr.state.co.us/Tools/Stations/DILRESCO', label: 'CDSS Dillon Reservoir (DILRESCO)' },
    lake_granby: { name: 'Colorado DWR / CDSS', url: 'https://dwr.state.co.us/Tools/Stations/GRARESCO', label: 'CDSS Lake Granby (GRARESCO)' },
    green_mountain: { name: 'USBR Water Operations', url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/2000/dashboard.html#storage/', label: 'USBR Green Mountain Reservoir Dashboard' },
    homestake_reservoir: { name: 'Colorado DWR / CDSS', url: 'https://dwr.state.co.us/Tools/Stations/HOMRESCO', label: 'CDSS Homestake Reservoir (HOMRESCO)' }
  };
  if (exactResUrls[id]) return exactResUrls[id];

  // USBR Lower Colorado Dam Hydroelectric Releases (Davis, Hoover, Parker)
  if (id === 'USBR-DAVIS' || id === 'USBR_DAVIS' || id === '09423000' || name.includes('davis dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Hourly Dam Operations (Davis Dam)'
    };
  }
  if (id === 'USBR-HOOVER' || id === 'USBR_HOOVER' || id === '09421500' || name.includes('hoover dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Hourly Dam Operations (Hoover Dam)'
    };
  }
  if (id === 'USBR-PARKER' || id === 'USBR_PARKER' || id === '09427520' || name.includes('parker dam')) {
    return {
      name: 'USBR Lower Colorado Water Operations',
      url: 'https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html',
      label: 'USBR Hourly Dam Operations (Parker Dam)'
    };
  }

  // Specific Canal Names & Stations (Direct to Discharge cfs)
  if (id === '09527700' || name.includes('all-american')) {
    return {
      name: 'USGS National Water Information System',
      url: 'https://waterdata.usgs.gov/monitoring-location/09527700/#parameterCode=00060',
      label: 'USGS NWIS #09527700'
    };
  }
  if (id === '09424150' || name.includes('colorado river aqueduct')) {
    return {
      name: 'USGS National Water Information System',
      url: 'https://waterdata.usgs.gov/monitoring-location/09424150/#parameterCode=00060',
      label: 'USGS NWIS #09424150'
    };
  }
  if (id === '09426650' || name.includes('central arizona project') || name.includes('cap')) {
    return {
      name: 'USGS National Water Information System',
      url: 'https://waterdata.usgs.gov/monitoring-location/09426650/#parameterCode=00060',
      label: 'USGS NWIS #09426650'
    };
  }
  if (id === '09522000' || name.includes('alimentador') || name.includes('canal central') || name.includes('morelos')) {
    return {
      name: 'USGS / CILA Water Data',
      url: 'https://waterdata.usgs.gov/monitoring-location/09522000/#parameterCode=00060',
      label: 'USGS NWIS #09522000 at Northerly International Boundary'
    };
  }

  // 1. USGS Real-Time Streamflow & Canal Gauges (8-digit USGS station number)
  const cleanSiteId = id.replace(/^USGS-/, '');
  if (/^\d{8}$/.test(cleanSiteId)) {
    const isReservoir = item.type === 'reservoir' || 
                        (item.category && item.category.toLowerCase().includes('reservoir')) ||
                        ['09379900', '09421000'].includes(cleanSiteId) ||
                        name.includes('reservoir') || name.includes('lake ');
    const url = isReservoir
      ? `https://waterdata.usgs.gov/monitoring-location/${cleanSiteId}/`
      : `https://waterdata.usgs.gov/monitoring-location/${cleanSiteId}/#parameterCode=00060`;
    return {
      name: 'USGS National Water Information System',
      url: url,
      label: `USGS NWIS #${cleanSiteId}`
    };
  }

  // 2. Colorado DWR / CDSS Trans-Mountain Tunnels & Surface Stations
  if (id.endsWith('CO') || id.endsWith('TUNCO') || id.endsWith('DIVCO') || name.includes('front range tunnels') || name.includes('trans-mountain')) {
    const stationId = (id.endsWith('CO') || id.endsWith('TUNCO') || id.endsWith('DIVCO')) ? id : 'ROBTUNCO';
    return {
      name: 'Colorado DWR / CDSS Surface Water Portal',
      url: `https://dwr.state.co.us/Tools/Stations/${encodeURIComponent(stationId)}?params=DISCHRG`,
      label: `CDSS #${stationId}`
    };
  }

  // 3. Major Storage Dams
  const damUrls = {
    hoover_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/921/dashboard.html#storage/',
      label: 'USBR Lake Mead / Hoover Dam Dashboard'
    },
    glen_canyon_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/919/dashboard.html#storage/',
      label: 'USBR Lake Powell / Glen Canyon Dam Dashboard'
    },
    parker_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/923/dashboard.html#storage/',
      label: 'USBR Lake Havasu / Parker Dam Dashboard'
    },
    imperial_dam: {
      name: 'USGS National Water Information System',
      url: 'https://waterdata.usgs.gov/monitoring-location/09429500/#parameterCode=00060',
      label: 'USGS #09429500 Below Imperial Dam'
    },
    green_mountain_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/2000/dashboard.html#storage/',
      label: 'USBR Green Mountain Reservoir Dashboard'
    },
    dillon_dam: {
      name: 'Colorado DWR / CDSS',
      url: 'https://dwr.state.co.us/Tools/Stations/DILRESCO',
      label: 'CDSS Dillon Reservoir (DILRESCO)'
    },
    granby_dam: {
      name: 'Colorado DWR / CDSS',
      url: 'https://dwr.state.co.us/Tools/Stations/GRARESCO',
      label: 'CDSS Lake Granby (GRARESCO)'
    },
    ruedi_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/2002/dashboard.html#storage/',
      label: 'USBR Ruedi Reservoir Dashboard'
    },
    homestake_dam: {
      name: 'Colorado DWR / CDSS',
      url: 'https://dwr.state.co.us/Tools/Stations/HOMRESCO',
      label: 'CDSS Homestake Reservoir (HOMRESCO)'
    },
    flaming_gorge_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/917/dashboard.html#storage/',
      label: 'USBR Flaming Gorge Reservoir Dashboard'
    },
    navajo_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/920/dashboard.html#storage/',
      label: 'USBR Navajo Reservoir Dashboard'
    },
    davis_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/922/dashboard.html#storage/',
      label: 'USBR Lake Mohave / Davis Dam Dashboard'
    },
    morelos_dam: {
      name: 'USGS / CILA Water Data',
      url: 'https://waterdata.usgs.gov/monitoring-location/09522000/#parameterCode=00060',
      label: 'USGS #09522000 Above Morelos Dam (NIB)'
    },
    blue_mesa_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/913/dashboard.html#storage/',
      label: 'USBR Blue Mesa Reservoir Dashboard'
    },
    mcphee_dam: {
      name: 'USBR Water Operations',
      url: 'https://www.usbr.gov/uc/water/hydrodata/reservoir_data/958/dashboard.html#storage/',
      label: 'USBR McPhee Reservoir Dashboard'
    },
    theodore_roosevelt_dam: {
      name: 'Salt River Project (SRP) Watershed Connection',
      url: 'https://streamflow.watershedconnection.com/?location=Roosevelt%20Lake%20(Roosevelt%20Dam)',
      label: 'SRP Roosevelt Lake Live Storage'
    }
  };
  if (damUrls[id]) return damUrls[id];

  // Fuzzy match reservoir/dam names
  if (name.includes('powell')) return exactResUrls.lake_powell;
  if (name.includes('mead')) return exactResUrls.lake_mead;
  if (name.includes('flaming gorge')) return exactResUrls.flaming_gorge;
  if (name.includes('navajo')) return exactResUrls.navajo_reservoir;
  if (name.includes('mohave')) return exactResUrls.lake_mohave;
  if (name.includes('blue mesa')) return exactResUrls.blue_mesa;
  if (name.includes('havasu')) return exactResUrls.lake_havasu;
  if (name.includes('dillon')) return exactResUrls.dillon_reservoir;
  if (name.includes('granby')) return exactResUrls.lake_granby;
  if (name.includes('green mountain')) return exactResUrls.green_mountain;
  if (name.includes('homestake')) return exactResUrls.homestake_reservoir;

  return null;
}

function formatPortalHtml(portal, accentColor = '#2b5c8f') {
  if (!portal) return '';
  return `
    <div style="margin-top:8px; padding-top:6px; border-top:1px solid #cfc8ba; font-size:11px; line-height:1.4;">
      <span style="color:#5c5346; font-weight:600;">Data Portal:</span> 
      <a href="${portal.url}" target="_blank" rel="noopener" style="color:${accentColor}; text-decoration:none; font-weight:700; display:inline-flex; align-items:center; gap:2px;">
        ${portal.label} <span style="font-size:10px;">↗</span>
      </a>
    </div>
  `;
}

