// Live USGS & CDWR Telemetry Refresh, Weight Scaling & Hydrology Merging
async function fetchLiveUSGS() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    // Exclude discontinued / dead stations: 09423000 (Davis Dam), 09427520 (Parker Dam), 09421500 (Hoover Dam), 09400000 (Winslow), 09307000 (Ouray dup)
    const siteList = "09034250,09058000,09070500,09085100,09095500,09163500,09180500,09380000,09402500,09404200,09429100,09429500,09211200,09217000,09234500,09261000,09315000,09260050,09306500,09302000,09285900,09288180,09128000,09152500,09180000,09355500,09364500,09365000,09368000,09379500,09085000,09070000,09057500,09382000,09402000,09415000,09426000,09466500,09469500,09474000,09512165,09514100,09519800,09520500,09498500,09511300,09527700,09379900,09422500,09427500,09010500,09046600,09050700,09080400,09114500,09166500,09169500,09188500,09209400,09251000,09272400,09502000,09506000,09510000,09342500,09037500,09041400,09033300,09149500,09260000,09304500,09314500,09328500,09333500,09337500,09384000,09403850,09404115,09406000,09419000,09471000".split(",");
    const chunks = [];
    for (let i = 0; i < siteList.length; i += 25) {
      chunks.push(siteList.slice(i, i + 25).join(","));
    }
    const responses = await Promise.all(chunks.map(async (chunk) => {
      const url = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${chunk}&parameterCd=00060,62614,00054&siteStatus=all`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
      if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
      return res.json();
    }));
    clearTimeout(timeoutId);
    const data = { value: { timeSeries: responses.flatMap(r => r?.value?.timeSeries || []) } };
    const siteNames = {
      // Mainstem USGS Gages
      "09010500": "Colorado River below Baker Gulch near Grand Lake, CO",
      "09034250": "Colorado River at Windy Gap near Granby, CO",
      "09058000": "Colorado River near Kremmling, CO",
      "09070500": "Colorado River near Dotsero, CO (Shoshone Call Gage)",
      "09085100": "Colorado River below Glenwood Springs, CO",
      "09095500": "Colorado River near Cameo, CO",
      "09163500": "Colorado River near CO-UT State Line",
      "09180500": "Colorado River near Cisco, UT",
      "09380000": "Colorado River at Lees Ferry, AZ",
      "09402500": "Colorado River near Grand Canyon, AZ (Phantom Ranch)",
      "09404200": "Colorado River above Diamond Creek near Peach Springs, AZ",
      "09429100": "Colorado River below Palo Verde Dam, AZ-CA",
      "09429500": "Colorado River below Imperial Dam, AZ-CA",
      // Major Upper Basin Tributaries
      "09188500": "Green River at Warren Bridge near Daniel, WY",
      "09209400": "Green River near La Barge, WY",
      "09211200": "Green River below Fontenelle Reservoir, WY",
      "09217000": "Green River near Green River, WY",
      "09234500": "Green River near Greendale, UT (Flaming Gorge Dam)",
      "09251000": "Yampa River near Maybell, CO",
      "09260050": "Yampa River at Deerlodge Park, CO",
      "09261000": "Green River near Jensen, UT (below Yampa)",
      "09272400": "Green River at Ouray, UT",
      "09304500": "White River near Meeker, CO",
      "09306500": "White River near Watson, UT",
      "09302000": "Duchesne River near Randlett, UT",
      "09285900": "Strawberry River at Pinnacles near Fruitland, UT",
      "09288180": "Strawberry River near Duchesne, UT",
      "09314500": "Price River at Woodside, UT",
      "09315000": "Green River at Green River, UT",
      "09328500": "San Rafael River near Green River, UT",
      "09333500": "Dirty Devil River near Hanksville, UT",
      "09337500": "Escalante River near Escalante, UT",
      "09114500": "Gunnison River near Gunnison, CO",
      "09128000": "Gunnison River below Gunnison Tunnel, CO",
      "09149500": "Uncompahgre River at Delta, CO",
      "09152500": "Gunnison River near Grand Junction, CO",
      "09166500": "Dolores River at Dolores, CO",
      "09169500": "Dolores River at Bedrock, CO",
      "09180000": "Dolores River near Cisco, UT",
      "09342500": "San Juan River at Pagosa Springs, CO",
      "09355500": "San Juan River near Archuleta, NM",
      "09364500": "Animas River at Farmington, NM",
      "09365000": "San Juan River at Farmington, NM",
      "09368000": "San Juan River at Shiprock, NM",
      "09379500": "San Juan River near Bluff, UT",
      // Headwaters & West Slope Tributaries
      "09033300": "Fraser River below Crooked Creek at Tabernash, CO",
      "09046600": "Blue River near Dillon, CO",
      "09050700": "Blue River below Dillon, CO",
      "09080400": "Fryingpan River near Ruedi, CO",
      "09085000": "Roaring Fork River at Glenwood Springs, CO",
      "09070000": "Eagle River below Gypsum, CO",
      "09057500": "Blue River below Green Mtn Reservoir, CO",
      "09037500": "Williams Fork near Parshall, CO",
      "09041400": "Muddy Creek below Wolford Mountain Reservoir, CO",
      "09260000": "Little Snake River near Lily, CO",
      // Grand Canyon, Desert & Lower Basin Tributaries
      "09382000": "Paria River at Lees Ferry, AZ",
      "09384000": "Little Colorado River above Lyman Lake near St. Johns, AZ",
      "09402000": "Little Colorado River near Cameron, AZ",
      "09403850": "Kanab Creek above mouth near Supai, AZ",
      "09404115": "Havasu Creek above mouth near Supai, AZ",
      "09406000": "Virgin River at Virgin, UT",
      "09415000": "Virgin River at Littlefield, AZ",
      "09419000": "Muddy River near Glendale, NV",
      "09426000": "Bill Williams River below Alamo Dam, AZ",
      "09471000": "San Pedro River at Charleston, AZ",
      "09466500": "Gila River at Calva, AZ (San Carlos Inflow)",
      "09469500": "Gila River below Coolidge Dam, AZ",
      "09474000": "Gila River at Kelvin, AZ",
      "09514100": "Gila River at Estrella Parkway near Goodyear, AZ",
      "09519800": "Gila River below Painted Rock Dam, AZ",
      "09520500": "Gila River near Dome, AZ",
      "09498500": "Salt River near Roosevelt, AZ",
      "09502000": "Salt River below Stewart Mountain Dam, AZ",
      "09512165": "Salt River at Priest Drive near Phoenix, AZ",
      "09506000": "Verde River near Camp Verde, AZ",
      "09510000": "Verde River below Bartlett Dam, AZ",
      "09511300": "Verde River near Scottsdale, AZ",
      // Major Conveyance Canal
      "09527700": "All-American Canal near Imperial Dam"
    };
    const streamflows = [];
    let aac = null;
    const reservoirs = {};
    const series = data?.value?.timeSeries || [];
    for (const ts of series) {
      const code = ts.sourceInfo.siteCode[0].value;
      const param = ts.variable.variableCode[0].value;
      const name = siteNames[code] || ts.sourceInfo.siteName;
      const lat = ts.sourceInfo.geoLocation.geogLocation.latitude;
      const lon = ts.sourceInfo.geoLocation.geogLocation.longitude;
      const vals = ts.values[0]?.value;
      if (vals && vals.length > 0) {
        const latest = vals[vals.length - 1];
        const val = parseFloat(latest.value);
        if (val >= 0) {
          const ageHours = (Date.now() - new Date(latest.dateTime).getTime()) / (1000 * 3600);
          const data_status = ageHours <= 6 ? 'live' : (ageHours <= 72 ? 'daily' : (ageHours <= 336 ? 'delayed' : 'offline'));
          const flow = data_status !== 'offline' ? val : null;

          if (code === "09527700" && param === "00060") {
            aac = { id: code, name, type: "diversion_canal", destination: "Imperial & Coachella Valleys", provider: "USGS", flow_cfs: flow, timestamp: latest.dateTime, age_hours: Math.round(ageHours * 10) / 10, data_status, lat, lon };
          } else if (code === "09379900") {
            // Lake Powell live elevation
            if (param === "62614") {
              reservoirs["lake_powell"] = { elevation_ft: Math.round(val * 10) / 10, timestamp: latest.dateTime };
            }
          } else if (code === "09422500") {
            // Lake Mohave
            if (!reservoirs["lake_mohave"]) reservoirs["lake_mohave"] = {};
            if (param === "00054") {
              reservoirs["lake_mohave"].storage_af = val;
              reservoirs["lake_mohave"].timestamp = latest.dateTime;
            } else if (param === "62614") {
              reservoirs["lake_mohave"].elevation_ft = Math.round(val * 10) / 10;
            }
          } else if (code === "09427500") {
            // Lake Havasu
            if (!reservoirs["lake_havasu"]) reservoirs["lake_havasu"] = {};
            if (param === "00054") {
              reservoirs["lake_havasu"].storage_af = val;
              reservoirs["lake_havasu"].timestamp = latest.dateTime;
            } else if (param === "62614") {
              reservoirs["lake_havasu"].elevation_ft = Math.round(val * 10) / 10;
            }
          } else if (siteNames[code] && param === "00060") {
            streamflows.push({
              id: code,
              name,
              type: "streamflow",
              provider: "USGS",
              flow_cfs: flow,
              timestamp: latest.dateTime,
              age_hours: Math.round(ageHours * 10) / 10,
              data_status,
              lat,
              lon
            });
          }
        }
      }
    }

    return { streamflows, aac, reservoirs };
  } catch (e) {
    clearTimeout(timeoutId);
    throw e;
  }
}

async function fetchLiveCDWR() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const abbrevs = "DILRESCO,GRARESCO,GRERESCO,HOMRESCO,ADATUNCO,MOFTUNCO,ROBTUNCO,BOUTUNCO,HOMTUNCO,TWITUNCO";
    const url = `https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrytimeserieshour/?format=json&abbrev=${abbrevs}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`CDWR HTTP ${res.status}`);
    const data = await res.json();
    const items = data?.ResultList || [];

    const tunnels = {};
    const reservoirs = {
      "dillon_reservoir": {},
      "lake_granby": {},
      "green_mountain": {},
      "homestake_reservoir": {}
    };

    const abbMap = {
      "DILRESCO": "dillon_reservoir",
      "GRARESCO": "lake_granby",
      "GRERESCO": "green_mountain",
      "HOMRESCO": "homestake_reservoir"
    };

    for (const item of items) {
      const abb = item.abbrev;
      const param = item.parameter;
      const dt = item.measDateTime || item.measDate;
      const val = parseFloat(item.measValue);
      if (isNaN(val)) continue;

      if (param === "DISCHRG" && ["ADATUNCO", "MOFTUNCO", "ROBTUNCO", "BOUTUNCO", "HOMTUNCO", "TWITUNCO"].includes(abb)) {
        tunnels[abb] = { flow_cfs: Math.max(0, Math.round(val * 10) / 10), timestamp: dt };
      } else if (abbMap[abb]) {
        const resId = abbMap[abb];
        if (param === "STORAGE") {
          reservoirs[resId].storage_af = Math.round(val);
          reservoirs[resId].timestamp = dt;
        } else if (param === "ELEV") {
          reservoirs[resId].elev_val = val;
        }
      }
    }
    return { tunnels, reservoirs };
  } catch (e) {
    clearTimeout(timeoutId);
    throw e;
  }
}

function computeRiverWeight(flowCfs, category) {
  if (!flowCfs || flowCfs <= 0) {
    return category === "mainstem" ? 4.4 : (category === "major_tributary" ? 3.2 : 2.4);
  }
  if (category === "mainstem") {
    return Math.round(Math.min(13.0, Math.max(4.4, 3.2 + Math.sqrt(flowCfs) * 0.085)) * 10) / 10;
  } else if (category === "major_tributary") {
    return Math.round(Math.min(8.0, Math.max(3.2, 2.4 + Math.sqrt(flowCfs) * 0.07)) * 10) / 10;
  } else {
    return Math.round(Math.min(4.8, Math.max(2.4, 1.8 + Math.sqrt(flowCfs) * 0.055)) * 10) / 10;
  }
}

function computeTunnelWeight(flowCfs) {
  // Proportional line width scaled with flow; minimum 2.5px so zero/low-flow tunnels are clearly visible and clickable
  if (!flowCfs || flowCfs <= 0) return 2.5;
  return Math.min(8.0, 2.5 + Math.sqrt(flowCfs) * 0.28);
}

function computeCanalWeight(flowCfs) {
  // Proportional square-root scaling matching our river & tunnel hydrology;
  // 2.2px minimum keeps shut-down/maintenance canals clearly visible and clickable
  if (!flowCfs || flowCfs <= 0) return 2.2;
  return Math.round(Math.min(7.5, Math.max(2.2, 1.8 + Math.sqrt(flowCfs) * 0.065)) * 10) / 10;
}

// 3-Tier Hydrologic Station Observation Resolver
function resolveStation(st) {
  if (!st) {
    return {
      flow_cfs: null,
      status: 'offline',
      timestamp: null,
      age_hours: 999999,
      source_label: 'Station Offline'
    };
  }
  const ts = st.timestamp || null;
  let age = st.age_hours;
  if (age == null && ts) {
    age = Math.max(0, (Date.now() - new Date(ts).getTime()) / (1000 * 3600));
  }
  age = age != null ? Math.round(age * 10) / 10 : 999999;
  
  const isMonthlyStation = st.id && ['09426650', '09522000'].includes(String(st.id));
  const maxAllowedAge = isMonthlyStation ? 1440 : 336;

  let status = st.data_status;
  if (!status) {
    if (age <= 6) status = 'live';
    else if (age <= 72) status = 'daily';
    else if (age <= maxAllowedAge) status = 'delayed';
    else status = 'offline';
  } else if (isMonthlyStation && status === 'offline' && age <= 1440 && st.flow_cfs != null) {
    status = 'delayed';
  }
  
  const rawFlow = st.flow_cfs;
  const isInvalidFlow = rawFlow == null || isNaN(rawFlow) || rawFlow < 0;
  
  if (status === 'offline' || isInvalidFlow || age > maxAllowedAge) {
    return {
      flow_cfs: null,
      status: 'offline',
      timestamp: ts,
      age_hours: age,
      source_label: String(st.id) === '09424150' ? 'Discontinued (2022)' : 'Telemetry Offline'
    };
  }
  
  let sourceLabel = 'USGS Gage';
  if (st.provider === 'USBR' || (st.id && String(st.id).startsWith('USBR'))) {
    sourceLabel = 'USBR Hourly Dam Release';
  } else if (st.provider === 'CDWR' || (st.id && String(st.id).endsWith('TUNCO'))) {
    sourceLabel = 'CDWR HydroBase';
  } else if (status === 'delayed') {
    sourceLabel = 'Delayed Feed';
  } else if (status === 'daily') {
    sourceLabel = 'USGS Daily Mean';
  }
  
  return {
    flow_cfs: rawFlow,
    status: status,
    timestamp: ts,
    age_hours: age,
    source_label: sourceLabel
  };
}

function applyLiveHydrology(riverNetwork, metrics) {
  if (!riverNetwork || !riverNetwork.features || !metrics) return;
  if (window.FlowReplayEngine && window.FlowReplayEngine.isOpen) return;
  
  const streamflows = metrics.streamflows || [];
  const byId = {};
  streamflows.forEach(s => { byId[s.id] = s; });

  const kremmling = byId["09058000"];
  const dotsero = byId["09070500"];
  const cameo = byId["09095500"];
  const stateLine = byId["09163500"];
  const cisco = byId["09180500"];
  const leesFerry = byId["09380000"];
  const paloVerde = byId["09429100"];

  const greenUpper = byId["09234500"];
  const greenJensen = byId["09261000"];
  const green = byId["09315000"];
  const yampa = byId["09260050"];
  const white = byId["09306500"];
  const duchesne = byId["09302000"];
  const gunnisonUpper = byId["09128000"];
  const gunnison = byId["09152500"];
  const dolores = byId["09180000"];
  const sanjuanUpper = byId["09355500"];
  const sanjuan = byId["09379500"];
  const animas = byId["09364500"];

  const roaringFork = byId["09085000"];
  const eagle = byId["09070000"];
  const blue = byId["09057500"];

  const littleColorado = byId["09402000"];
  const virgin = byId["09415000"];
  const billWilliams = byId["09426000"];
  const gilaKelvin = byId["09474000"];
  const gilaDome = byId["09520500"];
  const salt = byId["09498500"];
  const verde = byId["09511300"];

  // Key Monitoring Gauges
  const windyGap = byId["09034250"];
  const williamsForkGage = byId["09037500"];
  const muddyCreekGage = byId["09041400"];
  const glenwoodBelow = byId["09085100"];
  const fontenelle = byId["09211200"];
  const greenRiverWY = byId["09217000"];
  const greenOuray = byId["09307000"];
  const paria = byId["09382000"];
  const phantomRanch = byId["09402500"];
  const diamondCreek = byId["09404200"];
  const sanjuanFarmington = byId["09365000"];
  const sanjuanShiprock = byId["09368000"];
  const imperialTailrace = byId["09429500"];

  const headwatersBaker = byId["09010500"];
  const blueDillonIn = byId["09046600"];
  const blueDillonDam = byId["09050700"];
  const fryingpanRuedi = byId["09080400"];
  const gunnisonHead = byId["09114500"];
  const doloresDolores = byId["09166500"];
  const doloresBedrock = byId["09169500"];
  const greenDaniel = byId["09188500"];
  const greenLaBarge = byId["09209400"];
  const yampaMaybell = byId["09251000"];
  const greenOurayGage = byId["09272400"];
  const sanjuanPagosa = byId["09342500"];

  // USBR Lower Colorado Dam Hydroelectric Tailrace Releases
  const hooverDam = byId["USBR_HOOVER"] || byId["USBR-HOOVER"] || metrics.dam_releases?.hoover_dam;
  const davisDam = byId["USBR_DAVIS"] || byId["USBR-DAVIS"] || metrics.dam_releases?.davis_dam;
  const parkerDam = byId["USBR_PARKER"] || byId["USBR-PARKER"] || metrics.dam_releases?.parker_dam;

  const saltStewart = byId["09502000"];
  const verdeCamp = byId["09506000"];
  const verdeBartlett = byId["09510000"];
  const priceRiverGage = byId["09314500"];
  const sanRafaelGage = byId["09328500"];
  const dirtyDevilGage = byId["09333500"];
  const escalanteGage = byId["09337500"];
  const muddyRiverGage = byId["09419000"];
  const havasuCreekGage = byId["09404115"];
  const kanabCreekGage = byId["09403850"];
  const littleSnakeGage = byId["09260000"];
  const uncompahgreGage = byId["09149500"];
  const fraserGage = byId["09033300"];
  const sanPedroGage = byId["09471000"];

  const allById = { ...byId };
  (metrics.canals || []).forEach(c => { allById[c.id] = c; });
  (metrics.tunnels || []).forEach(t => { allById[t.id] = t; });
  if (hooverDam) { allById["USBR-HOOVER"] = hooverDam; allById["USBR_HOOVER"] = hooverDam; }
  if (davisDam) { allById["USBR-DAVIS"] = davisDam; allById["USBR_DAVIS"] = davisDam; }
  if (parkerDam) { allById["USBR-PARKER"] = parkerDam; allById["USBR_PARKER"] = parkerDam; }

  riverNetwork.features.forEach(f => {
    const p = f.properties;
    const r = p.reach;
    const cat = p.category || "minor_tributary";
    const rType = p.reach_type || "free_flowing";
    let flow = null;
    let status = "offline";
    let sourceLabel = "Station Offline";
    let gaugeInfo = p.notes || "";
    let timestamp = null;
    let gaugeId = p.gauge_id || null;
    let formulaNorm = null;
    let confluenceInfo = null;

    // 1. Deterministic flow & status resolution from reach_type / gauge_id / flow_formula
    if (rType === "submerged_path" || r.endsWith("_submerged_path")) {
      flow = 0;
      status = "submerged";
      sourceLabel = "Submerged River Channel (Impounded Pool)";
      gaugeInfo = p.notes || "Submerged river canyon bed impounded behind reservoir dam";
      gaugeId = null;
    } else if (rType === "ungaged") {
      flow = null;
      status = "ungaged";
      sourceLabel = "Ungaged Reach (No Active Streamgage)";
      gaugeInfo = p.notes || "No active streamgage inside this hydrologic control unit";
      gaugeId = null;
    } else if (Array.isArray(p.flow_formula) && p.flow_formula.length > 0) {
      let sumFlow = 0;
      let sumNorm = 0;
      let allValid = true;
      let allNormValid = true;
      let anyDelayed = false;
      let latestTs = null;
      for (const [sign, sid] of p.flow_formula) {
        const st = allById[sid];
        const res = resolveStation(st);
        if (res.flow_cfs == null || !Number.isFinite(Number(res.flow_cfs))) {
          allValid = false;
          break;
        }
        sumFlow += Number(sign) * Number(res.flow_cfs);
        if (res.status === "delayed") anyDelayed = true;
        if (!latestTs && res.timestamp) latestTs = res.timestamp;
        const n = getHistoricalNormal(sid);
        if (n && n > 0) {
          sumNorm += Number(sign) * Number(n);
        } else {
          allNormValid = false;
        }
      }
      gaugeId = null;
      if (allValid) {
        flow = Math.max(0, Math.round(sumFlow * 10) / 10);
        status = anyDelayed ? "delayed" : "live";
        timestamp = latestTs;
        sourceLabel = "Confluence Mass Balance";
        if (allNormValid && sumNorm > 0) formulaNorm = sumNorm;
      } else {
        flow = null;
        status = "offline";
        sourceLabel = "Station Offline (Incomplete Gages)";
      }
      gaugeInfo = p.notes || "Derived by confluence mass balance from adjacent gages";
    } else if (gaugeId && allById[gaugeId]) {
      const st = allById[gaugeId];
      const res = resolveStation(st);
      flow = res.flow_cfs;
      status = res.status;
      timestamp = res.timestamp || st.timestamp || null;
      if (r === "div_canal_alimentador_central" || r === "canal_alimentador_central") {
        sourceLabel = "1944 Mexican Water Treaty Delivery (CONAGUA / CILA)";
        gaugeInfo = "USGS #09522000 at Northerly International Boundary above Morelos Dam";
      } else if (String(gaugeId).startsWith("USBR")) {
        sourceLabel = res.status === "offline" ? "Station Offline" : "USBR Hourly Dam Release";
        gaugeInfo = st.name || p.notes || gaugeId;
      } else if (r === "lees_ferry") {
        sourceLabel = res.status === "offline" ? "Station Offline" : "USGS Gage (1922 Compact Divide)";
        gaugeInfo = "USGS #09380000 at Lees Ferry, AZ (Glen Canyon Release)";
      } else {
        sourceLabel = res.source_label;
        gaugeInfo = `USGS #${gaugeId} — ${st.name || p.name || ""}`.trim();
      }
    }

    // 2. Confluence Mass-Balance Breakdown Cards (only on post-confluence / post-diversion reaches)
    if (r === "colorado_windygap_kremmling" && flow != null && kremmling?.flow_cfs != null && blue?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Middle Park Mass Balance (Above Kremmling)",
        mainstem_upstream: { name: "Colorado near Kremmling (#09058000)", cfs: kremmling.flow_cfs },
        tributary: { name: "Blue River + Muddy Creek Diversions/Subtraction", cfs: Math.round((blue.flow_cfs || 0) + (muddyCreekGage?.flow_cfs || 0)) },
        is_diversion: true,
        downstream_gage: "Parshall to Kremmling"
      };
    } else if (r === "gore_canyon" && flow != null && blue?.flow_cfs != null) {
      const upParshall = Math.max(0, Math.round((kremmling?.flow_cfs || 0) - (blue.flow_cfs || 0) - (muddyCreekGage?.flow_cfs || 0)));
      confluenceInfo = {
        confluence_name: "Blue River & Muddy Creek Confluences at Kremmling",
        mainstem_upstream: { name: "Middle Park Mainstem", cfs: upParshall },
        tributary: { name: "Blue River + Muddy Creek", cfs: Math.round((blue.flow_cfs || 0) + (muddyCreekGage?.flow_cfs || 0)) },
        downstream_gage: "Gore Canyon (#09058000)"
      };
    } else if (r === "colorado_glenwood_canyon" && flow != null && kremmling?.flow_cfs != null && eagle?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Eagle River Confluence at Dotsero",
        mainstem_upstream: { name: "Gore Canyon (#09058000)", cfs: kremmling.flow_cfs },
        tributary: { name: "Eagle River (#09070000)", cfs: eagle.flow_cfs },
        downstream_gage: "Dotsero (#09070500)"
      };
    } else if (r === "glenwood_cameo" && flow != null && dotsero?.flow_cfs != null && roaringFork?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Roaring Fork Confluence at Glenwood Springs",
        mainstem_upstream: { name: "Glenwood Canyon (#09070500)", cfs: dotsero.flow_cfs },
        tributary: { name: "Roaring Fork River (#09085000)", cfs: roaringFork.flow_cfs },
        downstream_gage: "Below Glenwood Springs (#09085100)"
      };
    } else if (r === "colorado_stateline_cisco" && flow != null && cameo?.flow_cfs != null && gunnison?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Gunnison River Confluence at Grand Junction",
        mainstem_upstream: { name: "Colorado River at Cameo (#09095500)", cfs: cameo.flow_cfs },
        tributary: { name: "Gunnison River (#09152500)", cfs: gunnison.flow_cfs },
        downstream_gage: "CO-UT State Line (#09163500)"
      };
    } else if (r === "grand_valley_cisco" && flow != null && stateLine?.flow_cfs != null && dolores?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Dolores River Confluence near Dewey",
        mainstem_upstream: { name: "Colorado at State Line (#09163500)", cfs: stateLine.flow_cfs },
        tributary: { name: "Dolores River (#09180000)", cfs: dolores.flow_cfs },
        downstream_gage: "Cisco, UT (#09180500)"
      };
    } else if (r === "cataract_canyon" && flow != null && cisco?.flow_cfs != null && green?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Green River Confluence (Canyonlands)",
        mainstem_upstream: { name: "Colorado near Cisco (#09180500)", cfs: cisco.flow_cfs },
        tributary: { name: "Lower Green + San Rafael", cfs: Math.round(green.flow_cfs + (sanRafaelGage?.flow_cfs || 0)) },
        downstream_gage: "Cataract Canyon"
      };
    } else if (r === "marble_canyon" && flow != null && leesFerry?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Paria River Confluence at Lees Ferry",
        mainstem_upstream: { name: "Colorado at Lees Ferry (#09380000)", cfs: leesFerry.flow_cfs },
        tributary: { name: "Paria River (#09382000)", cfs: paria?.flow_cfs || 0 },
        downstream_gage: "Marble Canyon"
      };
    } else if (r === "grand_canyon" && flow != null && leesFerry?.flow_cfs != null && littleColorado?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Little Colorado River Confluence (Mile 61.5)",
        mainstem_upstream: { name: "Marble Canyon (Lees Ferry + Paria)", cfs: Math.round(leesFerry.flow_cfs + (paria?.flow_cfs || 0)) },
        tributary: { name: "Little Colorado River (#09402000)", cfs: littleColorado.flow_cfs },
        downstream_gage: "Phantom Ranch (#09402500)"
      };
    } else if (r === "grand_canyon_lower" && flow != null && phantomRanch?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Kanab & Havasu Confluences + Canyon Wave Transit",
        mainstem_upstream: { name: "Phantom Ranch (#09402500)", cfs: Math.round(phantomRanch.flow_cfs) },
        tributary: { name: "Kanab + Havasu Creeks", cfs: Math.round((kanabCreekGage?.flow_cfs || 0) + (havasuCreekGage?.flow_cfs || 0)) },
        downstream_gage: "Diamond Creek (#09404200)"
      };
    } else if (r === "lower_basin_parker_headgate" && flow != null && davisDam?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Lake Havasu Mass Balance & Parker Dam Release",
        mainstem_upstream: { name: "Davis Dam Release", cfs: Math.round(davisDam.flow_cfs) },
        tributary: { name: "CAP & CRA Diversions", cfs: Math.round((allById["09426650"]?.flow_cfs || 0) + (allById["09424150"]?.flow_cfs || 0)) },
        is_diversion: true,
        downstream_gage: "Parker Dam"
      };
    } else if (r === "lower_basin_imperial_gila" && flow != null && paloVerde?.flow_cfs != null && allById["09527700"]?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Imperial Dam Diversion & Residual Channel Flow",
        mainstem_upstream: { name: "Below Palo Verde Dam (#09429100)", cfs: Math.round(paloVerde.flow_cfs) },
        tributary: { name: "All-American Canal Diversion (#09527700)", cfs: Math.round(allById["09527700"].flow_cfs) },
        is_diversion: true,
        downstream_gage: "Below Imperial Dam (#09429500)"
      };
    } else if (r === "lower_basin_above_morelos" && flow != null && imperialTailrace?.flow_cfs != null && gilaDome?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Gila River Confluence above Morelos Dam",
        mainstem_upstream: { name: "Colorado below Imperial (#09429500)", cfs: imperialTailrace.flow_cfs },
        tributary: { name: "Gila River near Dome (#09520500)", cfs: gilaDome.flow_cfs },
        downstream_gage: "Above Morelos Dam"
      };
    } else if (r === "green_middle" && flow != null && greenUpper?.flow_cfs != null && yampa?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Yampa River Confluence at Echo Park",
        mainstem_upstream: { name: "Upper Green (#09234500)", cfs: greenUpper.flow_cfs },
        tributary: { name: "Yampa River (#09260050)", cfs: yampa.flow_cfs },
        downstream_gage: "Jensen, UT (#09261000)"
      };
    } else if (r === "green_ouray_desolation" && flow != null && greenOurayGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "White & Duchesne Confluences at Ouray",
        mainstem_upstream: { name: "Green at Ouray (#09272400)", cfs: greenOurayGage.flow_cfs },
        tributary: { name: "White + Duchesne Rivers", cfs: Math.round((white?.flow_cfs || 0) + (duchesne?.flow_cfs || 0)) },
        downstream_gage: "Desolation Canyon"
      };
    } else if (r === "green_gray_to_sanrafael" && flow != null && greenOurayGage?.flow_cfs != null && priceRiverGage?.flow_cfs != null) {
      const desoFlow = Math.round(greenOurayGage.flow_cfs + (white?.flow_cfs || 0) + (duchesne?.flow_cfs || 0));
      confluenceInfo = {
        confluence_name: "Price River Confluence (Below Gray Canyon)",
        mainstem_upstream: { name: "Green River (Desolation Canyon)", cfs: desoFlow },
        tributary: { name: "Price River (#09314500)", cfs: priceRiverGage.flow_cfs },
        downstream_gage: "Green River, UT (#09315000)"
      };
    } else if (r === "green_river" && flow != null && green?.flow_cfs != null && sanRafaelGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "San Rafael River Confluence",
        mainstem_upstream: { name: "Green River, UT (#09315000)", cfs: green.flow_cfs },
        tributary: { name: "San Rafael River (#09328500)", cfs: sanRafaelGage.flow_cfs },
        downstream_gage: "Labyrinth Canyon"
      };
    } else if (r === "gunnison_river" && flow != null && gunnisonUpper?.flow_cfs != null && uncompahgreGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Uncompahgre River Confluence at Delta",
        mainstem_upstream: { name: "Upper Gunnison (#09128000)", cfs: gunnisonUpper.flow_cfs },
        tributary: { name: "Uncompahgre River (#09149500)", cfs: uncompahgreGage.flow_cfs },
        downstream_gage: "Grand Junction (#09152500)"
      };
    } else if (r === "yampa_river" && flow != null && yampaMaybell?.flow_cfs != null && littleSnakeGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Little Snake River Confluence (Dinosaur NM)",
        mainstem_upstream: { name: "Upper Yampa (#09251000)", cfs: yampaMaybell.flow_cfs },
        tributary: { name: "Little Snake River (#09260000)", cfs: littleSnakeGage.flow_cfs },
        downstream_gage: "Deerlodge Park (#09260050)"
      };
    } else if (r === "sanjuan_farmington_shiprock" && flow != null && sanjuanUpper?.flow_cfs != null && animas?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Animas River Confluence at Farmington",
        mainstem_upstream: { name: "Upper San Juan (#09355500)", cfs: sanjuanUpper.flow_cfs },
        tributary: { name: "Animas River (#09364500)", cfs: animas.flow_cfs },
        downstream_gage: "Farmington, NM (#09365000)"
      };
    } else if (r === "salt_verde_granitereef" && flow != null && saltStewart?.flow_cfs != null && verde?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Verde & Salt River Confluence (Above Granite Reef)",
        mainstem_upstream: { name: "Salt below Stewart Mtn (#09502000)", cfs: saltStewart.flow_cfs },
        tributary: { name: "Verde near Scottsdale (#09511300)", cfs: verde.flow_cfs },
        downstream_gage: "Above Granite Reef Dam"
      };
    } else if (r === "salt_river" && flow != null && saltStewart?.flow_cfs != null && verde?.flow_cfs != null) {
      const aboveGr = Math.round(saltStewart.flow_cfs + verde.flow_cfs);
      confluenceInfo = {
        confluence_name: "Granite Reef Diversion Dam (SRP Canal Intakes)",
        mainstem_upstream: { name: "Combined Salt + Verde Inflow", cfs: aboveGr },
        tributary: { name: "Granite Reef Canal Diversions", cfs: Math.max(0, aboveGr - Math.round(flow)) },
        is_diversion: true,
        downstream_gage: "Priest Drive, Phoenix (#09512165)"
      };
    } else if (r === "gila_river" && flow != null && allById["09469500"]?.flow_cfs != null && sanPedroGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "San Pedro River Confluence at Winkelman",
        mainstem_upstream: { name: "Gila below Coolidge Dam (#09469500)", cfs: allById["09469500"].flow_cfs },
        tributary: { name: "San Pedro River (#09471000)", cfs: sanPedroGage.flow_cfs },
        downstream_gage: "Kelvin, AZ (#09474000)"
      };
    } else if (r === "gila_salt_paintedrock" && flow != null && gilaKelvin?.flow_cfs != null && allById["09512165"]?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Salt & Gila River Confluence (Avondale / Goodyear)",
        mainstem_upstream: { name: "Gila at Kelvin (#09474000)", cfs: gilaKelvin.flow_cfs },
        tributary: { name: "Salt at Priest Dr (#09512165)", cfs: allById["09512165"].flow_cfs },
        downstream_gage: "Estrella Pkwy, Goodyear (#09514100)"
      };
    } else if (r === "virgin_overton_arm" && flow != null && virgin?.flow_cfs != null && muddyRiverGage?.flow_cfs != null) {
      confluenceInfo = {
        confluence_name: "Muddy & Virgin River Confluence (Overton Arm)",
        mainstem_upstream: { name: "Virgin at Littlefield (#09415000)", cfs: virgin.flow_cfs },
        tributary: { name: "Muddy near Glendale (#09419000)", cfs: muddyRiverGage.flow_cfs },
        downstream_gage: "Lake Mead Overton Arm"
      };
    }

    p.gauge_id = gaugeId;
    p.flow_cfs = flow;
    p.status = status;
    p.source_label = sourceLabel;
    p.gauge_info = gaugeInfo;
    p.confluence_info = confluenceInfo;
    if (timestamp) p.timestamp = timestamp;

    if (rType === "submerged_path" || r.endsWith("_submerged_path")) {
      p.weight = 1.8;
      p.hist_normal_cfs = null;
      p.health_pct = null;
      p.health_color = '#0369a1';
      p.health_label = 'Submerged River Channel';
    } else if (rType === "ungaged" || status === "ungaged") {
      p.weight = 2.2;
      p.hist_normal_cfs = null;
      p.health_pct = null;
      p.health_color = '#648299';
      p.health_label = 'Ungaged Reach';
    } else if (rType === "canal" || r === "div_canal_alimentador_central") {
      p.weight = computeCanalWeight(flow);
      p.hist_normal_cfs = null;
      p.health_pct = null;
      p.health_color = '#0284c7';
      p.health_label = '1944 Treaty Delivery';
    } else if (status === 'dry' || (flow === 0 && r.includes('delta'))) {
      p.weight = 2.0;
      p.hist_normal_cfs = null;
      p.health_pct = null;
      p.health_color = '#94a3b8';
      p.health_label = 'Dry Riverbed';
    } else if (status === 'offline' || flow == null) {
      p.weight = 2.0;
      p.hist_normal_cfs = gaugeId ? getHistoricalNormal(gaugeId) : null;
      p.health_pct = null;
      p.health_color = '#94a3b8';
      p.health_label = 'Station Offline';
    } else {
      p.weight = computeRiverWeight(flow, cat);
      const norm = gaugeId ? getHistoricalNormal(gaugeId) : formulaNorm;
      if (norm && norm > 0) {
        const pct = Math.round((flow / norm) * 100);
        p.hist_normal_cfs = norm;
        p.health_pct = pct;
        p.health_color = flowHealthColor(pct);
        p.health_label = flowHealthLabel(pct);
      } else {
        p.hist_normal_cfs = null;
        f.properties.health_pct = null;
        f.properties.health_color = '#0284c7';
        f.properties.health_label = 'Baseline';
      }
    }
  });

  if (map && map.getSource('rivers')) {
    map.getSource('rivers').setData(riverNetwork);
  }

  const isTransBasinTunnel = (t) => Boolean(t && (t.conduit_type === 'tunnel' || (t.id && t.id.endsWith("TUNCO"))));

  // Update canals source with live observations & offline status
  if (map && map.getSource('canals') && cachedGeography?.tunnels) {
    const updatedCanals = cachedGeography.tunnels.filter(t => !isTransBasinTunnel(t)).map(t => {
      const metric = metrics?.canals?.find(m => m.id === t.id) || (metrics?.streamflows?.find(s => s.id === t.id));
      const isDead = metric?.data_status === 'offline' || metric?.flow_cfs == null;
      const flow = isDead ? null : metric.flow_cfs;
      const status = metric?.data_status || (isDead ? 'offline' : 'live');
      const timestamp = metric?.timestamp || t.timestamp || null;
      const weight = computeCanalWeight(flow);
      return {
        type: 'Feature',
        properties: {
          ...t,
          flow_cfs: flow,
          weight: weight,
          data_status: status,
          status: status,
          timestamp: timestamp,
          age_hours: metric?.age_hours
        },
        geometry: { type: 'LineString', coordinates: t.coords }
      };
    });
    map.getSource('canals').setData({ type: 'FeatureCollection', features: updatedCanals });
  }

  // If flow health layer is currently enabled, re-apply styling
  const isFlowHealthActive = document.getElementById('toggle-flow-health')?.checked ?? false;
  if (isFlowHealthActive) {
    toggleFlowHealthLayer(true);
  }

  if (map && map.getSource('tunnels') && cachedGeography?.tunnels) {
    const updatedTunnelFeats = cachedGeography.tunnels.filter(isTransBasinTunnel).map(t => {
      const metric = metrics?.tunnels?.find(m => m.id === t.id);
      const hasLive = Boolean(metric);
      const flow = hasLive ? metric.flow_cfs : (t.flow_cfs ?? null);
      return {
        type: 'Feature',
        properties: {
          ...t,
          has_live_telemetry: hasLive,
          flow_cfs: flow,
          capacity_cfs: t.capacity_cfs || 1020,
          timestamp: metric ? metric.timestamp : null
        },
        geometry: { type: 'LineString', coordinates: t.coords }
      };
    });
    map.getSource('tunnels').setData({ type: 'FeatureCollection', features: updatedTunnelFeats });
  }

  if (map && map.getSource('tunnel-portals') && cachedGeography?.tunnels) {
    const updatedPortals = [];
    cachedGeography.tunnels.filter(isTransBasinTunnel).forEach(t => {
      const metric = metrics?.tunnels?.find(m => m.id === t.id);
      const hasLive = Boolean(metric);
      const flow = hasLive ? metric.flow_cfs : (t.flow_cfs ?? null);
      if (t.coords && t.coords.length >= 2) {
        updatedPortals.push({
          type: 'Feature',
          properties: {
            ...t,
            has_live_telemetry: hasLive,
            flow_cfs: flow,
            capacity_cfs: t.capacity_cfs || 1020,
            portal_name: `Basin Intake (${t.from})`,
            portal_type: 'intake'
          },
          geometry: { type: 'Point', coordinates: t.coords[0] }
        });
        updatedPortals.push({
          type: 'Feature',
          properties: {
            ...t,
            has_live_telemetry: hasLive,
            flow_cfs: flow,
            capacity_cfs: t.capacity_cfs || 1020,
            portal_name: `Out-of-Basin Outlet (${t.to})`,
            portal_type: 'outlet'
          },
          geometry: { type: 'Point', coordinates: t.coords[t.coords.length - 1] }
        });
      }
    });
    map.getSource('tunnel-portals').setData({ type: 'FeatureCollection', features: updatedPortals });
  }

  ensurePointLayersOnTop();
}

async function loadData(forceLive = false) {
  const syncElem = document.getElementById("sync-time");
  try {
    const t = Date.now();
    
    // 1. Fetch metrics snapshot immediately (17 KB - instant)
    const metricsRes = await fetch(`./data/latest_metrics.json?t=${t}`);
    const metrics = await metricsRes.json();
    if (metrics.reservoirs && Array.isArray(metrics.reservoirs)) {
      const getCap = r => Number(r.capacity_af) || (r.storage_af && r.capacity_pct ? (r.storage_af / (r.capacity_pct / 100)) : 0) || 0;
      metrics.reservoirs.sort((a, b) => {
        const catA = a.category === 'front_range' ? 1 : 0;
        const catB = b.category === 'front_range' ? 1 : 0;
        if (catA !== catB) return catA - catB;
        return getCap(b) - getCap(a);
      });
    }
    cachedMetrics = metrics;
    activeMetrics = metrics;
    window.cachedMetrics = metrics;
    window.activeMetrics = metrics;
    populateTelemetryTable(metrics);
    updateSidebar(metrics);
    const initialDateStr = formatTimestamp(metrics.fetched_at);
    if (syncElem) syncElem.textContent = `Observation Snapshot (${initialDateStr})`;

    // Check if there was a pending station request while waiting for metrics
    if (window._pendingFocusStation) {
      const pStation = window._pendingFocusStation;
      window._pendingFocusStation = null;
      setTimeout(() => window.focusMapStation(pStation), 100);
    }

    // 2. Fetch static base geometries on first load (larger GeoJSON files)
    if (!cachedGeography || !cachedRiverNetwork || !cachedLakes) {
      const [geoRes, riverRes, lakesRes, powellContoursRes, normalsRes] = await Promise.all([
        fetch(`./data/geography.json?t=${t}`),
        fetch(`./data/river_network.json?t=${t}`),
        fetch(`./data/lakes.geojson?t=${t}`),
        fetch(`./data/powell_contours.geojson?t=${t}`).catch(() => null),
        fetch(`./data/historical_normals.json?t=${t}`).catch(() => null)
      ]);
      cachedGeography = await geoRes.json();
      cachedRiverNetwork = await riverRes.json();
      window.cachedRiverNetwork = cachedRiverNetwork;
      cachedLakes = await lakesRes.json();
      if (powellContoursRes && powellContoursRes.ok) {
        cachedPowellContours = await powellContoursRes.json();
      }
      if (normalsRes && normalsRes.ok) {
        cachedNormals = await normalsRes.json();
        window.cachedNormals = cachedNormals;
      }
    }

    // 3. Render map layers as soon as MapLibre style is loaded
    const renderLayersIfMapReady = () => {
      if (!map) return;
      if (cachedGeography && cachedRiverNetwork && cachedLakes) {
        renderGeography(cachedGeography, cachedRiverNetwork, cachedLakes, cachedPowellContours);
      }
      applyLiveHydrology(cachedRiverNetwork, metrics);
      renderMetrics(metrics);
      updatePowellActiveLayers(metrics);
      renderFlowHealthLayer(cachedRiverNetwork, metrics);
      updateBadgePlacements();
      ensurePointLayersOnTop();
      if (window.FlowReplayEngine && typeof window.FlowReplayEngine.init === 'function') {
        window.FlowReplayEngine.init(map, metrics, cachedNormals);
      }
    };

    if (map && map.isStyleLoaded && map.isStyleLoaded()) {
      renderLayersIfMapReady();
    } else if (map && map.once) {
      map.once('load', renderLayersIfMapReady);
    }

    // 4. In background (or when user clicks Reload), query live USGS & CDWR directly from browser
    Promise.allSettled([fetchLiveUSGS(), fetchLiveCDWR()]).then(results => {
      let anyUpdated = false;
      const [usgsRes, cdwrRes] = results;

      if (usgsRes.status === "fulfilled" && usgsRes.value) {
        const live = usgsRes.value;
        if (live.streamflows && live.streamflows.length > 0) {
          // Merge live streamflows into metrics without overwriting USBR dam releases
          const liveMap = {};
          live.streamflows.forEach(s => { liveMap[s.id] = s; });
          metrics.streamflows = (metrics.streamflows || []).map(s => liveMap[s.id] ? { ...s, ...liveMap[s.id] } : s);
          live.streamflows.forEach(s => {
            if (!metrics.streamflows.some(existing => existing.id === s.id)) {
              metrics.streamflows.push(s);
            }
          });
          anyUpdated = true;
        }
        if (live.aac) {
          const cIdx = (metrics.canals || []).findIndex(c => c.id === "09527700");
          if (cIdx !== -1) {
            metrics.canals[cIdx].flow_cfs = live.aac.flow_cfs;
            metrics.canals[cIdx].timestamp = live.aac.timestamp;
            anyUpdated = true;
          }
        }
        if (live.reservoirs) {
          for (const [rId, rData] of Object.entries(live.reservoirs)) {
            const rObj = (metrics.reservoirs || []).find(r => r.id === rId);
            if (rObj) {
              if (rData.storage_af !== undefined) {
                rObj.storage_af = rData.storage_af;
                if (rObj.capacity_af) {
                  rObj.capacity_pct = Number(((rObj.storage_af / rObj.capacity_af) * 100).toFixed(1));
                }
              }
              if (rData.elevation_ft !== undefined) {
                rObj.elevation_ft = rData.elevation_ft;
              }
              if (rData.timestamp) {
                rObj.timestamp = rData.timestamp;
              }
              anyUpdated = true;
            }
          }
        }
      }

      if (cdwrRes.status === "fulfilled" && cdwrRes.value) {
        const cdwr = cdwrRes.value;
        if (cdwr.tunnels) {
          for (const [tunId, tunData] of Object.entries(cdwr.tunnels)) {
            const tObj = (metrics.tunnels || []).find(t => t.id === tunId);
            if (tObj) {
              tObj.flow_cfs = tunData.flow_cfs;
              tObj.timestamp = tunData.timestamp;
              anyUpdated = true;
            }
          }
        }
        if (cdwr.reservoirs) {
          for (const [rId, rData] of Object.entries(cdwr.reservoirs)) {
            const rObj = (metrics.reservoirs || []).find(r => r.id === rId);
            if (rObj) {
              if (rData.storage_af !== undefined && rData.storage_af > 0) {
                rObj.storage_af = rData.storage_af;
                if (rObj.capacity_af) {
                  rObj.capacity_pct = Number(((rObj.storage_af / rObj.capacity_af) * 100).toFixed(1));
                }
              }
              if (rData.elev_val !== undefined) {
                const elev = rData.elev_val;
                const isStage = elev > 0 && elev < 500;
                if (isStage) {
                  rObj.stage_ft = Math.round(elev * 10) / 10;
                  if (rObj.full_pool_elev) {
                    rObj.elevation_ft = Math.round((rObj.full_pool_elev - (126.0 - elev)) * 10) / 10;
                    rObj.feet_below_full = Math.round((rObj.full_pool_elev - rObj.elevation_ft) * 10) / 10;
                  }
                } else if (elev > 500) {
                  rObj.elevation_ft = Math.round(elev * 10) / 10;
                  if (rObj.full_pool_elev) {
                    rObj.feet_below_full = Math.round((rObj.full_pool_elev - rObj.elevation_ft) * 10) / 10;
                  }
                }
              }
              if (rData.timestamp) {
                rObj.timestamp = rData.timestamp;
              }
              anyUpdated = true;
            }
          }
        }
      }

      if (anyUpdated) {
        metrics.fetched_at = new Date().toISOString();
        applyLiveHydrology(cachedRiverNetwork, metrics);
        renderMetrics(metrics);
        updateBadgePlacements();
        populateTelemetryTable(metrics);
        updateSidebar(metrics);
        const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (syncElem) syncElem.textContent = `Live Observations (Synced ${timeNow})`;
      }
    }).catch(liveErr => {
      console.warn("Live observation query fell back to snapshot:", liveErr);
    });

    // Check if URL or pending caller specified a station to fly to
    const urlParams = new URLSearchParams(window.location.search);
    const targetStation = urlParams.get('station') || window._pendingFocusStation;
    if (targetStation) {
      setTimeout(() => {
        if (typeof window.focusMapStation === 'function') {
          window.focusMapStation(targetStation);
        }
        window._pendingFocusStation = null;
      }, 700);
    }

  } catch (error) {
    console.error("Error loading water dashboard data:", error);
    if (syncElem) syncElem.textContent = "Observation Snapshot (Offline)";
  }
}

