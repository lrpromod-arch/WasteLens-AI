import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Droplets,
  Gauge,
  IndianRupee,
  Info,
  Layers,
  MapPin,
  Recycle,
  Scale,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import BoundingBoxPreview from '../components/BoundingBoxPreview';
import PlotlyChart from '../components/PlotlyChart';
import { getReportById, listReports, resolveMediaUrl } from '../services/api';
import {
  canonicalizeMaterialLabel,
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
      quantityKg: raw.quantity_kg == null ? null : Number(raw.quantity_kg),
      latitude: raw.latitude == null ? null : Number(raw.latitude),
      longitude: raw.longitude == null ? null : Number(raw.longitude),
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
          'Illustrative reference value for decision support, not a guaranteed market price.',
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
    quantityKg: raw.quantity_kg == null ? null : Number(raw.quantity_kg),
    latitude: raw.latitude == null ? null : Number(raw.latitude),
    longitude: raw.longitude == null ? null : Number(raw.longitude),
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
        'Illustrative reference value for decision support, not a guaranteed market price.',
    },
  };
}

function getCircularityInterpretation(score, level) {
  const s = Number(score ?? 0);
  const upper = String(level || '').toUpperCase();
  if (s >= 70 || upper === 'HIGH') {
    return 'High circularity potential. Material purity and physical condition support direct mechanical or secondary recovery with minimal preprocessing.';
  }
  if (s >= 45 || upper === 'MEDIUM') {
    return 'Moderate circularity potential. Recovery is feasible, though moisture/residue removal or pre-sorting is recommended to preserve downstream yield.';
  }
  return 'Low circularity potential due to elevated contamination or structural degradation. Route to controlled energy recovery (RDF) or specialized treatment.';
}

function getSuggestedNextSteps(detection, recovery) {
  const material = canonicalizeMaterialLabel(detection.materialType);
  const contamPct = Number(detection.contaminationPct ?? 0);
  const condition = String(detection.conditionGrade || '').toLowerCase();
  const pathway = String(recovery.recommendedPathway || '').toLowerCase();

  const steps = [];
  if (contamPct > 40 || pathway.includes('rdf')) {
    steps.push('Segregate away from clean dry recyclables to prevent cross-batch contamination.');
    steps.push('Stage batch for Refuse Derived Fuel (RDF) / controlled Waste-to-Energy intake.');
  } else {
    steps.push(`Route ${material} directly into dedicated clean-stream collection bins or balers.`);
  }

  if (contamPct > 15) {
    steps.push('Apply dry-brushing or pre-rinse sorting before aggregation to raise net recovery value.');
  } else {
    steps.push('Keep material dry and covered during transit to maintain top-tier benchmark grade.');
  }

  if (condition === 'degraded') {
    steps.push('Inspect for structural moisture or composite mixing prior to secondary processing.');
  } else {
    steps.push('Log consolidated batch manifest in Admin Dashboard for route optimization.');
  }

  return steps;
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

      if (stateAnalysis && (!reportId || String(stateAnalysis.report_id) === String(reportId))) {
        if (active) {
          setReportData(normalizeReportData(stateAnalysis));
          setLoading(false);
        }
        return;
      }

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

      if (lastAnalysis) {
        if (active) {
          setReportData(normalizeReportData(lastAnalysis));
          setLoading(false);
        }
        return;
      }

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
        number: { suffix: ' / 100', font: { size: 26, color: '#0f172a', family: 'Inter' } },
        title: { text: 'Circularity Score', font: { size: 13, color: '#64748b', family: 'Inter' } },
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
            line: { color: '#0f172a', width: 2.5 },
            thickness: 0.75,
            value: score,
          },
        },
      },
    ];
  }, [reportData]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
          <div className="space-y-6 lg:col-span-6">
            <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !reportData) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
          <Cpu className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          {error ? 'Could Not Load Assessment Report' : 'No Waste Analysis Selected Yet'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          {error ||
            'Upload a waste image in Capture & Log to run YOLOv8 detection, OpenCV quality scoring, and INR recovery valuation.'}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Go to Capture &amp; Log
        </Link>
      </div>
    );
  }

  const { detection, recovery } = reportData;
  const confPct = Math.round(detection.confidence * 1000) / 10;
  const canonicalMaterial = canonicalizeMaterialLabel(detection.materialType);
  const interpretation = getCircularityInterpretation(
    recovery.circularityScore,
    recovery.recoverabilityLevel
  );
  const nextSteps = getSuggestedNextSteps(detection, recovery);

  return (
    <div className="space-y-6">
      {/* Assessment Report Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              <Cpu className="h-3.5 w-3.5" />
              AI Assessment Report
            </span>
            <span className="font-mono text-xs text-slate-500">
              Report #{reportData.reportId} • {reportData.reportUid?.slice(0, 8)}
            </span>
            {reportData.status && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {reportData.status}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {canonicalMaterial} — Circular Recovery Assessment
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Scale className="h-3.5 w-3.5 text-emerald-600" />
              {reportData.quantityKg == null ? 'Unavailable' : `${formatNumber(reportData.quantityKg, 2)} kg`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              {reportData.latitude == null || reportData.longitude == null
                ? 'Location unavailable'
                : `${reportData.latitude.toFixed(4)}°N, ${reportData.longitude.toFixed(4)}°E`}
            </span>
            <span>Logged: {formatDateTime(reportData.recordedAt)}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Analyze New Sample
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Open Admin Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Structured Two-Column Report Sections A–E */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Section A (Image Detection) + Section B (Material Quality Assessment) */}
        <div className="space-y-6 lg:col-span-6">
          {/* A. Image Detection */}
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Section A • Vision Detection
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ScanSearch className="h-4 w-4 text-emerald-600" />
                  Image Detection &amp; Bounding Boxes
                </h2>
              </div>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600">
                {detection.modelVersion}
              </span>
            </div>

            <BoundingBoxPreview
              imageUrl={reportData.imageUrl}
              boundingBoxes={detection.boundingBoxes}
              alt={detection.materialType}
            />

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Detected Material
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">{canonicalMaterial}</p>
                {detection.materialType !== canonicalMaterial && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-500" title={detection.materialType}>
                    Raw: {detection.materialType}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Detection Confidence
                </p>
                <p className="mt-1 text-sm font-bold text-emerald-700 tabular-nums">
                  {confPct}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {Array.isArray(detection.boundingBoxes) ? detection.boundingBoxes.length : 0} region(s) detected
                </p>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Model Version
                </p>
                <p className="mt-1 truncate font-mono text-xs font-semibold text-slate-800" title={detection.modelVersion}>
                  {detection.modelVersion}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">YOLOv8 inference</p>
              </div>
            </div>
          </section>

          {/* B. Material Quality Assessment */}
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Section B • OpenCV Surface Inspection
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Droplets className="h-4 w-4 text-emerald-600" />
              Material Quality Assessment
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Physical integrity and surface residue estimated using edge-density and color-variance heuristics.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Physical Condition Grade
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getConditionBadgeClass(
                      detection.conditionGrade
                    )}`}
                  >
                    {detection.conditionGrade}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Evaluated from structural fragmentation and texture roughness.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Contamination
                  </p>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getContaminationBadgeClass(
                      detection.contaminationLevel
                    )}`}
                  >
                    {detection.contaminationLevel}
                  </span>
                </div>
                <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
                  {formatNumber(detection.contaminationPct, 1)}%
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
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
          </section>
        </div>

        {/* Right Column: Section C (Circularity), Section D (Estimated Recovery Value), Section E (Pathway) */}
        <div className="space-y-6 lg:col-span-6">
          {/* C. Circularity Assessment */}
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Section C • Recoverability Index
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Gauge className="h-4 w-4 text-emerald-600" />
                  Circularity Assessment
                </h2>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${getRecoverabilityBadgeClass(
                  recovery.recoverabilityLevel
                )}`}
              >
                {recovery.recoverabilityLevel} RECOVERABILITY
              </span>
            </div>

            <div className="mt-2 h-56 w-full">
              <PlotlyChart
                data={gaugeData}
                layout={{
                  margin: { t: 28, b: 12, l: 36, r: 36 },
                }}
                className="h-full w-full"
              />
            </div>

            <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-600">
              <strong className="text-slate-800">Score Interpretation:</strong> {interpretation}
            </div>
          </section>

          {/* D. Estimated Recovery Value */}
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Section D • Economic Appraisal
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 text-base font-semibold text-slate-900">
                  <IndianRupee className="h-4 w-4 text-emerald-600" />
                  Estimated Recovery Value
                </h2>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Reference Value Range ({reportData.quantityKg == null ? 'quantity unavailable' : `${formatNumber(reportData.quantityKg, 2)} kg processed`})
                </span>
                {Array.isArray(recovery.breakdown?.rate_range_per_kg_inr) && (
                  <span className="text-xs font-medium text-emerald-800 tabular-nums">
                    Benchmark: ₹{recovery.breakdown.rate_range_per_kg_inr[0]} – ₹
                    {recovery.breakdown.rate_range_per_kg_inr[1]} / kg
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                {formatINR(recovery.valueMinInr)} – {formatINR(recovery.valueMaxInr)}
              </p>
            </div>

            {recovery.breakdown && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Layers className="h-3.5 w-3.5 text-emerald-600" />
                  Transparent Calculation Breakdown
                </div>
                <div className="overflow-x-auto rounded-lg bg-slate-900 px-3.5 py-2.5 font-mono text-[11px] text-emerald-300">
                  {recovery.breakdown.formula ||
                    'Circularity = 0.40 * Base + 0.35 * Purity + 0.25 * Condition'}
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
                    <span className="text-[11px] text-slate-500">Base Index</span>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {recovery.breakdown.base_recyclability ?? '—'} / 100
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
                    <span className="text-[11px] text-slate-500">Condition Score</span>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {recovery.breakdown.condition_score ?? '—'} / 100
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
                    <span className="text-[11px] text-slate-500">Quality Factor</span>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {recovery.breakdown.quality_factor ?? '—'}x
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
                    <span className="text-[11px] text-slate-500">Quantity</span>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {reportData.quantityKg == null ? 'Unavailable' : `${formatNumber(reportData.quantityKg, 2)} kg`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                <strong>Disclaimer:</strong> {recovery.disclaimer} These figures are illustrative reference values for decision support, not guaranteed market prices.
              </span>
            </div>
          </section>

          {/* E. Recommended Recovery Pathway */}
          <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Section E • Actionable Routing
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Recycle className="h-4 w-4 text-emerald-600" />
              Recommended Recovery Pathway
            </h2>

            <div className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">{recovery.recommendedPathway}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Selected based on detected material class (<strong>{canonicalMaterial}</strong>),{' '}
                  {detection.conditionGrade.toLowerCase()} physical condition, and{' '}
                  {formatNumber(detection.contaminationPct, 1)}% contamination level.
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700">Suggested Next Steps</p>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                {nextSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
