import L from 'leaflet';

// Fix default Leaflet marker icons broken under Vite bundling
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let leafletFixed = false;

export function ensureLeafletIcons() {
  if (leafletFixed) return;
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
  });
  leafletFixed = true;
}

export function formatINR(value) {
  const num = Number(value ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatNumber(value, decimals = 1) {
  const num = Number(value ?? 0);
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Normalize equivalent material names from YOLO classes and seeded reference rows
 * (e.g., "PET plastic" and "PET Plastic Bottles & Clear Containers" -> "PET Plastic")
 * for consistent chart grouping and readable UI display without altering stored DB records.
 */
export function canonicalizeMaterialLabel(rawLabel) {
  const cleaned = String(rawLabel || '').trim().toLowerCase();
  if (!cleaned) return 'Other';

  if (cleaned.includes('pet')) return 'PET Plastic';
  if (cleaned.includes('hdpe')) return 'HDPE Plastic';
  if (cleaned.includes('cardboard') || cleaned.includes('corrugated')) return 'Cardboard';
  if (cleaned.includes('paper') || cleaned.includes('newsprint')) return 'Paper';
  if (cleaned.includes('glass') || cleaned.includes('cullet')) return 'Glass';
  if (cleaned.includes('metal') || cleaned.includes('aluminium') || cleaned.includes('aluminum')) return 'Metal';
  if (cleaned.includes('organic') || cleaned.includes('biodegradable') || cleaned.includes('food')) return 'Organic';
  if (cleaned.includes('e-waste') || cleaned.includes('e_waste') || cleaned.includes('electronic') || cleaned.includes('pcb')) {
    return 'E-Waste';
  }
  if (cleaned.includes('other') || cleaned.includes('composite') || cleaned.includes('multi-layer')) return 'Other';

  return String(rawLabel).trim();
}

export function getRecoverabilityBadgeClass(level) {
  switch ((level || '').toUpperCase()) {
    case 'HIGH':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'MEDIUM':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'LOW':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function getContaminationBadgeClass(level) {
  switch ((level || '').toUpperCase()) {
    case 'LOW':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'MEDIUM':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'HIGH':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function getConditionBadgeClass(grade) {
  switch ((grade || '').toLowerCase()) {
    case 'clean':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'moderate':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'degraded':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function getSeverityColor(score) {
  const s = Number(score ?? 0);
  if (s >= 70) return '#e11d48';
  if (s >= 40) return '#d97706';
  return '#059669';
}

export const PRESIDENCY_COORDS = {
  lat: 13.1672,
  lng: 77.5348,
};

export const BENGALURU_PRESETS = [
  { name: 'Presidency University (Yelahanka)', lat: 13.1672, lng: 77.5348 },
  { name: 'Yelahanka New Town Hub', lat: 13.1007, lng: 77.5963 },
  { name: 'Hebbal Transfer Point', lat: 13.0358, lng: 77.5970 },
  { name: 'Indiranagar Collection Zone', lat: 12.9784, lng: 77.6408 },
  { name: 'Koramangala Sorting Center', lat: 12.9352, lng: 77.6245 },
];
