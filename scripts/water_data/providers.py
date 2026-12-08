"""Live hydrologic telemetry providers (USGS NWIS, CDWR HydroBase, USBR HydroData & RiverOps)."""

import json
import os
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import requests

from water_data.stations_config import (
    CDWR_TUNNELS,
    FRONT_RANGE_RESERVOIRS,
    MONTHLY_USGS_SITES,
    USBR_UC_CSV_JOBS,
    USER_AGENT,
    USGS_DAILY_CANAL_SITES,
    USGS_STREAMFLOW_SITES,
)

_LAST_USBR_HOURLY = {}

def load_previous_snapshot():
    """Loads the existing latest_metrics.json to provide verified snapshots for Tier 2 fallbacks."""
    candidates = [
        "web/data/latest_metrics.json",
        "data/latest_metrics.json",
        "public/colorado_river/data/latest_metrics.json"
    ]
    for p in candidates:
        if os.path.exists(p):
            try:
                with open(p, "r") as f:
                    return json.load(f)
            except Exception:
                pass
    return {}

def parse_iso_datetime(dt_str):
    """Parses various ISO and date string formats into UTC datetime."""
    if not dt_str:
        return None
    try:
        dt = datetime.fromisoformat(dt_str)
        if dt.tzinfo is None:
            # Default Mountain Time (-07:00) if no tz specified
            dt = dt.replace(tzinfo=timezone(timedelta(hours=-7)))
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    try:
        dt = datetime.strptime(dt_str[:10], "%Y-%m-%d")
        dt = dt.replace(tzinfo=timezone(timedelta(hours=-7)))
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    return None

def compute_age_and_status(dt_str):
    """
    Computes age in hours from observation timestamp to now (UTC),
    and assigns the 3-tier hydrologic status:
      - 'live': <= 6 hours
      - 'daily': 6 < age <= 72 hours
      - 'delayed': 72 < age <= 336 hours (14 days)
      - 'offline': > 336 hours or unparseable
    """
    dt_utc = parse_iso_datetime(dt_str)
    if not dt_utc:
        return 999999.0, "offline"
    now_utc = datetime.now(timezone.utc)
    age_hours = max(0.0, (now_utc - dt_utc).total_seconds() / 3600.0)
    if age_hours <= 6.0:
        status = "live"
    elif age_hours <= 72.0:
        status = "daily"
    elif age_hours <= 336.0:
        status = "delayed"
    else:
        status = "offline"
    return round(age_hours, 1), status

def fetch_usbr_hourly_operations():
    """
    Extracts real-time Hoover Dam, Davis Dam, and Parker Dam releases and reservoir elevations
    directly from the USBR Lower Colorado River Hourly Operations feed.
    Scrapes https://www.usbr.gov/lc/region/g4000/hourly/hourly.html
    """
    url = "https://www.usbr.gov/lc/region/g4000/hourly/hourly.html"
    html_text = None
    try:
        r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=8)
        if r.status_code == 200:
            html_text = r.text
    except Exception:
        pass

    if not html_text:
        try:
            html_text = subprocess.check_output(
                ["curl", "-s", "--max-time", "8", url],
                stderr=subprocess.DEVNULL
            ).decode("utf-8")
        except Exception:
            pass

    if not html_text:
        return None

    # Parse report date: DAILY RIVER REPORT FOR MM-DD-YYYY
    report_date = None
    m_date = re.search(r'DAILY RIVER REPORT FOR\s+(\d{1,2})-(\d{1,2})-(\d{4})', html_text)
    if m_date:
        mo, da, yr = m_date.groups()
        report_date = f"{yr}-{int(mo):02d}-{int(da):02d}"
    else:
        report_date = datetime.now().strftime("%Y-%m-%d")

    latest = None
    for line in html_text.splitlines():
        if "PAGE 2" in line:
            break
        m = re.match(r'^\s*(\d{4}-\d{4})\s+([\d\.]+)\s+(\d+)\s+([\d\.]+)\s+([\d\.]+)\s+(\d+)\s+([\d\.]+)\s+([\d\.]+)\s+(\d+)', line)
        if m:
            time_slot, mead_el, hoover_rel, mohave_el, mohave_af, davis_rel, havasu_el, havasu_af, parker_rel = m.groups()
            elev_val = float(mead_el)
            if elev_val >= 890.0:
                end_hr = time_slot.split("-")[1]
                hr = int(end_hr[:2])
                mn = int(end_hr[2:])
                if hr == 24:
                    hr = 0
                iso_ts = f"{report_date}T{hr:02d}:{mn:02d}:00-07:00"
                age_hours, status = compute_age_and_status(iso_ts)
                latest = {
                    "timestamp": iso_ts,
                    "age_hours": age_hours,
                    "data_status": status,
                    "mead_elev": elev_val,
                    "hoover_rel": float(hoover_rel),
                    "mohave_elev": float(mohave_el),
                    "mohave_storage_af": float(mohave_af) * 1000.0,
                    "davis_rel": float(davis_rel),
                    "havasu_elev": float(havasu_el),
                    "havasu_storage_af": float(havasu_af) * 1000.0,
                    "parker_rel": float(parker_rel)
                }
    if latest:
        global _LAST_USBR_HOURLY
        _LAST_USBR_HOURLY.update(latest)
    return latest

def fetch_usgs_streamflow():
    """
    Fetches real-time streamflow (discharge in cfs) for all basin sentinel stations and major tributaries.
    Excludes discontinued/dead stations:
      - 09423000 (Davis Dam - discontinued Oct 2022; replaced by live USBR hourly operations)
      - 09427520 (Parker Dam - discontinued Sep 2006; replaced by live USBR hourly operations)
      - 09421500 (Hoover Dam - no instantaneous NWIS; provided by live USBR hourly operations)
      - 09400000 (Little Colorado nr Winslow - discontinued 2002; active station is 09402000 nr Cameron)
    """
    sites = USGS_STREAMFLOW_SITES
    site_ids = ",".join(sites.keys())
    url = f"https://waterservices.usgs.gov/nwis/iv/?format=json&sites={site_ids}&parameterCd=00060&siteStatus=all"
    
    results = []
    for attempt in range(3):
        try:
            response = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=14)
            if response.status_code == 200:
                data = response.json()
                for ts in data.get("value", {}).get("timeSeries", []):
                    code = ts["sourceInfo"]["siteCode"][0]["value"]
                    name = sites.get(code, ts["sourceInfo"]["siteName"])
                    lat = ts["sourceInfo"]["geoLocation"]["geogLocation"]["latitude"]
                    lon = ts["sourceInfo"]["geoLocation"]["geogLocation"]["longitude"]
                    values = ts["values"][0]["value"]
                    
                    if values:
                        valid_vals = [v for v in values if v.get("value") and v["value"] != "-999999"]
                        if valid_vals:
                            latest = valid_vals[-1]
                            val = float(latest["value"])
                            dt = latest["dateTime"]
                            age_hours, status = compute_age_and_status(dt)
                            flow = val if status != "offline" else None

                            if code == "09527700":
                                results.append({
                                    "id": code,
                                    "name": name,
                                    "type": "diversion_canal",
                                    "destination": "Imperial & Coachella Valleys",
                                    "provider": "USGS",
                                    "flow_cfs": flow,
                                    "timestamp": dt,
                                    "age_hours": age_hours,
                                    "data_status": status,
                                    "lat": lat,
                                    "lon": lon
                                })
                            else:
                                results.append({
                                    "id": code,
                                    "name": name,
                                    "type": "streamflow",
                                    "provider": "USGS",
                                    "flow_cfs": flow,
                                    "timestamp": dt,
                                    "age_hours": age_hours,
                                    "data_status": status,
                                    "lat": lat,
                                    "lon": lon
                                })
                if results:
                    break
        except Exception as e:
            print(f"Warning: USGS streamflow attempt {attempt+1} failed: {e}")
            import time
            time.sleep(1)
            
    return results


def fetch_usgs_daily():
    """
    Fetches Daily Values (DV) for infrastructure that doesn't report instantaneous flows.
    Strictly parses real observation timestamps and assigns scientifically defensible status:
      - 09424150 (Colorado River Aqueduct): Discontinued Sep 2022 -> offline, flow_cfs = None
      - 09426650 (Central Arizona Project): Published monthly -> delayed telemetry with true date
      - 09522000 (Canal Alimentador Central at Morelos Dam): International treaty accounting -> delayed telemetry
    """
    sites = USGS_DAILY_CANAL_SITES
    site_ids = ",".join(sites.keys())
    url = f"https://waterservices.usgs.gov/nwis/dv/?format=json&sites={site_ids}&parameterCd=00060&siteStatus=all"
    
    results = []
    for attempt in range(3):
        try:
            response = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=12)
            if response.status_code == 200:
                data = response.json()
                for ts in data.get("value", {}).get("timeSeries", []):
                    code = ts["sourceInfo"]["siteCode"][0]["value"]
                    name = sites.get(code, ts["sourceInfo"]["siteName"])
                    lat = ts["sourceInfo"]["geoLocation"]["geogLocation"]["latitude"]
                    lon = ts["sourceInfo"]["geoLocation"]["geogLocation"]["longitude"]
                    values = ts["values"][0]["value"]
                    
                    if values:
                        valid_vals = [v for v in values if v.get("value") and v["value"] != "-999999"]
                        if valid_vals:
                            latest = valid_vals[-1]
                            val = float(latest["value"])
                            dt = latest["dateTime"]
                            age_hours, status = compute_age_and_status(dt)
                            
                            # Treaty / Monthly regulatory accounting allowance (60-day cycle)
                            if code in MONTHLY_USGS_SITES and age_hours <= 1440.0:
                                status = "delayed"
                            
                            flow = val if status != "offline" else None
                            
                            if code == "09426650":
                                dest = "Phoenix & Tucson / Central Arizona"
                                c_name = "Central Arizona Project (CAP Aqueduct)"
                            elif code == "09522000":
                                dest = "Mexicali Valley Agriculture & Municipal Users (District 014)"
                                c_name = "Canal Alimentador Central (Central Feeder Canal)"
                                lat, lon = 32.7032, -114.7335  # Downstream on Canal Alimentador Central below Morelos Dam
                            else:
                                dest = "Los Angeles / Southern California"
                                c_name = "Colorado River Aqueduct"

                            results.append({
                                "id": code,
                                "name": c_name,
                                "type": "diversion_canal",
                                "destination": dest,
                                "provider": "USGS / CILA" if code == "09522000" else "USGS",
                                "flow_cfs": flow,
                                "timestamp": dt,
                                "age_hours": age_hours,
                                "data_status": status,
                                "lat": lat,
                                "lon": lon
                            })
                if results:
                    break
        except Exception as e:
            print(f"Warning: Failed to fetch DV data (attempt {attempt + 1}): {e}")
            import time
            time.sleep(1)

    # Fallback to previous verified snapshot if NWIS DV query failed (preserving 60-day monthly allowance)
    if not results:
        prev = load_previous_snapshot()
        for c in prev.get("canals", []):
            code = c.get("id")
            if code in sites:
                age_hours, status = compute_age_and_status(c.get("timestamp"))
                if code in MONTHLY_USGS_SITES and age_hours <= 1440.0:
                    status = "delayed"
                flow = c.get("flow_cfs") if status != "offline" else None
                results.append({
                    **c,
                    "provider": c.get("provider") or ("USGS / CILA" if code == "09522000" else "USGS"),
                    "flow_cfs": flow,
                    "age_hours": age_hours,
                    "data_status": status
                })

    return results

def fetch_cdwr_tunnels():
    """
    Fetches real-time trans-mountain diversion flow (cfs) under the Continental Divide via CDWR API.
    If CDWR API returns 403 (anonymous rate limit exceeded) or fails, gracefully falls back to the
    last verified snapshot from latest_metrics.json, accurately computing age and marking data_status.
    """
    tunnels = CDWR_TUNNELS
    
    meas_map = {}
    abbrev_param = ",".join(tunnels.keys())
    for endpoint in ["telemetrytimeserieshour", "telemetrytimeseriesday"]:
        url = f"https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/{endpoint}/?format=json&abbrev={abbrev_param}"
        try:
            r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=8)
            if r.status_code == 200:
                items = r.json().get("ResultList", [])
                for x in items:
                    if x.get("parameter") == "DISCHRG":
                        abb = x.get("abbrev")
                        dt = x.get("measDateTime") or x.get("measDate")
                        val = max(0.0, float(x.get("measValue", 0.0)))
                        if abb not in meas_map or (dt and dt > meas_map[abb].get("dt", "")):
                            meas_map[abb] = {"val": val, "dt": dt}
                if len(meas_map) == len(tunnels):
                    break
        except Exception:
            pass

    # If CDWR API rate-limited (e.g. 403) or missing tunnels, load last verified snapshot
    prev_snapshot = load_previous_snapshot()
    prev_tunnels = {t["id"]: t for t in prev_snapshot.get("tunnels", []) if "id" in t}

    results = []
    for abbrev, meta in tunnels.items():
        if abbrev in meas_map:
            m = meas_map[abbrev]
            flow_val = round(m["val"], 1)
            obs_dt = m["dt"]
            age_hours, status = compute_age_and_status(obs_dt)
        elif abbrev in prev_tunnels:
            prev = prev_tunnels[abbrev]
            obs_dt = prev.get("timestamp")
            age_hours, status = compute_age_and_status(obs_dt)
            flow_val = prev.get("flow_cfs") if status != "offline" else None
        else:
            flow_val = None
            obs_dt = None
            age_hours = 999999.0
            status = "offline"

        if flow_val is not None and flow_val > 0:
            status_label = "Active Trans-Divide Conveyance"
        elif flow_val == 0.0:
            status_label = "Seasonal Winter Shutdown / Closed"
        else:
            status_label = "Telemetry Offline / Unmonitored"

        notes = meta["destination"]
        if flow_val == 0.0:
            notes += " (Alpine headgates closed post-irrigation season; unwatered for fall/winter maintenance)"

        results.append({
            "id": abbrev,
            "name": meta["name"],
            "destination": meta["destination"],
            "type": "diversion_tunnel",
            "provider": "CDWR",
            "capacity_cfs": meta.get("capacity_cfs"),
            "flow_cfs": flow_val,
            "status_label": status_label,
            "notes": notes,
            "timestamp": obs_dt,
            "age_hours": age_hours,
            "data_status": status,
            "lat": meta["lat"],
            "lon": meta["lon"]
        })
            
    return results

def fetch_reservoirs(usbr_hourly=None):
    """
    Fetches live storage, elevation, and capacity metrics for the Colorado River Basin reservoirs.
    Uses parallel fetching and live hourly operations feeds where available.
    """
    def get_csv(url):
        try:
            r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=8)
            lines = [l.strip() for l in r.text.splitlines() if l.strip() and "," in l]
            if len(lines) > 1:
                return lines[-1].split(",")[0], float(lines[-1].split(",")[1])
        except Exception:
            pass
        return None, None

    def get_usgs_lake(site, param="62614"):
        try:
            url = f"https://waterservices.usgs.gov/nwis/iv/?format=json&sites={site}&parameterCd={param}&siteStatus=all"
            r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=8)
            if r.status_code == 200:
                ts = r.json().get("value", {}).get("timeSeries", [])
                if ts and ts[0]["values"][0]["value"]:
                    latest = ts[0]["values"][0]["value"][-1]
                    return latest["dateTime"], float(latest["value"])
        except Exception:
            pass
        return None, None

    csv_jobs = USBR_UC_CSV_JOBS

    with ThreadPoolExecutor(max_workers=12) as pool:
        csv_futures = {k: pool.submit(get_csv, u) for k, u in csv_jobs.items()}
        f_powell_usgs = pool.submit(get_usgs_lake, "09379900", "62614")
        f_mohave_usgs = pool.submit(get_usgs_lake, "09422500", "00054")
        f_havasu_usgs = pool.submit(get_usgs_lake, "09427500", "00054")

        csv_data = {k: f.result() for k, f in csv_futures.items()}
        powell_usgs_dt, powell_usgs_elev = f_powell_usgs.result()
        mohave_usgs_dt, mohave_usgs_af = f_mohave_usgs.result()
        havasu_usgs_dt, havasu_usgs_af = f_havasu_usgs.result()

    if not usbr_hourly:
        usbr_hourly = _LAST_USBR_HOURLY

    prev_snapshot = load_previous_snapshot()
    prev_res_map = {r["id"]: r for r in prev_snapshot.get("reservoirs", []) if "id" in r}

    def resolve_res_vals(res_id, live_elev, live_af, live_dt, cap_af):
        """Use live observed values, falling back only to the last verified snapshot with its true timestamp (no fake placeholders)."""
        prev = prev_res_map.get(res_id, {})
        elev = live_elev if live_elev is not None else prev.get("elevation_ft")
        af = live_af if live_af is not None else prev.get("storage_af")
        dt = live_dt if (live_af is not None or live_elev is not None) else prev.get("timestamp")
        age, status = compute_age_and_status(dt)
        pct = round((af / cap_af) * 100, 1) if (af is not None and cap_af > 0) else None
        return (
            round(elev, 1) if elev is not None else None,
            round(af, 0) if af is not None else None,
            pct,
            dt,
            age,
            status if af is not None else "offline"
        )

    results = []

    # 1. Lake Powell (Glen Canyon Dam)
    p_elev, p_af, p_pct, p_dt, p_age, p_status = resolve_res_vals(
        "lake_powell",
        powell_usgs_elev if powell_usgs_elev is not None else csv_data["powell_elev"][1],
        csv_data["powell_af"][1],
        powell_usgs_dt or csv_data["powell_af"][0],
        24322000.0
    )
    results.append({
        "id": "lake_powell",
        "name": "Lake Powell (Glen Canyon Dam)",
        "river": "Colorado River (AZ/UT)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR / USGS",
        "elevation_ft": p_elev,
        "storage_af": p_af,
        "capacity_af": 24322000.0,
        "capacity_pct": p_pct,
        "role": "Upper Basin Bank & Compact Delivery to Lower Basin",
        "timestamp": p_dt,
        "age_hours": p_age,
        "data_status": p_status,
        "lat": 36.9367,
        "lon": -111.4839
    })

    # 2. Lake Mead (Hoover Dam) — Real USBR HydroData 921/csv/17.csv storage + hourly/daily elevation (no linear approximation)
    live_mead_elev = None
    live_mead_dt = None
    if usbr_hourly and usbr_hourly.get("mead_elev") and usbr_hourly["mead_elev"] >= 890.0:
        live_mead_elev = usbr_hourly["mead_elev"]
        live_mead_dt = usbr_hourly.get("timestamp")
    elif csv_data["mead_elev"][1] is not None:
        live_mead_elev = csv_data["mead_elev"][1]
        live_mead_dt = csv_data["mead_elev"][0]

    live_mead_af = csv_data["mead_af"][1]
    if not live_mead_dt:
        live_mead_dt = csv_data["mead_af"][0]

    m_elev, m_af, m_pct, m_dt, m_age, m_status = resolve_res_vals(
        "lake_mead", live_mead_elev, live_mead_af, live_mead_dt, 26134000.0
    )
    results.append({
        "id": "lake_mead",
        "name": "Lake Mead (Hoover Dam)",
        "river": "Colorado River (AZ/NV)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR",
        "elevation_ft": m_elev,
        "storage_af": m_af,
        "capacity_af": 26134000.0,
        "capacity_pct": m_pct,
        "role": "Lower Basin Primary Storage & Delivery Regulation",
        "timestamp": m_dt,
        "age_hours": m_age,
        "data_status": m_status,
        "lat": 36.0156,
        "lon": -114.7378
    })

    # 3. Flaming Gorge Reservoir (Flaming Gorge Dam)
    fg_cap = 3749000.0
    fg_elev, fg_af, fg_pct, fg_dt, fg_age, fg_status = resolve_res_vals(
        "flaming_gorge", csv_data["fg_elev"][1], csv_data["fg_af"][1], csv_data["fg_af"][0], fg_cap
    )
    results.append({
        "id": "flaming_gorge",
        "name": "Flaming Gorge Reservoir (Flaming Gorge Dam)",
        "river": "Green River (UT/WY)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR",
        "elevation_ft": fg_elev,
        "storage_af": fg_af,
        "capacity_af": fg_cap,
        "capacity_pct": fg_pct,
        "role": "Green River DROA Drought Relief Releases to Lake Powell",
        "timestamp": fg_dt,
        "age_hours": fg_age,
        "data_status": fg_status,
        "lat": 40.9150,
        "lon": -109.4215
    })

    # 4. Navajo Reservoir (Navajo Dam)
    nav_cap = 1696000.0
    nav_elev, nav_af, nav_pct, nav_dt, nav_age, nav_status = resolve_res_vals(
        "navajo_reservoir", csv_data["nav_elev"][1], csv_data["nav_af"][1], csv_data["nav_af"][0], nav_cap
    )
    results.append({
        "id": "navajo_reservoir",
        "name": "Navajo Reservoir (Navajo Dam)",
        "river": "San Juan River (NM/CO)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR",
        "elevation_ft": nav_elev,
        "storage_af": nav_af,
        "capacity_af": nav_cap,
        "capacity_pct": nav_pct,
        "role": "San Juan Basin & Navajo Nation Irrigation Supply",
        "timestamp": nav_dt,
        "age_hours": nav_age,
        "data_status": nav_status,
        "lat": 36.8042,
        "lon": -107.6144
    })

    # 5. Lake Mohave (Davis Dam)
    mohave_cap = 1810000.0
    mo_elev, mo_af, mo_pct, mo_dt, mo_age, mo_status = resolve_res_vals(
        "lake_mohave",
        usbr_hourly.get("mohave_elev") if usbr_hourly else None,
        mohave_usgs_af if mohave_usgs_af is not None else (usbr_hourly.get("mohave_storage_af") if usbr_hourly else None),
        mohave_usgs_dt or (usbr_hourly.get("timestamp") if usbr_hourly else None),
        mohave_cap
    )
    results.append({
        "id": "lake_mohave",
        "name": "Lake Mohave (Davis Dam)",
        "river": "Lower Colorado River (AZ/NV)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR / USGS",
        "elevation_ft": mo_elev,
        "storage_af": mo_af,
        "capacity_af": mohave_cap,
        "capacity_pct": mo_pct,
        "role": "Downstream Regulation & Mexican Treaty Deliveries",
        "timestamp": mo_dt,
        "age_hours": mo_age,
        "data_status": mo_status,
        "lat": 35.1989,
        "lon": -114.5683
    })

    # 6. Blue Mesa Reservoir (Wayne N. Aspinall Unit)
    bm_cap = 829500.0
    bm_elev, bm_af, bm_pct, bm_dt, bm_age, bm_status = resolve_res_vals(
        "blue_mesa", csv_data["bm_elev"][1], csv_data["bm_af"][1], csv_data["bm_af"][0], bm_cap
    )
    results.append({
        "id": "blue_mesa",
        "name": "Blue Mesa Reservoir (Blue Mesa Dam)",
        "river": "Gunnison River (CO)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR",
        "elevation_ft": bm_elev,
        "storage_af": bm_af,
        "capacity_af": bm_cap,
        "capacity_pct": bm_pct,
        "role": "Largest Lake in Colorado & Gunnison Basin Storage",
        "timestamp": bm_dt,
        "age_hours": bm_age,
        "data_status": bm_status,
        "lat": 38.4528,
        "lon": -107.3325
    })

    # 7. Lake Havasu (Parker Dam)
    havasu_cap = 619400.0
    ha_elev, ha_af, ha_pct, ha_dt, ha_age, ha_status = resolve_res_vals(
        "lake_havasu",
        usbr_hourly.get("havasu_elev") if usbr_hourly else None,
        havasu_usgs_af if havasu_usgs_af is not None else (usbr_hourly.get("havasu_storage_af") if usbr_hourly else None),
        havasu_usgs_dt or (usbr_hourly.get("timestamp") if usbr_hourly else None),
        havasu_cap
    )
    results.append({
        "id": "lake_havasu",
        "name": "Lake Havasu (Parker Dam)",
        "river": "Lower Colorado River (AZ/CA)",
        "type": "reservoir",
        "category": "system",
        "provider": "USBR / USGS",
        "elevation_ft": ha_elev,
        "storage_af": ha_af,
        "capacity_af": havasu_cap,
        "capacity_pct": ha_pct,
        "role": "Forebay Pumping Pool for CRA & CAP Aqueducts",
        "timestamp": ha_dt,
        "age_hours": ha_age,
        "data_status": ha_status,
        "lat": 34.2981,
        "lon": -114.1678
    })

    # --- Front Range & Denver Collection Reservoirs ---
    front_range_res = FRONT_RANGE_RESERVOIRS

    fr_meas_map = {}
    fr_abbrev_param = ",".join(fr["abbrev"] for fr in front_range_res)
    for endpoint in ["telemetrytimeserieshour", "telemetrytimeseriesday"]:
        url_cdwr = f"https://dwr.state.co.us/Rest/GET/api/v2/telemetrystations/{endpoint}/?format=json&abbrev={fr_abbrev_param}"
        try:
            r = requests.get(url_cdwr, headers={"User-Agent": USER_AGENT}, timeout=8)
            if r.status_code == 200:
                items = r.json().get("ResultList", [])
                for x in items:
                    abb = x.get("abbrev")
                    p = x.get("parameter")
                    dt = x.get("measDateTime") or x.get("measDate")
                    val = float(x.get("measValue", 0.0))
                    if abb not in fr_meas_map:
                        fr_meas_map[abb] = {"af": 0.0, "elev": 0.0, "dt": dt}
                    if p == "STORAGE":
                        fr_meas_map[abb]["af"] = val
                        if dt:
                            fr_meas_map[abb]["dt"] = dt
                    elif p == "ELEV":
                        fr_meas_map[abb]["elev"] = val
                        if dt and not fr_meas_map[abb]["dt"]:
                            fr_meas_map[abb]["dt"] = dt
                if len(fr_meas_map) == len(front_range_res) and endpoint == "telemetrytimeserieshour":
                    break
        except Exception:
            pass

    # Fallback only to last verified snapshot with its true timestamp (no hardcoded placeholder baselines)
    for fr in front_range_res:
        m = fr_meas_map.get(fr["abbrev"], {})
        af_val = m.get("af") if m.get("af", 0.0) > 0 else None
        elev_val = m.get("elev") if m.get("elev", 0.0) > 0 else None
        dt_str = m.get("dt") if (af_val is not None or elev_val is not None) else None

        if af_val is None and fr["id"] in prev_res_map:
            prev = prev_res_map[fr["id"]]
            af_val = prev.get("storage_af")
            elev_val = prev.get("elevation_ft")
            dt_str = prev.get("timestamp")

        pct_val = round((af_val / fr["capacity_af"]) * 100, 1) if (af_val is not None and fr["capacity_af"] > 0) else None
        is_stage = elev_val is not None and 0 < elev_val < 500
        elev_msl = round(fr["full_pool_elev"] - (126.0 - elev_val), 1) if (is_stage and fr.get("full_pool_elev")) else (round(elev_val, 1) if (elev_val is not None and elev_val > 500) else None)
        feet_down = round(fr["full_pool_elev"] - elev_msl, 1) if (elev_msl is not None and fr.get("full_pool_elev")) else None

        age_fr, status_fr = compute_age_and_status(dt_str)
        if af_val is None:
            status_fr = "offline"

        results.append({
            "id": fr["id"],
            "name": fr["name"],
            "river": fr["river"],
            "type": "reservoir",
            "category": "front_range",
            "provider": "CDWR",
            "operator": fr["operator"],
            "elevation_ft": elev_msl,
            "stage_ft": round(elev_val, 1) if is_stage else None,
            "feet_below_full": feet_down,
            "storage_af": round(af_val, 0) if af_val is not None else None,
            "capacity_af": fr["capacity_af"],
            "capacity_pct": pct_val,
            "role": fr["role"],
            "timestamp": dt_str,
            "age_hours": age_fr,
            "data_status": status_fr,
            "lat": fr["lat"],
            "lon": fr["lon"]
        })

    system_res = sorted([r for r in results if r.get("category") != "front_range"], key=lambda x: x.get("capacity_af", 0), reverse=True)
    fr_res = sorted([r for r in results if r.get("category") == "front_range"], key=lambda x: x.get("capacity_af", 0), reverse=True)
    return system_res + fr_res

