import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Droplets,
  Gauge,
  IndianRupee,
  Info,
  Layers,
  Loader2,
  MapPin,
  Recycle,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import BoundingBoxPreview from '../components/BoundingBoxPreview';
import PlotlyChart from '../components/PlotlyChart';
import { getReportById, listReports, resolveMediaUrl } from '../services/api';
import {
  formatDateTime,
  formatINR,
  formatNumber,
  getConditionBadgeClass,
  getContaminationBadgeClass,
  getRecoverabilityBadgeClass,
} from '../utils/formatters';

/**
 * Normalize either POST /api/analyze response OR GET /api/reports/{id} response
 * into a unified view model for View B.
 */
function normalizeReportData(raw) {
  if (!raw) return null;

  // Shape 1: AnalyzeResponse
  if (raw.recovery && raw.report_id !== undefined) {
    return {
      reportId: raw.report_id,
      reportUid: raw.report_uid,
      imageUrl: resolveMediaUrl(raw.image_url),
      quantityKg: Number(raw.quantity_kg ?? 1),
      latitude: Number(raw.latitude ?? 13.1672),
      longitude: Number(raw.longitude ?? 77.5348),
      recordedAt: raw.recorded_at,
      status: raw.status,
      detection: {
        materialType: raw.detection?.material_type || 'Unknown',
        confidence: Number(raw.detection?.confidence ?? 0),
        conditionGrade: raw.detection?.condition_grade || 'Clean',
        contaminationLevel: raw.detection?.contamination_level || 'LOW',
        contaminationPct: Number(raw.detection?.contamination_pct ?? 0),
        boundingBoxes: raw.detection?.bounding_boxes || [],
        modelVersion: raw.detection?.model_version || 'yolov8',
      },
      recovery: {
        recoverabilityLevel: raw.recovery.recoverability_level || 'MEDIUM',
        circularityScore: Number(raw.recovery.circularity_score ?? 0),
        valueMinInr: Number(raw.recovery.reference_value_min_inr ?? 0),
        valueMaxInr: Number(raw.recovery.reference_value_max_inr ?? 0),
        recommendedPathway: raw.recovery.recommended_pathway || 'Standard Segregation',
        breakdown: raw.recovery.calculation_breakdown || null,
        disclaimer:
          raw.recovery.value_disclaimer ||
          'Reference value for decision support; not an open market guarantee.',
      },
    };
  }

  // Shape 2: WasteReportResponse
  const det = raw.detection || {};
  const rec = raw.recovery_assessment || {};
  return {
    reportId: raw.id,
    reportUid: raw.report_uid,
    imageUrl: resolveMediaUrl(raw.image_path),
    quantityKg: Number(raw.quantity_kg ?? 1),
    latitude: Number(raw.latitude ?? 13.1672),
    longitude: Number(raw.longitude ?? 77.5348),
    recordedAt: raw.recorded_at,
    status: raw.status,
    detection: {
      materialType: det.material_type || 'Pending Detection',
      confidence: Number(det.confidence ?? 0),
      conditionGrade: det.condition_grade || 'Unknown',
      contaminationLevel: det.contamination_level || 'LOW',
      contaminationPct: Number(det.contamination_pct ?? 0),
      boundingBoxes: det.bounding_boxes || [],
      modelVersion: det.model_version || 'N/A',
    },
    recovery: {
      recoverabilityLevel: rec.recoverability_level || 'MEDIUM',
      circularityScore: Number(rec.circularity_score ?? 0),
      valueMinInr: Number(rec.reference_value_min ?? 0),
      valueMaxInr: Number(rec.reference_value_max ?? 0),
      recommendedPathway: rec.recommended_pathway || 'Awaiting Assessment',
      breakdown: rec.calculation_breakdown || null,
      disclaimer:
        rec.calculation_breakdown?.value_disclaimer ||
        'Reference value for decision support; not an open market guarantee.',
    },
  };
}

export default function AnalysisResultView({ lastAnalysis }) {
  const { reportId } = useParams();
  const location = useLocation();
  const stateAnalysis = location.state?.analysis || null;

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      setError('');

      // Priority 1: Navigation state from View A submission
      if (stateAnalysis && (!reportId || String(stateAnalysis.report_id) === String(reportId))) {
        if (active) {
          setReportData(normalizeReportData(stateAnalysis));
          setLoading(false);
        }
        return;
      }

      // Priority 2: Specific reportId in URL
      if (reportId) {
        setLoading(true);
        try {
          const data = await getReportById(reportId);
          if (active) setReportData(normalizeReportData(data));
        } catch (err) {
          if (active) {
            setError(err?.response?.data?.detail || `Could not fetch report #${reportId}.`);
          }
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      // Priority 3: Cached lastAnalysis in App state
      if (lastAnalysis) {
        if (active) {
          setReportData(normalizeReportData(lastAnalysis));
          setLoading(false);
        }
        return;
      }

      // Priority 4: Load latest report from backend
      setLoading(true);
      try {
        const listRes = await listReports({ page: 1, perPage: 1 });
        if (listRes.reports && listRes.reports.length > 0) {
          if (active) setReportData(normalizeReportData(listRes.reports[0]));
        } else if (active) {
          setReportData(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err?.response?.data?.detail ||
              'Unable to load recent analysis from backend. Please check database connectivity.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [reportId, stateAnalysis, lastAnalysis]);

  const gaugeData = useMemo(() => {
    if (!reportData) return [];
    const score = reportData.recovery.circularityScore;
    return [
      {
        type: 'indicator',
        mode: 'gauge+number',
        value: score,
        number: { suffix: ' / 100', font: { size: 28, color: '#0f172a', family: 'Inter' } },
        title: { text: 'Circularity Score', font: { size: 14, color: '#475569' } },
        gauge: {
          axis: { range: [0, 100], tickwidth: 1, tickcolor: '#94a3b8' },
          bar: { color: score >= 70 ? '#059669' : score >= 45 ? '#d97706' : '#e11d48' },
          bgcolor: '#f8fafc',
          borderwidth: 1,
          bordercolor: '#e2e8f0',
          steps: [
            { range: [0, 45], color: '#ffe4e6' },
            { range: [45, 70], color: '#fef3c7' },
            { range: [70, 100], color: '#d1fae5' },
          ],
          threshold: {
            line: { color: '#0f172a', width: 3 },
            thickness: 0.75,
            value: score,
          },
        },
      },
    ];
  }, [reportData]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        <p className="mt-3 text-sm font-semibold text-slate-700">
          Loading AI Vision &amp; Circularity Assessment...
        </p>
      </div>
    );
  }

  if (error || !reportData) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <Cpu className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-slate-900">
          {error ? 'Could Not Load Report' : 'No Waste Analysis Selected Yet'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          {error ||
            'Upload a waste image in View A to trigger real-time YOLOv8 classification, OpenCV contamination analysis, and INR recovery estimation.'}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Go to View A: Capture &amp; Log
        </Link>
      </div>
    );
  }

  const { detection, recovery } = reportData;
  const confPct = Math.round(detection.confidence * 1000) / 10;

  return (
    <div className="space-y-6">
      {/* Top Action & Context Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Cpu className="h-3.5 w-3.5" />
              View B • Modules M2 &amp; M3
            </span>
            <span className="font-mono text-xs text-slate-400">
              Report #{reportData.reportId} • {reportData.reportUid?.slice(0, 8)}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold capitalize tracking-tight text-slate-900">
            {detection.materialType} — Recovery Appraisal
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Scale className="h-3.5 w-3.5 text-emerald-600" />
              {formatNumber(reportData.quantityKg, 2)} kg
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              {reportData.latitude.toFixed(4)}&deg;N, {reportData.longitude.toFixed(4)}&deg;E
            </span>
            <span>Logged: {formatDateTime(reportData.recordedAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Analyze New Sample
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            Open Admin Dashboard
          </Link>
        </div>
      </div>

      {/* Main 2-Column Analysis Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Computer Vision Detection & Condition Heuristics */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                M2: YOLOv8 Vision &amp; OpenCV Heuristics
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                {detection.modelVersion}
              </span>
            </div>

            <BoundingBoxPreview
              imageUrl={reportData.imageUrl}
              boundingBoxes={detection.boundingBoxes}
              alt={detection.materialType}
            />

            {/* Metrics Breakdown Grid */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Material Class
                </p>
                <p className="mt-1 text-base font-extrabold capitalize text-slate-900">
                  {detection.materialType}
                </p>
                <p className="mt-0.5 text-xs font-medium text-emerald-700">
                  {confPct}% confidence
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Physical Condition
                </p>
                <span
                  className={`mt-1.5 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${getConditionBadgeClass(
                    detection.conditionGrade
                  )}`}
                >
                  {detection.conditionGrade}
                </span>
                <p className="mt-1 text-[11px] text-slate-500">Edge &amp; texture index</p>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:col-span-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Contamination
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">
                    {formatNumber(detection.contaminationPct, 1)}%
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getContaminationBadgeClass(
                      detection.contaminationLevel
                    )}`}
                  >
                    {detection.contaminationLevel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      detection.contaminationPct > 40
                        ? 'bg-rose-500'
                        : detection.contaminationPct > 15
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, detection.contaminationPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Transparent Formula Breakdown */}
          {recovery.breakdown && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Layers className="h-4 w-4 text-emerald-600" />
                Auditable Circularity Formula Breakdown
              </h3>
              <div className="mt-3 rounded-xl bg-slate-900 px-4 py-3 font-mono text-xs text-emerald-300">
                {recovery.breakdown.formula ||
                  'Circularity = 0.40 * Base + 0.35 * Purity + 0.25 * Condition'}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-slate-500">Base Recyclability</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {recovery.breakdown.base_recyclability ?? '—'} / 100
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-slate-500">Condition Score</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {recovery.breakdown.condition_score ?? '—'} / 100
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-slate-500">Quality Factor</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {recovery.breakdown.quality_factor ?? '—'}x
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-slate-500">Rate Bench (&#8377;/kg)</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {Array.isArray(recovery.breakdown.rate_range_per_kg_inr)
                      ? `₹${recovery.breakdown.rate_range_per_kg_inr[0]} – ₹${recovery.breakdown.rate_range_per_kg_inr[1]}`
                      : '—'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Circularity Gauge, INR Reference Value & Recovery Pathway */}
        <div className="space-y-6 lg:col-span-6">
          {/* Plotly Gauge Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Gauge className="h-4 w-4 text-emerald-600" />
                M3: Circularity &amp; Recoverability Index
              </h2>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-extrabold ${getRecoverabilityBadgeClass(
                  recovery.recoverabilityLevel
                )}`}
              >
                {recovery.recoverabilityLevel} RECOVERABILITY
              </span>
            </div>

            <div className="mt-2 h-64 w-full">
              <PlotlyChart
                data={gaugeData}
                layout={{
                  margin: { t: 30, b: 10, l: 25, r: 25 },
                }}
                className="h-full w-full"
              />
            </div>
          </div>

          {/* Economic Reference Value Card */}
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                  <IndianRupee className="h-3.5 w-3.5" />
                  Indicative Reference Value Range ({formatNumber(reportData.quantityKg, 1)} kg)
                </p>
                <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  {formatINR(recovery.valueMinInr)} – {formatINR(recovery.valueMaxInr)}
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <ShieldCheck className="h-6 w-6" />
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-white/80 p-3 text-xs text-slate-600 ring-1 ring-emerald-200/80">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{recovery.disclaimer}</span>
            </div>
          </div>

          {/* Recommended Circular Pathway Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Recycle className="h-4 w-4 text-emerald-600" />
              Recommended Circular Recovery Pathway
            </h3>
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-extrabold text-slate-900">
                  {recovery.recommendedPathway}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Routed based on detected material class ({detection.materialType}),{' '}
                  {detection.conditionGrade.toLowerCase()} structural state, and{' '}
                  {formatNumber(detection.contaminationPct, 1)}% contamination level.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <Droplets className="h-4 w-4 text-teal-600" />
              <span>
                Tip: Pre-rinsing or keeping {detection.materialType} dry preserves purity and elevates
                reference value toward the upper benchmark.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
