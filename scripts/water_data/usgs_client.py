"""Single-source USGS Water Data client adapter (legacy NWIS -> upcoming OGC API).

Currently queries https://waterservices.usgs.gov/nwis/{iv,dv}/ and returns
WaterML timeSeries dicts. Automatically forwards X-Api-Key when USGS_API_KEY
is set so migrating to https://api.waterdata.usgs.gov only requires updating
this module.
"""
from __future__ import annotations

import gzip
import json
import os
import sys
import time
import urllib.request
from typing import Iterable

from water_data.stations_config import USER_AGENT

NWIS_BASE = "https://waterservices.usgs.gov/nwis"


def get_usgs_headers(user_agent: str = USER_AGENT, gzip_ok: bool = True) -> dict[str, str]:
    headers = {"User-Agent": user_agent, "Accept": "application/json"}
    if gzip_ok:
        headers["Accept-Encoding"] = "gzip"
    api_key = os.environ.get("USGS_API_KEY", "").strip()
    if api_key:
        headers["X-Api-Key"] = api_key
    return headers


def _normalize_sites(sites: str | Iterable[str]) -> str:
    if isinstance(sites, str):
        return sites
    return ",".join(str(s).strip() for s in sites if str(s).strip())


def _fetch_nwis_timeseries(
    service: str,
    sites: str | Iterable[str],
    parameter_cd: str = "00060",
    period: str | None = None,
    start_dt: str | None = None,
    timeout: int = 14,
    retries: int = 3,
    retry_sleep: float = 1.0,
    user_agent: str = USER_AGENT,
) -> list[dict]:
    sites_str = _normalize_sites(sites)
    if not sites_str:
        return []
    url = f"{NWIS_BASE}/{service}/?format=json&sites={sites_str}&parameterCd={parameter_cd}&siteStatus=all"
    if period:
        url += f"&period={period}"
    if start_dt:
        url += f"&startDT={start_dt}"

    headers = get_usgs_headers(user_agent=user_agent, gzip_ok=True)
    for attempt in range(max(1, retries)):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                if resp.info().get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
                payload = json.loads(raw.decode("utf-8"))
                series = payload.get("value", {}).get("timeSeries", [])
                if series:
                    return series
        except Exception as exc:
            print(
                f"Warning: USGS {service} attempt {attempt + 1}/{retries} failed: {exc}",
                file=sys.stderr,
            )
            if attempt + 1 < retries and retry_sleep > 0:
                time.sleep(retry_sleep)
    return []


def fetch_usgs_iv(
    sites: str | Iterable[str],
    parameter_cd: str = "00060",
    period: str | None = None,
    timeout: int = 14,
    retries: int = 3,
    retry_sleep: float = 1.0,
    user_agent: str = USER_AGENT,
) -> list[dict]:
    """Fetch USGS Instantaneous Values (IV) timeSeries list."""
    return _fetch_nwis_timeseries(
        "iv",
        sites=sites,
        parameter_cd=parameter_cd,
        period=period,
        timeout=timeout,
        retries=retries,
        retry_sleep=retry_sleep,
        user_agent=user_agent,
    )


def fetch_usgs_dv(
    sites: str | Iterable[str],
    parameter_cd: str = "00060",
    start_dt: str | None = None,
    timeout: int = 12,
    retries: int = 3,
    retry_sleep: float = 1.0,
    user_agent: str = USER_AGENT,
) -> list[dict]:
    """Fetch USGS Daily Values (DV) timeSeries list."""
    return _fetch_nwis_timeseries(
        "dv",
        sites=sites,
        parameter_cd=parameter_cd,
        start_dt=start_dt,
        timeout=timeout,
        retries=retries,
        retry_sleep=retry_sleep,
        user_agent=user_agent,
    )
