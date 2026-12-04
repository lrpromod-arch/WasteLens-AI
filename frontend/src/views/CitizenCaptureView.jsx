import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Compass,
  Eye,
  FileImage,
  FileText,
  Info,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Scale,
  Sparkles,
  SwitchCamera,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { analyzeWasteImage, listReports } from '../services/api';
import {
  BENGALURU_PRESETS,
  PRESIDENCY_COORDS,
  canonicalizeMaterialLabel,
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
  const [totalReportsCount, setTotalReportsCount] = useState(0);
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
          'Live webcam API is unavailable in this browser context. Use "Device Camera App" or upload an image file.'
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
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        streamRef.current = stream;
        setCameraActive(true);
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
      setTotalReportsCount(data.total ?? (data.reports?.length || 0));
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

  const handleClearSelectedFile = (e) => {
    e.stopPropagation();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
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
        setErrorMsg('Unable to fetch browser GPS. You can click the map or pick a Bengaluru preset.');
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

  const activePreset = BENGALURU_PRESETS.find(
    (p) => Math.abs(latitude - p.lat) < 0.0002 && Math.abs(longitude - p.lng) < 0.0002
  );

  return (
    <div className="space-y-6">
      {/* Compact SaaS Page Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Collection &amp; Ingestion
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Capture &amp; Log Waste Batch
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload or capture geo-tagged waste imagery for automated material classification and circular value appraisal.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-slate-700 shadow-2xs">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            YOLOv8 + OpenCV Pipeline Ready
          </span>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Complete Reporting & Map Submission Form */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            {/* 1. Image Upload & Camera Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Camera className="h-4 w-4 text-emerald-600" />
                  Waste Image
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Drag and drop an image or switch to live camera capture.
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('upload')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all ${
                    captureMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-600" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('camera')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all ${
                    captureMode === 'camera'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Video className="h-3.5 w-3.5 text-emerald-600" />
                  Live Camera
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
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-3">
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
                      <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                      <span className="mt-2 text-xs font-medium">Starting camera...</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={!cameraActive}
                    onClick={handleSnapPhoto}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Snap Photo
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFacingMode}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    Flip Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
                  >
                    Device Camera App
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('upload')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-950/90 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-900"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-4 cursor-pointer rounded-xl border-2 border-dashed p-5 transition-colors ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-50/70'
                    : previewUrl
                    ? 'border-emerald-300 bg-slate-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/30'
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
                    <div className="relative mx-auto flex max-h-64 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
                      <img
                        src={previewUrl}
                        alt="Selected waste preview"
                        className="max-h-56 w-auto rounded object-contain"
                      />
                      <button
                        type="button"
                        onClick={handleClearSelectedFile}
                        title="Remove image"
                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white/95 text-slate-500 shadow-sm transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span className="truncate max-w-[260px] sm:max-w-sm">
                          {selectedFile?.name}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          ({(selectedFile?.size / 1024).toFixed(1)} KB)
                        </span>
                      </span>
                      <span className="text-slate-500">Click anywhere to replace</span>
                    </div>
                  </div>
                ) : (
                  <div className="py-7 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      Click to browse or drag &amp; drop a waste photo
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supports JPG, PNG, and WebP up to 10 MB
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 2. Quantity & Description Fields */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quantity-kg-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <Scale className="h-3.5 w-3.5 text-emerald-600" />
                  Estimated Weight (kg)
                </label>
                <input
                  id="quantity-kg-input"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  required
                  value={quantityKg}
                  onChange={(e) => setQuantityKg(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 tabular-nums transition-colors focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div>
                <label
                  htmlFor="notes-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600" />
                  Description / Site Notes (Optional)
                </label>
                <input
                  id="notes-input"
                  type="text"
                  maxLength={200}
                  placeholder="e.g., Block B dry collection bin"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {/* 3. Location Selection & Interactive Map */}
            <div className="mt-6 border-t border-slate-200/80 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-emerald-600" />
                    Collection Location
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Click on the map, use device GPS, or pick a Bengaluru preset zone.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseGPS}
                  disabled={locating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-60"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  ) : (
                    <Navigation className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  <span>Use My GPS</span>
                </button>
              </div>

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
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 h-64 w-full overflow-hidden rounded-xl border border-slate-200">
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

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lat-input"
                    className="text-xs font-medium text-slate-600"
                  >
                    Latitude (&deg;N)
                  </label>
                  <input
                    id="lat-input"
                    type="number"
                    step="0.000001"
                    value={latitude}
                    onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-1.5 font-mono text-xs text-slate-800 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lng-input"
                    className="text-xs font-medium text-slate-600"
                  >
                    Longitude (&deg;E)
                  </label>
                  <input
                    id="lng-input"
                    type="number"
                    step="0.000001"
                    value={longitude}
                    onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-1.5 font-mono text-xs text-slate-800 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analyzing Waste Batch...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Analyze Waste</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right Column: Reporting Guidance, Specs, Location Info & Recent Reports Summary */}
        <div className="space-y-6 lg:col-span-5">
          {/* Reporting Instructions & Specifications */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ClipboardList className="h-4 w-4 text-emerald-600" />
              Reporting Guidelines
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Follow these steps to ensure accurate AI classification and geospatial clustering.
            </p>

            <ol className="mt-4 space-y-2.5 text-xs text-slate-600">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                  1
                </span>
                <span>
                  <strong className="text-slate-800">Capture clear imagery:</strong> Center the waste item under even lighting and avoid severe motion blur.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                  2
                </span>
                <span>
                  <strong className="text-slate-800">Enter batch weight:</strong> Provide estimated mass (<code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">0.1–500 kg</code>) for INR reference valuation.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                  3
                </span>
                <span>
                  <strong className="text-slate-800">Confirm coordinates:</strong> Pin the collection site so DBSCAN hotspot analytics map it accurately.
                </span>
              </li>
            </ol>

            <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <FileImage className="h-3.5 w-3.5 text-emerald-600" />
                  Accepted Formats
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  JPG, PNG, or WebP up to <strong>10 MB</strong>. Direct webcam &amp; mobile capture supported.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Compass className="h-3.5 w-3.5 text-emerald-600" />
                  Active Coordinates
                </div>
                <p className="mt-1 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                  {Number(latitude).toFixed(4)}&deg;N, {Number(longitude).toFixed(4)}&deg;E
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {activePreset ? activePreset.name : 'Custom pinned location'}
                </p>
              </div>
            </div>
          </div>

          {/* Recent Reports Summary */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Reports Summary</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {totalReportsCount > 0
                    ? `Latest 6 of ${formatNumber(totalReportsCount, 0)} logged reports`
                    : 'Recent collection batches logged in MySQL'}
                </p>
              </div>
              <button
                type="button"
                onClick={loadRecentReports}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reportsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {reportsLoading ? (
              <div className="mt-4 space-y-2.5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-16 animate-pulse rounded-lg border border-slate-100 bg-slate-100/80"
                  />
                ))}
              </div>
            ) : reportsError ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{reportsError}</span>
              </div>
            ) : recentReports.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-xs text-slate-500">
                No waste reports logged yet. Submit an image on the left to create the first record.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200/80">
                {recentReports.map((r) => {
                  const mat = canonicalizeMaterialLabel(r.detection?.material_type || 'Pending');
                  const score = r.recovery_assessment?.circularity_score;
                  const level = r.recovery_assessment?.recoverability_level;
                  const vMin = r.recovery_assessment?.reference_value_min;
                  const vMax = r.recovery_assessment?.reference_value_max;

                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 bg-white px-3.5 py-3 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-medium text-slate-400">
                            #{r.id}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {mat}
                          </span>
                          {score != null && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${getRecoverabilityBadgeClass(
                                level
                              )}`}
                            >
                              {formatNumber(score, 1)}/100
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span>{formatNumber(r.quantity_kg, 1)} kg</span>
                          <span>
                            {vMin != null ? `${formatINR(vMin)} – ${formatINR(vMax)}` : 'Pending'}
                          </span>
                          <span className="hidden sm:inline">{formatDateTime(r.recorded_at)}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/analysis/${r.id}`)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
