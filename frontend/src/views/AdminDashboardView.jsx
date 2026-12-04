import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardCheck,
  Database,
  Flame,
  Gauge,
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
  canonicalizeMaterialLabel,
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
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Core data states
  const [summary, setSummary] = useState(null);
  const [hotspotsData, setHotspotsData] = useState({
    total_clusters: 0,
    noise_points_count: 0,
    hotspots: [],
  });
  const [recentPoints, setRecentPoints] = useState([]);
  const [showReportPins, setShowReportPins] = useState(true);

  const [trendDays, setTrendDays] = useState(30);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trends, setTrends] = useState({ timeline: [], composition: [] });

  const [horizonDays, setHorizonDays] = useState(7);
  const [forecastLoading, setForecastLoading] = useState(false);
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

  const filterParamsRef = useRef({ trendDays, horizonDays, improvementPct, simDays });
  filterParamsRef.current = { trendDays, horizonDays, improvementPct, simDays };

  const fetchAllDashboardData = useCallback(async ({ isManualRefresh = false } = {}) => {
    const {
      trendDays: activeTrendDays,
      horizonDays: activeHorizonDays,
      improvementPct: activeImprovementPct,
      simDays: activeSimDays,
    } = filterParamsRef.current;

    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');

    try {
      const [sumRes, hotRes, repRes, trendRes, foreRes, whatRes, recRes, matRes] =
        await Promise.all([
          getAnalyticsSummary(),
          getHotspots({ eps: 0.015, minSamples: 3, persist: false }),
          listReports({ page: 1, perPage: 100 }),
          getTrends(activeTrendDays),
          getForecast(activeHorizonDays, false),
          runWhatIfSimulation({
            segregationImprovementPct: activeImprovementPct,
            timeframeDays: activeSimDays,
          }),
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
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllDashboardData();
  }, [fetchAllDashboardData]);

  const handleTrendDaysChange = async (days) => {
    setTrendDays(days);
    setTrendsLoading(true);
    try {
      const res = await getTrends(days);
      setTrends(res);
    } catch {
      /* keep current */
    } finally {
      setTrendsLoading(false);
    }
  };

  const handleHorizonChange = async (days) => {
    setHorizonDays(days);
    setForecastLoading(true);
    try {
      const res = await getForecast(days, false);
      setForecast(res);
    } catch {
      /* keep current */
    } finally {
      setForecastLoading(false);
    }
  };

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

  // Group equivalent material labels (e.g., "PET plastic" + "PET Plastic Bottles & Clear Containers")
  const groupedComposition = useMemo(() => {
    if (!trends.composition || trends.composition.length === 0) return [];
    const merged = new Map();

    for (const item of trends.composition) {
      const canonical = canonicalizeMaterialLabel(item.material);
      const prev = merged.get(canonical) || {
        material: canonical,
        report_count: 0,
        total_quantity_kg: 0,
      };
      prev.report_count += Number(item.report_count || 0);
      prev.total_quantity_kg += Number(item.total_quantity_kg || 0);
      merged.set(canonical, prev);
    }

    const list = Array.from(merged.values());
    const totalMass = list.reduce((sum, item) => sum + item.total_quantity_kg, 0);

    return list
      .map((item) => ({
        ...item,
        total_quantity_kg: Number(item.total_quantity_kg.toFixed(2)),
        share_pct: totalMass > 0 ? Number(((item.total_quantity_kg / totalMass) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.total_quantity_kg - a.total_quantity_kg);
  }, [trends.composition]);

  // Plotly: Waste Composition Horizontal Bar Chart
  const { compositionChartData, compositionMaxX } = useMemo(() => {
    if (groupedComposition.length === 0) {
      return { compositionChartData: [], compositionMaxX: 100 };
    }
    const sorted = [...groupedComposition].reverse();
    const maxKg = Math.max(...sorted.map((c) => c.total_quantity_kg), 10);

    return {
      compositionMaxX: Math.ceil(maxKg * 1.45),
      compositionChartData: [
        {
          type: 'bar',
          orientation: 'h',
          y: sorted.map((c) => c.material),
          x: sorted.map((c) => c.total_quantity_kg),
          text: sorted.map((c) => `${c.share_pct}% (${formatNumber(c.total_quantity_kg, 1)} kg)`),
          textposition: 'auto',
          insidetextanchor: 'end',
          constraintext: 'none',
          insidetextfont: { size: 11, color: '#ffffff', family: 'Inter, sans-serif' },
          outsidetextfont: { size: 11, color: '#334155', family: 'Inter, sans-serif' },
          marker: {
            color: '#059669',
            line: { color: '#047857', width: 1 },
          },
          hovertemplate: '<b>%{y}</b><br>Volume: %{x:.1f} kg<extra></extra>',
        },
      ],
    };
  }, [groupedComposition]);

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
        line: { color: '#059669', width: 2.2 },
        marker: { size: 4.5, color: '#047857' },
        fill: 'tozeroy',
        fillcolor: 'rgba(16, 185, 129, 0.10)',
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Avg Circularity',
        yaxis: 'y2',
        x: trends.timeline.map((t) => t.date),
        y: trends.timeline.map((t) => t.avg_circularity),
        line: { color: '#0f172a', width: 1.8, dash: 'dot' },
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
        marker: { size: 4.5, color: '#475569' },
      });
    }

    if (pred.length > 0) {
      const bridgeHist = hist.length > 0 ? [hist[hist.length - 1]] : [];
      const bridgeDates = [...bridgeHist.map((h) => h.date), ...pred.map((p) => p.date)];
      const bridgeVals = [
        ...bridgeHist.map((h) => h.quantity_kg),
        ...pred.map((p) => p.predicted_kg),
      ];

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

      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: '95% Confidence Band',
        x: pred.map((p) => p.date),
        y: pred.map((p) => p.lower_bound_kg),
        line: { width: 0 },
        fill: 'tonexty',
        fillcolor: 'rgba(16, 185, 129, 0.16)',
      });

      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Predicted Forecast (kg)',
        x: bridgeDates,
        y: bridgeVals,
        line: { color: '#059669', width: 2.5 },
        marker: { size: 6, color: '#059669' },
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
      <div className="space-y-6">
        <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-8" />
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-4" />
        </div>
      </div>
    );
  }

  const kpiCards = [
    {
      label: 'Total Waste Logged',
      value: `${formatNumber(summary?.total_quantity_kg ?? 0, 1)} kg`,
      subtext: 'Cumulative recorded batch mass',
      icon: Layers,
      accent: 'text-slate-900',
    },
    {
      label: 'Total Collection Reports',
      value: formatNumber(summary?.total_reports ?? 0, 0),
      subtext: 'Verified ingestion records',
      icon: ClipboardCheck,
      accent: 'text-slate-900',
    },
    {
      label: 'Recyclable Share',
      value: `${formatNumber(summary?.recyclable_share_pct ?? 0, 1)}%`,
      subtext: 'HIGH / MEDIUM recoverability',
      icon: Recycle,
      accent: 'text-emerald-700',
    },
    {
      label: 'Average Circularity',
      value: `${formatNumber(summary?.average_circularity_score ?? 0, 1)} / 100`,
      subtext: 'Weighted purity & condition score',
      icon: Gauge,
      accent: 'text-slate-900',
    },
    {
      label: 'Spatial Hotspots',
      value: `${summary?.active_hotspots_count ?? hotspotsData.total_clusters ?? 0} Zones`,
      subtext: `Top stream: ${canonicalizeMaterialLabel(summary?.top_material ?? 'None')}`,
      icon: Flame,
      accent: 'text-slate-900',
    },
    {
      label: 'Reference Value Pool',
      value: `${formatINR(summary?.total_reference_value_min_inr ?? 0)} – ${formatINR(
        summary?.total_reference_value_max_inr ?? 0
      )}`,
      subtext: 'Illustrative benchmark range',
      icon: IndianRupee,
      accent: 'text-emerald-700',
      compactValue: true,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Compact Dashboard Header & Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Analytics &amp; Decision Support
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Admin Intelligence Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Geospatial DBSCAN hotspot clustering, waste composition trends, volume forecasting, and What-If policy simulation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date-Range Selector synced with Trends */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
            <span className="px-2.5 text-[11px] font-semibold text-slate-500">Window</span>
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleTrendDaysChange(d)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  trendDays === d
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchAllDashboardData({ isManualRefresh: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Analytics'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Backend / Database Connection Notice</p>
            <p className="mt-0.5 text-xs">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* 2. 6 Executive KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-emerald-600">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p
                className={`mt-3 font-bold tracking-tight tabular-nums ${card.accent} ${
                  card.compactValue ? 'text-lg sm:text-xl' : 'text-2xl'
                }`}
              >
                {card.value}
              </p>
              <p className="mt-1 truncate text-xs text-slate-500" title={card.subtext}>
                {card.subtext}
              </p>
            </div>
          );
        })}
      </div>

      {/* 3. Waste Composition & Historical Collection Trends */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Waste Composition */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <BarChart3 className="h-4 w-4 text-emerald-600" />
                Waste Composition
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Material mass share across canonical categories (last {trendDays} days).
              </p>
            </div>
            {trendsLoading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600" />}
          </div>

          <div className="h-80 w-full">
            {compositionChartData.length > 0 ? (
              <PlotlyChart
                data={compositionChartData}
                layout={{
                  margin: { t: 8, b: 48, l: 10, r: 20 },
                  xaxis: {
                    title: { text: 'Total Mass (kg)', standoff: 10 },
                    range: [0, compositionMaxX],
                    automargin: true,
                    gridcolor: '#f1f5f9',
                    zeroline: false,
                  },
                  yaxis: {
                    automargin: true,
                    tickfont: { size: 11, color: '#334155' },
                  },
                }}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
                No composition data available for this timeframe
              </div>
            )}
          </div>
        </section>

        {/* Historical Waste Collection Trends */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Activity className="h-4 w-4 text-emerald-600" />
                Historical Waste Collection Trends
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Daily collected mass (kg) plotted against mean circularity score.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {trendsLoading && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleTrendDaysChange(d)}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      trendDays === d
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-80 w-full">
            {timelineChartData.length > 0 ? (
              <PlotlyChart
                data={timelineChartData}
                layout={{
                  margin: { t: 28, b: 44, l: 48, r: 48 },
                  legend: { orientation: 'h', y: 1.14, x: 0 },
                  xaxis: { automargin: true, gridcolor: '#f1f5f9' },
                  yaxis: {
                    title: { text: 'Mass (kg)', standoff: 8 },
                    automargin: true,
                    gridcolor: '#f1f5f9',
                  },
                  yaxis2: {
                    title: { text: 'Circularity', standoff: 8 },
                    overlaying: 'y',
                    side: 'right',
                    range: [0, 100],
                    showgrid: false,
                  },
                }}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
                No historical timeline data available
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4. Geospatial Waste Hotspot Map (Leaflet) & Clusters */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <MapIcon className="h-4 w-4 text-emerald-600" />
                Geospatial Waste Hotspot Map
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Scikit-Learn DBSCAN spatial density clusters across Bengaluru; circle radius and color indicate severity.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
              <input
                type="checkbox"
                checked={showReportPins}
                onChange={(e) => setShowReportPins(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Show Individual Reports
            </label>
          </div>

          <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-slate-200">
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
                        <p className="font-semibold text-slate-900">
                          #{r.id}: {canonicalizeMaterialLabel(r.detection?.material_type || 'Waste Report')}
                        </p>
                        <p>Weight: {formatNumber(r.quantity_kg, 1)} kg</p>
                        {r.recovery_assessment && (
                          <p>
                            Circularity: {formatNumber(r.recovery_assessment.circularity_score, 1)}/100
                          </p>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}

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
                        fillOpacity: 0.2,
                        weight: 2,
                      }}
                    >
                      <Popup>
                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-slate-900">
                            {h.cluster_identifier} (Severity {h.severity_score}/100)
                          </p>
                          <p>Reports in Cluster: {h.report_count}</p>
                          <p>Total Volume: {formatNumber(h.total_quantity_kg, 1)} kg</p>
                          <p>Primary Waste: {canonicalizeMaterialLabel(h.primary_waste_type)}</p>
                        </div>
                      </Popup>
                    </Circle>
                    <CircleMarker
                      center={[h.centroid_lat, h.centroid_lng]}
                      radius={6.5}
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
            {recentPoints.length === 0 && hotspotsData.hotspots?.length === 0 && (
              <div className="pointer-events-none absolute inset-0 z-[11] flex items-center justify-center bg-white/55 p-6 text-center">
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/95 px-5 py-4 shadow-sm">
                  <p className="text-sm font-semibold text-slate-800">No mapped reports yet</p>
                  <p className="mt-1 max-w-xs text-xs text-slate-500">
                    Submit a real collection report to display report locations and DBSCAN hotspots.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Detected Hotspot Clusters Sidebar */}
        <div className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 lg:col-span-4">
          <div className="border-b border-slate-200/80 pb-3">
            <h3 className="text-base font-semibold text-slate-900">Detected Hotspot Clusters</h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {hotspotsData.total_clusters} active clusters • {hotspotsData.noise_points_count} unclustered points
            </p>
          </div>

          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[385px]">
            {hotspotsData.hotspots?.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Not enough clustered reports yet to form DBSCAN zones.
              </div>
            ) : (
              hotspotsData.hotspots.map((h) => (
                <div
                  key={h.cluster_identifier}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 transition-colors hover:border-emerald-300 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {h.cluster_identifier}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums"
                      style={{ backgroundColor: getSeverityColor(h.severity_score) }}
                    >
                      Severity {h.severity_score}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-slate-700">
                    Primary: {canonicalizeMaterialLabel(h.primary_waste_type)}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{h.report_count} reports</span>
                    <span className="font-semibold text-slate-700">
                      {formatNumber(h.total_quantity_kg, 1)} kg
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 5. Predictive Forecast (M5) */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              Predictive Forecast
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {forecast?.model_type === 'Baseline Trend Projection'
                ? 'Baseline trend fallback (insufficient historical data)'
                : forecast?.model_type || 'Ridge Regression with Calendar Seasonality'}{' '}
              • 95% confidence interval
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {forecastLoading && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}
            {forecast && (
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                  {forecast.growth_indicator}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono font-medium text-slate-700">
                  MAE: {forecast.mae_score} kg
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono font-medium text-slate-700">
                  RMSE: {forecast.rmse_score} kg
                </span>
              </div>
            )}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
              {[7, 14, 30].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleHorizonChange(h)}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    horizonDays === h
                      ? 'bg-white text-slate-900 shadow-sm'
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
                margin: { t: 24, b: 44, l: 52, r: 24 },
                legend: { orientation: 'h', y: 1.14, x: 0 },
                xaxis: { automargin: true, gridcolor: '#f1f5f9' },
                yaxis: {
                  title: { text: 'Predicted Volume (kg)', standoff: 8 },
                  automargin: true,
                  gridcolor: '#f1f5f9',
                },
              }}
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
              Forecast series unavailable
            </div>
          )}
        </div>
      </section>

      {/* 6. What-If Policy Simulator (M6) */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Sliders className="h-4 w-4 text-emerald-600" />
              What-If Policy Simulator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Model institutional landfill diversion and indicative INR value gains from source-segregation improvements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="min-w-[200px] flex-1 sm:flex-initial">
              <div className="flex items-center justify-between gap-4 text-xs font-semibold text-slate-700">
                <span>Segregation Improvement</span>
                <span className="text-emerald-700 tabular-nums">+{improvementPct}%</span>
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
              <label
                htmlFor="sim-window-select"
                className="block text-[11px] font-semibold text-slate-500"
              >
                Window
              </label>
              <select
                id="sim-window-select"
                value={simDays}
                onChange={(e) => setSimDays(Number(e.target.value))}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              {whatIfLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Activity className="h-3.5 w-3.5" />
              )}
              Simulate
            </button>
          </div>
        </div>

        {whatIfResult && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Baseline */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Current Baseline ({whatIfResult.timeframe_days}d)
                </p>
                <div className="mt-3 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-600">Segregated Mass</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatNumber(whatIfResult.baseline.segregated_volume_kg, 1)} kg
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-600">Landfill Diversion</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatNumber(whatIfResult.baseline.landfill_diversion_pct, 1)}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="shrink-0 text-slate-600">Ref. Value Range</span>
                    <span className="text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(whatIfResult.baseline.recoverable_value_min_inr)} –{' '}
                      {formatINR(whatIfResult.baseline.recoverable_value_max_inr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Simulated */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Simulated Outcome (+{whatIfResult.segregation_improvement_pct}%)
                </p>
                <div className="mt-3 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-600">Segregated Mass</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatNumber(whatIfResult.simulated.segregated_volume_kg, 1)} kg
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-600">Landfill Diversion</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatNumber(whatIfResult.simulated.landfill_diversion_pct, 1)}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="shrink-0 text-slate-600">Ref. Value Range</span>
                    <span className="text-right font-semibold text-emerald-700 tabular-nums">
                      {formatINR(whatIfResult.simulated.recoverable_value_min_inr)} –{' '}
                      {formatINR(whatIfResult.simulated.recoverable_value_max_inr)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Net Uplift Delta */}
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Net Circularity Uplift
                </p>
                <div className="mt-3 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-300">Additional Diverted</span>
                    <span className="font-bold text-white tabular-nums">
                      +{formatNumber(whatIfResult.delta.volume_gain_kg, 1)} kg
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-slate-300">Diversion Rate Gain</span>
                    <span className="font-bold text-emerald-400 tabular-nums">
                      +{formatNumber(whatIfResult.delta.diversion_gain_pct, 1)}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="shrink-0 text-slate-300">Ref. Value Gain</span>
                    <span className="text-right font-bold text-white tabular-nums">
                      +{formatINR(whatIfResult.delta.value_gain_min_inr)} –{' '}
                      {formatINR(whatIfResult.delta.value_gain_max_inr)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700">
              <strong className="text-slate-900">Policy Brief:</strong> {whatIfResult.policy_summary}
            </div>
          </div>
        )}
      </section>

      {/* 7. Recovery Recommendations (M6) */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Lightbulb className="h-4 w-4 text-emerald-600" />
              Recovery Recommendations
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Operational directives tailored for campus and municipal waste recovery teams.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REC_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setRecCategory(cat)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  recCategory === cat
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRecommendations.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              No recommendations found in this category.
            </div>
          ) : (
            filteredRecommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 transition-colors hover:border-slate-300 hover:bg-white"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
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
                  <h3 className="mt-2.5 text-sm font-semibold text-slate-900">{rec.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{rec.description}</p>
                </div>
                <p className="mt-3 border-t border-slate-200/70 pt-2.5 text-[11px] font-semibold text-emerald-700">
                  Target Audience: {rec.target_audience}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 8. Material Reference Matrix */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Database className="h-4 w-4 text-emerald-600" />
              Material Reference Matrix
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Configurable recyclability indices and illustrative per-kg INR reference ranges used by Module M3.
            </p>
          </div>
          {materials.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-xs text-slate-500">
              No material reference entries are available yet.
            </div>
          ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200/80">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Material Reference</th>
                  <th className="px-4 py-3">Recyclability</th>
                  <th className="px-4 py-3">Base Index</th>
                  <th className="px-4 py-3">Ref. Value / kg (INR)</th>
                  <th className="px-4 py-3">Standard Circular Pathway</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {materials.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                      {canonicalizeMaterialLabel(m.material_name)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.material_name}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getRecoverabilityBadgeClass(
                          m.recyclability_level
                        )}`}
                      >
                        {m.recyclability_level}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700 tabular-nums">
                      {m.base_recyclability} / 100
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800 tabular-nums">
                      {formatINR(m.default_value_min_per_kg)} –{' '}
                      {formatINR(m.default_value_max_per_kg)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.standard_pathway}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>
    </div>
  );
}
