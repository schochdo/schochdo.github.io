// Shared Browser USGS Instantaneous Telemetry Client
// Single point of change for the upcoming waterservices.usgs.gov -> api.waterdata.usgs.gov migration.
(function (global) {
  function classifyUsgsStatus(dateTime) {
    const ageHours = (Date.now() - new Date(dateTime).getTime()) / (1000 * 3600);
    const dataStatus = ageHours <= 6 ? 'live' : (ageHours <= 72 ? 'daily' : (ageHours <= 336 ? 'delayed' : 'offline'));
    return {
      ageHours: Math.round(ageHours * 10) / 10,
      dataStatus
    };
  }

  async function fetchInstantaneous(siteIds, options = {}) {
    const {
      parameterCd = '00060',
      chunkSize = 25,
      timeoutMs = 15000
    } = options;

    const cleanIds = (Array.isArray(siteIds) ? siteIds : String(siteIds || '').split(','))
      .map(id => String(id).trim())
      .filter(Boolean);

    const chunks = [];
    for (let i = 0; i < cleanIds.length; i += chunkSize) {
      chunks.push(cleanIds.slice(i, i + chunkSize).join(','));
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const responses = await Promise.all(chunks.map(async (chunk) => {
        const url = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${chunk}&parameterCd=${parameterCd}&siteStatus=all`;
        const res = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
        if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
        return res.json();
      }));
      clearTimeout(timeoutId);

      const timeSeries = responses.flatMap(r => r?.value?.timeSeries || []);
      const observations = [];

      for (const ts of timeSeries) {
        const siteCode = ts.sourceInfo?.siteCode?.[0]?.value;
        const param = ts.variable?.variableCode?.[0]?.value;
        const siteName = ts.sourceInfo?.siteName || '';
        const lat = ts.sourceInfo?.geoLocation?.geogLocation?.latitude;
        const lon = ts.sourceInfo?.geoLocation?.geogLocation?.longitude;
        const vals = ts.values?.[0]?.value;
        if (!siteCode || !vals || vals.length === 0) continue;

        const latest = vals[vals.length - 1];
        const value = parseFloat(latest.value);
        if (Number.isNaN(value) || value < 0) continue;

        const { ageHours, dataStatus } = classifyUsgsStatus(latest.dateTime);
        observations.push({
          siteCode,
          siteName,
          param,
          value,
          dateTime: latest.dateTime,
          lat,
          lon,
          ageHours,
          dataStatus
        });
      }

      return { observations, timeSeries };
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  global.USGSClient = {
    fetchInstantaneous,
    classifyUsgsStatus
  };
})(window);
