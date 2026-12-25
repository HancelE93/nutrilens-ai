'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock,
  Download,
  Flame,
  History,
  Moon,
  Plus,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { SAMPLE_PRESETS, SampleScanPreset } from '@/lib/sample-scans';
import {
  AnalyzeResponse,
  FitGoal,
  FitProfile,
  FitRecipe,
  ScanHistoryItem,
  ScanMode,
  VerdictLevel,
} from '@/lib/types';

const PROFILE_KEY = 'nutrilens_profile_v1';
const DAILY_KEY = 'nutrilens_daily_macros_v1';
const HISTORY_KEY = 'nutrilens_history_v1';
const THEME_KEY = 'nutrilens_theme_v1';

type MobileTab = 'scan' | 'result' | 'history';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const GOALS: Array<{ id: FitGoal; label: string; kcal: number; protein: number }> = [
  { id: 'cut', label: 'Definición', kcal: 1950, protein: 160 },
  { id: 'bulk', label: 'Volumen Limpio', kcal: 2750, protein: 185 },
  { id: 'maintain', label: 'Mantenimiento', kcal: 2250, protein: 145 },
  { id: 'wellness', label: 'Salud General', kcal: 2000, protein: 110 },
];

const RESTRICTION_OPTIONS = [
  'Bajo en Azúcar',
  'Alto en Proteína',
  'Sin Gluten',
  'Sin Lactosa',
  'Bajo en Sodio',
  'Vegano',
];

const DEFAULT_PROFILE: FitProfile = {
  goal: 'cut',
  restrictions: ['Bajo en Azúcar', 'Alto en Proteína'],
  dailyCalorieTarget: 1950,
  dailyProteinTarget: 160,
};

export default function NutriLensApp() {
  const [profile, setProfile] = useState<FitProfile>(DEFAULT_PROFILE);
  const [scanMode, setScanMode] = useState<ScanMode>('label');
  const [mobileTab, setMobileTab] = useState<MobileTab>('scan');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_PRESETS[0].previewSvg);
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(true);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geminiReady, setGeminiReady] = useState(false);
  const [dailyMacros, setDailyMacros] = useState({ calories: 0, protein: 0 });
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Live Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const savedProfile = localStorage.getItem(PROFILE_KEY);
      if (savedProfile) setProfile(JSON.parse(savedProfile) as FitProfile);

      const savedDaily = localStorage.getItem(DAILY_KEY);
      if (savedDaily) {
        setDailyMacros(JSON.parse(savedDaily) as { calories: number; protein: number });
      }

      const savedHistory = localStorage.getItem(HISTORY_KEY);
      if (savedHistory) setHistory(JSON.parse(savedHistory) as ScanHistoryItem[]);

      const savedTheme = localStorage.getItem(THEME_KEY);
      const initialTheme = savedTheme === 'light' ? 'light' : 'dark';
      setTheme(initialTheme);
      document.documentElement.classList.toggle('light', initialTheme === 'light');
    } catch {
      // ignore invalid storage
    }

    void fetch('/api/health')
      .then((r) => r.json())
      .then((d: { geminiVision?: boolean }) => setGeminiReady(Boolean(d.geminiVision)))
      .catch(() => null);

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => null);
    }

    const handleInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => setInstallPrompt(null);
    const handleScroll = () => setIsScrolled(window.scrollY > 18);

    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('scroll', handleScroll, { passive: true });

    // Load initial preset silently without switching mobile tab away from 'scan'
    void runSampleScan(SAMPLE_PRESETS[0], DEFAULT_PROFILE, false);

    return () => {
      stopCameraStream();
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  async function triggerInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
    document.documentElement.classList.toggle('light', next === 'light');
  }

  function updateProfile(next: FitProfile) {
    setProfile(next);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  }

  function toggleRestriction(item: string) {
    const exists = profile.restrictions.includes(item);
    const nextRestrictions = exists
      ? profile.restrictions.filter((r) => r !== item)
      : [...profile.restrictions, item];
    updateProfile({ ...profile, restrictions: nextRestrictions });
  }

  function selectGoal(goalId: FitGoal) {
    const g = GOALS.find((x) => x.id === goalId) ?? GOALS[0];
    updateProfile({
      ...profile,
      goal: goalId,
      dailyCalorieTarget: g.kcal,
      dailyProteinTarget: g.protein,
    });
  }

  function addMacrosToDay(calories: number, proteinGrams: number) {
    const updated = {
      calories: Math.round(dailyMacros.calories + calories),
      protein: Math.round((dailyMacros.protein + proteinGrams) * 10) / 10,
    };
    setDailyMacros(updated);
    localStorage.setItem(DAILY_KEY, JSON.stringify(updated));
    setToastMessage(`✓ +${Math.round(calories)} kcal • +${proteinGrams}g proteína sumados`);
    setTimeout(() => setToastMessage(null), 2600);
  }

  function resetDayMacros() {
    const zero = { calories: 0, protein: 0 };
    setDailyMacros(zero);
    localStorage.setItem(DAILY_KEY, JSON.stringify(zero));
  }

  function clearHistory() {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  }

  function pushHistory(data: AnalyzeResponse, preview: string) {
    const title =
      data.labelResult?.productName ??
      (data.pantryResult
        ? `Despensa (${data.pantryResult.detectedIngredients.slice(0, 3).join(', ')})`
        : 'Escaneo');

    const item: ScanHistoryItem = {
      id: `scan-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      scanMode: data.scanMode,
      title,
      verdict: data.labelResult?.verdict,
      fitScore: data.labelResult?.fitScore,
      previewUrl: preview.startsWith('data:image/svg') ? preview : undefined,
      macros: data.labelResult
        ? {
            calories: data.labelResult.macros.calories,
            proteinGrams: data.labelResult.macros.proteinGrams,
          }
        : undefined,
      response: data,
    };

    // Deduplicate by title + scanMode so repeated scans update timestamp cleanly
    setHistory((prev) => {
      const filtered = prev.filter(
        (h) => !(h.title === item.title && h.scanMode === item.scanMode)
      );
      const next = [item, ...filtered].slice(0, 8);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function runSampleScan(
    preset: SampleScanPreset,
    activeProfile = profile,
    switchToResult = true
  ) {
    setScanMode(preset.scanMode);
    setPreviewUrl(preset.previewSvg);
    setIsSamplePreview(true);
    setLoading(true);
    setError(null);
    if (switchToResult) setMobileTab('result');

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanMode: preset.scanMode,
          sampleId: preset.id,
          profile: activeProfile,
        }),
      });
      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Error al analizar.');
      setResult(data);
      pushHistory(data, preset.previewSvg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setLoading(false);
    }
  }

  async function analyzePhotoDataUrl(dataUrl: string, modeOverride?: ScanMode) {
    const mode = modeOverride ?? scanMode;
    setPreviewUrl(dataUrl);
    setIsSamplePreview(false);
    setLoading(true);
    setError(null);
    setMobileTab('result');

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          scanMode: mode,
          imageDataUrl: dataUrl,
          profile,
        }),
      });
      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Error al analizar la foto.');
      setResult(data);
      pushHistory(data, dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error procesando la imagen.');
    } finally {
      setLoading(false);
    }
  }

  function compressImageDataUrl(
    rawDataUrl: string,
    maxDimension = 1200,
    quality = 0.82
  ): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  }

  function handleFileChange(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecciona una imagen válida (JPG, PNG o WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed = await compressImageDataUrl(reader.result);
        void analyzePhotoDataUrl(compressed);
      }
    };
    reader.readAsDataURL(file);
  }

  async function openCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      cameraInputRef.current?.click();
    }
  }

  function stopCameraStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  async function captureFromCamera() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = await compressImageDataUrl(canvas.toDataURL('image/jpeg', 0.88));
    stopCameraStream();
    void analyzePhotoDataUrl(dataUrl);
  }

  const calPct = Math.min(
    100,
    Math.round((dailyMacros.calories / profile.dailyCalorieTarget) * 100)
  );
  const protPct = Math.min(
    100,
    Math.round((dailyMacros.protein / profile.dailyProteinTarget) * 100)
  );

  const activeGoalLabel =
    GOALS.find((g) => g.id === profile.goal)?.label ?? 'Definición';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact Responsive Header */}
      <header
        className={`sticky top-0 z-20 border-b border-white/10 bg-[#060a11]/90 backdrop-blur-xl transition-all ${
          isScrolled ? 'py-2' : 'py-3 lg:py-3.5'
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 px-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
                <ScanLine className="h-4.5 w-4.5 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
                    NutriLens <span className="text-emerald-400">AI</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-200 sm:text-[11px]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        geminiReady
                          ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                          : 'bg-amber-400'
                      }`}
                    />
                    {geminiReady ? 'Vision Live' : 'Modo Demo'}
                  </span>
                </div>
                {!isScrolled && (
                  <p className="hidden text-xs text-slate-400 sm:block">
                    Escáner inteligente de etiquetas y recetas Fit para tu objetivo
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/40 lg:hidden"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    <span>Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Oscuro</span>
                  </>
                )}
              </button>

              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void triggerInstallPwa()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:opacity-95 lg:hidden"
                >
                  <Download className="h-4 w-4" />
                  Instalar App
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 lg:inline-flex"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Oscuro</span>
                </>
              )}
            </button>

            {installPrompt && (
              <button
                type="button"
                onClick={() => void triggerInstallPwa()}
                className="hidden items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:opacity-95 lg:inline-flex"
              >
                <Download className="h-4 w-4" />
                Instalar App
              </button>
            )}

            {/* Compact Single-Row Daily Fit Tracker */}
            <div className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-1.5 text-xs lg:w-auto lg:gap-4 lg:rounded-2xl lg:px-4 lg:py-2">
              <div className="flex-1 lg:min-w-[155px]">
                <div className="flex items-center justify-between gap-2 text-slate-400 tabular-nums">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-slate-200">
                    <Flame className="h-3 w-3 text-amber-400" />
                    Calorías hoy
                  </span>
                  <span className="font-mono text-[10px] text-slate-300 sm:text-[11px]">
                    {dailyMacros.calories}/{profile.dailyCalorieTarget}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                    style={{ width: `${calPct}%` }}
                  />
                </div>
              </div>

              <div className="h-6 w-px bg-white/10" />

              <div className="flex-1 lg:min-w-[155px]">
                <div className="flex items-center justify-between gap-2 text-slate-400 tabular-nums">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-slate-200">
                    <Activity className="h-3 w-3 text-emerald-400" />
                    Proteína hoy
                  </span>
                  <span className="font-mono text-[10px] text-slate-300 sm:text-[11px]">
                    {dailyMacros.protein}g/{profile.dailyProteinTarget}g
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                    style={{ width: `${protPct}%` }}
                  />
                </div>
              </div>

              {dailyMacros.calories > 0 && (
                <button
                  type="button"
                  onClick={resetDayMacros}
                  title="Reiniciar contador diario"
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-4 pt-4 pb-24 sm:px-8 md:grid-cols-[370px_1fr] md:pt-6 md:pb-12 lg:grid-cols-[430px_1fr]">
        {/* Left Column (Scan Tab on mobile, always visible on md+) */}
        <aside
          className={`flex-col gap-4 md:flex ${
            mobileTab === 'scan' ? 'flex' : 'hidden'
          }`}
        >
          {/* Mobile Compact Editable Profile Chip */}
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-slate-900/75 px-4 py-3 text-left transition hover:border-emerald-400/50 md:hidden"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Perfil: {activeGoalLabel}</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {profile.restrictions.length > 0
                  ? profile.restrictions.join(' • ')
                  : 'Sin restricciones activas'}
              </p>
            </div>
            <span className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
              Editar
            </span>
          </button>

          {/* Desktop Full Fit Profile Card */}
          <section className="hidden rounded-3xl border border-white/10 bg-slate-900/65 p-5 backdrop-blur-xl md:block">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
                1. Tu Perfil Fit
              </h2>
              <span className="text-[11px] text-slate-400">
                Personaliza el veredicto
              </span>
            </div>

            <FitProfileEditor
              profile={profile}
              onSelectGoal={selectGoal}
              onToggleRestriction={toggleRestriction}
              onUpdateProfile={updateProfile}
            />
          </section>

          {/* Scanner Card */}
          <section className="rounded-3xl border border-white/10 bg-slate-900/65 p-4 sm:p-5 backdrop-blur-xl">
            <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
              Escanear Alimento o Etiqueta
            </h2>

            {/* Mode Switch */}
            <div className="mb-3.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-slate-950/80 p-1">
              <button
                type="button"
                onClick={() => setScanMode('label')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  scanMode === 'label'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" />
                Etiqueta Súper
              </button>
              <button
                type="button"
                onClick={() => setScanMode('pantry')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  scanMode === 'pantry'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ChefHat className="h-3.5 w-3.5" />
                Nevera / Recetas
              </button>
            </div>

            {/* Camera Live Preview or Image Preview */}
            {cameraOpen ? (
              <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="h-52 w-full object-cover"
                />
                <div className="flex items-center justify-between gap-2 bg-slate-950/90 p-2.5">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-slate-300"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void captureFromCamera()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capturar y Analizar
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/90">
                <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/70 px-3.5 py-2">
                  <span className="text-[11px] font-medium text-slate-400">
                    Vista previa
                  </span>
                  {isSamplePreview && (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                      Ejemplo demo
                    </span>
                  )}
                </div>
                <div className="aspect-[16/10] w-full bg-slate-950 p-3.5">
                  <img
                    src={previewUrl}
                    alt="Vista previa del alimento o etiqueta"
                    className={`h-full w-full rounded-xl ${
                      isSamplePreview ? 'object-contain' : 'object-cover'
                    }`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-2.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void openCamera()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:opacity-95 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    Usar Cámara
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white transition hover:border-emerald-400/50 disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    Subir Foto
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            )}

            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1-Click Sample Presets */}
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pruebas instantáneas 1-clic:
              </p>
              <div className="space-y-2">
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={loading}
                    onClick={() => void runSampleScan(preset)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-left transition hover:border-emerald-500/40 hover:bg-slate-900 disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {preset.subtitle}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
                      {preset.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </aside>

        {/* Right Column: Result + History */}
        <section className="flex min-w-0 flex-col gap-5">
          {/* Result Area (visible on mobileTab === 'result' or always on md+) */}
          <div className={`md:block ${mobileTab === 'result' ? 'block' : 'hidden'}`}>
            {loading ? (
              <div className="flex min-h-[380px] flex-col items-center justify-center rounded-3xl border border-white/10 bg-slate-900/65 p-8 text-center backdrop-blur-xl">
                <Sparkles className="h-10 w-10 animate-pulse text-emerald-400" />
                <h3 className="mt-4 font-display text-lg font-bold text-white">
                  Analizando nutrientes e ingredientes...
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Evaluando compatibilidad con tu perfil Fit y restricciones.
                </p>
              </div>
            ) : result?.scanMode === 'label' && result.labelResult ? (
              <LabelResultPanel
                data={result.labelResult}
                onAddToDay={(calories, proteinGrams) =>
                  addMacrosToDay(calories, proteinGrams)
                }
              />
            ) : result?.scanMode === 'pantry' && result.pantryResult ? (
              <PantryResultPanel
                data={result.pantryResult}
                onAddRecipe={(recipe) =>
                  addMacrosToDay(recipe.calories, recipe.proteinGrams)
                }
              />
            ) : null}
          </div>

          {/* History Area (visible on mobileTab === 'history' or always on md+) */}
          <div
            className={`md:block ${
              mobileTab === 'history' ? 'block' : 'hidden'
            }`}
          >
            <div className="rounded-3xl border border-white/10 bg-slate-900/65 p-5 backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <History className="h-4 w-4 text-cyan-400" />
                  <span>Escaneos recientes ({history.length})</span>
                </div>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Limpiar
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Aún no hay escaneos en tu historial. Escanea una etiqueta o
                  prueba un ejemplo 1-clic.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {history.map((item) => {
                    const chip = historyChipStyle(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setScanMode(item.scanMode);
                          setResult(item.response);
                          if (item.previewUrl) {
                            setPreviewUrl(item.previewUrl);
                            setIsSamplePreview(true);
                          }
                          setMobileTab('result');
                        }}
                        className="nl-recent-card group rounded-2xl border border-white/10 bg-slate-950/65 p-3.5 text-left transition hover:border-emerald-500/45 hover:bg-slate-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-1 text-xs font-semibold text-white group-hover:text-emerald-300">
                            {item.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                            {item.timestamp}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${chip.className}`}
                          >
                            {chip.label}
                          </span>
                          {item.fitScore !== undefined && (
                            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                              {item.fitScore}/100
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Discreet Disclaimer Footer */}
          <footer className="px-2 pt-1 text-center text-[11px] leading-relaxed text-slate-500">
            Los valores nutricionales, puntajes Fit y recetas son estimaciones
            orientativas generadas por IA y no sustituyen asesoría médica ni
            nutricional profesional.
          </footer>
        </section>
      </main>

      {/* Floating Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-emerald-300 shadow-xl backdrop-blur-md md:bottom-6">
          {toastMessage}
        </div>
      )}

      {/* Mobile Bottom 3-Tab Navigation */}
      <nav
        aria-label="Navegación principal móvil"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#060a11]/95 px-4 py-2 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setMobileTab('scan')}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
              mobileTab === 'scan'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ScanLine className="h-4 w-4" />
            <span>Escanear</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('result')}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
              mobileTab === 'result'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Resultado</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('history')}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
              mobileTab === 'history'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="h-4 w-4" />
            <span>Historial ({history.length})</span>
          </button>
        </div>
      </nav>

      {/* Mobile Profile & Rules Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center md:hidden">
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Tu Perfil &amp; Reglas Fit
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <FitProfileEditor
              profile={profile}
              onSelectGoal={selectGoal}
              onToggleRestriction={toggleRestriction}
              onUpdateProfile={updateProfile}
            />

            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950"
            >
              Guardar Perfil
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function FitProfileEditor({
  profile,
  onSelectGoal,
  onToggleRestriction,
  onUpdateProfile,
}: {
  profile: FitProfile;
  onSelectGoal: (goal: FitGoal) => void;
  onToggleRestriction: (item: string) => void;
  onUpdateProfile: (next: FitProfile) => void;
}) {
  const [showCalc, setShowCalc] = useState(false);
  const [calcFeedback, setCalcFeedback] = useState<string | null>(null);
  const [weightKg, setWeightKg] = useState(72);
  const [heightCm, setHeightCm] = useState(174);
  const [age, setAge] = useState(26);
  const [activityFactor, setActivityFactor] = useState<number>(1.55);

  function calculateFromBody() {
    // Mifflin-St Jeor baseline + activity + goal offset
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    const tdee = bmr * activityFactor;
    const offset =
      profile.goal === 'cut' ? -400 : profile.goal === 'bulk' ? 300 : 0;
    const calories = Math.max(1200, Math.round((tdee + offset) / 10) * 10);
    const proteinPerKg =
      profile.goal === 'cut' ? 2.1 : profile.goal === 'bulk' ? 1.9 : 1.6;
    const protein = Math.round(weightKg * proteinPerKg);

    onUpdateProfile({
      ...profile,
      dailyCalorieTarget: calories,
      dailyProteinTarget: protein,
    });
    setCalcFeedback(`✓ Metas actualizadas: ${calories} kcal • ${protein}g proteína`);
    setTimeout(() => setCalcFeedback(null), 3000);
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Objetivo
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          {GOALS.map((g) => {
            const active = profile.goal === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGoal(g.id)}
                className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-white shadow-sm shadow-emerald-500/10'
                    : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/20'
                }`}
              >
                <div>{g.label}</div>
                <div className="mt-0.5 text-[10px] font-normal text-slate-400 tabular-nums">
                  Base: {g.kcal} kcal • {g.protein}g
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editable Daily Targets + Collapsible Goal Calculator */}
      <div className="space-y-3 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Metas diarias
          </span>
          <button
            type="button"
            onClick={() => setShowCalc((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 transition hover:text-cyan-200"
          >
            <span>Calculadora de metas</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                showCalc ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400">Calorías (kcal)</span>
            <input
              type="number"
              min={800}
              max={6000}
              step={50}
              value={profile.dailyCalorieTarget}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  dailyCalorieTarget: Math.max(800, Number(e.target.value) || 1950),
                })
              }
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-400">Proteína (g)</span>
            <input
              type="number"
              min={30}
              max={400}
              step={5}
              value={profile.dailyProteinTarget}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  dailyProteinTarget: Math.max(30, Number(e.target.value) || 120),
                })
              }
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-emerald-500"
            />
          </label>
        </div>

        {showCalc && (
          <div className="space-y-3 rounded-2xl bg-slate-950/70 p-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              <label className="block">
                <span className="text-[10px] text-slate-400">Peso (kg)</span>
                <input
                  type="number"
                  min={35}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 70)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">Altura (cm)</span>
                <input
                  type="number"
                  min={120}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value) || 170)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">Edad</span>
                <input
                  type="number"
                  min={14}
                  max={99}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value) || 25)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-slate-400">Nivel de actividad</span>
              <select
                value={activityFactor}
                onChange={(e) => setActivityFactor(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                <option value={1.2}>Sedentario (poco ejercicio)</option>
                <option value={1.55}>Activo (entreno 3–4 días/sem)</option>
                <option value={1.725}>Atleta (entreno 5–6 días/sem)</option>
              </select>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={calculateFromBody}
                className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
              >
                Calcular metas
              </button>
              {calcFeedback && (
                <span className="text-[11px] font-medium text-emerald-300 tabular-nums">
                  {calcFeedback}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-white/10 pt-4">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Reglas &amp; Restricciones
        </p>
        <div className="flex flex-wrap gap-2">
          {RESTRICTION_OPTIONS.map((item) => {
            const active = profile.restrictions.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => onToggleRestriction(item)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {item}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-white/10 pt-4">
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Alergias o ingredientes a evitar
          </span>
          <input
            type="text"
            value={profile.customAvoidances ?? ''}
            onChange={(e) =>
              onUpdateProfile({ ...profile, customAvoidances: e.target.value })
            }
            placeholder="Ej. maní, mariscos, soya, aspartamo..."
            className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
          />
        </label>
      </div>
    </div>
  );
}

function historyChipStyle(item: ScanHistoryItem): {
  label: string;
  className: string;
} {
  if (item.scanMode === 'pantry') {
    return {
      label: 'Recetas',
      className: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
    };
  }
  switch (item.verdict) {
    case 'apto':
      return {
        label: 'Apto',
        className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
      };
    case 'moderar':
      return {
        label: 'Moderar',
        className: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
      };
    case 'evitar':
      return {
        label: 'Evitar',
        className: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
      };
    default:
      return {
        label: 'Escaneo',
        className: 'border-white/15 bg-white/5 text-slate-300',
      };
  }
}

function verdictBadgeStyle(verdict: VerdictLevel) {
  switch (verdict) {
    case 'apto':
      return {
        label: 'APTO PARA TU OBJETIVO',
        border: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
        ring: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
      };
    case 'moderar':
      return {
        label: 'CONSUMO MODERADO',
        border: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        ring: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
      };
    case 'evitar':
      return {
        label: 'EVITAR SEGÚN TU PERFIL',
        border: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
        ring: 'text-rose-400 border-rose-500/40 bg-rose-500/10',
      };
  }
}

const PORTION_MULTIPLIERS = [0.5, 1, 1.5, 2] as const;

function LabelResultPanel({
  data,
  onAddToDay,
}: {
  data: NonNullable<AnalyzeResponse['labelResult']>;
  onAddToDay: (calories: number, proteinGrams: number) => void;
}) {
  const style = verdictBadgeStyle(data.verdict);
  const [added, setAdded] = useState(false);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [openSection, setOpenSection] = useState<'macros' | 'alerts' | 'coach'>('macros');

  useEffect(() => {
    setAdded(false);
    setMultiplier(1);
    setOpenSection('macros');
  }, [data.productName]);

  const scale = (val: number) => Math.round(val * multiplier * 10) / 10;
  const scaledCalories = Math.round(data.macros.calories * multiplier);
  const scaledProtein = scale(data.macros.proteinGrams);
  const scaledCarbs = scale(data.macros.carbsGrams);
  const scaledSugar = scale(data.macros.sugarGrams);
  const scaledFat = scale(data.macros.fatGrams);
  const scaledSodium = Math.round(data.macros.sodiumMg * multiplier);

  const macroCards = [
    {
      label: 'Calorías',
      value: `${scaledCalories} kcal`,
      cardClass: 'border-white/10 bg-slate-950/75',
      valueClass: 'text-slate-100',
    },
    {
      label: 'Proteína',
      value: `${scaledProtein} g`,
      cardClass:
        scaledProtein >= 15
          ? 'border-emerald-500/35 bg-emerald-500/10'
          : 'border-white/10 bg-slate-950/75',
      valueClass: 'text-emerald-400',
    },
    {
      label: 'Carbs',
      value: `${scaledCarbs} g`,
      cardClass: 'border-white/10 bg-slate-950/75',
      valueClass: 'text-cyan-300',
    },
    {
      label: 'Azúcares',
      value: `${scaledSugar} g`,
      cardClass:
        scaledSugar > 10
          ? 'border-rose-500/40 bg-rose-500/10'
          : 'border-white/10 bg-slate-950/75',
      valueClass: scaledSugar > 10 ? 'text-rose-300' : 'text-slate-100',
    },
    {
      label: 'Grasas',
      value: `${scaledFat} g`,
      cardClass: 'border-white/10 bg-slate-950/75',
      valueClass: 'text-slate-100',
    },
    {
      label: 'Sodio',
      value: `${scaledSodium} mg`,
      cardClass:
        scaledSodium > 350
          ? 'border-amber-500/35 bg-amber-500/10'
          : 'border-white/10 bg-slate-950/75',
      valueClass: scaledSodium > 350 ? 'text-amber-300' : 'text-slate-100',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Hero Verdict Card */}
      <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 sm:p-7 backdrop-blur-xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="w-full min-w-0 flex-1 space-y-2">
            <span
              className={`inline-block rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${style.border}`}
            >
              {style.label}
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {data.productName}
            </h1>
            <p className="text-xs text-slate-400 tabular-nums">
              {data.brandOrType} • Porción: {data.macros.servingSize}
              {multiplier !== 1 ? ` (×${multiplier})` : ''}
            </p>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-200">
              {data.verdictSummary}
            </p>
          </div>

          {/* Score Ring + Portion Multiplier + Add Button */}
          <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 sm:w-auto sm:shrink-0 sm:flex-col sm:items-center sm:border-t-0 sm:pt-0">
            <div
              className={`flex h-20 w-20 sm:h-24 sm:w-24 flex-col items-center justify-center rounded-full border-4 ${style.ring}`}
            >
              <span className="font-display text-xl font-bold tabular-nums sm:text-2xl">
                {data.fitScore}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                Fit Score
              </span>
            </div>

            <div className="flex flex-col items-end gap-2 sm:items-center">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  Porciones:
                </span>
                <div
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/80 p-1"
                  aria-label="Multiplicador de porciones"
                >
                  {PORTION_MULTIPLIERS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMultiplier(m);
                        setAdded(false);
                      }}
                      className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold tabular-nums transition ${
                        multiplier === m
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m}×
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddToDay(scaledCalories, scaledProtein);
                  setAdded(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  added
                    ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {added ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Sumado
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" /> Sumar ({scaledCalories} kcal)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Segmented Sub-Tabs for Compactness */}
        <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-slate-950/80 p-1 md:hidden">
          <button
            type="button"
            onClick={() => setOpenSection('macros')}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
              openSection === 'macros'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300'
            }`}
          >
            Macros (6)
          </button>
          <button
            type="button"
            onClick={() => setOpenSection('alerts')}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
              openSection === 'alerts'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300'
            }`}
          >
            Alertas ({data.alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setOpenSection('coach')}
            className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
              openSection === 'coach'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300'
            }`}
          >
            Coach Fit
          </button>
        </div>

        {/* Macros Grid (always visible on md+, or when openSection === 'macros' on mobile) */}
        <div
          className={`mt-5 grid-cols-2 gap-3 border-t border-white/10 pt-5 sm:grid-cols-3 md:mt-7 md:grid lg:grid-cols-6 lg:gap-3.5 lg:pt-6 ${
            openSection === 'macros' ? 'grid' : 'hidden'
          }`}
        >
          {macroCards.map((m) => (
            <div
              key={m.label}
              className={`rounded-2xl border p-3.5 transition ${m.cardClass}`}
            >
              <div className="text-[11px] font-medium text-slate-400">
                {m.label}
              </div>
              <div className={`mt-1 text-base font-bold tabular-nums ${m.valueClass}`}>
                {m.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Alerts & Editorial Coach Fit */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div
          className={`rounded-3xl border border-white/10 bg-slate-900/65 p-5 sm:p-6 backdrop-blur-xl md:block ${
            openSection === 'alerts' ? 'block' : 'hidden'
          }`}
        >
          <div className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-rose-300">
            <ShieldAlert className="h-4 w-4" />
            <span>Alertas de Ingredientes</span>
          </div>
          {data.alerts.length === 0 ? (
            <p className="text-xs leading-relaxed text-emerald-300">
              ✓ No se detectaron ingredientes críticos ni conflictos con tu perfil.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.alerts.map((a) => (
                <div
                  key={a.ingredient}
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs"
                >
                  <div className="font-bold text-rose-200">{a.ingredient}</div>
                  <div className="mt-0.5 text-rose-100/85">{a.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className={`rounded-3xl border border-white/10 bg-slate-900/65 p-5 sm:p-6 backdrop-blur-xl md:block ${
            openSection === 'coach' ? 'block' : 'hidden'
          }`}
        >
          <div className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            <span>Puntos Positivos &amp; Coach Fit</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-200">
            {data.positives.map((p) => (
              <li key={p} className="flex items-start gap-2">
                <span className="text-emerald-400">•</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <blockquote className="mt-4 border-l-2 border-cyan-400 pl-4 py-0.5 text-xs leading-relaxed text-slate-200">
            <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Nota del Coach Fit
            </span>
            {data.fitRecommendation}
          </blockquote>
        </div>
      </div>
    </div>
  );
}

function PantryResultPanel({
  data,
  onAddRecipe,
}: {
  data: NonNullable<AnalyzeResponse['pantryResult']>;
  onAddRecipe: (recipe: FitRecipe) => void;
}) {
  const [expandedIdx, setExpandedIdx] = useState<number>(0);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 sm:p-7 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <Utensils className="h-5 w-5 text-emerald-400" />
          <h1 className="font-display text-xl font-bold text-white sm:text-2xl">
            Ingredientes &amp; Recetas Fit
          </h1>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {data.summary}
        </p>
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {data.detectedIngredients.map((ing) => (
            <span
              key={ing}
              className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-200"
            >
              ✓ {ing}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {data.recipes.map((recipe, idx) => {
          const isOpen = expandedIdx === idx;
          return (
            <div
              key={recipe.title}
              className="rounded-3xl border border-white/10 bg-slate-900/65 p-5 backdrop-blur-xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedIdx(isOpen ? -1 : idx)}
                  className="flex flex-1 items-start justify-between gap-2 text-left"
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-white sm:text-lg">
                      {recipe.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-400 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-cyan-400" />
                        {recipe.prepMinutes} min
                      </span>
                      <span className="font-semibold text-amber-300">
                        {recipe.calories} kcal
                      </span>
                      <span className="font-semibold text-emerald-400">
                        {recipe.proteinGrams}g prot
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform lg:hidden ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onAddRecipe(recipe)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Sumar
                </button>
              </div>

              <div
                className={`mt-4 grid-cols-1 gap-3 md:grid-cols-2 lg:grid ${
                  isOpen ? 'grid' : 'hidden'
                }`}
              >
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Ingredientes
                  </p>
                  <ul className="space-y-1 text-xs text-slate-200">
                    {recipe.ingredients.map((i) => (
                      <li key={i}>• {i}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Preparación rápida
                  </p>
                  <ol className="space-y-1 text-xs text-slate-200">
                    {recipe.steps.map((s, sIdx) => (
                      <li key={s}>
                        {sIdx + 1}. {s}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <blockquote
                className={`mt-3 border-l-2 border-emerald-400 pl-3.5 text-xs text-emerald-200 lg:block ${
                  isOpen ? 'block' : 'hidden'
                }`}
              >
                {recipe.fitBenefit}
              </blockquote>
            </div>
          );
        })}
      </div>
    </div>
  );
}
