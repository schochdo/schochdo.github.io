// MapLibre Vector/Polygon Layer Rendering & GIS Reach Popups
function renderGeography(geo, riverNetwork, lakes, powellContours) {
  // 1. Basin Boundaries (Upper vs Lower)
  const basinsGeoJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Upper Colorado River Basin (WY, CO, UT, NM)', fill: '#f59e0b', color: '#0284c7' },
        geometry: { type: 'Polygon', coordinates: [geo.upper_basin_outline] }
      },
      {
        type: 'Feature',
        properties: { name: 'Lower Colorado River Basin (NV, AZ, CA)', fill: '#ea580c', color: '#b45309' },
        geometry: { type: 'Polygon', coordinates: [geo.lower_basin_outline] }
      }
    ]
  };

  if (!map.getSource('basins')) {
    map.addSource('basins', { type: 'geojson', data: basinsGeoJSON });
    map.addLayer({
      id: 'basin-line',
      type: 'line',
      source: 'basins',
      paint: {
        'line-color': '#ffffff',
        'line-width': 2.5,
        'line-dasharray': [3, 4],
        'line-opacity': 0.95
      }
    });

    map.addLayer({
      id: 'basin-line-hit-buffer',
      type: 'line',
      source: 'basins',
      paint: {
        'line-color': '#000000',
        'line-width': 24,
        'line-opacity': 0.0001
      }
    });

    // Only the perimeter boundary line itself is interactive, NOT the vast interior fill polygon
    map.on('mousemove', 'basin-line-hit-buffer', (e) => {
      if (!e.features.length) return;
      if (hasHigherPriorityFeature(e.point, [
        'dams-hit-buffer', 'dams-layer',
        'streamflow-gauges-hit-buffer',
        'tunnels-portals-layer', 'tunnels-hit-buffer',
        'canals-hit-buffer',
        'rivers-mainstem-hit', 'rivers-major-hit', 'rivers-minor-hit',
        'lakes-fill'
      ])) return;
      showHoverTooltip(`<strong>${e.features[0].properties.name} Boundary</strong>`, e.lngLat, 'basin-line-hit-buffer');
    });
    map.on('mouseleave', 'basin-line-hit-buffer', () => {
      hideHoverTooltip('basin-line-hit-buffer');
    });
  }

  // 2. Continental Divide Line
  const divideGeoJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Continental Divide of the Americas' },
        geometry: { type: 'LineString', coordinates: geo.continental_divide }
      }
    ]
  };

  if (!map.getSource('divide')) {
    map.addSource('divide', { type: 'geojson', data: divideGeoJSON });
    map.addLayer({
      id: 'divide-line',
      type: 'line',
      source: 'divide',
      layout: {
        'line-cap': 'round',
        'line-join': 'round'
      },
      paint: {
        'line-color': '#b45309',
        'line-width': 2.2,
        'line-dasharray': [1.5, 3],
        'line-opacity': 0.9
      }
    });

    map.addLayer({
      id: 'divide-line-hit-buffer',
      type: 'line',
      source: 'divide',
      paint: {
        'line-color': '#000000',
        'line-width': 24,
        'line-opacity': 0.0001
      }
    });

    map.on('mousemove', 'divide-line-hit-buffer', (e) => {
      if (hasHigherPriorityFeature(e.point, [
        'dams-hit-buffer', 'dams-layer',
        'streamflow-gauges-hit-buffer',
        'tunnels-portals-layer', 'tunnels-hit-buffer',
        'canals-hit-buffer',
        'rivers-mainstem-hit', 'rivers-major-hit', 'rivers-minor-hit',
        'lakes-fill'
      ])) return;
      showHoverTooltip(`<strong>Continental Divide of the Americas</strong><br><span style="font-size:11px;color:#64748b;">Hydrologic Boundary between Pacific & Atlantic Slopes</span>`, e.lngLat, 'divide-line-hit-buffer');
    });
    map.on('mouseleave', 'divide-line-hit-buffer', () => {
      hideHoverTooltip('divide-line-hit-buffer');
    });
  }

  // 3. Lakes & Reservoirs (USGS NHD Shorelines)
  if (lakes && lakes.features && !map.getSource('lakes')) {
    map.addSource('lakes', { type: 'geojson', data: lakes });
    map.addLayer({
      id: 'lakes-fill',
      type: 'fill',
      source: 'lakes',
      filter: ['has', 'GNIS_NAME'],
      paint: {
        'fill-color': '#0284c7',
        'fill-opacity': 0.85
      }
    });
    map.addLayer({
      id: 'lakes-stroke',
      type: 'line',
      source: 'lakes',
      filter: ['has', 'GNIS_NAME'],
      paint: {
        'line-color': '#0369a1',
        'line-width': 1.5
      }
    });

    // Selected Lake / Reservoir Highlight (Editorial Cartographic Fill & Crisp Boundary)
    map.addLayer({
      id: 'lakes-selected-highlight-fill',
      type: 'fill',
      source: 'lakes',
      filter: ['==', ['get', 'GNIS_NAME'], ''],
      paint: {
        'fill-color': '#0072B2',
        'fill-opacity': 0.35
      }
    });
    map.addLayer({
      id: 'lakes-selected-highlight-stroke',
      type: 'line',
      source: 'lakes',
      filter: ['==', ['get', 'GNIS_NAME'], ''],
      paint: {
        'line-color': '#0f172a',
        'line-width': 3.0,
        'line-opacity': 1.0
      }
    });

    map.on('mousemove', 'lakes-fill', (e) => {
      if (!e.features.length) return;
      if (hasHigherPriorityFeature(e.point, [
        'dams-hit-buffer', 'dams-layer',
        'streamflow-gauges-hit-buffer',
        'tunnels-portals-layer', 'tunnels-hit-buffer',
        'canals-hit-buffer',
        'rivers-mainstem-hit', 'rivers-major-hit', 'rivers-minor-hit'
      ])) return;
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features[0].properties;
      const name = p.GNIS_NAME || p.name || "Reservoir";
      const matchRes = activeMetrics?.reservoirs?.find(r => 
        r.name.toLowerCase().includes(name.toLowerCase()) || 
        name.toLowerCase().includes(r.name.split('(')[0].trim().toLowerCase())
      );
      const matchedDam = matchRes ? geo?.dams?.find(d => 
        (d.impounds && d.impounds.toLowerCase().includes(matchRes.name.split('(')[0].trim().toLowerCase())) ||
        (d.name && matchRes.name.toLowerCase().includes(d.name.toLowerCase().replace(' dam', ''))) ||
        (d.id && matchRes.id && matchRes.id.toLowerCase().includes(d.id.replace('_dam', '')))
      ) : null;

      if (matchRes) {
        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width:200px;">
            <span style="font-size:10px; font-weight:700; color:#2b5c8f; background:#ebe4d6; padding:2px 6px; border-radius:4px; display:inline-block; margin-bottom:4px;">Major Storage Reservoir</span>
            <strong style="font-size:13px; color:#0f172a; display:block;">${matchRes.name}</strong>
            ${matchedDam?.tier ? `<div style="font-size:10px;font-weight:700;color:#0e7490;margin-top:2px;">${matchedDam.tier}</div>` : ''}
            ${matchedDam?.era ? `<div style="font-size:9.5px;font-weight:600;color:#5c5346;margin-top:1px;">${matchedDam.era}</div>` : ''}
            <div style="margin: 6px 0; padding: 6px 8px; background:#f2ede2; border-radius:6px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
              <span style="font-size:11px; color:#4f463a; font-weight:600;">Current Storage:</span>
              <span style="font-size:15px; font-weight:800; color:#2b5c8f;">${matchRes.capacity_pct}% <span style="font-size:11px; font-weight:600; color:#5c5346;">Full</span></span>
            </div>
            <div style="font-size:11px; color:#4f463a; line-height:1.4;">
              <strong>Storage:</strong> ${(matchRes.storage_af / 1e6).toFixed(2)}M Acre-Feet<br>
              <strong>Elevation:</strong> ${matchRes.elevation_ft ? matchRes.elevation_ft.toLocaleString() + ' ft' : 'USBR Records'}<br>
              <strong>Role:</strong> ${matchRes.role || 'Basin Storage'}<br>
              ${matchedDam?.legal_priority ? `<strong>Legal Priority:</strong> ${matchedDam.legal_priority}<br>` : ''}
            </div>
          </div>
        `, e.lngLat, 'lakes');
      } else {
        const area = p.AREASQKM ? `${Math.round(p.AREASQKM)} sq km` : "";
        showHoverTooltip(`<strong>${name}</strong><br><span style="font-size:11px;color:#5c5346;">USGS NHD Shoreline${area ? ' (' + area + ')' : ''}</span>`, e.lngLat, 'lakes');
      }
    });

    map.on('mouseleave', 'lakes-fill', () => {
      hideHoverTooltip('lakes');
    });

    map.on('click', 'lakes-fill', (e) => {
      if (e.originalEvent && e.originalEvent._handled) return;
      if (!e.features.length) return;
      if (hasHigherPriorityFeature(e.point, [
        'streamflow-gauges-hit-buffer', 'dams-layer', 'tunnels-portals-layer', 
        'tunnels-hit-buffer', 'canals-hit-buffer', 'rivers-mainstem-hit', 'rivers-major-hit', 'rivers-minor-hit'
      ])) return;
      if (e.originalEvent) e.originalEvent._handled = true;

      const p = e.features[0].properties;
      const name = p.GNIS_NAME || p.name || "Reservoir";
      const matchRes = activeMetrics?.reservoirs?.find(r => 
        r.name.toLowerCase().includes(name.toLowerCase()) || 
        name.toLowerCase().includes(r.name.split('(')[0].trim().toLowerCase())
      );
      const matchedDam = matchRes ? geo?.dams?.find(d => 
        (d.impounds && d.impounds.toLowerCase().includes(matchRes.name.split('(')[0].trim().toLowerCase())) ||
        (d.name && matchRes.name.toLowerCase().includes(d.name.toLowerCase().replace(' dam', ''))) ||
        (d.id && matchRes.id && matchRes.id.toLowerCase().includes(d.id.replace('_dam', '')))
      ) : null;

      if (p.GNIS_NAME) {
        highlightSelectedReservoir(p.GNIS_NAME);
      }

      const portal = getPortalInfo(matchRes || { name: name });
      if (matchRes) {
        const dataHtml = `
          <div style="padding:2px;">
            <span style="font-size:10px; font-weight:700; color:#2b5c8f; background:#ebe4d6; padding:2px 6px; border-radius:4px; display:inline-block; margin-bottom:4px;">Major Storage Reservoir</span>
            <strong style="font-size:14px; color:#0f172a; display:block;">${matchRes.name}</strong>
            <span style="font-size:11px; color:#5c5346; font-weight:600;">${matchRes.river || ''}</span>
            ${matchedDam?.tier ? `<div style="font-size:10px;font-weight:700;color:#0e7490;margin-top:2px;">${matchedDam.tier}</div>` : ''}
            ${matchedDam?.era ? `<div style="font-size:9.5px;font-weight:600;color:#5c5346;margin-top:1px;">${matchedDam.era}</div>` : ''}
            <div style="margin: 8px 0; padding: 8px 10px; background:#f2ede2; border-radius:6px; border:1px solid #cfc8ba;">
              <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:4px;">
                <span style="font-size:11px; color:#4f463a; font-weight:600;">Current Storage:</span>
                <span style="font-size:16px; font-weight:800; color:#2b5c8f;">${matchRes.capacity_pct}% <span style="font-size:11px; font-weight:600; color:#5c5346;">Full</span></span>
              </div>
              <div style="height:6px; background:#cfc8ba; border-radius:3px; overflow:hidden;">
                <div style="width:${Math.min(100, matchRes.capacity_pct)}%; height:100%; background:${matchRes.capacity_pct < 25 ? '#ef4444' : (matchRes.capacity_pct < 50 ? '#f59e0b' : '#0891b2')};"></div>
              </div>
            </div>
            <div style="font-size:11.5px; color:#3e3226; line-height:1.5;">
              <strong>Elevation:</strong> ${matchRes.elevation_ft ? matchRes.elevation_ft.toLocaleString() + ' ft' : 'USBR'}<br>
              <strong>Volume Stored:</strong> ${Math.round(matchRes.storage_af).toLocaleString()} Acre-Feet<br>
              <strong>Active Capacity:</strong> ${Math.round(matchRes.capacity_af || 0).toLocaleString()} Acre-Feet<br>
              <strong>Operational Role:</strong> ${matchRes.role || 'Basin Storage'}<br>
              ${matchedDam?.legal_priority ? `<strong>Legal Priority:</strong> ${matchedDam.legal_priority}<br>` : ''}
              ${matchedDam?.historical_note ? `<div style="margin-top:6px;padding:6px 8px;background:#f2ede2;border-left:3px solid #2b5c8f;font-size:10.5px;color:#3e3226;line-height:1.4;">${matchedDam.historical_note}</div>` : ''}
            </div>
            ${formatPortalHtml(portal, '#2b5c8f')}
          </div>
        `;

        const apiSpec = buildReservoirApiSpec(matchRes);
        const popupHtml = formatTabbedPopup({
          dataHtml,
          ...(apiSpec || {})
        });
        const popup = new maplibregl.Popup({ offset: 8 }).setHTML(popupHtml);
        showFeaturePopup(popup, e.lngLat);
      } else {
        const area = p.AREASQKM ? `${Math.round(p.AREASQKM)} sq km` : "";
        const dataHtml = `
          <div style="padding:2px;">
            <strong style="font-size:13px; color:#0f172a; display:block;">${name}</strong>
            <span style="font-size:11px; color:#5c5346;">USGS NHD Shoreline ${area ? '(' + area + ')' : ''}</span>
            ${formatPortalHtml(portal, '#2b5c8f')}
          </div>
        `;
        const popupHtml = formatTabbedPopup({ dataHtml });
        const popup = new maplibregl.Popup({ offset: 8 }).setHTML(popupHtml);
        showFeaturePopup(popup, e.lngLat);
      }
    });
  }

  // 3b. Lake Powell Shoreline & Bathymetry: Rendered natively via lakes-fill and lakes-stroke (USGS NHD)

  // 4. CFS-Weighted River Network (High-Res NHD Continuous Vectors)
  if (riverNetwork && !map.getSource('rivers')) {
    map.addSource('rivers', { type: 'geojson', data: riverNetwork, tolerance: 0.08 });

    // 4a. Submerged Artificial Path Layer (Bathymetric thalwegs inside reservoirs)
    map.addLayer({
      id: 'rivers-submerged-path',
      type: 'line',
      source: 'rivers',
      filter: ['==', ['get', 'reach_type'], 'submerged_path'],
      paint: {
        'line-color': '#bae6fd',
        'line-width': 1.6,
        'line-dasharray': [3, 2],
        'line-opacity': 0.8
      }
    });

    // 4b. Mainstem - Crisp Dark Casing (High contrast on satellite imagery without neon halo)
    map.addLayer({
      id: 'rivers-mainstem-glow',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'mainstem'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['+', ['coalesce', ['get', 'weight'], 4.4], 1.4],
          10, ['+', ['*', ['coalesce', ['get', 'weight'], 4.4], 1.05], 1.5],
          13, ['+', ['*', ['coalesce', ['get', 'weight'], 4.4], 1.15], 1.6]
        ],
        'line-blur': 0.35,
        'line-opacity': 0.42
      }
    });
    // 4c. Mainstem - Core Flowline (Excludes submerged reservoir centerlines)
    map.addLayer({
      id: 'rivers-mainstem-core',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'mainstem'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'reach_type'], 'submerged_path'], '#0369a1',
          ['coalesce', ['get', 'health_color'], '#0284c7']
        ],
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['coalesce', ['get', 'weight'], 4.4],
          10, ['*', ['coalesce', ['get', 'weight'], 4.4], 1.05],
          13, ['*', ['coalesce', ['get', 'weight'], 4.4], 1.15]
        ],
        'line-opacity': 0.90
      }
    });
    // Mainstem Hit Buffer (Excludes submerged reservoir centerlines)
    map.addLayer({
      id: 'rivers-mainstem-hit',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'mainstem'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#000000', 'line-width': 26, 'line-opacity': 0.0001 }
    });

    // Major Tributaries
    map.addLayer({
      id: 'rivers-major-glow',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'major_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path'], ['!=', ['get', 'reach_type'], 'canal']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['+', ['coalesce', ['get', 'weight'], 3.2], 1.2],
          10, ['+', ['*', ['coalesce', ['get', 'weight'], 3.2], 1.05], 1.3],
          13, ['+', ['*', ['coalesce', ['get', 'weight'], 3.2], 1.15], 1.4]
        ],
        'line-blur': 0.35,
        'line-opacity': 0.38
      }
    });
    map.addLayer({
      id: 'rivers-major-core',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'major_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path'], ['!=', ['get', 'reach_type'], 'canal']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'reach_type'], 'submerged_path'], '#0369a1',
          ['coalesce', ['get', 'health_color'], '#0284c7']
        ],
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['coalesce', ['get', 'weight'], 3.2],
          10, ['*', ['coalesce', ['get', 'weight'], 3.2], 1.05],
          13, ['*', ['coalesce', ['get', 'weight'], 3.2], 1.15]
        ],
        'line-opacity': 0.88
      }
    });

    // Conveyance Canals in River Network (Dashed canal line style scaled by flow_cfs)
    map.addLayer({
      id: 'rivers-canal-core',
      type: 'line',
      source: 'rivers',
      filter: ['==', ['get', 'reach_type'], 'canal'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0284c7',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['coalesce', ['get', 'weight'], 2.8],
          10, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.25],
          13, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.6]
        ],
        'line-dasharray': [3, 2.5],
        'line-opacity': 1.0
      }
    });
    map.addLayer({
      id: 'rivers-major-hit',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'major_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#000000', 'line-width': 26, 'line-opacity': 0.0001 }
    });

    // Secondary Minor Tributaries
    map.addLayer({
      id: 'rivers-minor-glow',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'minor_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['+', ['coalesce', ['get', 'weight'], 2.4], 1.0],
          10, ['+', ['*', ['coalesce', ['get', 'weight'], 2.4], 1.05], 1.1],
          13, ['+', ['*', ['coalesce', ['get', 'weight'], 2.4], 1.15], 1.2]
        ],
        'line-blur': 0.3,
        'line-opacity': 0.34
      }
    });
    map.addLayer({
      id: 'rivers-minor-core',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'minor_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'reach_type'], 'submerged_path'], '#0369a1',
          ['coalesce', ['get', 'health_color'], '#0284c7']
        ],
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          6, ['coalesce', ['get', 'weight'], 2.4],
          10, ['*', ['coalesce', ['get', 'weight'], 2.4], 1.05],
          13, ['*', ['coalesce', ['get', 'weight'], 2.4], 1.15]
        ],
        'line-opacity': 0.95
      }
    });

    // 4d. Selected River Reach Highlight (Editorial Cartographic Casing & Core)
    map.addLayer({
      id: 'rivers-selected-highlight-casing',
      type: 'line',
      source: 'rivers',
      filter: ['==', ['get', 'reach'], ''],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': ['+', ['get', 'weight'], 5.0],
        'line-opacity': 0.90
      }
    });
    map.addLayer({
      id: 'rivers-selected-highlight-core',
      type: 'line',
      source: 'rivers',
      filter: ['==', ['get', 'reach'], ''],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#38bdf8',
        'line-width': ['+', ['get', 'weight'], 1.5],
        'line-opacity': 1.0
      }
    });

    map.addLayer({
      id: 'rivers-minor-hit',
      type: 'line',
      source: 'rivers',
      filter: ['all', ['==', ['get', 'category'], 'minor_tributary'], ['!=', ['get', 'reach_type'], 'submerged_path']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#000000', 'line-width': 24, 'line-opacity': 0.0001 }
    });

    // River hover tooltips & click handlers attached to the generous hit buffer
    ['rivers-mainstem-hit', 'rivers-major-hit', 'rivers-minor-hit'].forEach(layerId => {
      map.on('mousemove', layerId, (e) => {
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, [
          'dams-hit-buffer', 'dams-layer',
          'streamflow-gauges-hit-buffer',
          'topology-junctions-hit-buffer',
          'topology-sections-hit-buffer',
          'tunnels-portals-layer', 'tunnels-hit-buffer',
          'canals-hit-buffer'
        ])) return;
        map.getCanvas().style.cursor = 'pointer';
        const p = e.features[0].properties;
        const isCanalAlimentador = p.reach === 'div_canal_alimentador_central' || p.reach === 'canal_alimentador_central' || p.id === '09522000';
        const kicker = isCanalAlimentador
          ? 'CONVEYANCE CANAL'
          : (p.category === 'mainstem' ? 'MAINSTEM REACH' : (p.category === 'major_tributary' ? 'MAJOR TRIBUTARY' : 'TRIBUTARY STREAM'));

        const gaugeId = p.gauge_id;
        const norm = p.hist_normal_cfs ? Number(p.hist_normal_cfs) : (gaugeId ? getHistoricalNormal(gaugeId) : null);
        let healthText = '';
        if (norm && norm > 0 && p.flow_cfs != null) {
          const pct = p.health_pct != null ? Number(p.health_pct) : Math.round((Number(p.flow_cfs) / norm) * 100);
          const color = p.health_color || flowHealthColor(pct);
          healthText = `<span style="font-size:11px; font-weight:700; color:${color}; margin-left:6px;">(${pct}% of Normal)</span>`;
        }

        const isUngaged = p.reach_type === 'ungaged' || p.status === 'ungaged';
        const stationLabel = isUngaged
          ? 'No active streamgage in this section'
          : (gaugeId
              ? (String(gaugeId).startsWith('USBR') ? `USBR (${gaugeId})` : `USGS #${gaugeId}`)
              : (p.attribution_mode === 'mass_balance' ? 'Confluence Mass Balance' : 'River Section'));

        let waveTransitHoverHtml = '';
        if (p.reach === 'grand_canyon' || p.reach === 'grand_canyon_lower') {
          const pr = activeMetrics?.streamflows?.find(s => s.id === '09402500')?.flow_cfs;
          const dc = activeMetrics?.streamflows?.find(s => s.id === '09404200')?.flow_cfs;
          if (pr != null && dc != null && Math.abs(pr - dc) >= 1500) {
            waveTransitHoverHtml = `
              <div style="margin-top:4px; padding:3px 6px; background:#fef3c7; border:1px solid #fde68a; border-radius:3px; font-size:10px; color:#78350f;">
                Active wave in transit (~32h lag between Phantom Ranch &amp; Diamond Creek)
              </div>
            `;
          }
        }

        const hoverCondLabel = window.USGSClient?.isConditionStatus && window.USGSClient.isConditionStatus(p.status)
          ? `${window.USGSClient.formatConditionLabel(p.status)} (USGS)`
          : 'Offline / N/A';
        const hoverFlowHtml = isUngaged
          ? `<span style="font-size:12.5px; font-weight:700; color:#648299;">Ungaged Reach</span>`
          : ((p.flow_cfs != null && Number.isFinite(Number(p.flow_cfs)))
              ? `${Number(p.flow_cfs).toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span>`
              : `<span style="font-size:12px; font-weight:600; color:#64748b;">${hoverCondLabel}</span>`);

        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width: 190px; max-width: 270px; line-height:1.4;">
            <div style="font-size:9.5px; font-weight:700; color:#0369a1; text-transform:uppercase; letter-spacing:0.04em;">${kicker}</div>
            <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${p.name}</strong>
            <div style="font-size:15px; font-weight:800; color:#0284c7; font-variant-numeric:tabular-nums; margin:3px 0;">
              ${hoverFlowHtml} ${healthText}
            </div>
            <div style="font-size:10.5px; color:#64748b;">${stationLabel}</div>
            ${waveTransitHoverHtml}
          </div>
        `, e.lngLat, 'rivers');
      });

      map.on('mouseleave', layerId, () => {
        hideHoverTooltip('rivers');
      });

      map.on('click', layerId, (e) => {
        if (e.originalEvent && e.originalEvent._handled) return;
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, [
          'streamflow-gauges-hit-buffer', 'topology-junctions-hit-buffer', 'topology-sections-hit-buffer', 'dams-layer', 'tunnels-portals-layer', 
          'tunnels-hit-buffer', 'canals-hit-buffer'
        ])) return;
        if (e.originalEvent) e.originalEvent._handled = true;
        openReachPopup(e.features[0].properties, e.lngLat);
      });
    });
    initGisDebuggingLayers(riverNetwork);
  }

  function initGisDebuggingLayers(riverNetwork) {
    if (!map || !riverNetwork) return;

    // 1. Downstream Flow Direction Arrow Icon
    if (!map.hasImage('flow-arrow')) {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(2, 3);
      ctx.lineTo(14, 8);
      ctx.lineTo(2, 13);
      ctx.lineTo(5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      map.addImage('flow-arrow', ctx.getImageData(0, 0, 16, 16));
    }

    // 2. Confluence Square Icon (■ Square symbol for River Junctions)
    if (!map.hasImage('confluence-square')) {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d97706'; // Amber / gold
      ctx.fillRect(2, 2, 12, 12);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(2, 2, 12, 12);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(3.5, 3.5, 9, 9);
      map.addImage('confluence-square', ctx.getImageData(0, 0, 16, 16));
    }

    // 3. Downstream Flow Direction Symbol Layer
    if (!map.getLayer('flow-direction-arrows')) {
      const showArrows = (document.getElementById('toggle-flow-arrows') || document.getElementById('toggle-gis-flow-arrows'))?.checked ?? false;
      map.addLayer({
        id: 'flow-direction-arrows',
        type: 'symbol',
        source: 'rivers',
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 110,
          'icon-image': 'flow-arrow',
          'icon-size': 0.85,
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'visibility': showArrows ? 'visible' : 'none'
        }
      });
    }

    // 4. Confluence Junctions (■ Squares where rivers meet)
    const confluenceJunctions = [
      { id: 'conf_green_colorado', name: 'Green River & Colorado River Confluence', trib: 'Green River', main: 'Colorado River', reach_id: 'cataract_canyon', location: 'Canyonlands National Park, UT', coord: [-109.88642, 38.19008] },
      { id: 'conf_gunnison_colorado', name: 'Gunnison River Confluence', trib: 'Gunnison River', main: 'Colorado River', reach_id: 'gunnison_river', location: 'Grand Junction, CO', coord: [-108.57797, 39.06208] },
      { id: 'conf_sanjuan_colorado', name: 'San Juan River Confluence', trib: 'San Juan River', main: 'Colorado River', reach_id: 'sanjuan_submerged_path', location: 'Lake Powell, UT', coord: [-110.9094, 37.1776] },
      { id: 'conf_littleco_colorado', name: 'Little Colorado River Confluence', trib: 'Little Colorado River', main: 'Colorado River', reach_id: 'little_colorado_river', location: 'Grand Canyon, AZ', coord: [-111.80046, 36.19363] },
      { id: 'conf_virgin_colorado', name: 'Virgin River Confluence', trib: 'Virgin River', main: 'Colorado River', reach_id: 'virgin_river', location: 'Lake Mead (Overton Arm), NV', coord: [-114.4055891, 36.1422271] },
      { id: 'conf_gila_colorado', name: 'Gila River & Colorado River Confluence', trib: 'Gila River', main: 'Colorado River', reach_id: 'gila_lower', location: 'Dome / Yuma, AZ', coord: [-114.55518, 32.7205588] },
      { id: 'conf_dolores_colorado', name: 'Dolores River Confluence', trib: 'Dolores River', main: 'Colorado River', reach_id: 'dolores_bedrock_cisco', location: 'Cisco / Dewey Bridge, UT', coord: [-109.28128, 38.82023] },
      { id: 'conf_roaringfork_colorado', name: 'Roaring Fork River Confluence', trib: 'Roaring Fork River', main: 'Colorado River', reach_id: 'roaring_fork_river', location: 'Glenwood Springs, CO', coord: [-107.3299, 39.54926] },
      { id: 'conf_eagle_colorado', name: 'Eagle River Confluence', trib: 'Eagle River', main: 'Colorado River', reach_id: 'eagle_river', location: 'Dotsero, CO', coord: [-107.05802, 39.64639] },
      { id: 'conf_blue_colorado', name: 'Blue River Confluence', trib: 'Blue River', main: 'Colorado River', reach_id: 'blue_river', location: 'Kremmling, CO', coord: [-106.41318, 40.04007] },
      { id: 'conf_fraser_colorado', name: 'Fraser River Confluence', trib: 'Fraser River', main: 'Colorado River', reach_id: 'fraser_river', location: 'Granby / Windy Gap, CO', coord: [-105.9814, 40.1050] },
      { id: 'conf_williams_colorado', name: 'Williams Fork Confluence', trib: 'Williams Fork', main: 'Colorado River', reach_id: 'williams_fork', location: 'Parshall, CO', coord: [-106.1805, 40.0562] },
      { id: 'conf_muddy_colorado', name: 'Muddy Creek Confluence', trib: 'Muddy Creek', main: 'Colorado River', reach_id: 'muddy_creek_co', location: 'Kremmling, CO', coord: [-106.41318, 40.04007] },
      { id: 'conf_dirtydevil_colorado', name: 'Dirty Devil River Confluence', trib: 'Dirty Devil River', main: 'Colorado River', reach_id: 'dirty_devil_river', location: 'Hite / Lake Powell, UT', coord: [-110.3964036, 37.8830717] },
      { id: 'conf_escalante_colorado', name: 'Escalante River Confluence', trib: 'Escalante River', main: 'Colorado River', reach_id: 'escalante_river', location: 'Lake Powell, UT', coord: [-110.86985, 37.28648] },
      { id: 'conf_paria_colorado', name: 'Paria River Confluence', trib: 'Paria River', main: 'Colorado River', reach_id: 'paria_river', location: 'Lees Ferry, AZ', coord: [-111.6008, 36.8584] },
      { id: 'conf_kanab_colorado', name: 'Kanab Creek Confluence', trib: 'Kanab Creek', main: 'Colorado River', reach_id: 'kanab_creek', location: 'Grand Canyon, AZ', coord: [-112.6294, 36.3914] },
      { id: 'conf_havasu_colorado', name: 'Havasu Creek Confluence', trib: 'Havasu Creek', main: 'Colorado River', reach_id: 'havasu_creek', location: 'Grand Canyon, AZ', coord: [-112.7636888, 36.3081288] },
      { id: 'conf_billwilliams_colorado', name: 'Bill Williams River Confluence', trib: 'Bill Williams River', main: 'Colorado River', reach_id: 'bill_williams_river', location: 'Lake Havasu, AZ', coord: [-114.1366, 34.3047] },
      { id: 'conf_yampa_green', name: 'Yampa River & Green River Confluence', trib: 'Yampa River', main: 'Green River', reach_id: 'yampa_river', location: 'Echo Park, Dinosaur NM, CO', coord: [-108.98454, 40.52638] },
      { id: 'conf_littlesnake_yampa', name: 'Little Snake & Yampa River Confluence', trib: 'Little Snake River', main: 'Yampa River', reach_id: 'little_snake_river', location: 'Lily Park / Dinosaur NM, CO', coord: [-108.4564, 40.45216] },
      { id: 'conf_white_green', name: 'White River & Green River Confluence', trib: 'White River', main: 'Green River', reach_id: 'white_river', location: 'Ouray, UT', coord: [-109.68023, 40.06197] },
      { id: 'conf_duchesne_green', name: 'Duchesne River & Green River Confluence', trib: 'Duchesne River', main: 'Green River', reach_id: 'duchesne_river', location: 'Ouray, UT', coord: [-109.67989, 40.06228] },
      { id: 'conf_price_green', name: 'Price River & Green River Confluence', trib: 'Price River', main: 'Green River', reach_id: 'price_river', location: 'Desolation Canyon, UT', coord: [-110.1057, 39.1794] },
      { id: 'conf_sanrafael_green', name: 'San Rafael River & Green River Confluence', trib: 'San Rafael River', main: 'Green River', reach_id: 'san_rafael_river', location: 'Green River, UT', coord: [-110.10388, 38.7758] },
      { id: 'conf_animas_sanjuan', name: 'Animas River & San Juan Confluence', trib: 'Animas River', main: 'San Juan River', reach_id: 'animas_river', location: 'Farmington, NM', coord: [-108.22275, 36.71454] },
      { id: 'conf_uncompahgre_gunnison', name: 'Uncompahgre & Gunnison River Confluence', trib: 'Uncompahgre River', main: 'Gunnison River', reach_id: 'uncompahgre_river', location: 'Delta, CO', coord: [-108.09108, 38.75654] },
      { id: 'conf_fryingpan_roaringfork', name: 'Fryingpan & Roaring Fork Confluence', trib: 'Fryingpan River', main: 'Roaring Fork River', reach_id: 'fryingpan_river', location: 'Basalt, CO', coord: [-107.03448, 39.36652] },
      { id: 'conf_salt_gila', name: 'Salt River & Gila River Confluence', trib: 'Salt River', main: 'Gila River', reach_id: 'salt_river', location: 'Avondale / Phoenix, AZ', coord: [-112.30708, 33.38181] },
      { id: 'conf_verde_salt', name: 'Verde River & Salt River Confluence', trib: 'Verde River', main: 'Salt River', reach_id: 'verde_river', location: 'Fountain Hills, AZ', coord: [-111.66143, 33.54635] },
      { id: 'conf_sanpedro_gila', name: 'San Pedro & Gila River Confluence', trib: 'San Pedro River', main: 'Gila River', reach_id: 'san_pedro_river', location: 'Winkelman, AZ', coord: [-110.782763, 32.9841771] },
      { id: 'conf_muddy_virgin', name: 'Muddy River Confluence', trib: 'Muddy River', main: 'Virgin River / Lake Mead', reach_id: 'muddy_river', location: 'Moapa Valley / Overton, NV', coord: [-114.34913, 36.45232] }
    ];

    const junctionsGeoJSON = {
      type: 'FeatureCollection',
      features: confluenceJunctions.map(c => ({
        type: 'Feature',
        properties: {
          id: c.id,
          name: c.name,
          tributary: c.trib,
          mainstem: c.main,
          reach_id: c.reach_id,
          location: c.location,
          coord_str: `[${c.coord[0].toFixed(5)}, ${c.coord[1].toFixed(5)}]`
        },
        geometry: { type: 'Point', coordinates: c.coord }
      }))
    };

    if (!map.getSource('topology-junctions')) {
      map.addSource('topology-junctions', { type: 'geojson', data: junctionsGeoJSON });
      const showJunctions = document.getElementById('toggle-topology-junctions')?.checked ?? false;

      map.addLayer({
        id: 'topology-junctions',
        type: 'symbol',
        source: 'topology-junctions',
        layout: {
          'icon-image': 'confluence-square',
          'icon-size': 1.0,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'visibility': showJunctions ? 'visible' : 'none'
        }
      });

      map.addLayer({
        id: 'topology-junctions-hit-buffer',
        type: 'circle',
        source: 'topology-junctions',
        layout: { 'visibility': showJunctions ? 'visible' : 'none' },
        paint: {
          'circle-radius': 18,
          'circle-opacity': 0.0001
        }
      });

      map.on('mousemove', 'topology-junctions-hit-buffer', (e) => {
        if (!e.features.length) return;
        map.getCanvas().style.cursor = 'pointer';
        const p = e.features[0].properties;
        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width: 220px; line-height:1.4;">
            <div style="font-size:9.5px; font-weight:700; color:#d97706; text-transform:uppercase; letter-spacing:0.04em;">CONFLUENCE JUNCTION</div>
            <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${p.name}</strong>
            <div style="font-size:11.5px; color:#334155; margin:3px 0;">
              Tributary <strong>${p.tributary}</strong> joins <strong>${p.mainstem}</strong>
            </div>
            <div style="font-size:10.5px; color:#64748b; margin-top:2px;">
              ${p.location}
            </div>
            <div style="font-size:10px; color:#94a3b8; font-family:monospace; margin-top:3px;">
              WGS84: ${p.coord_str}
            </div>
          </div>
        `, e.lngLat, 'topology-junctions');
      });

      map.on('mouseleave', 'topology-junctions-hit-buffer', () => {
        hideHoverTooltip('topology-junctions');
      });

      map.on('click', 'topology-junctions-hit-buffer', (e) => {
        if (!e.features.length) return;
        if (e.originalEvent) e.originalEvent._handled = true;
        const p = e.features[0].properties;
        if (p.reach_id) highlightSelectedReach(p.reach_id);
      });
    } else {
      map.getSource('topology-junctions').setData(junctionsGeoJSON);
    }

    // 5. Reach Section Nodes (Start & End Vertices of Reaches)
    // Distinguishes: Headwaters Origin (● Green), Reach Section Boundary (● Blue), Basin Terminus (● Red)
    function isNearConfluence(coord) {
      return confluenceJunctions.some(c => Math.hypot(coord[0] - c.coord[0], coord[1] - c.coord[1]) < 0.007);
    }

    const sectionNodeFeatures = [];
    (riverNetwork.features || []).forEach((feat, idx) => {
      const geom = feat.geometry;
      if (!geom) return;
      const p = feat.properties || {};
      let startCoord, endCoord;

      if (geom.type === 'LineString') {
        const coords = geom.coordinates;
        if (coords && coords.length >= 2) {
          startCoord = coords[0];
          endCoord = coords[coords.length - 1];
        }
      } else if (geom.type === 'MultiLineString') {
        const lines = geom.coordinates;
        if (lines && lines.length > 0) {
          const firstLine = lines[0];
          const lastLine = lines[lines.length - 1];
          if (firstLine && firstLine.length > 0) startCoord = firstLine[0];
          if (lastLine && lastLine.length > 0) endCoord = lastLine[lastLine.length - 1];
        }
      }

      if (startCoord) {
        // Is this coordinate close to an upstream reach's end?
        const isInternalStart = (riverNetwork.features || []).some(f2 => {
          if (f2 === feat) return false;
          const g2 = f2.geometry;
          if (!g2) return false;
          let e2;
          if (g2.type === 'LineString' && g2.coordinates?.length >= 2) e2 = g2.coordinates[g2.coordinates.length - 1];
          else if (g2.type === 'MultiLineString' && g2.coordinates?.length > 0) {
            const ll = g2.coordinates[g2.coordinates.length - 1];
            if (ll?.length > 0) e2 = ll[ll.length - 1];
          }
          return e2 && Math.hypot(startCoord[0] - e2[0], startCoord[1] - e2[1]) < 0.008;
        });

        const isConf = isNearConfluence(startCoord);
        const role = (!isInternalStart && !isConf) ? 'headwater_start' : 'section_boundary';
        const roleLabel = role === 'headwater_start' ? 'Reach Start (Headwaters Origin)' : 'Reach Section Boundary';
        const roleColor = role === 'headwater_start' ? '#10b981' : '#0284c7';

        sectionNodeFeatures.push({
          type: 'Feature',
          properties: {
            node_id: `${p.reach || idx}_start`,
            reach_id: p.reach || p.reach_id || `reach_${idx}`,
            reach_name: p.name || 'Unnamed Reach',
            reach_type: p.reach_type || 'free_flowing',
            node_role: role,
            role_label: roleLabel,
            color: roleColor,
            coord_str: `[${startCoord[0].toFixed(5)}, ${startCoord[1].toFixed(5)}]`
          },
          geometry: { type: 'Point', coordinates: [startCoord[0], startCoord[1]] }
        });
      }

      if (endCoord) {
        const isTerminus = Math.hypot(endCoord[0] - (-114.81364), endCoord[1] - 32.49429) < 0.015;
        const isConf = isNearConfluence(endCoord);

        if (!isConf || isTerminus) {
          const role = isTerminus ? 'basin_terminus' : 'section_boundary';
          const roleLabel = isTerminus ? 'Basin Terminus (Mexico Boundary)' : 'Reach Section Boundary';
          const roleColor = isTerminus ? '#ef4444' : '#0284c7';

          sectionNodeFeatures.push({
            type: 'Feature',
            properties: {
              node_id: `${p.reach || idx}_end`,
              reach_id: p.reach || p.reach_id || `reach_${idx}`,
              reach_name: p.name || 'Unnamed Reach',
              reach_type: p.reach_type || 'free_flowing',
              node_role: role,
              role_label: roleLabel,
              color: roleColor,
              coord_str: `[${endCoord[0].toFixed(5)}, ${endCoord[1].toFixed(5)}]`
            },
            geometry: { type: 'Point', coordinates: [endCoord[0], endCoord[1]] }
          });
        }
      }
    });

    const sectionNodesGeoJSON = {
      type: 'FeatureCollection',
      features: sectionNodeFeatures
    };

    if (!map.getSource('topology-sections')) {
      map.addSource('topology-sections', { type: 'geojson', data: sectionNodesGeoJSON });
      const showSections = document.getElementById('toggle-topology-sections')?.checked ?? false;

      // Outer casing
      map.addLayer({
        id: 'topology-sections-casing',
        type: 'circle',
        source: 'topology-sections',
        layout: { 'visibility': showSections ? 'visible' : 'none' },
        paint: {
          'circle-color': '#ffffff',
          'circle-radius': 5.5,
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1.2
        }
      });

      // Core colored by role
      map.addLayer({
        id: 'topology-sections-core',
        type: 'circle',
        source: 'topology-sections',
        layout: { 'visibility': showSections ? 'visible' : 'none' },
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': 4.0
        }
      });

      // Hit buffer for hover and clicks
      map.addLayer({
        id: 'topology-sections-hit-buffer',
        type: 'circle',
        source: 'topology-sections',
        layout: { 'visibility': showSections ? 'visible' : 'none' },
        paint: {
          'circle-radius': 18,
          'circle-opacity': 0.0001
        }
      });

      map.on('mousemove', 'topology-sections-hit-buffer', (e) => {
        if (!e.features.length) return;
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features[0].properties;
        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width: 220px; line-height:1.4;">
            <div style="font-size:9.5px; font-weight:700; color:${props.color}; text-transform:uppercase; letter-spacing:0.04em;">${props.role_label}</div>
            <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${props.reach_name}</strong>
            <div style="font-size:10.5px; color:#64748b; font-family:monospace; margin-top:3px;">
              WGS84: ${props.coord_str}
            </div>
            <div style="font-size:10px; color:#475569; margin-top:3px;">
              Reach ID: <code>${props.reach_id}</code> (${props.reach_type})
            </div>
          </div>
        `, e.lngLat, 'topology-sections');
      });

      map.on('mouseleave', 'topology-sections-hit-buffer', () => {
        hideHoverTooltip('topology-sections');
      });

      map.on('click', 'topology-sections-hit-buffer', (e) => {
        if (!e.features.length) return;
        if (e.originalEvent) e.originalEvent._handled = true;
        const props = e.features[0].properties;
        highlightSelectedReach(props.reach_id);
      });
    } else {
      map.getSource('topology-sections').setData(sectionNodesGeoJSON);
    }
  }

  function openReachPopup(p, lngLat) {
    window.openReachPopup = openReachPopup;
    const isCanalAlimentador = p.reach === 'div_canal_alimentador_central' || p.reach === 'canal_alimentador_central' || p.id === '09522000';
    const isUngaged = p.reach_type === 'ungaged' || p.status === 'ungaged';
    const gaugeId = p.gauge_id;
    const portalId = gaugeId || p.portal_gauge_id || null;
    const portal = isUngaged ? null : getPortalInfo({ id: portalId, name: p.name });
    const catBadge = isCanalAlimentador
      ? '<span style="font-size:9.5px;font-weight:700;color:#2b5c8f;background:#ebe4d6;border:1px solid #cfc8ba;padding:1px 5px;border-radius:2px;">Conveyance Canal (1944 Treaty)</span>'
      : (p.category === 'mainstem'
          ? '<span style="font-size:9.5px;font-weight:700;color:#2b5c8f;background:#ebe4d6;padding:1px 5px;border-radius:2px;">Mainstem Reach</span>'
          : (p.category === 'major_tributary'
              ? '<span style="font-size:9.5px;font-weight:700;color:#2b5c8f;background:#ebe4d6;padding:1px 5px;border-radius:2px;">Major Tributary</span>'
              : '<span style="font-size:9.5px;font-weight:600;color:#2b5c8f;background:#f2ede2;padding:1px 5px;border-radius:2px;">Tributary Stream</span>'));

    const timeHtml = p.timestamp ? `<div style="font-size:10px;color:#5c5346;margin-top:3px;">Measured: ${formatTimestamp(p.timestamp)}</div>` : '';
    
    // Concise descriptive note (at most 1 sentence)
    let singleSentenceNote = '';
    if (p.notes && p.notes !== p.gauge_info) {
      singleSentenceNote = p.notes.split('. ')[0];
      if (!singleSentenceNote.endsWith('.')) singleSentenceNote += '.';
    }
    const notesHtml = singleSentenceNote ? `<div style="font-size:10.5px;color:#5c5346;margin-top:4px;line-height:1.35;">${singleSentenceNote}</div>` : '';

    const norm = p.hist_normal_cfs ? Number(p.hist_normal_cfs) : (gaugeId ? getHistoricalNormal(gaugeId) : null);
    let healthHtml = '';
    if (norm && norm > 0 && p.flow_cfs != null) {
      const pct = p.health_pct != null ? Number(p.health_pct) : Math.round((Number(p.flow_cfs) / norm) * 100);
      const color = p.health_color || flowHealthColor(pct);
      const label = p.health_label || flowHealthLabel(pct);
      healthHtml = `
        <div style="margin-top:5px; padding:4px 8px; background:#f2ede2; border:1px solid #cfc8ba; border-radius:3px; display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:10px; color:#5c5346; font-weight:600;">vs. Hist. Daily Avg</span>
          <span style="font-size:12px; font-weight:800; color:${color}; font-variant-numeric:tabular-nums;">${pct}% <span style="font-size:10px; font-weight:600;">(${label})</span></span>
        </div>
        <div style="margin-top:2px; font-size:9.5px; color:#786e60;">Avg today: ${Math.round(norm).toLocaleString()} cfs</div>
      `;
    }

    highlightSelectedReach(p.reach);

    let conf = p.confluence_info;
    if (typeof conf === 'string') {
      try { conf = JSON.parse(conf); } catch (e) { conf = null; }
    }
    let confluenceHtml = '';
    if (conf && conf.confluence_name) {
      const qUp = Math.round(Number(conf.mainstem_upstream?.cfs) || 0);
      const isDiversion = Boolean(
        conf.is_diversion ||
        conf.tributary?.is_diversion ||
        (conf.tributary?.name && conf.tributary.name.toLowerCase().includes('diversion'))
      );
      const rawTrib = Math.round(Number(conf.tributary?.cfs) || 0);
      const qTrib = isDiversion ? -Math.abs(rawTrib) : rawTrib;
      const qReach = Math.round(Number(p.flow_cfs) || 0);

      // Confluence combined inflow right at the confluence junction
      const qConfluenceCombined = qUp + qTrib;
      // Net additional water picked up (or lost) between the confluence and downstream reach gage
      const delta = qReach - qConfluenceCombined;

      let deltaRow = '';
      if (delta > 0) {
        deltaRow = `
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#4f463a; margin-bottom:2px;" title="Additional water picked up via unmeasured lateral tributaries, springs, groundwater accretion, or diurnal wave travel lag between the confluence and downstream gage">
            <span>+ Additional Inflow to Downstream Gage:</span>
            <strong style="color:#059669; font-variant-numeric:tabular-nums;">+${delta.toLocaleString()} cfs</strong>
          </div>
        `;
      } else if (delta < 0) {
        deltaRow = `
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#4f463a; margin-bottom:2px;" title="Channel seepage, irrigation/canal diversions, evaporation, or diurnal wave travel lag between the confluence and downstream gage">
            <span>- Diversions & Losses to Downstream Gage:</span>
            <strong style="color:#d97706; font-variant-numeric:tabular-nums;">-${Math.abs(delta).toLocaleString()} cfs</strong>
          </div>
        `;
      }

      const downstreamLabel = conf.downstream_gage ? ` (${conf.downstream_gage})` : '';

      confluenceHtml = `
        <div style="margin-top:6px; padding:6px 8px; background:#ebe4d6; border:1px solid #cfc8ba; border-radius:3px;">
          <div style="font-size:9px; font-weight:800; color:#2b5c8f; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:2px;">
            Confluence Mass Balance
          </div>
          <div style="font-size:10.5px; font-weight:700; color:#0f172a; margin-bottom:3px;">
            ${conf.confluence_name}
          </div>
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#4f463a; margin-bottom:2px;">
            <span>↑ Upstream Mainstem:</span>
            <strong style="color:#2b5c8f; font-variant-numeric:tabular-nums;">${qUp.toLocaleString()} cfs</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#4f463a; margin-bottom:3px;">
            <span>${isDiversion ? '- Diversion' : '+ Inflow'} (${conf.tributary.name}):</span>
            <strong style="color:${isDiversion ? '#d97706' : '#2b5c8f'}; font-variant-numeric:tabular-nums;">${isDiversion ? '-' : ''}${Math.abs(rawTrib).toLocaleString()} cfs</strong>
          </div>
          ${deltaRow}
          <div style="border-top:1px dashed #b8ae9c; padding-top:2px; margin-top:2px; display:flex; justify-content:space-between; font-size:10.5px; font-weight:800; color:#0f172a;">
            <span>= Reach Discharge${downstreamLabel}:</span>
            <span style="color:#2b5c8f; font-variant-numeric:tabular-nums;">${qReach.toLocaleString()} cfs</span>
          </div>
        </div>
      `;
    }

    let waveTransitClickHtml = '';
    if (p.reach === 'grand_canyon' || p.reach === 'grand_canyon_lower') {
      const pr = activeMetrics?.streamflows?.find(s => s.id === '09402500')?.flow_cfs;
      const dc = activeMetrics?.streamflows?.find(s => s.id === '09404200')?.flow_cfs;
      if (pr != null && dc != null && Math.abs(pr - dc) >= 1500) {
        waveTransitClickHtml = `
          <div style="margin-top:6px; padding:6px 8px; background:#fef3c7; border:1px solid #fde68a; border-radius:3px;">
            <div style="font-size:9.5px; font-weight:800; color:#b45309; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:2px;">
              Active Flood Wave in Transit (~32-Hr Travel Lag)
            </div>
            <div style="font-size:10px; color:#78350f; line-height:1.35;">
              Phantom Ranch (<strong>${Math.round(pr).toLocaleString()} cfs</strong>) to Diamond Creek (<strong>${Math.round(dc).toLocaleString()} cfs</strong>) over 137 canyon miles.
            </div>
          </div>
        `;
      }
    }

    const hasNumericFlow = !isUngaged && p.flow_cfs != null && Number.isFinite(Number(p.flow_cfs));
    const clickCondLabel = window.USGSClient?.isConditionStatus && window.USGSClient.isConditionStatus(p.status)
      ? `${window.USGSClient.formatConditionLabel(p.status)} (USGS)`
      : 'Station Offline';
    const dischargeValueHtml = isUngaged
      ? `<span style="font-size:13px; font-weight:700; color:#5c6f7e;">Ungaged Section</span>`
      : (hasNumericFlow
          ? `<span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${Number(p.flow_cfs).toLocaleString()} <span style="font-size:10px; font-weight:600; color:#5c5346;">cfs</span></span>`
          : `<span style="font-size:13px; font-weight:700; color:#64748b;">${clickCondLabel}</span>`);

    const dataHtml = `
      <div style="padding:2px;">
        <div style="margin-bottom:3px;">${catBadge}</div>
        <strong style="font-size:13px; color:#0f172a; line-height:1.3; display:block;">${p.name}</strong>
        <div style="margin:5px 0; padding:5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
          <span style="font-size:11px; color:#5c5346; font-weight:600;">Discharge:</span>
          ${dischargeValueHtml}
        </div>
        ${healthHtml}
        ${confluenceHtml}
        ${waveTransitClickHtml}
        ${timeHtml}
        ${notesHtml}
        ${isCanalAlimentador ? `
        <div style="font-size:10.5px; color:#3e3226; margin-top:5px; line-height:1.35; border-top:1px solid #cfc8ba; padding-top:4px;">
          <strong>Legal Allocation:</strong> 1.50 MAF/yr (~2,072 cfs) under the 1944 Treaty (Morelos Dam). Verified at border via USGS #09522000.
        </div>` : ''}
        ${formatPortalHtml(portal, '#2b5c8f')}
      </div>
    `;

    const cleanReachName = (p.name || 'River Reach').replace(/["\\]/g, '');
    let apiSpec = null;

    if (isCanalAlimentador || portalId === "09522000") {
      apiSpec = buildUsgsFlowApiSpec('09522000', 'Colorado River at NIB above Morelos Dam', {
        isDaily: true,
        codeTitle: 'USGS / CILA Border #09522000',
        notes: 'Verified at border via USGS #09522000 above Morelos Dam.'
      });
    } else if (!isUngaged && portalId) {
      const isUsbrReach = portalId.startsWith('USBR') || (p.name && p.name.includes('USBR'));
      const isCdssReach = portalId.endsWith('CO') || portalId.endsWith('TUNCO') || portalId.endsWith('DIVCO');
      if (isUsbrReach) {
        apiSpec = buildUsbrHourlyApiSpec(portalId, cleanReachName);
      } else if (isCdssReach) {
        apiSpec = buildCdwrTunnelApiSpec(portalId, cleanReachName);
      } else {
        apiSpec = buildUsgsFlowApiSpec(portalId, cleanReachName, {
          codeTitle: `USGS Reach #${portalId}`,
          notes: gaugeId ? `Discharge indexed from USGS gage #${portalId}.` : `Mass-balance section anchored to USGS gage #${portalId}.`
        });
      }
    }

    const popupHtml = formatTabbedPopup({
      dataHtml,
      ...(apiSpec || {})
    });
    // Anchor river info popup off to the clear side of the clicked segment so it never obscures the reach
    let popupAnchor = 'left';
    let popupOffset = [36, 0];
    if (map && lngLat) {
      try {
        const pt = map.project(lngLat);
        const w = map.getCanvas()?.clientWidth || window.innerWidth || 1200;
        const h = map.getCanvas()?.clientHeight || window.innerHeight || 800;
        const openLeft = pt.x > w * 0.5;
        const nearTop = pt.y < h * 0.35;
        const nearBottom = pt.y > h * 0.65;
        if (openLeft) {
          popupAnchor = nearTop ? 'top-right' : (nearBottom ? 'bottom-right' : 'right');
          popupOffset = nearTop ? [-30, 24] : (nearBottom ? [-30, -24] : [-36, 0]);
        } else {
          popupAnchor = nearTop ? 'top-left' : (nearBottom ? 'bottom-left' : 'left');
          popupOffset = nearTop ? [30, 24] : (nearBottom ? [30, -24] : [36, 0]);
        }
      } catch (_) {}
    }
    const popup = new maplibregl.Popup({ anchor: popupAnchor, offset: popupOffset }).setHTML(popupHtml);
    showFeaturePopup(popup, lngLat);
    return popup;
  }
  window.openReachPopup = openReachPopup;

  // 5. Trans-Mountain Tunnels & Conveyance Canals (Separate Layers)
  if (geo.tunnels) {
    const isTunnel = (t) => Boolean(t && (t.conduit_type === 'tunnel' || (t.id && t.id.endsWith("TUNCO"))));
    const tunnelFeats = geo.tunnels.filter(isTunnel);
    const canalFeats = geo.tunnels.filter(t => !isTunnel(t));

    // 5a. Trans-Mountain Tunnels under Divide
    if (!map.getSource('tunnels')) {
      const tunnelLineFeats = [];
      const tunnelPortalFeats = [];

      tunnelFeats.forEach(t => {
        const metric = cachedMetrics?.tunnels?.find(m => m.id === t.id);
        const hasLive = Boolean(metric);
        const flow = hasLive ? metric.flow_cfs : (t.flow_cfs ?? null);
        const cap = t.capacity_cfs || (t.id === 'MOFTUNCO' ? 1280 : (t.id === 'BOUTUNCO' ? 945 : 1020));

        tunnelLineFeats.push({
          type: 'Feature',
          properties: {
            ...t,
            has_live_telemetry: hasLive,
            flow_cfs: flow,
            capacity_cfs: cap,
            timestamp: metric ? metric.timestamp : null
          },
          geometry: { type: 'LineString', coordinates: t.coords }
        });

        if (t.coords && t.coords.length >= 2) {
          tunnelPortalFeats.push({
            type: 'Feature',
            properties: {
              ...t,
              has_live_telemetry: hasLive,
              flow_cfs: flow,
              capacity_cfs: cap,
              portal_name: `Basin Intake (${t.from})`,
              portal_type: 'intake'
            },
            geometry: { type: 'Point', coordinates: t.coords[0] }
          });
          tunnelPortalFeats.push({
            type: 'Feature',
            properties: {
              ...t,
              has_live_telemetry: hasLive,
              flow_cfs: flow,
              capacity_cfs: cap,
              portal_name: `Out-of-Basin Outlet (${t.to})`,
              portal_type: 'outlet'
            },
            geometry: { type: 'Point', coordinates: t.coords[t.coords.length - 1] }
          });
        }
      });

      map.addSource('tunnels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: tunnelLineFeats }
      });

      map.addSource('tunnel-portals', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: tunnelPortalFeats }
      });

      const showTunnels = document.getElementById('toggle-tunnels')?.checked ?? true;

      // 1. Dark contrast casing under-stroke: guarantees tunnel lines stand out over any terrain/basemap
      map.addLayer({
        id: 'tunnels-casing',
        type: 'line',
        source: 'tunnels',
        layout: {
          'visibility': showTunnels ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#0f172a', /* Dark slate casing */
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            5, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.005], 3],
            8, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.008], 4],
            12, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.012], 6]
          ],
          'line-opacity': 0.8
        }
      });

      // 2. Core solid line in hydrologic blue
      map.addLayer({
        id: 'tunnels-line',
        type: 'line',
        source: 'tunnels',
        layout: {
          'visibility': showTunnels ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#0284c7',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            5, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.005], 1.5],
            8, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.008], 2.5],
            12, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.012], 4]
          ],
          'line-opacity': 1.0
        }
      });

      // 2b. Selected Tunnel Highlight (Editorial Cartographic Casing & Core)
      map.addLayer({
        id: 'tunnels-selected-highlight-casing',
        type: 'line',
        source: 'tunnels',
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'visibility': showTunnels ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#0f172a',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            5, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.005], 6],
            8, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.008], 8],
            12, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.012], 10]
          ],
          'line-opacity': 0.90
        }
      });
      map.addLayer({
        id: 'tunnels-selected-highlight-core',
        type: 'line',
        source: 'tunnels',
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'visibility': showTunnels ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#cbd5e1',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            5, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.005], 3],
            8, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.008], 4],
            12, ['+', ['*', ['coalesce', ['get', 'flow_cfs'], 150], 0.012], 5]
          ],
          'line-opacity': 1.0
        }
      });

      // 3. Intake and Outlet Portal Markers (Barbell-Type Pipeline Terminals)
      map.addLayer({
        id: 'tunnels-portals-layer',
        type: 'circle',
        source: 'tunnel-portals',
        layout: {
          'visibility': showTunnels ? 'visible' : 'none'
        },
        paint: {
          'circle-radius': [
            'interpolate', ['linear'], ['zoom'],
            5, 4.5,
            8, 6.5,
            12, 8.5
          ],
          'circle-color': '#0284c7',
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 2.5,
          'circle-opacity': 1.0
        }
      });

      // 4. Generous 24px hit buffer for tunnels and portals
      map.addLayer({
        id: 'tunnels-hit-buffer',
        type: 'line',
        source: 'tunnels',
        layout: {
          'visibility': showTunnels ? 'visible' : 'none'
        },
        paint: {
          'line-color': '#000000',
          'line-width': 24,
          'line-opacity': 0.0001
        }
      });

      const handleTunnelHover = (e) => {
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, ['dams-hit-buffer', 'dams-layer', 'streamflow-gauges-hit-buffer'])) return;
        map.getCanvas().style.cursor = 'pointer';
        const t = e.features[0].properties;
        const hasLive = Boolean(t.has_live_telemetry && t.flow_cfs !== null && t.flow_cfs !== undefined);
        const isCdwr = Boolean(t.id && t.id.endsWith('TUNCO'));
        let flowDisplay;
        if (!hasLive) {
          const capVal = Number(t.capacity_cfs || 0);
          flowDisplay = `<span style="font-size:13px; font-weight:700; color:#0369a1; font-variant-numeric:tabular-nums;">Design Capacity: ${capVal.toLocaleString()} cfs</span> <span style="font-size:10px; color:#64748b;">(Static — no live USGS/CDSS gage)</span>`;
        } else {
          const flowVal = Number(t.flow_cfs || 0);
          flowDisplay = flowVal > 0
            ? `<span style="font-size:15px; font-weight:800; color:#0284c7; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span></span>`
            : `<span style="font-size:13px; font-weight:700; color:#64748b;">0.0 cfs <span style="font-size:10px;">(Closed)</span></span>`;
        }
        const sourceSub = isCdwr
          ? `${t.operator ? t.operator + ' • ' : ''}CDSS #${t.id}`
          : (t.operator || 'Trans-Basin Export');

        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width: 200px; max-width: 280px; line-height:1.4;">
            <div style="font-size:9.5px; font-weight:700; color:#0369a1; text-transform:uppercase; letter-spacing:0.04em;">TRANS-BASIN DIVERSION TUNNEL</div>
            <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${t.name}</strong>
            <div style="margin:3px 0;">${flowDisplay}</div>
            <div style="font-size:10.5px; color:#64748b;">${sourceSub}</div>
          </div>
        `, e.lngLat, 'tunnels');
      };

      map.on('mousemove', 'tunnels-hit-buffer', handleTunnelHover);
      map.on('mousemove', 'tunnels-portals-layer', handleTunnelHover);

      const handleTunnelLeave = () => {
        hideHoverTooltip('tunnels');
      };
      map.on('mouseleave', 'tunnels-hit-buffer', handleTunnelLeave);
      map.on('mouseleave', 'tunnels-portals-layer', handleTunnelLeave);

      const handleTunnelClick = (e) => {
        if (e.originalEvent && e.originalEvent._handled) return;
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, ['streamflow-gauges-hit-buffer', 'dams-layer'])) return;
        if (e.originalEvent) e.originalEvent._handled = true;
        const t = e.features[0].properties;
        const hasLive = Boolean(t.has_live_telemetry && t.flow_cfs !== null && t.flow_cfs !== undefined);
        const isCdwr = Boolean(t.id && t.id.endsWith('TUNCO'));
        const flowVal = Number(t.flow_cfs || 0);
        const capDisplay = t.capacity_cfs ? `${Number(t.capacity_cfs).toLocaleString()} cfs` : '1,020 cfs';
        const portal = getPortalInfo(t);

        highlightSelectedConduit('tunnel', t.id);

        let singleSentenceNote = '';
        if (t.historical_note) {
          singleSentenceNote = t.historical_note.split('. ')[0];
          if (!singleSentenceNote.endsWith('.')) singleSentenceNote += '.';
        }

        const kpiBlock = hasLive
          ? `<div style="margin: 5px 0; padding: 5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
               <span style="font-size:11px; color:#5c5346; font-weight:600;">Current Diversion:</span>
               <span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} cfs</span>
             </div>`
          : `<div style="margin: 5px 0; padding: 5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba;">
               <div style="display:flex; justify-content:space-between; align-items:baseline;">
                 <span style="font-size:11px; color:#5c5346; font-weight:600;">Design Capacity:</span>
                 <span style="font-size:14px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${capDisplay}</span>
               </div>
               <div style="font-size:10px; color:#64748b; margin-top:2px;">No live USGS/CDSS real-time gage</div>
             </div>`;
        const lengthText = t.length_miles
          ? (isCdwr ? `${t.length_miles} miles under Divide` : `${t.length_miles} miles (trans-basin)`)
          : 'Trans-Basin Conduit';

        const dataHtml = `
          <div style="padding: 2px;">
            <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border:1px solid #cfc8ba; padding:1px 5px; border-radius:2px; display:inline-block; margin-bottom:3px;">Trans-Basin Diversion Tunnel</div>
            <strong style="font-size:13.5px; color:#0f172a; display:block;">${t.name}</strong>
            <span style="font-size:11px; color:#2b5c8f; font-weight:600;">${t.operator || ''}</span>
            ${kpiBlock}
            <div style="font-size:11px; line-height:1.4; color:#3e3226;">
              <strong>Destination:</strong> ${t.destination || t.to}<br>
              <strong>Length:</strong> ${lengthText}<br>
              <strong>Capacity:</strong> ${capDisplay}
              ${singleSentenceNote ? `<div style="margin-top:4px; font-size:10.5px; color:#5c5346;">${singleSentenceNote}</div>` : ''}
            </div>
            ${formatPortalHtml(portal, '#2b5c8f')}
          </div>
        `;
        const cleanTName = (t.name || '').replace(/["\\]/g, '');
        const apiSpec = isCdwr
          ? buildCdwrTunnelApiSpec(t.id, cleanTName, 'Trans-mountain diversion monitoring under Continental Divide.')
          : null;

        const popupHtml = formatTabbedPopup({
          dataHtml,
          ...(apiSpec || {})
        });
        const popup = new maplibregl.Popup({ offset: 8 }).setHTML(popupHtml);
        showFeaturePopup(popup, e.lngLat);
      };

      map.on('click', 'tunnels-hit-buffer', handleTunnelClick);
      map.on('click', 'tunnels-portals-layer', handleTunnelClick);
    }

    // 5b. Major Conveyance Canals (All-American Canal, CRA, CAP & Canal Alimentador Central)
    if (!map.getSource('canals')) {
      const canalsGeoJSON = {
        type: 'FeatureCollection',
        features: canalFeats.map(t => {
          const flow = t.flow_cfs || 0;
          return {
            type: 'Feature',
            properties: { 
              ...t,
              weight: computeCanalWeight(flow)
            },
            geometry: { type: 'LineString', coordinates: t.coords }
          };
        })
      };

      map.addSource('canals', { type: 'geojson', data: canalsGeoJSON });
      const showCanals = document.getElementById('toggle-canals')?.checked ?? true;
      // Crisp, pure blue dotted line for canals (dynamic line-width scaled with flow)
      map.addLayer({
        id: 'canals-line',
        type: 'line',
        source: 'canals',
        layout: {
          'visibility': showCanals ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#0284c7',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            6, ['coalesce', ['get', 'weight'], 2.8],
            10, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.25],
            13, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.6]
          ],
          'line-dasharray': [3, 2.5],
          'line-opacity': 1.0
        }
      });

      // Selected Canal Highlight (Editorial Cartographic Casing & Core)
      map.addLayer({
        id: 'canals-selected-highlight-casing',
        type: 'line',
        source: 'canals',
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'visibility': showCanals ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#0369a1',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            6, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.7],
            10, ['*', ['coalesce', ['get', 'weight'], 2.8], 2.0],
            13, ['*', ['coalesce', ['get', 'weight'], 2.8], 2.3]
          ],
          'line-opacity': 0.45
        }
      });
      map.addLayer({
        id: 'canals-selected-highlight-core',
        type: 'line',
        source: 'canals',
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'visibility': showCanals ? 'visible' : 'none',
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#38bdf8',
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            6, ['coalesce', ['get', 'weight'], 2.8],
            10, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.2],
            13, ['*', ['coalesce', ['get', 'weight'], 2.8], 1.4]
          ],
          'line-opacity': 0.95
        }
      });

      // Generous 22px hit buffer for canals
      map.addLayer({
        id: 'canals-hit-buffer',
        type: 'line',
        source: 'canals',
        layout: {
          'visibility': showCanals ? 'visible' : 'none'
        },
        paint: {
          'line-color': '#000000',
          'line-width': 22,
          'line-opacity': 0.0001
        }
      });

      map.on('mousemove', 'canals-hit-buffer', (e) => {
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, ['dams-hit-buffer', 'dams-layer', 'streamflow-gauges-hit-buffer'])) return;
        map.getCanvas().style.cursor = 'pointer';
        const t = e.features[0].properties;
        const isOffline = t.data_status === 'offline' || t.status === 'offline' || t.flow_cfs == null;
        const flowVal = Number(t.flow_cfs || 0);

        let flowDisplay = '';
        if (isOffline) {
          flowDisplay = `<span style="font-size:13px; font-weight:700; color:#dc2626;">Offline <span style="font-size:10px; color:#94a3b8;">(Discontinued)</span></span>`;
        } else if (t.data_status === 'delayed' || t.status === 'delayed') {
          flowDisplay = `<span style="font-size:15px; font-weight:800; color:#0284c7; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span></span> <span style="font-size:9.5px; font-weight:600; color:#b45309;">(Delayed)</span>`;
        } else {
          flowDisplay = `<span style="font-size:15px; font-weight:800; color:#0284c7; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} <span style="font-size:10.5px; font-weight:600; color:#64748b;">cfs</span></span>`;
        }

        showHoverTooltip(`
          <div style="font-family:'Inter',sans-serif; min-width: 200px; max-width: 280px; line-height:1.4;">
            <div style="font-size:9.5px; font-weight:700; color:#0369a1; text-transform:uppercase; letter-spacing:0.04em;">CONVEYANCE CANAL</div>
            <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${t.name}</strong>
            <div style="margin:3px 0;">${flowDisplay}</div>
            <div style="font-size:10.5px; color:#64748b;">${t.operator ? t.operator + ' • ' : ''}USGS #${t.id}</div>
          </div>
        `, e.lngLat, 'canals');
      });

      map.on('mouseleave', 'canals-hit-buffer', () => {
        hideHoverTooltip('canals');
      });

      map.on('click', 'canals-hit-buffer', (e) => {
        if (e.originalEvent && e.originalEvent._handled) return;
        if (!e.features.length) return;
        if (hasHigherPriorityFeature(e.point, ['streamflow-gauges-hit-buffer', 'dams-layer'])) return;
        if (e.originalEvent) e.originalEvent._handled = true;
        const t = e.features[0].properties;
        const isOffline = t.data_status === 'offline' || t.status === 'offline' || t.flow_cfs == null;
        const flowVal = Number(t.flow_cfs || 0);
        const portal = getPortalInfo(t);

        highlightSelectedConduit('canal', t.id);

        let singleSentenceNote = '';
        if (t.historical_note) {
          singleSentenceNote = t.historical_note.split('. ')[0];
          if (!singleSentenceNote.endsWith('.')) singleSentenceNote += '.';
        }

        const statusFlowBox = isOffline
          ? `<div style="margin: 5px 0; padding: 5px 8px; background:#fef2f2; border-radius:3px; border:1px solid #fecaca; display:flex; justify-content:space-between; align-items:baseline;">
               <span style="font-size:11px; color:#991b1b; font-weight:700;">Status:</span>
               <span style="font-size:12px; font-weight:700; color:#dc2626;">Offline (Discontinued USGS Station)</span>
             </div>`
          : `<div style="margin: 5px 0; padding: 5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; display:flex; justify-content:space-between; align-items:baseline;">
               <span style="font-size:11px; color:#5c5346; font-weight:600;">Current Diversion:</span>
               <span style="font-size:15px; font-weight:800; color:#2b5c8f; font-variant-numeric:tabular-nums;">${flowVal.toLocaleString()} cfs ${(t.data_status === 'delayed' || t.status === 'delayed') ? '<span style="font-size:9.5px; color:#b45309;">(Delayed)</span>' : ''}</span>
             </div>`;

        const dataHtml = `
          <div style="padding: 2px;">
            <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; border:1px solid #cfc8ba; padding:1px 5px; border-radius:2px; display:inline-block; margin-bottom:3px;">Major Conveyance Canal</div>
            <strong style="font-size:13.5px; color:#0f172a; display:block;">${t.name}</strong>
            <span style="font-size:11px; color:#2b5c8f; font-weight:600;">${t.operator || ''}</span>
            ${statusFlowBox}
            <div style="font-size:11px; line-height:1.4; color:#3e3226; margin-top:4px;">
              <strong>Destination:</strong> ${t.destination || t.to}<br>
              <strong>Length:</strong> ${t.length_miles} miles<br>
              ${t.timestamp ? `<strong>Measured:</strong> ${formatTimestamp(t.timestamp, { isMonthly: t.id === '09426650' || t.id === '09522000' })}<br>` : ''}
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

        const popupHtml = formatTabbedPopup({
          dataHtml,
          ...(apiSpec || {})
        });
        const popup = new maplibregl.Popup({ offset: 8 }).setHTML(popupHtml);
        showFeaturePopup(popup, e.lngLat);
      });
    }
  }

  // 6. Major Dams (Native WebGL Symbol Layer - Locks 1:1 with Map Canvas, Zero Drag Latency)
  if (geo.dams && !map.getSource('dams')) {
    const damsGeoJSON = {
      type: 'FeatureCollection',
      features: geo.dams.map(d => ({
        type: 'Feature',
        properties: { ...d },
        geometry: { type: 'Point', coordinates: [d.lon, d.lat] }
      }))
    };

    map.addSource('dams', { type: 'geojson', data: damsGeoJSON });

    // Custom SVG dam icon loaded into MapLibre GPU texture
    const damSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <rect x="3" y="3" width="30" height="30" rx="6" fill="#1e293b" stroke="#ffffff" stroke-width="2.5"/>
      <path d="M8 9h20l-3.2 18H11.2L8 9zm3.8 2.8l2.2 12.4h8l2.2-12.4H11.8z" fill="#38bdf8"/>
    </svg>`;

    const img = new Image(36, 36);
    img.onload = () => {
      if (!map.hasImage('dam-icon')) {
        map.addImage('dam-icon', img);
      }
      if (!map.getLayer('dams-hit-buffer')) {
        map.addLayer({
          id: 'dams-hit-buffer',
          type: 'circle',
          source: 'dams',
          paint: {
            'circle-radius': 20,
            'circle-opacity': 0.0001
          }
        });
      }
      if (!map.getLayer('dams-layer')) {
        map.addLayer({
          id: 'dams-layer',
          type: 'symbol',
          source: 'dams',
          layout: {
            'icon-image': 'dam-icon',
            'icon-size': 0.65,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true
          }
        });
      }
      ensurePointLayersOnTop();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(damSvg);

    const getDamBadgeLabel = (op) => {
      const s = String(op || '');
      if (/International|IBWC|CILA/i.test(s)) return 'International Dam';
      if (/Bureau|USBR|USACE|BIA/i.test(s)) return 'Federal Dam';
      return 'Municipal / District Dam';
    };

    const handleDamClick = (e) => {
      if (e.originalEvent && e.originalEvent._handled) return;
      if (!e.features.length) return;
      if (hasHigherPriorityFeature(e.point, ['streamflow-gauges-hit-buffer'])) return;
      if (e.originalEvent) e.originalEvent._handled = true;
      const d = e.features[0].properties;
      if (d.id) highlightActiveStationRow(d.id);
      const portal = getPortalInfo(d);
      const damBadge = getDamBadgeLabel(d.operator);
      let singleSentenceNote = '';
      if (d.historical_note) {
        singleSentenceNote = d.historical_note.split('. ')[0];
        if (!singleSentenceNote.endsWith('.')) singleSentenceNote += '.';
      }

      const dataHtml = `
        <div style="padding:2px;">
          <div style="font-size:9.5px; font-weight:700; color:#2b5c8f; background:#ebe4d6; padding:1px 5px; border-radius:2px; display:inline-block; margin-bottom:3px;">${damBadge}</div>
          <strong style="font-size:13.5px; color:#0f172a; display:block;">${d.name}</strong>
          <span style="font-size:11px; color:#5c5346; font-weight:600;">${d.operator}</span>
          <div style="margin:5px 0; padding:5px 8px; background:#f2ede2; border-radius:3px; border:1px solid #cfc8ba; font-size:11px; line-height:1.4; color:#3e3226;">
            <strong>Impounds:</strong> ${d.impounds}<br>
            <strong>Height:</strong> ${d.height_ft} ft | <strong>Built:</strong> ${d.year}<br>
            <strong>Purpose:</strong> ${d.purpose}
            ${singleSentenceNote ? `<div style="margin-top:3px; color:#5c5346; font-size:10.5px;">${singleSentenceNote}</div>` : ''}
          </div>
          ${formatPortalHtml(portal, '#2b5c8f')}
        </div>
      `;
      const apiSpec = buildDamApiSpec(d);
      const popupHtml = formatTabbedPopup({
        dataHtml,
        ...(apiSpec || {})
      });
      const popup = new maplibregl.Popup({ offset: 14 }).setHTML(popupHtml);
      showFeaturePopup(popup, e.lngLat);
    };

    const handleDamHover = (e) => {
      if (!e.features.length) return;
      const d = e.features[0].properties;
      const damBadge = getDamBadgeLabel(d.operator).toUpperCase();
      showHoverTooltip(`
        <div style="font-family:'Inter',sans-serif; min-width: 190px; line-height:1.4;">
          <div style="font-size:9.5px; font-weight:700; color:#0369a1; text-transform:uppercase; letter-spacing:0.04em;">${damBadge}</div>
          <strong style="font-size:13px; color:#0f172a; display:block; margin-top:1px;">${d.name}</strong>
          <div style="font-size:11px; color:#334155; margin:2px 0;">Impounds <strong>${d.impounds}</strong> • Height: ${d.height_ft} ft</div>
          <div style="font-size:10.5px; color:#64748b;">${d.operator} • Built ${d.year}</div>
        </div>
      `, e.lngLat, 'dams');
    };

    const handleDamLeave = () => {
      hideHoverTooltip('dams');
    };

    map.on('click', 'dams-layer', handleDamClick);
    map.on('click', 'dams-hit-buffer', handleDamClick);
    map.on('mousemove', 'dams-layer', handleDamHover);
    map.on('mousemove', 'dams-hit-buffer', handleDamHover);
    map.on('mouseleave', 'dams-layer', handleDamLeave);
    map.on('mouseleave', 'dams-hit-buffer', handleDamLeave);
  }

  ensurePointLayersOnTop();
}

function ensurePointLayersOnTop() {
  if (!map) return;
  const topPointLayers = [
    'ref-label-state',
    'ref-label-place',
    'flow-direction-arrows',
    'gis-flow-arrows',
    'topology-sections-casing',
    'topology-sections-core',
    'topology-junctions',
    'tunnels-portals-layer',
    'streamflow-gauges-casing',
    'streamflow-gauges-circle',
    'dams-layer',
    'streamflow-gauges-hit-buffer',
    'topology-sections-hit-buffer',
    'topology-junctions-hit-buffer',
    'dams-hit-buffer'
  ];
  topPointLayers.forEach(id => {
    if (map.getLayer(id)) {
      map.moveLayer(id);
    }
  });
}

