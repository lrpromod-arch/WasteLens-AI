import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Flame,
  IndianRupee,
  Layers,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  Recycle,
  RefreshCw,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import PlotlyChart from '../components/PlotlyChart';
import {
  getAnalyticsSummary,
  getForecast,
  getHotspots,
  getMaterials,
  getRecommendations,
  getTrends,
  listReports,
  runWhatIfSimulation,
} from '../services/api';
import {
  ensureLeafletIcons,
  formatINR,
  formatNumber,
  getRecoverabilityBadgeClass,
  getSeverityColor,
} from '../utils/formatters';

ensureLeafletIcons();

const REC_CATEGORIES = ['ALL', 'INFRASTRUCTURE', 'LOGISTICS', 'QUALITY_CONTROL', 'CIRCULAR_PROCESS'];

export default function AdminDashboardView() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Core data states
  const [summary, setSummary] = useState(null);
  const [hotspotsData, setHotspotsData] = useState({ total_clusters: 0, noise_points_count: 0, hotspots: [] });
  const [recentPoints, setRecentPoints] = useState([]);
  const [showReportPins, setShowReportPins] = useState(true);

  const [trendDays, setTrendDays] = useState(30);
  const [trends, setTrends] = useState({ timeline: [], composition: [] });

  const [horizonDays, setHorizonDays] = useState(7);
  const [forecast, setForecast] = useState(null);

  // What-If Simulator states
  const [improvementPct, setImprovementPct] = useState(20);
  const [simDays, setSimDays] = useState(30);
  const [whatIfResult, setWhatIfResult] = useState(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);

  // Recommendations & Material Reference
  const [recCategory, setRecCategory] = useState('ALL');
  const [recommendations, setRecommendations] = useState([]);
  const [materials, setMaterials] = useState([]);

  const fetchAllDashboardData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [sumRes, hotRes, repRes, trendRes, foreRes, whatRes, recRes, matRes] =
        await Promise.all([
          getAnalyticsSummary(),
          getHotspots({ eps: 0.015, minSamples: 3, persist: false }),
          listReports({ page: 1, perPage: 100 }),
          getTrends(trendDays),
          getForecast(horizonDays, false),
          runWhatIfSimulation({ segregationImprovementPct: improvementPct, timeframeDays: simDays }),
          getRecommendations(),
          getMaterials(),
        ]);

      setSummary(sumRes);
      setHotspotsData(hotRes);
      setRecentPoints(repRes.reports || []);
      setTrends(trendRes);
      setForecast(foreRes);
      setWhatIfResult(whatRes);
      setRecommendations(recRes || []);
      setMaterials(matRes || []);
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        'Could not connect to analytics endpoints. Ensure FastAPI and MySQL are running.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [trendDays, horizonDays]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchAllDashboardData();
  }, [fetchAllDashboardData]);

  // Separate effect for trend days changes
  const handleTrendDaysChange = async (days) => {
    setTrendDays(days);
    try {
      const res = await getTrends(days);
      setTrends(res);
    } catch {
      /* keep current */
    }
  };

  // Separate effect for forecast horizon changes
  const handleHorizonChange = async (days) => {
    setHorizonDays(days);
    try {
      const res = await getForecast(days, false);
      setForecast(res);
    } catch {
      /* keep current */
    }
  };

  // Run What-If Simulation
  const handleRunWhatIf = async (pct = improvementPct, days = simDays) => {
    setWhatIfLoading(true);
    try {
      const res = await runWhatIfSimulation({
        segregationImprovementPct: pct,
        timeframeDays: days,
      });
      setWhatIfResult(res);
    } catch {
      /* keep current */
    } finally {
      setWhatIfLoading(false);
    }
  };

  // Plotly: Waste Composition Bar Chart
  const compositionChartData = useMemo(() => {
    if (!trends.composition || trends.composition.length === 0) return [];
    const sorted = [...trends.composition].reverse();
    return [
      {
        type: 'bar',
        orientation: 'h',
        y: sorted.map((c) => c.material),
        x: sorted.map((c) => c.total_quantity_kg),
        text: sorted.map((c) => `${c.share_pct}% (${c.total_quantity_kg} kg)`),
        textposition: 'auto',
        marker: {
          color: '#059669',
          line: { color: '#047857', width: 1 },
        },
        hovertemplate: '<b>%{y}</b><br>Volume: %{x:.1f} kg<extra></extra>',
      },
    ];
  }, [trends.composition]);

  // Plotly: Historical Timeline Chart
  const timelineChartData = useMemo(() => {
    if (!trends.timeline || trends.timeline.length === 0) return [];
    return [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Daily Waste (kg)',
        x: trends.timeline.map((t) => t.date),
        y: trends.timeline.map((t) => t.quantity_kg),
        line: { color: '#059669', width: 2.5 },
        marker: { size: 5, color: '#047857' },
        fill: 'tozeroy',
        fillcolor: 'rgba(16, 185, 129, 0.12)',
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Avg Circularity',
        yaxis: 'y2',
        x: trends.timeline.map((t) => t.date),
        y: trends.timeline.map((t) => t.avg_circularity),
        line: { color: '#0284c7', width: 2, dash: 'dot' },
      },
    ];
  }, [trends.timeline]);

  // Plotly: Forecast with Confidence Bounds
  const forecastChartData = useMemo(() => {
    if (!forecast) return [];
    const hist = forecast.historical || [];
    const pred = forecast.forecast || [];

    const traces = [];
    if (hist.length > 0) {
      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Historical (kg)',
        x: hist.map((h) => h.date),
        y: hist.map((h) => h.quantity_kg),
        line: { color: '#475569', width: 2 },
        marker: { size: 5 },
      });
    }

    if (pred.length > 0) {
      const bridgeHist = hist.length > 0 ? [hist[hist.length - 1]] : [];
      const bridgeDates = [
        ...bridgeHist.map((h) => h.date),
        ...pred.map((p) => p.date),
      ];
      const bridgeVals = [
        ...bridgeHist.map((h) => h.quantity_kg),
        ...pred.map((p) => p.predicted_kg),
      ];

      // Upper bound (invisible base for fill)
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: '95% Upper Bound',
        x: pred.map((p) => p.date),
        y: pred.map((p) => p.upper_bound_kg),
        line: { width: 0 },
        showlegend: false,
        hoverinfo: 'skip',
      });

      // Lower bound (fills up to upper bound)
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: '95% Confidence Band',
        x: pred.map((p) => p.date),
        y: pred.map((p) => p.lower_bound_kg),
        line: { width: 0 },
        fill: 'tonexty',
        fillcolor: 'rgba(16, 185, 129, 0.18)',
      });

      // Predicted trajectory
      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Predicted Forecast (kg)',
        x: bridgeDates,
        y: bridgeVals,
        line: { color: '#059669', width: 3 },
        marker: { size: 7, color: '#059669' },
      });
    }

    return traces;
  }, [forecast]);

  const filteredRecommendations = useMemo(() => {
    if (recCategory === 'ALL') return recommendations;
    return recommendations.filter((r) => (r.category || '').toUpperCase() === recCategory);
  }, [recommendations, recCategory]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 shadow-sm">
        <Loader2 className="h-9 w-9 animate-spin text-emerald-600" />
        <p className="mt-3 text-sm font-semibold text-slate-700">
          Loading Institutional Analytics, DBSCAN Hotspots &amp; Forecasts...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-slate-900 p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-7">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            <BarChart3 className="h-3.5 w-3.5" />
            View C • Modules M4, M5 &amp; M6
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Circular Resource Recovery &amp; Decision Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Spatial DBSCAN hotspot intelligence, Ridge regression volume forecasting, and What-If
            policy simulation across Bengaluru.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAllDashboardData}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Analytics
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Backend / Database Connection Notice</p>
            <p className="mt-0.5 text-xs">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* 1. Executive KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Waste Logged
            </span>
            <Layers className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatNumber(summary?.total_quantity_kg ?? 0, 1)} kg
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across <strong>{summary?.total_reports ?? 0}</strong> collection reports
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recyclable Share
            </span>
            <Recycle className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            {formatNumber(summary?.recyclable_share_pct ?? 0, 1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Avg Circularity: <strong>{formatNumber(summary?.average_circularity_score ?? 0, 1)}</strong> / 100
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Spatial Hotspots
            </span>
            <Flame className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {summary?.active_hotspots_count ?? hotspotsData.total_clusters ?? 0} Zones
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Top Stream: <strong className="capitalize">{summary?.top_material ?? '—'}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Reference Value Pool
            </span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-slate-900">
            {formatINR(summary?.total_reference_value_min_inr ?? 0)} –{' '}
            {formatINR(summary?.total_reference_value_max_inr ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Indicative benchmark (not market guarantee)
          </p>
        </div>
      </div>

      {/* 2. M4 Spatial GIS Hotspot Map (Leaflet) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <MapIcon className="h-4 w-4 text-emerald-600" />
                M4: Geospatial Waste Hotspot Map (Scikit-Learn DBSCAN)
              </h2>
              <p className="text-xs text-slate-500">
                Clustered zones across Bengaluru. Circle radius and color reflect waste density &amp; severity.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showReportPins}
                onChange={(e) => setShowReportPins(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500"
              />
              Show Individual Reports
            </label>
          </div>

          <div className="h-[400px] w-full overflow-hidden rounded-xl border border-slate-200">
            <MapContainer
              center={[13.05, 77.59]}
              zoom={11}
              className="h-full w-full"
              scrollWheelZoom
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* Individual report markers */}
              {showReportPins &&
                recentPoints.map((r) => (
                  <CircleMarker
                    key={`pt-${r.id}`}
                    center={[Number(r.latitude), Number(r.longitude)]}
                    radius={4}
                    pathOptions={{
                      color: '#0f766e',
                      fillColor: '#14b8a6',
                      fillOpacity: 0.7,
                      weight: 1,
                    }}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold capitalize">
                          #{r.id}: {r.detection?.material_type || 'Waste Report'}
                        </p>
                        <p>Weight: {formatNumber(r.quantity_kg, 1)} kg</p>
                        {r.recovery_assessment && (
                          <p>Circularity: {formatNumber(r.recovery_assessment.circularity_score, 1)}/100</p>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}

              {/* DBSCAN Hotspot Cluster Circles */}
              {hotspotsData.hotspots?.map((h) => {
                const color = getSeverityColor(h.severity_score);
                return (
                  <React.Fragment key={h.cluster_identifier}>
                    <Circle
                      center={[h.centroid_lat, h.centroid_lng]}
                      radius={Math.max(500, h.radius_meters || 700)}
                      pathOptions={{
                        color,
                        fillColor: color,
                        fillOpacity: 0.22,
                        weight: 2,
                      }}
                    >
                      <Popup>
                        <div className="space-y-1 text-xs">
                          <p className="font-extrabold text-slate-900">
                            {h.cluster_identifier} (Severity {h.severity_score}/100)
                          </p>
                          <p>Reports in Cluster: {h.report_count}</p>
                          <p>Total Volume: {formatNumber(h.total_quantity_kg, 1)} kg</p>
                          <p className="capitalize">Primary Waste: {h.primary_waste_type}</p>
                        </div>
                      </Popup>
                    </Circle>
                    <CircleMarker
                      center={[h.centroid_lat, h.centroid_lng]}
                      radius={7}
                      pathOptions={{
                        color: '#ffffff',
                        fillColor: color,
                        fillOpacity: 1,
                        weight: 2,
                      }}
                    />
                  </React.Fragment>
                );
              })}
            </MapContainer>
          </div>
        </div>

        {/* Cluster Ranking Sidebar */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4">
          <h3 className="text-base font-bold text-slate-900">Detected Hotspot Clusters</h3>
          <p className="text-xs text-slate-500">
            {hotspotsData.total_clusters} active clusters • {hotspotsData.noise_points_count} unclustered points
          </p>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 max-h-[360px]">
            {hotspotsData.hotspots?.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Not enough clustered reports yet to form DBSCAN zones.
              </div>
            ) : (
              hotspotsData.hotspots.map((h) => (
                <div
                  key={h.cluster_identifier}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      {h.cluster_identifier}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: getSeverityColor(h.severity_score) }}
                    >
                      Severity {h.severity_score}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold capitalize text-slate-700">
                    Primary: {h.primary_waste_type}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{h.report_count} reports</span>
                    <span>{formatNumber(h.total_quantity_kg, 1)} kg</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. M4 Composition & Historical Trend Charts (Plotly) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Waste Composition (9 Classes)</h2>
            <span className="text-xs font-medium text-slate-500">Last {trendDays} days</span>
          </div>
          <div className="h-72 w-full">
            {compositionChartData.length > 0 ? (
              <PlotlyChart
                data={compositionChartData}
                layout={{
                  margin: { t: 10, b: 35, l: 105, r: 20 },
                  xaxis: { title: 'Total Mass (kg)', gridcolor: '#f1f5f9' },
                  yaxis: { automargin: true },
                }}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No composition data available
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Historical Collection &amp; Circularity Trajectory
              </h2>
              <p className="text-xs text-slate-500">Daily kg mass vs. average circularity score</p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {[7, 30, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleTrendDaysChange(d)}
                  className={`rounded-md px-2.5 py-1 transition ${
                    trendDays === d
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            {timelineChartData.length > 0 ? (
              <PlotlyChart
                data={timelineChartData}
                layout={{
                  margin: { t: 15, b: 35, l: 45, r: 45 },
                  legend: { orientation: 'h', y: 1.12 },
                  xaxis: { gridcolor: '#f1f5f9' },
                  yaxis: { title: 'Mass (kg)', gridcolor: '#f1f5f9' },
                  yaxis2: {
                    title: 'Circularity',
                    overlaying: 'y',
                    side: 'right',
                    range: [0, 100],
                    showgrid: false,
                  },
                }}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No timeline data available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. M5 Predictive Waste Generation Forecast */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              M5: Predictive Waste Generation Forecast
            </h2>
            <p className="text-xs text-slate-500">
              {forecast?.model_type || 'Ridge Regression with Calendar Seasonality'} • 95% Prediction Interval
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {forecast && (
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 ring-1 ring-emerald-200">
                  {forecast.growth_indicator}
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-semibold text-slate-700">
                  MAE: {forecast.mae_score} kg
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-semibold text-slate-700">
                  RMSE: {forecast.rmse_score} kg
                </span>
              </div>
            )}
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {[7, 14, 30].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleHorizonChange(h)}
                  className={`rounded-md px-2.5 py-1 transition ${
                    horizonDays === h
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  +{h}d
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 h-72 w-full">
          {forecastChartData.length > 0 ? (
            <PlotlyChart
              data={forecastChartData}
              layout={{
                margin: { t: 20, b: 40, l: 50, r: 20 },
                legend: { orientation: 'h', y: 1.12 },
                xaxis: { gridcolor: '#f1f5f9' },
                yaxis: { title: 'Predicted Volume (kg)', gridcolor: '#f1f5f9' },
              }}
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Forecast series unavailable
            </div>
          )}
        </div>
      </div>

      {/* 5. M6 What-If Policy Decision Simulator */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/40 p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              <Sliders className="h-3 w-3" />
              Module M6 • Interactive Policy Simulator
            </span>
            <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
              What-If Source Segregation Impact Simulator
            </h2>
            <p className="text-xs text-slate-600">
              Adjust source-segregation improvement to quantify landfill diversion and indicative INR value uplift.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="min-w-[210px]">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Segregation Improvement</span>
                <span className="text-emerald-700">+{improvementPct}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={improvementPct}
                onChange={(e) => setImprovementPct(Number(e.target.value))}
                className="wl-slider mt-2 w-full"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500">Window</label>
              <select
                value={simDays}
                onChange={(e) => setSimDays(Number(e.target.value))}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value={7}>7 Days</option>
                <option value={30}>30 Days</option>
                <option value={90}>90 Days</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleRunWhatIf()}
              disabled={whatIfLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {whatIfLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Simulate
            </button>
          </div>
        </div>

        {whatIfResult && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Baseline */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Current Baseline ({whatIfResult.timeframe_days}d)
                </p>
                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Segregated Mass</span>
                    <span className="font-bold">{formatNumber(whatIfResult.baseline.segregated_volume_kg, 1)} kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Landfill Diversion</span>
                    <span className="font-bold">{formatNumber(whatIfResult.baseline.landfill_diversion_pct, 1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Ref. Value Range</span>
                    <span className="font-bold">
                      {formatINR(whatIfResult.baseline.recoverable_value_min_inr)} –{' '}
                      {formatINR(whatIfResult.baseline.recoverable_value_max_inr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Simulated */}
              <div className="rounded-xl border border-emerald-200 bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Simulated Outcome (+{whatIfResult.segregation_improvement_pct}%)
                </p>
                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Segregated Mass</span>
                    <span className="font-bold text-emerald-700">
                      {formatNumber(whatIfResult.simulated.segregated_volume_kg, 1)} kg
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Landfill Diversion</span>
                    <span className="font-bold text-emerald-700">
                      {formatNumber(whatIfResult.simulated.landfill_diversion_pct, 1)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Ref. Value Range</span>
                    <span className="font-bold text-emerald-700">
                      {formatINR(whatIfResult.simulated.recoverable_value_min_inr)} –{' '}
                      {formatINR(whatIfResult.simulated.recoverable_value_max_inr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Net Uplift Delta */}
              <div className="rounded-xl border border-emerald-300 bg-emerald-600 p-4 text-white shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Net Circularity Uplift
                </p>
                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-emerald-100">Additional Diverted</span>
                    <span className="font-extrabold">+{formatNumber(whatIfResult.delta.volume_gain_kg, 1)} kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-100">Diversion Rate Gain</span>
                    <span className="font-extrabold">+{formatNumber(whatIfResult.delta.diversion_gain_pct, 1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-100">Ref. Value Gain</span>
                    <span className="font-extrabold">
                      +{formatINR(whatIfResult.delta.value_gain_min_inr)} –{' '}
                      {formatINR(whatIfResult.delta.value_gain_max_inr)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white/90 px-4 py-3 text-xs font-medium text-slate-700 ring-1 ring-emerald-200">
              <strong>Policy Brief:</strong> {whatIfResult.policy_summary}
            </div>
          </div>
        )}
      </div>

      {/* 6. M6 Circular Economy Recommendations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Lightbulb className="h-4 w-4 text-amber-500" />
              M6: Actionable Circular Policy Recommendations
            </h2>
            <p className="text-xs text-slate-500">
              Operational directives tailored for campus &amp; municipal facility managers.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REC_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setRecCategory(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  recCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRecommendations.length === 0 ? (
            <p className="text-xs text-slate-500">No recommendations in this category.</p>
          ) : (
            filteredRecommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 ring-1 ring-slate-200">
                      {rec.category}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getRecoverabilityBadgeClass(
                        rec.impact_level
                      )}`}
                    >
                      {rec.impact_level} IMPACT
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900">{rec.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{rec.description}</p>
                </div>
                <p className="mt-3 text-[11px] font-semibold text-emerald-700">
                  Target Audience: {rec.target_audience}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 7. Material Reference Value Matrix */}
      {materials.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Configurable Material Reference Matrix (INR Benchmarks)
          </h2>
          <p className="text-xs text-slate-500">
            Baseline recyclability indices and illustrative per-kg INR reference ranges used by Module M3.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Material</th>
                  <th className="px-3 py-2.5">Recyclability</th>
                  <th className="px-3 py-2.5">Base Index</th>
                  <th className="px-3 py-2.5">Ref. Value / kg (INR)</th>
                  <th className="px-3 py-2.5">Standard Circular Pathway</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-bold text-slate-900">{m.material_name}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getRecoverabilityBadgeClass(
                          m.recyclability_level
                        )}`}
                      >
                        {m.recyclability_level}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">{m.base_recyclability} / 100</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800">
                      {formatINR(m.default_value_min_per_kg)} – {formatINR(m.default_value_max_per_kg)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{m.standard_pathway}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
