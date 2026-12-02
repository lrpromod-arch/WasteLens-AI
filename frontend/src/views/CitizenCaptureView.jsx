import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import {
  Camera,
  Upload,
  MapPin,
  Navigation,
  Scale,
  Sparkles,
  Trash2,
  Eye,
  AlertCircle,
  Loader2,
  CheckCircle2,
  FileText,
  Video,
  SwitchCamera,
  X,
} from 'lucide-react';
import { analyzeWasteImage, deleteReport, listReports } from '../services/api';
import {
  BENGALURU_PRESETS,
  PRESIDENCY_COORDS,
  ensureLeafletIcons,
  formatDateTime,
  formatINR,
  formatNumber,
  getRecoverabilityBadgeClass,
} from '../utils/formatters';

ensureLeafletIcons();

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function MapRecenter({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

export default function CitizenCaptureView({ onAnalysisComplete }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const mobileCameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [captureMode, setCaptureMode] = useState('upload'); // 'upload' | 'camera'
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [quantityKg, setQuantityKg] = useState('2.0');
  const [latitude, setLatitude] = useState(PRESIDENCY_COORDS.lat);
  const [longitude, setLongitude] = useState(PRESIDENCY_COORDS.lng);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [recentReports, setRecentReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraLoading(false);
  }, []);

  const startCamera = useCallback(
    async (preferredFacing = facingMode) => {
      setErrorMsg('');
      stopCamera();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg(
          'Live webcam API is unavailable in this browser context. Use "Device Camera / File" or Upload Image.'
        );
        return;
      }

      setCameraLoading(true);
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: preferredFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch {
          // Fallback to any available video device
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        streamRef.current = stream;
        setCameraActive(true);
        // Attach stream after video element renders
        setTimeout(() => {
          if (videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.play().catch(() => {});
          }
        }, 50);
      } catch {
        setErrorMsg(
          'Camera permission denied or no webcam detected. You can upload an image or use the mobile camera picker.'
        );
        setCaptureMode('upload');
      } finally {
        setCameraLoading(false);
      }
    },
    [facingMode, stopCamera]
  );

  const loadRecentReports = async () => {
    setReportsLoading(true);
    setReportsError('');
    try {
      const data = await listReports({ page: 1, perPage: 6 });
      setRecentReports(data.reports || []);
    } catch (err) {
      const detail = err?.response?.data?.detail || 'Could not load recent reports from database.';
      setReportsError(detail);
    } finally {
      setReportsLoading(false);
    }
  };

  useEffect(() => {
    loadRecentReports();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleFileSelect = (file) => {
    setErrorMsg('');
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setErrorMsg('Please select a JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Image exceeds the 10 MB maximum file size.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setErrorMsg('Failed to capture image frame from camera.');
          return;
        }
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const capturedFile = new window.File([blob], `wastelense-capture-${timestamp}.jpg`, {
          type: 'image/jpeg',
        });
        handleFileSelect(capturedFile);
        stopCamera();
        setCaptureMode('upload');
      },
      'image/jpeg',
      0.92
    );
  };

  const handleSwitchMode = (mode) => {
    setCaptureMode(mode);
    if (mode === 'camera') {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
  };

  const handleToggleFacingMode = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelect(file);
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setLocating(false);
      },
      () => {
        setErrorMsg('Unable to fetch browser GPS. You can click the map or pick a Bengaluru hub.');
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedFile) {
      setErrorMsg('Please upload or capture a waste image before running analysis.');
      return;
    }

    const qty = parseFloat(quantityKg);
    if (Number.isNaN(qty) || qty < 0.1 || qty > 500) {
      setErrorMsg('Estimated weight must be between 0.1 kg and 500 kg.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('quantity_kg', String(qty));
    formData.append('latitude', String(latitude));
    formData.append('longitude', String(longitude));
    formData.append('recorded_at', new Date().toISOString());
    if (notes.trim()) {
      formData.append('notes', notes.trim());
    }

    setSubmitting(true);
    try {
      const result = await analyzeWasteImage(formData);
      if (onAnalysisComplete) onAnalysisComplete(result);
      navigate(`/analysis/${result.report_id}`, { state: { analysis: result } });
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        'Analysis request failed. Ensure the FastAPI backend and MySQL database are running.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReport = async (id) => {
    try {
      await deleteReport(id);
      setRecentReports((prev) => prev.filter((r) => r.id !== id));
    } catch {
      setReportsError('Failed to delete report.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Hero */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-50 backdrop-blur">
              <Camera className="h-3.5 w-3.5" />
              View A • Module M1 Data Collection
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Capture Waste &amp; Unlock Circular Value
            </h1>
            <p className="mt-2 text-sm text-emerald-100 sm:text-base">
              Upload or directly capture a geo-tagged photo of collected waste. WasteLense0.1 runs
              YOLOv8 material detection, OpenCV contamination heuristics, and computes circularity
              &amp; indicative INR recovery benchmarks in seconds.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center sm:gap-3">
            <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur">
              <p className="text-xs font-medium text-emerald-100">Step 1</p>
              <p className="mt-0.5 text-sm font-bold">Upload / Capture</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur">
              <p className="text-xs font-medium text-emerald-100">Step 2</p>
              <p className="mt-0.5 text-sm font-bold">Pin Location</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur">
              <p className="text-xs font-medium text-emerald-100">Step 3</p>
              <p className="mt-0.5 text-sm font-bold">AI Appraisal</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Submission Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Image Upload / Direct Camera Capture + Weight + Notes */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Camera className="h-4 w-4 text-emerald-600" />
                  1. Waste Imagery (Upload or Capture)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Upload JPG/PNG/WebP (max 10 MB) or capture directly using your camera.
                </p>
              </div>

              {/* Mode Toggle */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('upload')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    captureMode === 'upload'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Image
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('camera')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    captureMode === 'camera'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  Capture Image
                </button>
              </div>
            </div>

            {/* Hidden Native Camera Fallback Input (for mobile devices) */}
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <canvas ref={canvasRef} className="hidden" />

            {captureMode === 'camera' ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-3 text-center">
                <div className="relative overflow-hidden rounded-lg bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="mx-auto max-h-72 w-full object-contain"
                  />
                  {cameraLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white">
                      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
                      <span className="mt-2 text-xs font-medium">Starting camera...</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={!cameraActive}
                    onClick={handleSnapPhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    Snap Photo
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFacingMode}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    Flip Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Device Camera App
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('upload')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-950/80 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* Dropzone */
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-4 cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-all ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-50'
                    : previewUrl
                    ? 'border-emerald-300 bg-slate-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                />

                {previewUrl ? (
                  <div className="space-y-3">
                    <img
                      src={previewUrl}
                      alt="Selected waste preview"
                      className="mx-auto max-h-64 rounded-lg object-contain shadow-sm"
                    />
                    <div className="flex items-center justify-center gap-2 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {selectedFile?.name} ({(selectedFile?.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Click to replace file, or switch to &ldquo;Capture Image&rdquo; above
                    </p>
                  </div>
                ) : (
                  <div className="py-6">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Upload className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      Click to upload or drag &amp; drop waste photo
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Or use &ldquo;Capture Image&rdquo; above to snap directly from your camera
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Weight & Notes */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Scale className="h-3.5 w-3.5 text-emerald-600" />
                  Estimated Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  required
                  value={quantityKg}
                  onChange={(e) => setQuantityKg(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <FileText className="h-3.5 w-3.5 text-emerald-600" />
                  Batch / Site Notes (Optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="e.g., Block B dry bin"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running YOLOv8 + Circularity Assessment...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Analyze &amp; Calculate Recovery Value</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Geolocation Picker + Mini Leaflet Map */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <MapPin className="h-4 w-4 text-emerald-600" />
                  2. Collection Coordinates (Bengaluru GIS)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Click anywhere on the map, use device GPS, or pick a campus/city hub.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseGPS}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                {locating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Navigation className="h-3.5 w-3.5" />
                )}
                <span>Use My GPS</span>
              </button>
            </div>

            {/* Quick Presets */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {BENGALURU_PRESETS.map((preset) => {
                const active =
                  Math.abs(latitude - preset.lat) < 0.0002 &&
                  Math.abs(longitude - preset.lng) < 0.0002;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setLatitude(preset.lat);
                      setLongitude(preset.lng);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>

            {/* Interactive Leaflet Map */}
            <div className="mt-4 h-64 w-full overflow-hidden rounded-xl border border-slate-200">
              <MapContainer
                center={[latitude, longitude]}
                zoom={13}
                className="h-full w-full"
                scrollWheelZoom
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapClickHandler
                  onSelect={(lat, lng) => {
                    setLatitude(lat);
                    setLongitude(lng);
                  }}
                />
                <MapRecenter lat={latitude} lng={longitude} />
                <Marker position={[latitude, longitude]} />
              </MapContainer>
            </div>

            {/* Coordinate Inputs */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Latitude (&deg;N)</label>
                <input
                  type="number"
                  step="0.000001"
                  value={latitude}
                  onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Longitude (&deg;E)</label>
                <input
                  type="number"
                  step="0.000001"
                  value={longitude}
                  onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Recent Collection Logs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Waste Collection Reports</h2>
            <p className="text-xs text-slate-500">
              Latest entries logged in MySQL (`waste_reports`). Click any item to open View B analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={loadRecentReports}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        {reportsLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
            Loading recent reports...
          </div>
        ) : reportsError ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <strong>Database Notice:</strong> {reportsError}
          </div>
        ) : recentReports.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
            No waste reports found yet. Upload an image above or run{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              python backend/scripts/seed.py
            </code>{' '}
            to populate synthetic Bengaluru records.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3">Weight</th>
                  <th className="px-4 py-3">Circularity</th>
                  <th className="px-4 py-3">Ref. Value (INR)</th>
                  <th className="px-4 py-3">Recorded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentReports.map((r) => {
                  const mat = r.detection?.material_type || 'Pending';
                  const score = r.recovery_assessment?.circularity_score;
                  const level = r.recovery_assessment?.recoverability_level;
                  const vMin = r.recovery_assessment?.reference_value_min;
                  const vMax = r.recovery_assessment?.reference_value_max;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">#{r.id}</td>
                      <td className="px-4 py-3 font-semibold capitalize text-slate-900">{mat}</td>
                      <td className="px-4 py-3 text-slate-700">{formatNumber(r.quantity_kg, 1)} kg</td>
                      <td className="px-4 py-3">
                        {score != null ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getRecoverabilityBadgeClass(
                              level
                            )}`}
                          >
                            {formatNumber(score, 1)} / 100
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                        {vMin != null ? `${formatINR(vMin)} – ${formatINR(vMax)}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(r.recorded_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/analysis/${r.id}`)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(r.id)}
                            title="Delete report"
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
