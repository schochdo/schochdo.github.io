"""SQLite Single Source of Truth (SSOT) ingestion and static JSON export."""

import json
import os
import sqlite3
import sys
from datetime import datetime, timezone

def sync_to_sqlite(db_path, streamflows, dam_releases, canals, tunnels, reservoirs, validation_report):
    """
    Ingests and upserts real-time hydrologic telemetry directly into the relational SQLite database.
    Establishes SQLite (colorado_river_basin.db) as the canonical upstream Single Source of Truth (SSOT).
    """
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()

    cur.execute("""
    CREATE TABLE IF NOT EXISTS stations (
        station_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        state TEXT,
        agency TEXT,
        latitude REAL,
        longitude REAL,
        elevation_ft REAL,
        drainage_sqmi REAL,
        station_type TEXT,
        is_sentinel INTEGER,
        historical_mean_cfs REAL
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS telemetry_latest (
        station_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT,
        station_type TEXT,
        flow_cfs REAL,
        timestamp_utc TEXT,
        age_hours REAL,
        data_status TEXT,
        latitude REAL,
        longitude REAL,
        updated_at TEXT,
        FOREIGN KEY (station_id) REFERENCES stations(station_id)
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS reservoirs (
        reservoir_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        dam_name TEXT,
        river TEXT,
        state TEXT,
        category TEXT,
        operator TEXT,
        total_capacity_af REAL,
        active_capacity_af REAL,
        capacity_af REAL,
        capacity_pct REAL,
        min_power_pool_af REAL,
        dead_pool_af REAL,
        current_storage_af REAL,
        current_elevation_ft REAL,
        current_pct_full REAL,
        feet_below_full REAL,
        latitude REAL,
        longitude REAL,
        role TEXT
    );
    """)

    # Ensure dynamic columns exist if table was previously created with minimal schema
    existing_cols = {col[1] for col in cur.execute("PRAGMA table_info(reservoirs);").fetchall()}
    needed_cols = {
        "river": "TEXT",
        "category": "TEXT",
        "operator": "TEXT",
        "capacity_af": "REAL",
        "capacity_pct": "REAL",
        "feet_below_full": "REAL",
        "latitude": "REAL",
        "longitude": "REAL",
        "role": "TEXT"
    }
    for col_name, col_type in needed_cols.items():
        if col_name not in existing_cols:
            cur.execute(f"ALTER TABLE reservoirs ADD COLUMN {col_name} {col_type};")

    # Clean legacy short-id duplicates from early seed scripts to maintain canonical ID consistency
    cur.execute("DELETE FROM reservoirs WHERE reservoir_id IN ('mead', 'powell', 'navajo', 'mohave', 'havasu');")

    cur.execute("""
    CREATE TABLE IF NOT EXISTS reservoirs_telemetry (
        reservoir_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        storage_af REAL,
        elevation_ft REAL,
        percent_full REAL,
        inflow_cfs REAL,
        release_cfs REAL,
        timestamp_utc TEXT,
        data_status TEXT,
        updated_at TEXT,
        FOREIGN KEY (reservoir_id) REFERENCES reservoirs(reservoir_id)
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS dam_releases_latest (
        dam_key TEXT PRIMARY KEY,
        station_id TEXT NOT NULL,
        name TEXT NOT NULL,
        flow_cfs REAL,
        timestamp_utc TEXT,
        source TEXT NOT NULL,
        source_url TEXT NOT NULL,
        age_hours REAL,
        data_status TEXT,
        lat REAL,
        lon REAL,
        updated_at TEXT NOT NULL
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS ingestion_runs (
        run_id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_timestamp TEXT NOT NULL,
        stations_fetched INTEGER,
        reservoirs_fetched INTEGER,
        validation_status TEXT,
        notes TEXT,
        validation_json TEXT
    );
    """)

    run_cols = {c[1] for c in cur.execute("PRAGMA table_info(ingestion_runs);").fetchall()}
    if "validation_json" not in run_cols:
        cur.execute("ALTER TABLE ingestion_runs ADD COLUMN validation_json TEXT;")

    now_iso = datetime.now(timezone.utc).isoformat()

    for dam_key, dr in (dam_releases or {}).items():
        cur.execute("""
        INSERT INTO dam_releases_latest (
            dam_key, station_id, name, flow_cfs, timestamp_utc, source, source_url, age_hours, data_status, lat, lon, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(dam_key) DO UPDATE SET
            flow_cfs=excluded.flow_cfs,
            timestamp_utc=excluded.timestamp_utc,
            age_hours=excluded.age_hours,
            data_status=excluded.data_status,
            updated_at=excluded.updated_at;
        """, (
            dam_key, dr["id"], dr["name"], dr.get("flow_cfs"), dr.get("timestamp"),
            dr["source"], dr["source_url"], dr.get("age_hours", 0.0), dr.get("data_status", "live"),
            dr.get("lat"), dr.get("lon"), now_iso
        ))

    all_telemetry = []
    for s in streamflows:
        all_telemetry.append((s["id"], s.get("name", ""), s.get("provider", "USGS"), "streamflow", s.get("flow_cfs"), s.get("timestamp"), s.get("age_hours", 0.0), s.get("data_status", "live"), s.get("lat"), s.get("lon"), now_iso))
    for t in tunnels:
        all_telemetry.append((t["id"], t.get("name", ""), t.get("provider", "CDWR"), "diversion_tunnel", t.get("flow_cfs"), t.get("timestamp"), t.get("age_hours", 0.0), t.get("data_status", "live"), t.get("lat"), t.get("lon"), now_iso))
    for c in canals:
        all_telemetry.append((c["id"], c.get("name", ""), c.get("provider", "USBR"), "diversion_canal", c.get("flow_cfs"), c.get("timestamp"), c.get("age_hours", 0.0), c.get("data_status", "live"), c.get("lat"), c.get("lon"), now_iso))

    for row in all_telemetry:
        st_id, name, prov, st_type, flow, ts, age, status, lat, lon, updated = row
        cur.execute("""
        INSERT OR IGNORE INTO stations (station_id, name, agency, latitude, longitude, station_type)
        VALUES (?, ?, ?, ?, ?, ?)
        """, (st_id, name, prov, lat, lon, st_type))

        cur.execute("""
        INSERT INTO telemetry_latest (station_id, name, provider, station_type, flow_cfs, timestamp_utc, age_hours, data_status, latitude, longitude, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(station_id) DO UPDATE SET
            flow_cfs=excluded.flow_cfs,
            timestamp_utc=excluded.timestamp_utc,
            age_hours=excluded.age_hours,
            data_status=excluded.data_status,
            updated_at=excluded.updated_at;
        """, row)

    dam_names_map = {
        'lake_mead': 'Hoover Dam',
        'lake_powell': 'Glen Canyon Dam',
        'flaming_gorge': 'Flaming Gorge Dam',
        'navajo_reservoir': 'Navajo Dam',
        'lake_mohave': 'Davis Dam',
        'blue_mesa': 'Blue Mesa Dam',
        'lake_havasu': 'Parker Dam',
        'lake_granby': 'Granby Dam',
        'dillon_reservoir': 'Dillon Dam',
        'green_mountain': 'Green Mountain Dam',
        'homestake_reservoir': 'Homestake Dam'
    }

    for r in reservoirs:
        res_id = r.get("id")
        pct = r.get("capacity_pct") if r.get("capacity_pct") is not None else r.get("percent_full")
        dam_name = r.get("dam_name") or dam_names_map.get(res_id) or f"{r.get('name')} Dam"
        cur.execute("""
        INSERT INTO reservoirs (
            reservoir_id, name, dam_name, river, category, operator,
            total_capacity_af, capacity_af, capacity_pct,
            current_storage_af, current_elevation_ft, current_pct_full,
            feet_below_full, latitude, longitude, role
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(reservoir_id) DO UPDATE SET
            name=excluded.name,
            dam_name=excluded.dam_name,
            river=excluded.river,
            category=excluded.category,
            operator=excluded.operator,
            total_capacity_af=excluded.total_capacity_af,
            capacity_af=excluded.capacity_af,
            capacity_pct=excluded.capacity_pct,
            current_storage_af=excluded.current_storage_af,
            current_elevation_ft=excluded.current_elevation_ft,
            current_pct_full=excluded.current_pct_full,
            feet_below_full=excluded.feet_below_full,
            latitude=excluded.latitude,
            longitude=excluded.longitude,
            role=excluded.role;
        """, (
            res_id, r.get("name"), dam_name, r.get("river"), r.get("category"), r.get("operator"),
            r.get("capacity_af"), r.get("capacity_af"), pct,
            r.get("storage_af"), r.get("elevation_ft"), pct,
            r.get("feet_below_full"), r.get("lat"), r.get("lon"), r.get("role")
        ))

        cur.execute("""
        INSERT INTO reservoirs_telemetry (
            reservoir_id, name, storage_af, elevation_ft, percent_full,
            inflow_cfs, release_cfs, timestamp_utc, data_status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(reservoir_id) DO UPDATE SET
            storage_af=excluded.storage_af,
            elevation_ft=excluded.elevation_ft,
            percent_full=excluded.percent_full,
            inflow_cfs=excluded.inflow_cfs,
            release_cfs=excluded.release_cfs,
            timestamp_utc=excluded.timestamp_utc,
            data_status=excluded.data_status,
            updated_at=excluded.updated_at;
        """, (
            res_id, r.get("name"), r.get("storage_af"), r.get("elevation_ft"), pct,
            r.get("inflow_cfs"), r.get("release_cfs"), r.get("timestamp"), r.get("data_status"), now_iso
        ))

    cur.execute("""
    INSERT INTO ingestion_runs (run_timestamp, stations_fetched, reservoirs_fetched, validation_status, notes, validation_json)
    VALUES (?, ?, ?, ?, ?, ?);
    """, (now_iso, len(all_telemetry), len(reservoirs), validation_report.get("overall_status", "UNKNOWN"), f"Audited {validation_report.get('reach_coverage', {}).get('active_reaches', 0)} active reaches", json.dumps(validation_report)))

    cur.execute("""
    CREATE VIEW IF NOT EXISTS view_live_station_telemetry AS
    SELECT 
        s.station_id,
        s.name,
        s.station_type,
        s.agency,
        s.state,
        s.latitude,
        s.longitude,
        s.elevation_ft,
        s.is_sentinel,
        t.flow_cfs,
        t.timestamp_utc,
        t.age_hours,
        t.data_status,
        CASE 
            WHEN t.flow_cfs IS NULL THEN 'OFFLINE'
            WHEN t.age_hours <= 72 THEN 'LIVE'
            WHEN t.age_hours <= 336 THEN 'DELAYED'
            ELSE 'OFFLINE'
        END AS telemetry_status
    FROM stations s
    LEFT JOIN telemetry_latest t ON s.station_id = t.station_id;
    """)

    conn.commit()
    conn.close()
    print(f"\n[SQLITE SSOT] Ingested {len(all_telemetry)} station telemetry records and {len(reservoirs)} reservoir records directly into SQLite ({db_path}).")

def export_json_from_sqlite(db_path, dam_releases, validation_report, out_candidates, in_memory_reservoirs=None):
    """
    Delegates static JSON export to scripts/export_sqlite_to_json.py so SQLite
    remains the sole Single Source of Truth across the entire pipeline.
    """
    import sys
    repo_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    sys.path.insert(0, os.path.join(repo_root, "scripts"))
    from export_sqlite_to_json import export_latest_metrics, get_conn
    conn = get_conn(db_path)
    export_latest_metrics(conn)
    conn.close()

