#!/usr/bin/env python3
"""
Real-Time Hydrologic Data Ingestion Pipeline for Colorado River Basin
Colorado Mountain College (CMC) • DAT1001

Automated ETL script that queries:
  1. USGS Water Services (NWIS) for real-time instantaneous streamflow (cfs)
  2. Colorado Division of Water Resources (CDWR HydroBase) for trans-mountain diversion tunnels
  3. USBR Lower Colorado Hourly River Operations for Hoover Dam, Davis Dam, and Parker Dam releases
  4. USBR Upper Colorado HydroData & Lower Colorado Hourly Teletype for mega-reservoir storage and elevations
  5. Front Range municipal collection reservoirs (Dillon, Granby, Green Mountain, Homestake)

Strict Hydrologic Telemetry Integrity & 3-Tier Hierarchy:
  - Tier 1: Live / Recent Telemetry (age_hours <= 72) -> real measured cfs + true timestamp
  - Tier 2: Last Verified Snapshot (72h < age_hours <= 336 / 14 days) -> delayed telemetry labeled amber
  - Tier 3: Offline / Discontinued (age_hours > 336 / 14 days or dead gage) -> flow_cfs = None, status = "offline"

Outputs:
  - web/data/latest_metrics.json
  - data/latest_metrics.json
"""

import sys
import os

try:
    import requests
except ImportError:
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    venv_py = os.path.join(repo_root, ".venv", "bin", "python3")
    if os.path.exists(venv_py) and sys.executable != venv_py:
        os.execv(venv_py, [venv_py] + sys.argv)
    else:
        raise

import argparse
import json
import sqlite3
import re
import subprocess
from datetime import datetime, timezone, timedelta
from concurrent.futures import ThreadPoolExecutor


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from water_data.stations_config import USER_AGENT  # noqa: E402,F401
from water_data.providers import (  # noqa: E402,F401
    _LAST_USBR_HOURLY,
    compute_age_and_status,
    fetch_cdwr_tunnels,
    fetch_reservoirs,
    fetch_usbr_hourly_operations,
    fetch_usgs_daily,
    fetch_usgs_streamflow,
    load_previous_snapshot,
    parse_iso_datetime,
)
from water_data.validation import validate_hydrology  # noqa: E402,F401
from water_data.sqlite_sync import export_json_from_sqlite, sync_to_sqlite  # noqa: E402,F401

def main():
    parser = argparse.ArgumentParser(description="Fetch live Colorado River Basin hydrologic telemetry.")
    parser.add_argument("-q", "--quiet", action="store_true", help="Suppress full station and spine ASCII tables")
    args = parser.parse_args()

    print("Fetching Colorado River hydrologic data...")
    raw_streamflows = fetch_usgs_streamflow()
    streamflows = [s for s in raw_streamflows if s["type"] == "streamflow"]
    aac = [s for s in raw_streamflows if s["type"] == "diversion_canal"]
    
    tunnels = fetch_cdwr_tunnels()
    canals = fetch_usgs_daily()
    canals.extend(aac)
    
    usbr_hourly = fetch_usbr_hourly_operations()
    reservoirs = fetch_reservoirs(usbr_hourly)

    dam_releases = {}
    if usbr_hourly:
        h_rel = usbr_hourly.get("hoover_rel")
        d_rel = usbr_hourly.get("davis_rel")
        p_rel = usbr_hourly.get("parker_rel")
        ts = usbr_hourly.get("timestamp")
        age = usbr_hourly.get("age_hours", 0.0)
        status = usbr_hourly.get("data_status", "live")
        
        dam_releases = {
            "hoover_dam": {
                "id": "USBR_HOOVER",
                "name": "Hoover Dam Hydroelectric Release",
                "flow_cfs": h_rel,
                "timestamp": ts,
                "source": "USBR Lower Colorado Hourly Operations",
                "source_url": "https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html",
                "age_hours": age,
                "data_status": status,
                "lat": 36.00956,
                "lon": -114.74314
            },
            "davis_dam": {
                "id": "USBR_DAVIS",
                "name": "Davis Dam Hydroelectric Release",
                "flow_cfs": d_rel,
                "timestamp": ts,
                "source": "USBR Lower Colorado Hourly Operations",
                "source_url": "https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html",
                "age_hours": age,
                "data_status": status,
                "lat": 35.19286,
                "lon": -114.57208
            },
            "parker_dam": {
                "id": "USBR_PARKER",
                "name": "Parker Dam Hydroelectric Release",
                "flow_cfs": p_rel,
                "timestamp": ts,
                "source": "USBR Lower Colorado Hourly Operations",
                "source_url": "https://www.usbr.gov/lc/region/g4000/riverops/hourly7.html",
                "age_hours": age,
                "data_status": status,
                "lat": 34.27943,
                "lon": -114.13613
            }
        }

        # Add canonical USBR stations to streamflows (USBR-HOOVER, USBR-DAVIS, USBR-PARKER)
        # Note: Legacy USGS gages (09421500, 09423000, 09427520) are discontinued/unmonitored for real-time IV.
        # USBR Lower Colorado Hourly Operations is the authoritative operational source.
        dam_entries = [
            ("USBR-HOOVER", "Colorado River below Hoover Dam (USBR Hydroelectric Release)", h_rel, 36.00956, -114.74314),
            ("USBR-DAVIS", "Colorado River below Davis Dam (USBR Hydroelectric Release)", d_rel, 35.19286, -114.57208),
            ("USBR-PARKER", "Colorado River below Parker Dam (USBR Hydroelectric Release)", p_rel, 34.27943, -114.13613)
        ]
        for entry_id, name, flow, lat, lon in dam_entries:
            streamflows.append({
                "id": entry_id,
                "name": name,
                "type": "streamflow",
                "provider": "USBR",
                "flow_cfs": flow,
                "timestamp": ts,
                "age_hours": age,
                "data_status": status,
                "lat": lat,
                "lon": lon
            })

    # Execute Automated Hydrologic Sanity & Mass-Balance Validator
    validation_report = validate_hydrology(streamflows, dam_releases, canals, tunnels)

    # 1. Ingest telemetry directly into SQLite Database (Single Source of Truth)
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    db_path = os.path.join(repo_root, "data", "colorado_river_basin.db")
    sync_to_sqlite(db_path, streamflows, dam_releases, canals, tunnels, reservoirs, validation_report)

    # 2. Query SQLite via SQL to construct and export web JSON feeds
    out_candidates = [
        "web/data/latest_metrics.json",
        "data/latest_metrics.json",
        "public/colorado_river/data/latest_metrics.json"
    ]
    export_json_from_sqlite(db_path, dam_releases, validation_report, out_candidates, in_memory_reservoirs=reservoirs)

    all_stations = []
    # Deduplicate streamflows (skip hyphen aliases for the report table)
    for s in streamflows:
        if "-" not in s["id"] or s["id"].startswith("09"):
            all_stations.append(s)
    for t in tunnels:
        all_stations.append(t)
    for c in canals:
        all_stations.append(c)

    if not args.quiet:
        # Complete Audit Report Table
        print("=" * 115)
        print(f"{'STATION ID':<14} | {'NAME':<42} | {'PROVIDER':<8} | {'FLOW (CFS)':<12} | {'TIMESTAMP':<22} | {'AGE (H)':<7} | {'STATUS':<8}")
        print("=" * 115)

        for st in all_stations:
            st_id = st.get("id", "UNKNOWN")
            name = st.get("name", "")[:40]
            prov = st.get("provider", "USGS")
            flow_raw = st.get("flow_cfs")
            flow_str = f"{flow_raw:,.1f}" if flow_raw is not None else "OFFLINE"
            ts_str = str(st.get("timestamp", ""))[:19]
            age_str = f"{st.get('age_hours', 0.0):.1f}"
            stat_str = st.get("data_status", "unknown").upper()
            print(f"{st_id:<14} | {name:<42} | {prov:<8} | {flow_str:<12} | {ts_str:<22} | {age_str:<7} | {stat_str:<8}")

        print("=" * 115)

    # Highlight any discontinued or stale gages (> 72 hours)
    stale = [st for st in all_stations if st.get("age_hours", 0) > 72 or st.get("data_status") in ["delayed", "offline"]]
    if stale:
        print(f"\n[ALERT] Found {len(stale)} Stale or Offline Stations (> 72 hours):")
        for st in stale:
            print(f"  • {st['id']} ({st['name']}): status={st.get('data_status')}, age={st.get('age_hours')}h, flow={st.get('flow_cfs')}, last_reported={st.get('timestamp')}")
    else:
        print("\nAll stations verified live and reporting within 72 hours.")

    if not args.quiet:
        # Downstream River Spine Validation Table
        print("\n" + "=" * 135)
        print("DOWNSTREAM RIVER SPINE TELEMETRY & MASS-BALANCE AUDIT (HEADWATERS TO MEXICO)")
        print("=" * 135)
        print(f"{'REACH ID':<30} | {'GAGE / SOURCE':<14} | {'LIVE (CFS)':<11} | {'50-YR MED':<10} | {'TIMESTAMP':<22} | {'AGE':<6} | {'VALIDATION STATUS'}")
        print("=" * 135)
        for sp in validation_report["spine_audit"]:
            r_id = sp["reach"]
            gid = sp["gauge_id"]
            flow_str = f"{sp['flow_cfs']:,.1f}" if sp["flow_cfs"] is not None else "OFFLINE"
            med_str = f"{sp['median_50yr_cfs']:,.1f}" if sp["median_50yr_cfs"] is not None else "N/A"
            ts_str = str(sp.get("timestamp", ""))[:19]
            age_str = f"{sp['age_hours']:.1f}h"
            status_str = f"{sp['data_status'].upper()} • {sp['mass_balance']}"
            print(f"{r_id:<30} | {gid:<14} | {flow_str:<11} | {med_str:<10} | {ts_str:<22} | {age_str:<6} | {status_str}")
        print("=" * 135)
    print(f"\n[VALIDATION SUMMARY] Overall Status: {validation_report['overall_status']}")
    print(f"  • Active Reaches Audited: {validation_report['reach_coverage']['active_reaches']} (Unmapped: {len(validation_report['reach_coverage']['unmapped_reaches'])})")
    print(f"  • Submerged Thalwegs Excluded: {validation_report['reach_coverage']['submerged_reaches']}")
    print(f"  • Unresolved Anomalies: {len(validation_report['anomalies'])}")
    if validation_report['anomalies']:
        for a in validation_report['anomalies']:
            print(f"    - [ANOMALY_REVIEW] {a}")
    else:
        print("  • Mass-Balance Integrity: 100% verified across all confluences, dam tailraces, and canal diversions.")

if __name__ == "__main__":
    main()
