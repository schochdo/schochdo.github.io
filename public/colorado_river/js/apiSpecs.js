// Tabbed Popup Formatting & Live API Code Snippet Builders
function switchPopupTab(tabName, btn) {
  const container = btn?.closest('.custom-popup-body');
  if (!container) return;
  container.querySelectorAll('.popup-tab-btn').forEach(b => {
    b.classList.remove('active');
    b.style.fontWeight = '500';
    b.style.borderBottom = '2px solid transparent';
    b.style.color = '#5c5346';
  });
  btn.classList.add('active');
  btn.style.fontWeight = '700';
  btn.style.borderBottom = '2px solid #2b5c8f';
  btn.style.color = '#2b5c8f';
  const dataPane = container.querySelector('.popup-pane-data');
  const codePane = container.querySelector('.popup-pane-code');
  if (dataPane) dataPane.style.display = tabName === 'data' ? 'block' : 'none';
  if (codePane) codePane.style.display = tabName === 'code' ? 'block' : 'none';
}
window.switchPopupTab = switchPopupTab;

function copyPopupCode(btn, ev) {
  if (ev) ev.stopPropagation();
  const container = btn.closest('.popup-pane-code') || btn.closest('.popup-code-box') || btn.closest('.code-snippet-box');
  const codeEl = container?.querySelector('pre code');
  if (!codeEl) return;
  const text = codeEl.innerText;
  navigator.clipboard.writeText(text).then(() => {
    const orig = btn.textContent;
    btn.textContent = 'Copied';
    btn.classList.add('is-copied');
    btn.style.color = '#2f5744';
    btn.style.background = '#eaece6';
    btn.style.borderColor = '#9cb0a4';
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove('is-copied');
      btn.style.color = '';
      btn.style.background = '';
      btn.style.borderColor = '';
    }, 1800);
  });
}
const copySnippetCode = copyPopupCode;

function formatTabbedPopup({ dataHtml, codeTitle, endpointUrl, endpointLabel, pythonCode, notes }) {
  if (!pythonCode) {
    return `
      <div class="custom-popup-body popup-single-card" onclick="event.stopPropagation()" onmousedown="event.stopPropagation()" style="font-family:'Inter',sans-serif; min-width:240px; max-width:320px; border-radius:3px;">
        <div class="popup-pane-data">
          ${dataHtml}
        </div>
      </div>
    `;
  }
  const cleanCode = pythonCode.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `
    <div class="custom-popup-body" onclick="event.stopPropagation()" onmousedown="event.stopPropagation()" style="font-family:'Inter',sans-serif; min-width:250px; max-width:320px; border-radius:2px;">
      <div style="display:flex; border-bottom:1px solid #cfc8ba; margin-bottom:8px;">
        <button class="popup-tab-btn active" onclick="switchPopupTab('data', this)" style="background:none; border:none; border-bottom:2px solid #2b5c8f; padding:4px 10px; font-size:11px; font-weight:700; color:#2b5c8f; cursor:pointer;">Data</button>
        <button class="popup-tab-btn" onclick="switchPopupTab('code', this)" style="background:none; border:none; border-bottom:2px solid transparent; padding:4px 10px; font-size:11px; font-weight:500; color:#5c5346; cursor:pointer;">API / Python</button>
      </div>
      <div class="popup-pane-data">
        ${dataHtml}
      </div>
      <div class="popup-pane-code" style="display:none;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px;">
          <div style="font-size:11px; font-weight:700; color:#0f172a;">${codeTitle || 'Python Query'}</div>
          <button class="popup-copy-btn" onclick="copyPopupCode(this, event)" style="background:#ffffff; border:1px solid #cfc8ba; color:#4f463a; font-size:9.5px; border-radius:2px; padding:2px 7px; cursor:pointer; font-weight:600; flex-shrink:0;">Copy</button>
        </div>
        ${notes ? `<div style="font-size:10.5px; color:#5c5346; margin-bottom:6px; line-height:1.35;">${notes}</div>` : ''}
        <div class="popup-code-box" style="background:#f2ede2; border:1px solid #cfc8ba; border-radius:2px; padding:8px; overflow:hidden;">
          <pre style="margin:0; font-family:ui-monospace,Menlo,monospace; font-size:10.5px; color:#0f172a; line-height:1.4; max-height:160px; overflow-y:auto; white-space:pre-wrap; padding-right:4px;"><code>${cleanCode}</code></pre>
        </div>
        ${endpointUrl ? `<div style="margin-top:6px; font-size:10px; color:#5c5346; word-break:break-all;"><strong style="color:#4f463a;">Endpoint:</strong> <a href="${endpointUrl}" target="_blank" rel="noopener" style="color:#2b5c8f; text-decoration:none; font-weight:600;">${endpointLabel || 'REST API URL'} ↗</a></div>` : ''}
      </div>
    </div>
  `;
}

function buildUsbrHourlyApiSpec(damKey, displayName) {
  const key = String(damKey || '').toLowerCase();
  let cfg = null;
  if (key.includes('hoover')) {
    cfg = { title: displayName || 'Hoover Dam (Lake Mead)', relIdx: 2, elevIdx: 1, poolName: 'Lake Mead' };
  } else if (key.includes('davis')) {
    cfg = { title: displayName || 'Davis Dam (Lake Mohave)', relIdx: 5, elevIdx: 3, poolName: 'Lake Mohave' };
  } else if (key.includes('parker')) {
    cfg = { title: displayName || 'Parker Dam (Lake Havasu)', relIdx: 8, elevIdx: 6, poolName: 'Lake Havasu' };
  }
  if (!cfg) return null;
  const safeTitle = String(cfg.title).replace(/["\\]/g, '');
  const endpointUrl = 'https://www.usbr.gov/lc/region/g4000/hourly/hourly.html';
  return {
    codeTitle: safeTitle,
    endpointUrl,
    endpointLabel: 'USBR Hourly Feed',
    notes: 'USBR Lower Colorado River Hourly Operations teletype feed.',
    pythonCode: `import re
import requests

# USBR Lower Colorado River Hourly Operations
url = "${endpointUrl}"
text = requests.get(url, timeout=10).text.split("PAGE 2")[0]
pattern = r"^\\s*(\\d{4}-\\d{4})\\s+([\\d.]+)\\s+(\\d+)\\s+([\\d.]+)\\s+([\\d.]+)\\s+(\\d+)\\s+([\\d.]+)\\s+([\\d.]+)\\s+(\\d+)"
rows = re.findall(pattern, text, re.MULTILINE)
latest = rows[-1]
print(f"${safeTitle} ({latest[0]}): {int(latest[${cfg.relIdx}]):,} cfs release | ${cfg.poolName} {latest[${cfg.elevIdx}]} ft")`
  };
}

function buildReservoirApiSpec(res) {
  if (!res || !res.id) return null;
  const cleanName = String(res.name || 'Reservoir').replace(/["\\]/g, '');
  const USBR_CSV_MAP = {
    lake_powell: '919',
    lake_mead: '921',
    flaming_gorge: '917',
    navajo_reservoir: '920',
    blue_mesa: '913'
  };
  const USGS_RES_MAP = {
    lake_mohave: '09422500',
    lake_havasu: '09427500'
  };
  const CDWR_RES_MAP = {
    lake_granby: 'GRARESCO',
    dillon_reservoir: 'DILRESCO',
    green_mountain: 'GRERESCO',
    homestake_reservoir: 'HOMRESCO'
  };

  const usbrId = USBR_CSV_MAP[res.id];
  if (usbrId) {
    const endpointUrl = `https://www.usbr.gov/uc/water/hydrodata/reservoir_data/${usbrId}/csv/17.csv`;
    return {
      codeTitle: cleanName,
      endpointUrl,
      endpointLabel: 'USBR HydroData CSV',
      notes: 'USBR HydroData CSV feeds (17.csv = storage AF, 49.csv = elevation ft).',
      pythonCode: `import requests

# USBR HydroData CSV (17 = Storage AF, 49 = Elevation ft)
base = "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/${usbrId}/csv"
stor_row = requests.get(f"{base}/17.csv", timeout=10).text.strip().splitlines()[-1].split(",")
elev_row = requests.get(f"{base}/49.csv", timeout=10).text.strip().splitlines()[-1].split(",")
print(f"${cleanName} ({stor_row[0]}): {float(stor_row[1]):,.0f} AF | {float(elev_row[1]):,.2f} ft")`
    };
  }

  const usgsId = USGS_RES_MAP[res.id];
  if (usgsId) {
    const endpointUrl = `https://waterservices.usgs.gov/nwis/iv/?sites=${usgsId}&parameterCd=00054&format=json`;
    return {
      codeTitle: `USGS Reservoir #${usgsId}`,
      endpointUrl,
      endpointLabel: 'USGS REST API',
      notes: 'USGS NWIS instantaneous reservoir storage contents (parameter 00054, AF).',
      pythonCode: `import requests

# USGS Instantaneous Values (IV) API — Reservoir Storage (00054)
url = "https://waterservices.usgs.gov/nwis/iv/"
params = {
    "sites": "${usgsId}",  # ${cleanName}
    "parameterCd": "00054",  # Reservoir storage (AF)
    "format": "json"
}
res = requests.get(url, params=params, timeout=10).json()
val = res["value"]["timeSeries"][0]["values"][0]["value"][-1]
print(f"${cleanName}: {float(val['value']):,.0f} AF at {val['dateTime']}")`
    };
  }

  const cdwrAbbrev = CDWR_RES_MAP[res.id];
  if (cdwrAbbrev) {
    const endpointUrl = `https://dwr.state.co.us/Tools/Stations/${cdwrAbbrev}`;
    return {
      codeTitle: `Colorado DWR: ${cdwrAbbrev}`,
      endpointUrl,
      endpointLabel: `CDSS Station Portal (${cdwrAbbrev})`,
      notes: 'Colorado DWR HydroBase daily reservoir storage accounting. Unauthenticated REST API queries are capped at 600,000 rows/day per IP; register a free apiKey at dwr.state.co.us/Rest/GET/Help for high-volume pulls.',
      pythonCode: `import requests

# Colorado DWR HydroBase REST API v2 — Daily Reservoir Storage
url = "https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrytimeseriesday/"
params = {
    "abbrev": "${cdwrAbbrev}",  # ${cleanName}
    "parameter": "STORAGE",
    "format": "json"
}
res = requests.get(url, params=params, timeout=10).json()
latest = res["ResultList"][-1]
print(f"${cleanName}: {float(latest['measValue']):,.0f} {latest['measUnit']} on {latest['measDate'][:10]}")`
    };
  }

  return null;
}

function buildCdwrTunnelApiSpec(abbrev, displayName, notes) {
  if (!abbrev) return null;
  const cleanName = String(displayName || abbrev).replace(/["\\]/g, '');
  const endpointUrl = `https://dwr.state.co.us/Tools/Stations/${encodeURIComponent(abbrev)}?params=DISCHRG`;
  return {
    codeTitle: `Colorado DWR: ${abbrev}`,
    endpointUrl,
    endpointLabel: `CDSS Station Portal (${abbrev})`,
    notes: notes || 'Colorado DWR HydroBase hourly surface water / diversion telemetry. Unauthenticated REST API queries are capped at 600,000 rows/day per IP.',
    pythonCode: `import requests

# Colorado DWR HydroBase REST API v2 — Hourly Discharge
url = "https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/telemetrytimeserieshour/"
params = {
    "abbrev": "${abbrev}",  # ${cleanName}
    "format": "json"
}
res = requests.get(url, params=params, timeout=10).json()
rows = [r for r in res["ResultList"] if r.get("parameter") == "DISCHRG"]
latest = rows[-1]
print(f"${cleanName}: {float(latest['measValue']):,.1f} cfs at {latest['measDate']}")`
  };
}

function buildUsgsFlowApiSpec(siteId, displayName, { isDaily = false, codeTitle = '', notes = '' } = {}) {
  if (!/^\d{8}$/.test(String(siteId || ''))) return null;
  const cleanName = String(displayName || `USGS #${siteId}`).replace(/["\\]/g, '');
  const svc = isDaily ? 'dv' : 'iv';
  const endpointUrl = `https://waterservices.usgs.gov/nwis/${svc}/?sites=${siteId}&parameterCd=00060&format=json`;
  return {
    codeTitle: codeTitle || `USGS Gauge #${siteId}`,
    endpointUrl,
    endpointLabel: 'USGS REST API',
    notes: notes || (isDaily ? 'USGS Daily Values (DV) discharge (parameter 00060, cfs).' : 'USGS Instantaneous Values (IV) discharge (parameter 00060, cfs).'),
    pythonCode: `import requests

# USGS NWIS ${isDaily ? 'Daily Values (DV)' : 'Instantaneous Values (IV)'} API
url = "https://waterservices.usgs.gov/nwis/${svc}/"
params = {
    "sites": "${siteId}",  # ${cleanName}
    "parameterCd": "00060",  # Streamflow discharge (cfs)
    "format": "json"
}
res = requests.get(url, params=params, timeout=10).json()
val = res["value"]["timeSeries"][0]["values"][0]["value"][-1]
print(f"${cleanName}: {float(val['value']):,.0f} cfs at {val['dateTime']}")`
  };
}

function buildDamApiSpec(d) {
  if (!d || !d.id) return null;
  const DAM_RES_MAP = {
    glen_canyon_dam: { id: 'lake_powell', name: 'Lake Powell (Glen Canyon Dam)' },
    flaming_gorge_dam: { id: 'flaming_gorge', name: 'Flaming Gorge Reservoir' },
    navajo_dam: { id: 'navajo_reservoir', name: 'Navajo Reservoir' },
    blue_mesa_dam: { id: 'blue_mesa', name: 'Blue Mesa Reservoir' },
    granby_dam: { id: 'lake_granby', name: 'Lake Granby' },
    dillon_dam: { id: 'dillon_reservoir', name: 'Dillon Reservoir' },
    green_mountain_dam: { id: 'green_mountain', name: 'Green Mountain Reservoir' },
    homestake_dam: { id: 'homestake_reservoir', name: 'Homestake Reservoir' }
  };
  if (d.id === 'hoover_dam' || d.id === 'davis_dam' || d.id === 'parker_dam') {
    return buildUsbrHourlyApiSpec(d.id, d.name);
  }
  if (DAM_RES_MAP[d.id]) {
    return buildReservoirApiSpec(DAM_RES_MAP[d.id]);
  }
  if (d.id === 'morelos_dam') {
    return buildUsgsFlowApiSpec('09522000', 'Morelos Dam / NIB', {
      isDaily: true,
      codeTitle: 'USGS / CILA Border #09522000',
      notes: '1944 Treaty delivery station above Morelos Dam (USGS #09522000).'
    });
  }
  return null;
}

