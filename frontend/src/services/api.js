import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('wastelens_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && unauthorizedHandler) unauthorizedHandler();
    return Promise.reject(error);
  }
);

export async function loginUser(payload) {
  const response = await apiClient.post('/auth/login', payload);
  return response.data;
}

export async function getCurrentUser() {
  const response = await apiClient.get('/auth/me');
  return response.data;
}

export async function logoutUser() {
  const response = await apiClient.post('/auth/logout');
  return response.data;
}

export async function requestPasswordReset(email) {
  const response = await apiClient.post('/auth/password-reset/request', { email });
  return response.data;
}

export async function confirmPasswordReset(token, password) {
  const response = await apiClient.post('/auth/password-reset/confirm', { token, password });
  return response.data;
}

/**
 * Resolve backend-hosted image URLs safely whether served via Vite proxy or direct API URL.
 */
export function resolveMediaUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const normalized = path.replace(/\\/g, '/');
  if (normalized.startsWith('/uploads/')) return normalized;
  const parts = normalized.split('/');
  const filename = parts[parts.length - 1];
  return `/uploads/${filename}`;
}

/**
 * M1 + M2 + M3: Upload waste image + metadata and receive full AI & recovery assessment.
 */
export async function analyzeWasteImage(formData) {
  const response = await apiClient.post('/analyze', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

/**
 * M1: List waste collection reports with optional pagination and filters.
 */
export async function listReports({ page = 1, perPage = 20, status = null, materialType = null } = {}) {
  const params = { page, per_page: perPage };
  if (status) params.status = status;
  if (materialType) params.material_type = materialType;
  const response = await apiClient.get('/reports', { params });
  return response.data;
}

/**
 * M1 + M2 + M3: Get detailed report by numeric ID.
 */
export async function getReportById(reportId) {
  const response = await apiClient.get(`/reports/${reportId}`);
  return response.data;
}

/**
 * M1: Delete a waste report and its uploaded image.
 */
export async function deleteReport(reportId) {
  const response = await apiClient.delete(`/reports/${reportId}`);
  return response.data;
}

/**
 * M3: Fetch configurable material reference pricing and recyclability matrix.
 */
export async function getMaterials() {
  const response = await apiClient.get('/materials');
  return response.data;
}

/**
 * M4: Executive KPI summary metrics.
 */
export async function getAnalyticsSummary() {
  const response = await apiClient.get('/analytics/summary');
  return response.data;
}

/**
 * M4: Spatial DBSCAN waste hotspots.
 */
export async function getHotspots({ eps = 0.015, minSamples = 3, persist = true } = {}) {
  const response = await apiClient.get('/analytics/hotspots', {
    params: { eps, min_samples: minSamples, persist },
  });
  return response.data;
}

/**
 * M4: Historical timeline and category composition trends.
 */
export async function getTrends(days = 30) {
  const response = await apiClient.get('/analytics/trends', {
    params: { days },
  });
  return response.data;
}

/**
 * M5: Predictive waste volume forecast with MAE/RMSE metrics.
 */
export async function getForecast(horizonDays = 7, persist = true) {
  const response = await apiClient.get('/forecast', {
    params: { horizon_days: horizonDays, persist },
  });
  return response.data;
}

/**
 * M6: Run parametric What-If segregation scenario simulation.
 */
export async function runWhatIfSimulation({ segregationImprovementPct = 20, timeframeDays = 30 }) {
  const response = await apiClient.post('/whatif', {
    segregation_improvement_pct: segregationImprovementPct,
    timeframe_days: timeframeDays,
  });
  return response.data;
}

/**
 * M6: Fetch circular economy policy recommendations.
 */
export async function getRecommendations(category = null) {
  const params = { active_only: true };
  if (category) params.category = category;
  const response = await apiClient.get('/recommendations', { params });
  return response.data;
}

/**
 * Health check endpoint (proxied directly).
 */
export async function checkApiHealth() {
  const response = await axios.get('/health', { timeout: 5000 });
  return response.data;
}

export default apiClient;
