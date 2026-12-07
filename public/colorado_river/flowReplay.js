/**
 * flowReplay.js - 7-Day & 30-Day Empirical Flow Replay Engine for MapLibre GL JS
 * 
 * Provides 60 FPS temporal replay of USGS streamflow observations across the
 * Colorado River basin using compact pre-downsampled columnar matrices:
 * - 7-Day (1h resolution, ~82 KB)
 * - 30-Day (2h resolution, ~165 KB)
 * 
 * Architecture:
 * - Decoupled state store preventing canvas layout thrashing.
 * - Non-destructive: preserves original real-time GeoJSON baselines and restores them on exit.
 * - Dynamic SVG/WebGL styling: scales marker radius via sqrt(Q) and colors pulse surges (>1.8x median).
 * - Real hydrologic story: visualizes flood wave travel and Glen Canyon / Hoover dam interception.
 * - Multi-period switching (7D / 30D) with lazy-loading and in-memory caching.
 */

(function (window) {
  'use strict';

  const FlowReplayEngine = {
    map: null,
    metrics: null,
    activePeriod: '7D', // '7D' or '30D'
    datasets: {
      '7D': null,
      '30D': null
    },
    data: null,
    totalHours: 0,
    currentIndex: 0,
    isPlaying: false,
    speed: 1, // hours per second (1, 4, 12)
    lastTimestamp: 0,
    accumulatedTime: 0,
    rafId: null,
    isOpen: false,
    normals: null,
    wasFlowHealthActiveBeforeReplay: null,

    // Baseline caches for clean restoration
    originalGaugesGeoJSON: null,
    originalReachesGeoJSON: null,
    cachedGaugesFeatures: null,
    cachedReachesFeatures: null,

    activeMode: 'corridor', // 'corridor' (Powell -> Mead wave) or 'spikes' (auto-detected basin-wide spikes)
    activeSeries: [],       // [{ id, label, color, series }]
    SERIES_COLORS: ['#0284c7', '#d97706', '#0f766e'],
    CORRIDOR_STATIONS: [
      { id: '09380000', label: 'Lees Ferry' },
      { id: '09402500', label: 'Phantom Ranch' },
      { id: '09404200', label: 'Diamond Creek' }
    ],

    init(mapInstance, metricsData, normalsData) {
      this.map = mapInstance;
      this.metrics = metricsData;
      this.normals = normalsData || window.cachedNormals || null;
      this._bindUI();
    },

    async _ensureNormalsLoaded() {
      if (this.normals && this.normals.sites) return this.normals;
      if (window.cachedNormals && window.cachedNormals.sites) {
        this.normals = window.cachedNormals;
        return this.normals;
      }
      try {
        const resp = await fetch('./data/historical_normals.json');
        if (resp.ok) {
          this.normals = await resp.json();
          window.cachedNormals = this.normals;
        }
      } catch (err) {
        console.warn('[FlowReplayEngine] Could not load historical normals:', err);
      }
      return this.normals;
    },

    _getHistoricalNormal(siteId, dateKey) {
      if (!this.normals || !this.normals.sites) {
        if (window.cachedNormals && window.cachedNormals.sites) {
          this.normals = window.cachedNormals;
        }
      }
      const site = this.normals?.sites?.[siteId];
      if (!site) return null;
      return site[dateKey] ?? null;
    },

    _flowHealthColor(pctOfNormal) {
      if (typeof window.flowHealthColor === 'function') {
        return window.flowHealthColor(pctOfNormal);
      }
      if (pctOfNormal === null || pctOfNormal === undefined) return '#0284c7';
      if (pctOfNormal >= 150) return '#1d4ed8'; // abundant — deep water blue
      if (pctOfNormal >= 90)  return '#0284c7'; // normal — water blue
      if (pctOfNormal >= 50)  return '#d97706'; // below normal — warm ochre
      if (pctOfNormal >= 25)  return '#ea580c'; // low — terracotta
      return '#b2182b';                         // critically low — deep oxblood
    },

    _flowHealthLabel(pct) {
      if (typeof window.flowHealthLabel === 'function') {
        return window.flowHealthLabel(pct);
      }
      if (pct === null || pct === undefined) return 'Baseline';
      if (pct >= 150) return 'Abundant';
      if (pct >= 90)  return 'Normal';
      if (pct >= 50)  return 'Below Normal';
      if (pct >= 25)  return 'Low Flow';
      return 'Critically Low';
    },

    _getDateKey(rawIso) {
      if (!rawIso) return '01-01';
      const d = new Date(rawIso);
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return `${mm}-${dd}`;
    },

    _bindUI() {
      const slider = document.getElementById('replay-scrubber-slider');
      if (slider) {
        slider.addEventListener('input', (e) => {
          this.pause();
          this.seek(parseInt(e.target.value, 10));
        });
      }
      const hydroWrap = document.getElementById('replay-hydrograph-wrap');
      if (hydroWrap) {
        hydroWrap.addEventListener('click', (e) => {
          if (!this.totalHours || this.totalHours < 2) return;
          const rect = hydroWrap.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          this.pause();
          this.seek(Math.round(frac * (this.totalHours - 1)));
        });
      }
    },

    async open(targetPeriod) {
      const bar = document.getElementById('flow-replay-bar');
      const toggleBtn = document.getElementById('btn-flow-replay');
      if (!bar) return;

      bar.classList.remove('hidden');
      if (toggleBtn) toggleBtn.classList.add('active');
      this.isOpen = true;

      // Cache whether flow health was active prior to opening replay
      const flowHealthToggle = document.getElementById('toggle-flow-health');
      this.wasFlowHealthActiveBeforeReplay = flowHealthToggle ? flowHealthToggle.checked : true;

      // Ensure Flow Health layer and legend are active during replay
      if (typeof window.toggleFlowHealthLayer === 'function') {
        window.toggleFlowHealthLayer(true);
      }
      const flowHealthLegend = document.getElementById('flow-health-legend');
      if (flowHealthLegend) flowHealthLegend.style.display = 'block';

      await this._ensureNormalsLoaded();

      const period = targetPeriod || this.activePeriod || '7D';
      await this.switchPeriod(period);
    },

    async switchPeriod(period) {
      this.pause();
      this.activePeriod = period === '30D' ? '30D' : '7D';

      // Update period pill styles
      const pill7d = document.getElementById('period-pill-7d');
      const pill30d = document.getElementById('period-pill-30d');
      if (pill7d) pill7d.classList.toggle('active', this.activePeriod === '7D');
      if (pill30d) pill30d.classList.toggle('active', this.activePeriod === '30D');

      // Update slider tick labels
      const ticksWrap = document.getElementById('replay-slider-ticks');
      if (ticksWrap) {
        if (this.activePeriod === '7D') {
          ticksWrap.innerHTML = `
            <span>T - 7 Days</span>
            <span>T - 5 Days</span>
            <span>T - 3 Days</span>
            <span>T - 1 Day</span>
            <span onclick="FlowReplayEngine.jumpToLive()" style="cursor: pointer;" title="Jump to current live snapshot">Live</span>
          `;
        } else {
          ticksWrap.innerHTML = `
            <span>T - 30 Days</span>
            <span>T - 20 Days</span>
            <span>T - 10 Days</span>
            <span>T - 3 Days</span>
            <span onclick="FlowReplayEngine.jumpToLive()" style="cursor: pointer;" title="Jump to current live snapshot">Live</span>
          `;
        }
      }

      // Lazy load replay matrix if not cached in memory
      if (!this.datasets[this.activePeriod]) {
        this._showLoading(true);
        try {
          const file = this.activePeriod === '30D' ? './data/replay_30d.json' : './data/replay_7d.json';
          const resp = await fetch(file);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          this.datasets[this.activePeriod] = data;
        } catch (err) {
          console.error(`[FlowReplayEngine] Failed to load ${this.activePeriod} replay data:`, err);
          const timeDisplay = document.getElementById('replay-time-display');
          if (timeDisplay) timeDisplay.textContent = `Error loading ${this.activePeriod} matrix`;
          return;
        } finally {
          this._showLoading(false);
        }
      }

      this.data = this.datasets[this.activePeriod];
      this.totalHours = this.data.timestamps.length;

      const slider = document.getElementById('replay-scrubber-slider');
      if (slider) {
        slider.max = this.totalHours - 1;
        slider.value = 0;
      }
      this._cacheBaselines();
      this._buildActiveSeries();
      this._renderHydrograph();
      this.seek(0);
    },

    setMode(mode) {
      this.activeMode = mode === 'spikes' ? 'spikes' : 'corridor';
      const btnCorr = document.getElementById('replay-mode-corridor');
      const btnSpikes = document.getElementById('replay-mode-spikes');
      if (btnCorr) btnCorr.classList.toggle('active', this.activeMode === 'corridor');
      if (btnSpikes) btnSpikes.classList.toggle('active', this.activeMode === 'spikes');
      if (this.data) {
        this._buildActiveSeries();
        this._renderHydrograph();
        this._updateSentinelReadouts(this.currentIndex);
      }
    },

    _shortStationLabel(sid) {
      const st = this.metrics?.streamflows?.find(s => String(s.id) === String(sid));
      if (!st || !st.name) return `#${sid}`;
      return st.name.split(',')[0].replace(/\s*\([^)]*\)/g, '').replace(/River\s+/i, 'R. ').slice(0, 26);
    },

    _buildActiveSeries() {
      const stations = this.data?.stations || {};
      if (this.activeMode === 'corridor') {
        this.activeSeries = this.CORRIDOR_STATIONS
          .filter(c => Array.isArray(stations[c.id]))
          .map((c, idx) => ({
            id: c.id,
            label: c.label,
            color: this.SERIES_COLORS[idx % this.SERIES_COLORS.length],
            series: stations[c.id]
          }));
        return;
      }

      // Auto-detect top 3 biggest relative spikes across all basin gages in the active window
      const scored = [];
      for (const [sid, arr] of Object.entries(stations)) {
        if (!Array.isArray(arr) || arr.length < 4) continue;
        const vals = arr.filter(v => v != null && Number.isFinite(Number(v)) && Number(v) >= 0).map(Number);
        if (vals.length < 4) continue;
        const sorted = [...vals].sort((a, b) => a - b);
        const minV = sorted[0];
        const maxV = sorted[sorted.length - 1];
        const medV = sorted[Math.floor(sorted.length / 2)];
        if (maxV < 25 || maxV - minV < 15) continue;
        const ratio = (maxV - minV) / Math.max(medV, 10);
        scored.push({ sid, ratio, minV, maxV });
      }
      scored.sort((a, b) => b.ratio - a.ratio);
      this.activeSeries = scored.slice(0, 3).map((item, idx) => ({
        id: item.sid,
        label: this._shortStationLabel(item.sid),
        color: this.SERIES_COLORS[idx % this.SERIES_COLORS.length],
        series: stations[item.sid]
      }));
    },

    _renderHydrograph() {
      const svg = document.getElementById('replay-hydrograph-svg');
      if (!svg || !this.activeSeries.length || !this.totalHours) return;
      const W = 600, H = 68, padT = 6, padB = 6;
      const plotH = H - padT - padB;
      const n = this.totalHours;

      // Shared Y scale for Powell -> Mead corridor (compare wave amplitudes directly);
      // per-series normalized Y scale for Biggest Spikes (compare different-sized rivers cleanly)
      let globalMin = Infinity, globalMax = -Infinity;
      if (this.activeMode === 'corridor') {
        for (const s of this.activeSeries) {
          for (const v of s.series) {
            if (v != null && Number.isFinite(Number(v))) {
              if (v < globalMin) globalMin = v;
              if (v > globalMax) globalMax = v;
            }
          }
        }
        if (!Number.isFinite(globalMin) || globalMax <= globalMin) { globalMin = 0; globalMax = 1; }
      }

      const paths = this.activeSeries.map(s => {
        let sMin = globalMin, sMax = globalMax;
        if (this.activeMode !== 'corridor') {
          sMin = Infinity; sMax = -Infinity;
          for (const v of s.series) {
            if (v != null && Number.isFinite(Number(v))) {
              if (v < sMin) sMin = v;
              if (v > sMax) sMax = v;
            }
          }
          if (!Number.isFinite(sMin) || sMax <= sMin) { sMin = 0; sMax = 1; }
        }
        const span = Math.max(1e-6, sMax - sMin);
        let d = '';
        for (let i = 0; i < n; i++) {
          const v = s.series[i];
          if (v == null || !Number.isFinite(Number(v))) continue;
          const x = ((i / Math.max(1, n - 1)) * W).toFixed(1);
          const y = (padT + (1 - (Number(v) - sMin) / span) * plotH).toFixed(1);
          d += (d === '' ? 'M' : 'L') + x + ',' + y;
        }
        return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" opacity="0.92"/>`;
      }).join('');

      const scaleNote = this.activeMode === 'corridor'
        ? `${Math.round(globalMin).toLocaleString()}–${Math.round(globalMax).toLocaleString()} cfs`
        : 'Normalized 0–100% per gage';

      svg.innerHTML = `
        <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#d6cfc2" stroke-width="0.8" stroke-dasharray="3,3"/>
        ${paths}
        <line id="replay-hydro-playhead" x1="0" y1="0" x2="0" y2="${H}" stroke="#0f172a" stroke-width="1.6"/>
        <text x="${W - 6}" y="12" text-anchor="end" font-size="9.5" fill="#64748b" font-family="Inter,sans-serif">${scaleNote}</text>
      `;
    },

    close() {
      this.pause();
      const bar = document.getElementById('flow-replay-bar');
      const toggleBtn = document.getElementById('btn-flow-replay');
      if (bar) bar.classList.add('hidden');
      if (toggleBtn) toggleBtn.classList.remove('active');
      this.isOpen = false;
      this.restoreLive();

      // Revert flow health toggle state if it was off prior to replay
      if (this.wasFlowHealthActiveBeforeReplay === false) {
        if (typeof window.toggleFlowHealthLayer === 'function') {
          window.toggleFlowHealthLayer(false);
        }
        const flowHealthLegend = document.getElementById('flow-health-legend');
        if (flowHealthLegend) flowHealthLegend.style.display = 'none';
      }
    },

    toggle() {
      if (this.isOpen) {
        this.close();
      } else {
        this.open();
      }
    },

    _showLoading(isLoading) {
      const timeDisplay = document.getElementById('replay-time-display');
      if (timeDisplay && isLoading) {
        timeDisplay.textContent = `Loading ${this.activePeriod} flow matrix...`;
      }
    },

    _cacheBaselines() {
      if (!this.map) return;

      // Cache raw initial GeoJSON for gauges
      const gaugeSource = this.map.getSource('streamflow-gauges');
      const gaugeData = gaugeSource?._data || window.cachedGeography?.gauges;
      if (gaugeData && !this.originalGaugesGeoJSON) {
        this.originalGaugesGeoJSON = JSON.parse(JSON.stringify(gaugeData));
        this.cachedGaugesFeatures = JSON.parse(JSON.stringify(gaugeData.features || gaugeData));
      }

      // Cache raw initial GeoJSON for reaches
      const riverSource = this.map.getSource('rivers');
      const riverData = riverSource?._data || window.cachedRiverNetwork;
      if (riverData && !this.originalReachesGeoJSON) {
        this.originalReachesGeoJSON = JSON.parse(JSON.stringify(riverData));
        this.cachedReachesFeatures = JSON.parse(JSON.stringify(riverData.features || riverData));
      }
    },

    restoreLive() {
      if (!this.map) return;
      if (this.originalGaugesGeoJSON) {
        const gaugeSource = this.map.getSource('streamflow-gauges');
        if (gaugeSource) gaugeSource.setData(this.originalGaugesGeoJSON);
      }
      if (this.originalReachesGeoJSON) {
        const riverSource = this.map.getSource('rivers');
        if (riverSource) riverSource.setData(this.originalReachesGeoJSON);
      }
      const slider = document.getElementById('replay-scrubber-slider');
      if (slider && this.totalHours > 0) slider.value = this.totalHours - 1;
    },

    jumpToLive() {
      this.pause();
      if (this.totalHours > 0) {
        this.seek(this.totalHours - 1);
      }
    },

    play() {
      if (this.isPlaying || !this.data) return;
      this.isPlaying = true;
      this.lastTimestamp = performance.now();
      this.accumulatedTime = 0;

      const playBtn = document.getElementById('replay-play-btn');
      if (playBtn) {
        playBtn.innerHTML = '⏸ Pause';
        playBtn.classList.add('playing');
      }

      const loop = (now) => {
        if (!this.isPlaying) return;
        const dt = (now - this.lastTimestamp) / 1000.0;
        this.lastTimestamp = now;

        this.accumulatedTime += dt;
        const secondsPerStep = 1.0 / this.speed;

        if (this.accumulatedTime >= secondsPerStep) {
          const stepsToAdvance = Math.floor(this.accumulatedTime / secondsPerStep);
          this.accumulatedTime -= stepsToAdvance * secondsPerStep;

          let nextIndex = this.currentIndex + stepsToAdvance;
          if (nextIndex >= this.totalHours) {
            // Loop back to start smoothly
            nextIndex = 0;
          }
          this.seek(nextIndex);
        }

        this.rafId = requestAnimationFrame(loop);
      };

      this.rafId = requestAnimationFrame(loop);
    },

    pause() {
      this.isPlaying = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      const playBtn = document.getElementById('replay-play-btn');
      if (playBtn) {
        playBtn.innerHTML = '▶ Play';
        playBtn.classList.remove('playing');
      }
    },

    togglePlay() {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    },

    setSpeed(newSpeed) {
      this.speed = Number(newSpeed) || 1;
      ['1', '4', '12'].forEach(s => {
        const pill = document.getElementById(`speed-pill-${s}`);
        if (pill) {
          if (Number(s) === this.speed) {
            pill.classList.add('active');
          } else {
            pill.classList.remove('active');
          }
        }
      });
    },

    step(deltaSteps) {
      this.pause();
      if (!this.data || this.totalHours === 0) return;
      let nextIndex = this.currentIndex + deltaSteps;
      if (nextIndex < 0) nextIndex = 0;
      if (nextIndex >= this.totalHours) nextIndex = this.totalHours - 1;
      this.seek(nextIndex);
    },

    onSliderInput(valStr) {
      this.pause();
      this.seek(parseInt(valStr, 10));
    },

    seek(index) {
      if (!this.data || this.totalHours === 0) return;
      this.currentIndex = Math.max(0, Math.min(this.totalHours - 1, index));

      // 1. Update UI Elements
      this._updateUIHeader(this.currentIndex);

      // 2. Update Map Canvas Layers (60 FPS Vector Mutations)
      this._updateMapLayers(this.currentIndex);
    },

    _updateUIHeader(index) {
      const rawIso = this.data.timestamps[index];
      if (!rawIso) return;

      const dateObj = new Date(rawIso);
      const timeDisplay = document.getElementById('replay-time-display');
      const relTimeDisplay = document.getElementById('replay-rel-time');
      const slider = document.getElementById('replay-scrubber-slider');

      if (slider && parseInt(slider.value, 10) !== index) {
        slider.value = index;
      }

      // Format Mountain Time: 'Wed, Nov 11, 05:00 AM MST'
      if (timeDisplay) {
        const options = {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'America/Denver',
          timeZoneName: 'short'
        };
        timeDisplay.textContent = dateObj.toLocaleString('en-US', options);
      }

      // Format Relative Time: T - Xd Yh
      if (relTimeDisplay) {
        const stepsFromLatest = (this.totalHours - 1) - index;
        if (stepsFromLatest === 0) {
          relTimeDisplay.textContent = 'Current Snapshot (Live)';
          relTimeDisplay.style.color = '#0284c7';
        } else {
          const stepMultiplier = this.activePeriod === '30D' ? 2 : 1;
          const totalHours = stepsFromLatest * stepMultiplier;
          const days = Math.floor(totalHours / 24);
          const hours = totalHours % 24;
          const str = days > 0 ? `T - ${days}d ${hours}h` : `T - ${hours}h`;
          relTimeDisplay.textContent = str;
          relTimeDisplay.style.color = '#64748b';
        }
      }

      // Update Sentinel Flow Readouts in Scrubber Strip
      this._updateSentinelReadouts(index);
    },

    _updateSentinelReadouts(index) {
      const legend = document.getElementById('replay-series-legend');
      if (legend && this.activeSeries.length) {
        legend.innerHTML = this.activeSeries.map(s => {
          const val = s.series[index];
          const txt = val != null ? Math.round(val).toLocaleString() : '--';
          return `<span style="display:inline-flex; align-items:center; gap:4px; color:#334155;" title="USGS #${s.id}">
            <span style="width:8px; height:8px; border-radius:50%; background:${s.color}; display:inline-block;"></span>
            <span>${s.label}:</span>
            <strong style="color:#0f172a; font-variant-numeric:tabular-nums;">${txt}</strong>
            <span style="color:#64748b; font-size:10px;">cfs</span>
          </span>`;
        }).join('');
      }
      const playhead = document.getElementById('replay-hydro-playhead');
      if (playhead && this.totalHours > 1) {
        const x = ((index / (this.totalHours - 1)) * 600).toFixed(1);
        playhead.setAttribute('x1', x);
        playhead.setAttribute('x2', x);
      }
    },

    _updateMapLayers(index) {
      if (!this.map || !this.data) return;
      const stations = this.data.stations;
      const rawIso = this.data.timestamps[index];
      const dateKey = this._getDateKey(rawIso);

      // 1. Update Streamflow Gauges GeoJSON
      if (this.cachedGaugesFeatures) {
        const updatedFeatures = this.cachedGaugesFeatures.map(feat => {
          const sid = feat.properties.id;
          const flowSeries = stations[sid];
          if (flowSeries) {
            const flow = flowSeries[index];
            
            // Dynamic Radius via sqrt(Q) formula
            const radius = flow != null && flow > 0
              ? Math.max(3.5, Math.min(22.0, 3.5 + Math.sqrt(flow) * 0.088))
              : 3.5;

            // Historical normal and flow health percentage
            const norm = this._getHistoricalNormal(sid, dateKey);
            let pct = null;
            let healthColor = '#0284c7';
            let healthLabel = 'Normal';

            if (norm && norm > 0 && flow != null) {
              pct = Math.round((flow / norm) * 100);
              healthColor = this._flowHealthColor(pct);
              healthLabel = this._flowHealthLabel(pct);
            }

            return {
              ...feat,
              properties: {
                ...feat.properties,
                flow_cfs: flow,
                circle_radius: Math.round(radius * 10) / 10,
                casing_radius: Math.round((radius + 1.8) * 10) / 10,
                circle_color: feat.properties.station_type === 'streamflow' ? healthColor : (feat.properties.circle_color || undefined),
                health_pct: pct,
                health_color: healthColor,
                health_label: healthLabel,
                hist_normal_cfs: norm,
                is_replay_active: true
              }
            };
          }
          return feat;
        });

        const gaugeSource = this.map.getSource('streamflow-gauges');
        if (gaugeSource) {
          gaugeSource.setData({
            type: 'FeatureCollection',
            features: updatedFeatures
          });
        }
      }

      // 2. Update River Reaches GeoJSON
      if (this.cachedReachesFeatures) {
        const updatedReaches = this.cachedReachesFeatures.map(reach => {
          const gid = reach.properties.gauge_id;
          const flowSeries = gid ? stations[gid] : null;
          // Note: USBR hourly dam releases (Hoover, Davis, Parker) are not in the USGS NWIS 7D/30D archive;
          // do not substitute upstream/downstream USGS proxy gages for regulated dam reaches.

          const cat = reach.properties.category || 'mainstem';
          const rType = reach.properties.reach_type;
          const rName = reach.properties.reach || '';
          const formula = reach.properties.flow_formula;

          let flow = reach.properties.flow_cfs;
          if (rType === 'ungaged') {
            flow = null;
          } else if (Array.isArray(formula) && formula.length > 0) {
            let sum = 0;
            let ok = true;
            for (const [sign, sid] of formula) {
              const sArr = stations[sid];
              if (sArr && sArr[index] != null) {
                sum += Number(sign) * Number(sArr[index]);
              } else {
                ok = false;
                break;
              }
            }
            if (ok) flow = Math.max(0, Math.round(sum * 10) / 10);
          } else if (flowSeries && flowSeries[index] !== undefined && flowSeries[index] !== null) {
            flow = flowSeries[index];
          }

          // Recompute reach weight via sqrt(Q) hydrologic formula with vivid responsive pulse
          let weight = 2.4;
          if (flow && flow > 0) {
            if (cat === 'mainstem') {
              weight = Math.min(14.0, Math.max(3.6, 2.8 + Math.sqrt(flow) * 0.095));
            } else if (cat === 'major_tributary') {
              weight = Math.min(9.5, Math.max(2.6, 2.0 + Math.sqrt(flow) * 0.085));
            } else if (rType === 'canal' || rName === 'div_canal_alimentador_central') {
              weight = Math.min(6.5, Math.max(2.2, 1.8 + Math.sqrt(flow) * 0.065));
            } else {
              weight = Math.min(6.0, Math.max(2.0, 1.6 + Math.sqrt(flow) * 0.065));
            }
          }

          // Recompute health color & percentage dynamically
          let norm = null;
          let pct = null;
          let healthColor = '#0284c7';
          let healthLabel = 'Baseline';

          if (rType === 'submerged_path' || rName.endsWith('_submerged_path')) {
            weight = 1.8;
            healthColor = '#0369a1';
            healthLabel = 'Submerged River Channel';
          } else if (rType === 'ungaged') {
            weight = 2.2;
            healthColor = '#648299';
            healthLabel = 'Ungaged Reach';
          } else if (rType === 'canal' || rName === 'div_canal_alimentador_central') {
            healthColor = '#0284c7';
            healthLabel = '1944 Treaty Delivery';
          } else if (flow === 0 && (rName.includes('delta') || rName.includes('dry'))) {
            weight = 2.0;
            healthColor = '#94a3b8';
            healthLabel = 'Dry Riverbed';
          } else {
            if (gid) {
              norm = this._getHistoricalNormal(gid, dateKey);
            }
            if (norm && norm > 0 && flow != null) {
              pct = Math.round((flow / norm) * 100);
              healthColor = this._flowHealthColor(pct);
              healthLabel = this._flowHealthLabel(pct);
            } else {
              healthColor = '#0284c7';
              healthLabel = 'Normal';
            }
          }

          return {
            ...reach,
            properties: {
              ...reach.properties,
              flow_cfs: flow,
              weight: Math.round(weight * 10) / 10,
              health_color: healthColor,
              health_pct: pct,
              health_label: healthLabel,
              hist_normal_cfs: norm,
              is_replay_active: true
            }
          };
        });

        const riverSource = this.map.getSource('rivers');
        if (riverSource) {
          riverSource.setData({
            type: 'FeatureCollection',
            features: updatedReaches
          });
        }
      }
    }
  };

  // Expose globally
  window.FlowReplayEngine = FlowReplayEngine;

})(window);
