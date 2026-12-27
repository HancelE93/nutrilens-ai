'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart2,
  Camera,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Droplets,
  Flame,
  History,
  Image as ImageIcon,
  Minus,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  ScanLine,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { calculateBodyTargets, compareLabelProducts } from '@/lib/fit-calc';
import { SAMPLE_PRESETS, SampleScanPreset } from '@/lib/sample-scans';
import {
  AnalyzeResponse,
  FitGoal,
  FitProfile,
  FitRecipe,
  LabelAnalysisResult,
  ScanHistoryItem,
  ScanMode,
  VerdictLevel,
} from '@/lib/types';

const PROFILE_KEY = 'nutrilens_profile_v1';
const DAILY_KEY = 'nutrilens_daily_macros_v1';
const DAILY_BACKUP_KEY = 'nutrilens_daily_backup_v1';
const WEEKLY_KEY = 'nutrilens_weekly_v1';
const HISTORY_KEY = 'nutrilens_history_v1';
const THEME_KEY = 'nutrilens_theme_v1';

interface DailyMealEntry {
  id: string;
  title: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  scanMode?: 'label' | 'meal';
  historyId?: string;
  labelSnapshot?: LabelAnalysisResult;
}

interface DailyMacrosState {
  dateKey: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  meals: DailyMealEntry[];
}

interface WeeklyDaySummary {
  calories: number;
  protein: number;
  carbs?: number;
  fat?: number;
  waterMl?: number;
  meals?: DailyMealEntry[];
}

type WeeklyLogMap = Record<string, WeeklyDaySummary>;

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function detectWaterBottleMl(
  label: LabelAnalysisResult | undefined
): number | null {
  if (!label || label.macros.calories > 15) return null;
  const text = `${label.productName} ${label.brandOrType}`;
  if (!/\b(agua|water)\b/i.test(text)) return null;

  const source = `${label.macros.servingSize} ${label.productName}`;
  const literMatch = source.match(
    /(\d+(?:[.,]\d+)?)\s*(l|lt|lts|litro|litros)\b/i
  );
  if (literMatch) {
    const val = Number(literMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1000);
  }
  const mlMatch = source.match(/(\d+(?:[.,]\d+)?)\s*ml\b/i);
  if (mlMatch) {
    const val = Number(mlMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) return Math.round(val);
  }
  return 500;
}

function createEmptyDaily(dateKey: string): DailyMacrosState {
  return {
    dateKey,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    waterMl: 0,
    meals: [],
  };
}

type MobileTab = 'scan' | 'progress' | 'history';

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

function parseServingAmount(servingSize: string): { amount: number; unit: string } | null {
  const match = servingSize.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gramos|ml)\b/i);
  if (!match) return null;
  const amount = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = match[2].toLowerCase().startsWith('ml') ? 'ml' : 'g';
  return { amount, unit };
}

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
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [inspectedMeal, setInspectedMeal] = useState<LabelAnalysisResult | null>(
    null
  );
  const [inspectedMealId, setInspectedMealId] = useState<string | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_PRESETS[0].previewSvg);
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(true);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geminiReady, setGeminiReady] = useState(false);

  const [dailyMacros, setDailyMacros] = useState<DailyMacrosState>(() =>
    createEmptyDaily('')
  );
  const [dailyBackup, setDailyBackup] = useState<DailyMacrosState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showCustomWater, setShowCustomWater] = useState(false);
  const [customWaterInput, setCustomWaterInput] = useState('1');
  const [customWaterUnit, setCustomWaterUnit] = useState<'L' | 'ml'>('L');
  const [selectedWeekDayKey, setSelectedWeekDayKey] = useState<string | null>(null);
  const [toastCanUndo, setToastCanUndo] = useState(false);
  const [weeklyLog, setWeeklyLog] = useState<WeeklyLogMap>({});
  const [multiplier, setMultiplier] = useState<number>(1);
  const [portionInput, setPortionInput] = useState<string>('1');
  const [gramsInput, setGramsInput] = useState<string>('');
  const [userNote, setUserNote] = useState<string>('');
  const [adjustmentNote, setAdjustmentNote] = useState<string>('');
  const [adjusting, setAdjusting] = useState(false);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealAdjustNote, setMealAdjustNote] = useState<string>('');
  const [mealAdjusting, setMealAdjusting] = useState(false);
  const [addedToDay, setAddedToDay] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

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

      const todayKey = getLocalDateKey();
      const savedWeeklyRaw = localStorage.getItem(WEEKLY_KEY);
      const parsedWeekly: WeeklyLogMap = savedWeeklyRaw
        ? (JSON.parse(savedWeeklyRaw) as WeeklyLogMap)
        : {};

      const savedDaily = localStorage.getItem(DAILY_KEY);
      if (savedDaily) {
        const parsed = JSON.parse(savedDaily) as Partial<DailyMacrosState>;
        if (parsed.dateKey && parsed.dateKey !== todayKey) {
          if (
            (parsed.calories ?? 0) > 0 ||
            (parsed.waterMl ?? 0) > 0 ||
            (parsed.meals?.length ?? 0) > 0
          ) {
            parsedWeekly[parsed.dateKey] = {
              calories: parsed.calories ?? 0,
              protein: parsed.protein ?? 0,
              carbs: parsed.carbs ?? 0,
              fat: parsed.fat ?? 0,
              waterMl: parsed.waterMl ?? 0,
              meals: Array.isArray(parsed.meals) ? parsed.meals : [],
            };
            localStorage.setItem(WEEKLY_KEY, JSON.stringify(parsedWeekly));
          }
          const fresh = createEmptyDaily(todayKey);
          setDailyMacros(fresh);
          localStorage.setItem(DAILY_KEY, JSON.stringify(fresh));
        } else {
          setDailyMacros({
            dateKey: todayKey,
            calories: parsed.calories ?? 0,
            protein: parsed.protein ?? 0,
            carbs: parsed.carbs ?? 0,
            fat: parsed.fat ?? 0,
            waterMl: parsed.waterMl ?? 0,
            meals: Array.isArray(parsed.meals) ? parsed.meals : [],
          });
        }
      } else {
        setDailyMacros(createEmptyDaily(todayKey));
      }
      setWeeklyLog(parsedWeekly);

      const savedBackup = localStorage.getItem(DAILY_BACKUP_KEY);
      if (savedBackup) {
        const parsedBackup = JSON.parse(savedBackup) as DailyMacrosState;
        if (parsedBackup.dateKey === todayKey) {
          setDailyBackup(parsedBackup);
        } else {
          localStorage.removeItem(DAILY_BACKUP_KEY);
        }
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

    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      stopCameraStream();
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  function showToast(msg: string, canUndo = false) {
    setToastMessage(msg);
    setToastCanUndo(canUndo);
    setTimeout(() => {
      setToastMessage(null);
      setToastCanUndo(false);
    }, canUndo ? 5500 : 2600);
  }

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

  function syncWeeklyToday(nextDaily: DailyMacrosState) {
    const key = nextDaily.dateKey || getLocalDateKey();
    const nextWeekly: WeeklyLogMap = {
      ...weeklyLog,
      [key]: {
        calories: nextDaily.calories,
        protein: nextDaily.protein,
        carbs: nextDaily.carbs,
        fat: nextDaily.fat,
        waterMl: nextDaily.waterMl,
        meals: nextDaily.meals,
      },
    };
    setWeeklyLog(nextWeekly);
    localStorage.setItem(WEEKLY_KEY, JSON.stringify(nextWeekly));
  }

  function addMacrosToDay(
    calories: number,
    proteinGrams: number,
    carbsGrams = 0,
    fatGrams = 0,
    mealTitle = 'Alimento escaneado',
    mealScanMode?: 'label' | 'meal',
    labelSnapshot?: LabelAnalysisResult,
    historyId?: string
  ) {
    const todayKey = dailyMacros.dateKey || getLocalDateKey();
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const entry: DailyMealEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: mealTitle,
      time,
      calories: Math.round(calories),
      protein: Math.round(proteinGrams * 10) / 10,
      carbs: Math.round(carbsGrams * 10) / 10,
      fat: Math.round(fatGrams * 10) / 10,
      scanMode: mealScanMode,
      historyId,
      labelSnapshot,
    };
    const updated: DailyMacrosState = {
      ...dailyMacros,
      dateKey: todayKey,
      calories: Math.round(dailyMacros.calories + entry.calories),
      protein: Math.round((dailyMacros.protein + entry.protein) * 10) / 10,
      carbs: Math.round((dailyMacros.carbs + entry.carbs) * 10) / 10,
      fat: Math.round((dailyMacros.fat + entry.fat) * 10) / 10,
      meals: [entry, ...dailyMacros.meals].slice(0, 20),
    };
    setDailyMacros(updated);
    localStorage.setItem(DAILY_KEY, JSON.stringify(updated));
    syncWeeklyToday(updated);
    setAddedToDay(true);
    showToast(`✓ +${entry.calories} kcal • +${entry.protein}g proteína`);
  }

  async function adjustDailyMeal(meal: DailyMealEntry, e: React.FormEvent) {
    e.preventDefault();
    if (!mealAdjustNote.trim() || mealAdjusting) return;
    setMealAdjusting(true);
    try {
      const baseSnapshot: LabelAnalysisResult = meal.labelSnapshot ?? {
        productName: meal.title,
        brandOrType: 'Comida registrada hoy',
        fitScore: 75,
        verdict: 'apto',
        verdictSummary: `${meal.title} (${meal.calories} kcal, ${meal.protein} g proteína).`,
        macros: {
          servingSize: '1 porción',
          calories: meal.calories,
          proteinGrams: meal.protein,
          carbsGrams: meal.carbs,
          sugarGrams: 0,
          fatGrams: meal.fat,
          sodiumMg: 0,
        },
        alerts: [],
        positives: [],
        fitRecommendation: '',
      };

      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          scanMode: meal.scanMode ?? 'meal',
          previousResult: baseSnapshot,
          adjustmentNote: mealAdjustNote.trim(),
          profile,
        }),
      });
      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok || !data.labelResult) {
        throw new Error(data.error ?? 'No se pudo recalcular la comida.');
      }

      const nextMealData = data.labelResult;
      const nextCalories = Math.round(nextMealData.macros.calories);
      const nextProtein = Math.round(nextMealData.macros.proteinGrams * 10) / 10;
      const nextCarbs = Math.round(nextMealData.macros.carbsGrams * 10) / 10;
      const nextFat = Math.round(nextMealData.macros.fatGrams * 10) / 10;

      const updated: DailyMacrosState = {
        ...dailyMacros,
        calories: Math.max(0, dailyMacros.calories - meal.calories + nextCalories),
        protein: Math.max(
          0,
          Math.round((dailyMacros.protein - meal.protein + nextProtein) * 10) / 10
        ),
        carbs: Math.max(
          0,
          Math.round((dailyMacros.carbs - meal.carbs + nextCarbs) * 10) / 10
        ),
        fat: Math.max(
          0,
          Math.round((dailyMacros.fat - meal.fat + nextFat) * 10) / 10
        ),
        meals: dailyMacros.meals.map((m) =>
          m.id === meal.id
            ? {
                ...m,
                title: nextMealData.productName,
                calories: nextCalories,
                protein: nextProtein,
                carbs: nextCarbs,
                fat: nextFat,
                labelSnapshot: nextMealData,
              }
            : m
        ),
      };

      setDailyMacros(updated);
      localStorage.setItem(DAILY_KEY, JSON.stringify(updated));
      syncWeeklyToday(updated);

      setHistory((prev) => {
        const norm = (s: string) => s.toLowerCase().trim();
        let matched = false;
        const mapped = prev.map((h) => {
          const isMatch =
            (meal.historyId && h.id === meal.historyId) ||
            norm(h.title) === norm(meal.title) ||
            norm(meal.title).startsWith(norm(h.title)) ||
            norm(h.title).startsWith(norm(meal.title));
          if (!isMatch) return h;
          matched = true;
          return {
            ...h,
            title: nextMealData.productName,
            verdict: nextMealData.verdict,
            fitScore: nextMealData.fitScore,
            macros: {
              calories: nextCalories,
              proteinGrams: nextProtein,
            },
            response: {
              ...h.response,
              labelResult: nextMealData,
            },
          };
        });

        const nextHistory: ScanHistoryItem[] = matched
          ? mapped
          : [
              {
                id: meal.historyId ?? `scan-${Date.now()}`,
                timestamp: meal.time,
                scanMode: meal.scanMode ?? 'meal',
                title: nextMealData.productName,
                verdict: nextMealData.verdict,
                fitScore: nextMealData.fitScore,
                macros: {
                  calories: nextCalories,
                  proteinGrams: nextProtein,
                },
                response: {
                  scanMode: meal.scanMode ?? 'meal',
                  engine: data.engine,
                  labelResult: nextMealData,
                },
              },
              ...mapped,
            ].slice(0, 12);

        localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
        return nextHistory;
      });

      setEditingMealId(null);
      setMealAdjustNote('');
      showToast(`✓ Actualizado: ${nextCalories} kcal • ${nextProtein}g prot`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al ajustar comida.');
    } finally {
      setMealAdjusting(false);
    }
  }

  function saveDailyBackup(snapshot: DailyMacrosState) {
    if (
      snapshot.calories === 0 &&
      snapshot.meals.length === 0 &&
      snapshot.waterMl === 0
    ) {
      return;
    }
    setDailyBackup(snapshot);
    localStorage.setItem(DAILY_BACKUP_KEY, JSON.stringify(snapshot));
  }

  function openMealDetail(meal: DailyMealEntry) {
    const detail: LabelAnalysisResult = meal.labelSnapshot ?? {
      productName: meal.title,
      brandOrType: 'Comida registrada hoy',
      fitScore: 80,
      verdict: 'apto',
      verdictSummary: `${meal.title} (${meal.calories} kcal, ${meal.protein} g proteína, ${meal.carbs} g carbs, ${meal.fat} g grasas).`,
      macros: {
        servingSize: '1 porción',
        calories: meal.calories,
        proteinGrams: meal.protein,
        carbsGrams: meal.carbs,
        sugarGrams: 0,
        fatGrams: meal.fat,
        sodiumMg: 0,
      },
      alerts: [],
      positives: [],
      fitRecommendation:
        'Comida registrada en tu progreso de hoy. Puedes ajustarla con el botón Editar si agregaste o quitaste algo.',
    };
    setInspectedMeal(detail);
    setInspectedMealId(meal.id);
    setDetailModalOpen(true);
  }

  function restoreDailyBackup() {
    if (!dailyBackup) return;
    setDailyMacros(dailyBackup);
    localStorage.setItem(DAILY_KEY, JSON.stringify(dailyBackup));
    syncWeeklyToday(dailyBackup);
    setDailyBackup(null);
    localStorage.removeItem(DAILY_BACKUP_KEY);
    showToast('✓ Progreso de hoy restaurado');
  }

  function removeDailyMeal(mealId: string) {
    const target = dailyMacros.meals.find((m) => m.id === mealId);
    if (!target) return;
    saveDailyBackup(dailyMacros);
    const updated: DailyMacrosState = {
      ...dailyMacros,
      calories: Math.max(0, Math.round(dailyMacros.calories - target.calories)),
      protein: Math.max(
        0,
        Math.round((dailyMacros.protein - target.protein) * 10) / 10
      ),
      carbs: Math.max(0, Math.round((dailyMacros.carbs - target.carbs) * 10) / 10),
      fat: Math.max(0, Math.round((dailyMacros.fat - target.fat) * 10) / 10),
      meals: dailyMacros.meals.filter((m) => m.id !== mealId),
    };
    setDailyMacros(updated);
    localStorage.setItem(DAILY_KEY, JSON.stringify(updated));
    syncWeeklyToday(updated);
    showToast(`Quitado: ${target.title}`, true);
  }

  function addWater(deltaMl = 250) {
    const nextWater = Math.max(0, dailyMacros.waterMl + deltaMl);
    const updated: DailyMacrosState = {
      ...dailyMacros,
      dateKey: dailyMacros.dateKey || getLocalDateKey(),
      waterMl: nextWater,
    };
    setDailyMacros(updated);
    localStorage.setItem(DAILY_KEY, JSON.stringify(updated));
    syncWeeklyToday(updated);
    showToast(
      deltaMl > 0
        ? `💧 +${deltaMl} ml de agua registrados`
        : `💧 ${Math.abs(deltaMl)} ml restados`
    );
  }

  function resetDayMacros() {
    saveDailyBackup(dailyMacros);
    const zero = createEmptyDaily(getLocalDateKey());
    setDailyMacros(zero);
    localStorage.setItem(DAILY_KEY, JSON.stringify(zero));
    syncWeeklyToday(zero);
    setConfirmReset(false);
    showToast('Progreso diario reiniciado', true);
  }

  function clearHistory() {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  }

  function removeHistoryItem(id: string) {
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    setCompareIds((prev) => prev.filter((cid) => cid !== id));
    showToast('Elemento quitado del historial');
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

    setActiveHistoryId(item.id);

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
    activeProfile = profile
  ) {
    setScanMode(preset.scanMode);
    setPreviewUrl(preset.previewSvg);
    setIsSamplePreview(true);
    setMultiplier(1);
    setPortionInput('1');
    setGramsInput('');
    setAddedToDay(false);
    setLoading(true);
    setError(null);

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
    setMultiplier(1);
    setPortionInput('1');
    setGramsInput('');
    setAddedToDay(false);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          scanMode: mode,
          imageDataUrl: dataUrl,
          userNote: userNote.trim() || undefined,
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

  async function adjustCurrentResult(e: React.FormEvent) {
    e.preventDefault();
    if (!labelData || !adjustmentNote.trim() || adjusting) return;
    setAdjusting(true);
    setError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          scanMode: result?.scanMode === 'meal' ? 'meal' : 'label',
          previousResult: labelData,
          adjustmentNote: adjustmentNote.trim(),
          profile,
        }),
      });
      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Error al recalcular.');
      setResult(data);
      if (activeHistoryId && data.labelResult) {
        const adjusted = data.labelResult;
        setHistory((prev) => {
          const nextHistory = prev.map((h) =>
            h.id === activeHistoryId
              ? {
                  ...h,
                  title: adjusted.productName,
                  verdict: adjusted.verdict,
                  fitScore: adjusted.fitScore,
                  macros: {
                    calories: adjusted.macros.calories,
                    proteinGrams: adjusted.macros.proteinGrams,
                  },
                  response: data,
                }
              : h
          );
          localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
          return nextHistory;
        });
      }
      setMultiplier(1);
      setPortionInput('1');
      setGramsInput('');
      setAddedToDay(false);
      setAdjustmentNote('');
      showToast('✓ Resultado actualizado con tu ajuste');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error recalculando.');
    } finally {
      setAdjusting(false);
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
    setMobileTab('scan');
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
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference - (calPct / 100) * ringCircumference;
  const activeGoalLabel =
    GOALS.find((g) => g.id === profile.goal)?.label ?? 'Definición';

  const remainingCalories = Math.max(
    0,
    profile.dailyCalorieTarget - dailyMacros.calories
  );
  const remainingProtein = Math.max(
    0,
    Math.round((profile.dailyProteinTarget - dailyMacros.protein) * 10) / 10
  );

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = getLocalDateKey(d);
    const saved = weeklyLog[key];
    const isToday = idx === 6;
    return {
      key,
      label: WEEKDAY_SHORT[d.getDay()],
      calories: isToday ? dailyMacros.calories : saved?.calories ?? 0,
      protein: isToday ? dailyMacros.protein : saved?.protein ?? 0,
      carbs: isToday ? dailyMacros.carbs : saved?.carbs ?? 0,
      fat: isToday ? dailyMacros.fat : saved?.fat ?? 0,
      waterMl: isToday ? dailyMacros.waterMl : saved?.waterMl ?? 0,
      meals: isToday ? dailyMacros.meals : saved?.meals ?? [],
      isToday,
    };
  });
  const selectedWeekDay =
    last7Days.find((d) => d.key === selectedWeekDayKey) ?? null;

  let streakDays = 0;
  for (let i = last7Days.length - 1; i >= 0; i--) {
    if (last7Days[i].calories > 0) {
      streakDays++;
    } else if (i < last7Days.length - 1) {
      break;
    }
  }

  const labelData =
    result?.scanMode === 'label' || result?.scanMode === 'meal'
      ? result.labelResult
      : undefined;
  const pantryData = result?.scanMode === 'pantry' ? result.pantryResult : undefined;
  const baseServing = labelData
    ? parseServingAmount(labelData.macros.servingSize)
    : null;
  const detectedWaterMl = detectWaterBottleMl(labelData);
  const scaledWaterMl = detectedWaterMl
    ? Math.max(50, Math.round(detectedWaterMl * multiplier))
    : null;

  function applyPortionMultiplier(nextMult: number, labelOverride?: string) {
    const clamped = Math.max(0.1, Math.min(20, Math.round(nextMult * 100) / 100));
    setMultiplier(clamped);
    setPortionInput(labelOverride ?? String(clamped));
    if (baseServing) {
      setGramsInput(String(Math.round(baseServing.amount * clamped)));
    }
    setAddedToDay(false);
  }

  const scale = (val: number) => Math.round(val * multiplier * 10) / 10;
  const scaledCalories = labelData
    ? Math.round(labelData.macros.calories * multiplier)
    : pantryData?.recipes[0]?.calories ?? 0;
  const scaledProtein = labelData
    ? scale(labelData.macros.proteinGrams)
    : pantryData?.recipes[0]?.proteinGrams ?? 0;
  const scaledCarbs = labelData
    ? scale(labelData.macros.carbsGrams)
    : pantryData?.recipes[0]?.carbsGrams ?? 0;
  const scaledFat = labelData
    ? scale(labelData.macros.fatGrams)
    : pantryData?.recipes[0]?.fatGrams ?? 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact Header */}
      <header className="nl-header-bar sticky top-0 z-20 border-b border-[#1F3A33] bg-[#06100E]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <div className="flex items-center gap-2.5">
            <TwinLeafLogo className="h-8 w-8 shrink-0" />
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                NutriLens-<span className="nl-brand-ai text-green-400">AI</span>
              </span>
              {geminiReady && (
                <span className="hidden items-center gap-1.5 rounded-full border border-[#1F3A33] bg-[#0F1F1B] px-2.5 py-0.5 font-mono text-[10px] text-slate-300 sm:inline-flex nl-card-inner">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
                  Vision Live
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={() => void triggerInstallPwa()}
                className="nl-cta-green inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:px-4 sm:py-2"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Instalar App</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="nl-card-inner hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-green-500/50 md:inline-flex"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Oscuro</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Abrir ajustes"
              className="nl-card-inner hidden h-9 w-9 items-center justify-center rounded-full text-slate-200 transition hover:border-green-500/50 md:inline-flex"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-4 pb-28 sm:px-8 md:pb-12">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[420px_1fr] lg:grid-cols-[450px_1fr]">
          {/* LEFT COLUMN (Visible in mobile 'scan' tab and always on md+) */}
          <div
            className={`flex-col gap-4 md:flex ${
              mobileTab === 'scan' ? 'flex' : 'hidden'
            }`}
          >
            {/* Greeting / Quick Profile Card */}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="nl-card flex items-center justify-between gap-3 px-4 py-3 text-left transition hover:border-green-500/50"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-[#052e16]">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-white">
                    ¡Hola{profile.userName?.trim() ? `, ${profile.userName.trim()}` : ''}!
                  </div>
                  <div className="truncate text-xs text-slate-400">
                    Tu salud es primero 💚 • {activeGoalLabel}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {/* Mode Switcher */}
            <div className="nl-card-inner grid grid-cols-3 gap-1 rounded-2xl p-1">
              <button
                type="button"
                onClick={() => setScanMode('label')}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                  scanMode === 'label'
                    ? 'nl-cta-green font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Etiqueta Súper</span>
              </button>
              <button
                type="button"
                onClick={() => setScanMode('meal')}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                  scanMode === 'meal'
                    ? 'nl-cta-green font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Utensils className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Plato / Comida</span>
              </button>
              <button
                type="button"
                onClick={() => setScanMode('pantry')}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:gap-1.5 sm:text-xs ${
                  scanMode === 'pantry'
                    ? 'nl-cta-green font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ChefHat className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Nevera / Recetas</span>
              </button>
            </div>

            {/* Hero Viewfinder Scanner */}
            <section className="nl-card p-3.5">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {scanMode === 'label'
                    ? 'Apunta a la etiqueta o tabla nutricional'
                    : scanMode === 'meal'
                    ? 'Apunta a tu plato o comida servida'
                    : 'Apunta a los ingredientes de tu nevera'}
                </span>
              </div>

              {cameraOpen ? (
                <div className="relative overflow-hidden rounded-2xl border border-green-500/40 bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="h-56 w-full object-cover"
                  />
                  <div className="flex items-center justify-between gap-2 bg-black/80 p-3">
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3.5 py-1.5 text-xs text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void captureFromCamera()}
                      className="nl-cta-green inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Capturar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative pb-5">
                  {/* Viewfinder Image Container with White Corner Brackets */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#071310]">
                    <img
                      src={previewUrl}
                      alt="Visor de alimento o etiqueta"
                      className={`h-full w-full ${
                        isSamplePreview ? 'object-contain p-2' : 'object-cover'
                      }`}
                    />
                    {/* 4 White Scanner Brackets */}
                    <span className="pointer-events-none absolute top-3 left-3 h-6 w-6 rounded-tl-lg border-t-[3px] border-l-[3px] border-white/90" />
                    <span className="pointer-events-none absolute top-3 right-3 h-6 w-6 rounded-tr-lg border-t-[3px] border-r-[3px] border-white/90" />
                    <span className="pointer-events-none absolute bottom-5 left-3 h-6 w-6 rounded-bl-lg border-b-[3px] border-l-[3px] border-white/90" />
                    <span className="pointer-events-none absolute bottom-5 right-3 h-6 w-6 rounded-br-lg border-b-[3px] border-r-[3px] border-white/90" />
                  </div>

                  {/* Floating Pill Button "Tomar Foto" */}
                  <div className="absolute inset-x-0 bottom-0 flex justify-center">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void openCamera()}
                      className="nl-cta-green inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold transition disabled:opacity-50"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Tomar Foto</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Clean Gallery Link */}
              <div className="mt-1 flex justify-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-slate-300 underline decoration-slate-500/50 underline-offset-4 transition hover:text-green-400"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>o selecciona una imagen</span>
                </button>
              </div>

              {/* Optional context note for AI */}
              <div className="mt-2.5">
                <input
                  type="text"
                  value={userNote}
                  onChange={(e) => setUserNote(e.target.value)}
                  placeholder='Nota opcional (ej. "son 3 huevos", "sin aceite", "solo la mitad")'
                  className="nl-card-inner w-full rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-green-500"
                />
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

              {error && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* 1-Click Quick Samples */}
              <div className="mt-3 border-t border-[#1F3A33]/60 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Pruebas rápidas 1-clic
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={loading}
                      onClick={() => void runSampleScan(preset)}
                      className="nl-card-inner rounded-full px-3 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-green-400/50"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* Compact Analysis Result Card (visible in mobile 'scan' & always on md+) */}
            <div className={`md:block ${mobileTab === 'scan' ? 'block' : 'hidden'}`}>
              {loading ? (
                <div className="nl-card animate-pulse space-y-4 p-4 sm:p-5">
                  <div className="flex items-center gap-3.5">
                    <div className="nl-card-inner h-16 w-16 shrink-0 rounded-2xl" />
                    <div className="flex-1 space-y-2">
                      <div className="h-6 w-32 rounded-lg bg-slate-700/40" />
                      <div className="h-3.5 w-48 rounded-lg bg-slate-700/30" />
                    </div>
                    <div className="nl-card-inner h-12 w-12 rounded-xl" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="h-10 rounded-xl bg-slate-700/30" />
                    <div className="h-10 rounded-xl bg-slate-700/30" />
                    <div className="h-10 rounded-xl bg-slate-700/30" />
                  </div>
                  <div className="mx-auto h-9 w-44 rounded-xl bg-slate-700/40" />
                  <div className="h-10 w-full rounded-xl bg-slate-700/30" />
                </div>
              ) : result ? (
                <section className="nl-card p-4 sm:p-5">
                  {/* Top Row: Thumbnail + Flame + Big Calories + Fit Score */}
                  <div className="flex items-center gap-3.5">
                    <img
                      src={previewUrl}
                      alt="Miniatura analizada"
                      className="nl-card-inner h-16 w-16 shrink-0 rounded-2xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Flame className="h-6 w-6 shrink-0 text-amber-400" />
                        <span className="font-display text-2xl font-bold text-white tabular-nums sm:text-3xl">
                          {scaledCalories} kcal
                        </span>
                      </div>
                      <p className="truncate text-xs font-medium text-slate-300">
                        {labelData
                          ? labelData.productName
                          : pantryData
                          ? `Recetas Fit (${pantryData.detectedIngredients.length} ingredientes)`
                          : 'Resultado'}
                      </p>
                    </div>
                    {labelData && (
                      <div className="nl-card-inner flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl">
                        <span className="font-display text-sm font-bold text-green-400 tabular-nums">
                          {labelData.fitScore}
                        </span>
                        <span className="text-[9px] uppercase text-slate-400">
                          Score
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 3 Colored Dot Macros Row */}
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#1F3A33]/60 pt-3.5 text-center sm:text-left">
                    <div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 sm:justify-start">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        <span>Proteínas</span>
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-white tabular-nums">
                        {scaledProtein} g
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 sm:justify-start">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        <span>Carbohidratos</span>
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-white tabular-nums">
                        {scaledCarbs} g
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 sm:justify-start">
                        <span className="h-2 w-2 rounded-full bg-violet-400" />
                        <span>Grasas</span>
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-white tabular-nums">
                        {scaledFat} g
                      </div>
                    </div>
                  </div>

                  {/* Human Portion Selector + Centered Quick Add */}
                  <div className="mt-4 flex flex-col items-center gap-3 border-t border-[#1F3A33]/60 pt-3.5">
                    {labelData ? (
                      <div className="flex w-full flex-col items-center gap-2">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <div className="nl-card-inner inline-flex items-center gap-1 rounded-xl p-0.5">
                            {(result.scanMode === 'meal'
                              ? [
                                  { label: 'Pequeño', val: 0.75 },
                                  { label: 'Normal', val: 1 },
                                  { label: 'Grande', val: 1.35 },
                                ]
                              : [
                                  { label: '½', val: 0.5 },
                                  { label: '1 porción', val: 1 },
                                  { label: '2', val: 2 },
                                ]
                            ).map((presetBtn) => (
                              <button
                                key={presetBtn.label}
                                type="button"
                                onClick={() => applyPortionMultiplier(presetBtn.val)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  Math.abs(multiplier - presetBtn.val) < 0.02
                                    ? 'nl-cta-green font-bold'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {presetBtn.label}
                              </button>
                            ))}
                          </div>

                          {/* Editable - [ N ] + stepper for units/eggs/portions */}
                          <div className="nl-card-inner inline-flex items-center rounded-xl p-0.5">
                            <button
                              type="button"
                              aria-label="Restar porción"
                              onClick={() => {
                                const next =
                                  multiplier <= 1
                                    ? Math.max(0.25, multiplier - 0.25)
                                    : multiplier - 1;
                                applyPortionMultiplier(next);
                              }}
                              className="rounded-lg p-1.5 text-slate-300 hover:text-white"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min={0.1}
                              max={20}
                              aria-label="Cantidad de porciones o unidades"
                              value={portionInput}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setPortionInput(raw);
                                const parsed = Number(raw.replace(',', '.'));
                                if (Number.isFinite(parsed) && parsed > 0) {
                                  const clamped = Math.min(20, parsed);
                                  setMultiplier(clamped);
                                  if (baseServing) {
                                    setGramsInput(
                                      String(Math.round(baseServing.amount * clamped))
                                    );
                                  }
                                  setAddedToDay(false);
                                }
                              }}
                              onBlur={() => {
                                if (!portionInput.trim() || Number(portionInput) <= 0) {
                                  applyPortionMultiplier(1);
                                }
                              }}
                              className="w-11 bg-transparent text-center font-mono text-xs font-bold text-white tabular-nums outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Sumar porción"
                              onClick={() => {
                                const next =
                                  multiplier < 1 ? 1 : Math.floor(multiplier) + 1;
                                applyPortionMultiplier(next);
                              }}
                              className="rounded-lg p-1.5 text-slate-300 hover:text-white"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          {baseServing && (
                            <label className="nl-card-inner inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] text-slate-400">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={5000}
                                aria-label={`Cantidad en ${baseServing.unit}`}
                                value={
                                  gramsInput !== ''
                                    ? gramsInput
                                    : String(Math.round(baseServing.amount * multiplier))
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setGramsInput(raw);
                                  const parsed = Number(raw);
                                  if (Number.isFinite(parsed) && parsed > 0) {
                                    const nextMult =
                                      Math.round((parsed / baseServing.amount) * 100) /
                                      100;
                                    setMultiplier(Math.min(20, Math.max(0.1, nextMult)));
                                    setPortionInput(String(nextMult));
                                    setAddedToDay(false);
                                  }
                                }}
                                onBlur={() => {
                                  if (!gramsInput.trim() || Number(gramsInput) <= 0) {
                                    setGramsInput(
                                      String(Math.round(baseServing.amount * multiplier))
                                    );
                                  }
                                }}
                                className="w-12 bg-transparent text-right font-mono text-xs font-bold text-white tabular-nums outline-none"
                              />
                              <span>{baseServing.unit}</span>
                            </label>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {result.scanMode === 'meal'
                            ? 'Estimación visual • ajusta tamaño o porciones'
                            : `Base: ${labelData.macros.servingSize} • editable por porción o peso`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {pantryData?.recipes.length ?? 0} recetas Fit disponibles
                      </span>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          addMacrosToDay(
                            scaledCalories,
                            scaledProtein,
                            scaledCarbs,
                            scaledFat,
                            labelData?.productName ??
                              pantryData?.recipes[0]?.title ??
                              'Alimento escaneado',
                            result?.scanMode === 'meal' ? 'meal' : 'label',
                            labelData
                              ? {
                                  ...labelData,
                                  macros: {
                                    ...labelData.macros,
                                    calories: scaledCalories,
                                    proteinGrams: scaledProtein,
                                    carbsGrams: scaledCarbs,
                                    fatGrams: scaledFat,
                                    sugarGrams: scale(labelData.macros.sugarGrams),
                                    sodiumMg: Math.round(
                                      labelData.macros.sodiumMg * multiplier
                                    ),
                                  },
                                }
                              : undefined,
                            activeHistoryId ?? undefined
                          )
                        }
                        className={`inline-flex items-center justify-center gap-1.5 rounded-full px-6 py-2 text-xs font-bold transition ${
                          addedToDay
                            ? 'nl-verdict-apto border border-green-500/40 bg-green-500/15 text-green-400'
                            : 'nl-cta-green'
                        }`}
                      >
                        {addedToDay ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Sumado a mi día
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" /> Sumar a mi día
                          </>
                        )}
                      </button>

                      {scaledWaterMl && (
                        <button
                          type="button"
                          onClick={() => addWater(scaledWaterMl)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 transition hover:bg-sky-500/25"
                        >
                          <Droplets className="h-3.5 w-3.5" />
                          <span>
                            + Sumar a Agua (
                            {scaledWaterMl >= 1000
                              ? `${(scaledWaterMl / 1000).toFixed(
                                  scaledWaterMl % 1000 === 0 ? 0 : 1
                                )} L`
                              : `${scaledWaterMl} ml`}
                            )
                          </span>
                        </button>
                      )}
                    </div>

                    {labelData && (
                      <form
                        onSubmit={(e) => void adjustCurrentResult(e)}
                        className="flex w-full items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={adjustmentNote}
                          onChange={(e) => setAdjustmentNote(e.target.value)}
                          placeholder='Ajustar plato (ej. "+1 rebanada de pan", "sin queso")'
                          className="nl-card-inner min-w-0 flex-1 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-green-500"
                        />
                        <button
                          type="submit"
                          disabled={adjusting || !adjustmentNote.trim()}
                          className="nl-card-inner inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-green-400 transition hover:border-green-500/50 disabled:opacity-45"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{adjusting ? 'Ajustando...' : 'Recalcular'}</span>
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Verdict Pill Banner with Arrow > */}
                  <button
                    type="button"
                    onClick={() => setDetailModalOpen(true)}
                    className={`mt-4 flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition hover:opacity-95 ${
                      labelData
                        ? verdictBannerClass(labelData.verdict)
                        : 'nl-verdict-apto border-green-500/35 bg-green-500/15 text-green-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {labelData?.verdict === 'evitar' ? (
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate">
                        {labelData
                          ? labelData.verdict === 'apto'
                            ? '¡Es una opción equilibrada para tu perfil!'
                            : labelData.verdict === 'moderar'
                            ? 'Consumo moderado — ver azúcares y alertas'
                            : 'Evitar según tu perfil — ver ingredientes ocultos'
                          : 'Ver ingredientes detectados y recetas completas'}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                </section>
              ) : (
                <section className="nl-card hidden p-6 text-center md:block">
                  <Sparkles className="mx-auto mb-2 h-6 w-6 text-green-400" />
                  <p className="font-display text-sm font-bold text-white">
                    Listo para analizar
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Toma o sube una foto de una etiqueta, plato o nevera para ver
                    calorías, macros y tu Fit Score.
                  </p>
                </section>
              )}
            </div>

            {/* "Tu progreso" Card (visible in mobile 'progress' & always on md+) */}
            <div className={`md:block ${mobileTab === 'progress' ? 'block' : 'hidden'}`}>
              <section className="nl-card p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-green-400" />
                    <h2 className="font-display text-sm font-bold text-white">
                      Tu progreso
                    </h2>
                  </div>
                  {streakDays > 0 && (
                    <span className="nl-verdict-apto shrink-0 rounded-full border border-green-500/30 bg-green-500/15 px-2.5 py-0.5 text-[11px] font-bold text-green-400 tabular-nums">
                      🔥 {streakDays} día{streakDays === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* Circular Ring + Calories Bar + Remaining */}
                  <div className="flex items-center gap-3.5">
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                        <circle
                          cx="32"
                          cy="32"
                          r="26"
                          stroke="currentColor"
                          strokeWidth="6"
                          fill="none"
                          className="text-slate-700/40"
                        />
                        <circle
                          cx="32"
                          cy="32"
                          r="26"
                          stroke="#22c55e"
                          strokeWidth="6"
                          strokeLinecap="round"
                          fill="none"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <span className="absolute font-display text-xs font-bold text-white tabular-nums">
                        {calPct}%
                      </span>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-400">
                        Calorías de hoy
                      </div>
                      <div className="font-display text-sm font-bold text-white tabular-nums">
                        {dailyMacros.calories.toLocaleString('en-US')} /{' '}
                        {profile.dailyCalorieTarget.toLocaleString('en-US')} kcal
                      </div>
                      <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-slate-700/40">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-green-400 to-emerald-500 transition-all duration-300"
                          style={{ width: `${calPct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {remainingCalories > 0
                          ? `Te quedan ${remainingCalories.toLocaleString('en-US')} kcal`
                          : '¡Meta calórica alcanzada!'}{' '}
                        •{' '}
                        {remainingProtein > 0
                          ? `Faltan ${remainingProtein}g prot`
                          : 'Proteína completa ✓'}
                      </p>
                    </div>
                  </div>

                  {/* Water Quick Actions + Custom Liters/ml */}
                  <div className="w-full border-t border-[#1F3A33]/60 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Droplets className="h-3.5 w-3.5 text-sky-400" />
                          <span>Agua hoy</span>
                          <span className="font-display font-bold text-white tabular-nums">
                            {(dailyMacros.waterMl / 1000).toFixed(2)} / 2.50 L
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-36 overflow-hidden rounded-full bg-slate-700/40">
                          <div
                            className="h-full rounded-full bg-sky-400 transition-all duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((dailyMacros.waterMl / 2500) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {dailyMacros.waterMl > 0 && (
                          <button
                            type="button"
                            onClick={() => addWater(-250)}
                            title="Restar 250 ml de agua"
                            className="nl-card-inner rounded-lg p-1.5 text-slate-400 hover:text-white"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                        )}
                        {[
                          { label: '+250ml', ml: 250 },
                          { label: '+500ml', ml: 500 },
                          { label: '+1L', ml: 1000 },
                        ].map((w) => (
                          <button
                            key={w.label}
                            type="button"
                            onClick={() => addWater(w.ml)}
                            className="nl-card-inner rounded-lg px-2 py-1 font-mono text-[10px] font-semibold text-sky-400 hover:border-sky-400/50"
                          >
                            {w.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setShowCustomWater((v) => !v)}
                          className={`nl-card-inner rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                            showCustomWater
                              ? 'border-sky-400/60 bg-sky-500/15 text-sky-300'
                              : 'text-slate-300 hover:border-sky-400/50'
                          }`}
                        >
                          Otro
                        </button>
                      </div>
                    </div>

                    {showCustomWater && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = Number(customWaterInput.replace(',', '.'));
                          if (!Number.isFinite(val) || val <= 0) return;
                          const ml =
                            customWaterUnit === 'L'
                              ? Math.round(val * 1000)
                              : Math.round(val);
                          addWater(ml);
                          setShowCustomWater(false);
                        }}
                        className="mt-2.5 flex items-center gap-2"
                      >
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={0.05}
                          max={5000}
                          value={customWaterInput}
                          onChange={(e) => setCustomWaterInput(e.target.value)}
                          placeholder={customWaterUnit === 'L' ? 'Ej. 1.5' : 'Ej. 750'}
                          className="nl-card-inner w-24 rounded-lg px-2.5 py-1 text-xs text-white tabular-nums outline-none focus:border-sky-400"
                        />
                        <div className="nl-card-inner inline-flex rounded-lg p-0.5 text-[11px]">
                          {(['L', 'ml'] as const).map((unit) => (
                            <button
                              key={unit}
                              type="button"
                              onClick={() => setCustomWaterUnit(unit)}
                              className={`rounded-md px-2 py-0.5 font-semibold ${
                                customWaterUnit === unit
                                  ? 'bg-sky-500/25 text-sky-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              {unit}
                            </button>
                          ))}
                        </div>
                        <button
                          type="submit"
                          className="rounded-lg bg-sky-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-400"
                        >
                          Sumar
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                {/* Daily Macros Breakdown (Protein, Carbs, Fat) */}
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#1F3A33]/60 pt-3">
                  <div className="nl-card-inner rounded-xl px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-sky-400" />
                      <span>Proteínas</span>
                    </div>
                    <div className="mt-0.5 font-display text-xs font-bold text-white tabular-nums">
                      {dailyMacros.protein} / {profile.dailyProteinTarget} g
                    </div>
                  </div>
                  <div className="nl-card-inner rounded-xl px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      <span>Carbs</span>
                    </div>
                    <div className="mt-0.5 font-display text-xs font-bold text-white tabular-nums">
                      {dailyMacros.carbs} g
                    </div>
                  </div>
                  <div className="nl-card-inner rounded-xl px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-violet-400" />
                      <span>Grasas</span>
                    </div>
                    <div className="mt-0.5 font-display text-xs font-bold text-white tabular-nums">
                      {dailyMacros.fat} g
                    </div>
                  </div>
                </div>

                {/* Today's Added Meals Log */}
                {dailyMacros.meals.length > 0 && (
                  <div className="mt-4 border-t border-[#1F3A33]/60 pt-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <span>Comidas de hoy ({dailyMacros.meals.length})</span>
                    </div>
                    <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                      {dailyMacros.meals.map((meal) => {
                        const isEditing = editingMealId === meal.id;
                        return (
                          <div
                            key={meal.id}
                            className="nl-card-inner rounded-xl px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openMealDetail(meal)}
                                className="min-w-0 flex-1 text-left transition hover:opacity-85"
                                title="Ver detalle de este plato"
                              >
                                <p className="truncate font-medium text-white underline decoration-slate-600/60 underline-offset-2">
                                  {meal.title}
                                </p>
                                <p className="text-[10px] text-slate-400 tabular-nums">
                                  {meal.time} • {meal.calories} kcal • {meal.protein}g prot
                                </p>
                              </button>
                              <div className="flex shrink-0 items-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMealId(isEditing ? null : meal.id);
                                    setMealAdjustNote('');
                                  }}
                                  aria-label={`Modificar ${meal.title}`}
                                  title="Modificar o agregar algo a esta comida"
                                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                                    isEditing
                                      ? 'border-green-400/60 bg-green-500/20 text-green-300'
                                      : 'border-[#1F3A33] bg-[#081512]/50 text-green-400 hover:border-green-500/50 hover:bg-green-500/15'
                                  }`}
                                >
                                  <Pencil className="h-4 w-4" />
                                  <span>Editar</span>
                                </button>
                              </div>
                            </div>

                            {isEditing && (
                              <form
                                onSubmit={(e) => void adjustDailyMeal(meal, e)}
                                className="mt-2 flex items-center gap-1.5 border-t border-[#1F3A33]/60 pt-2"
                              >
                                <input
                                  type="text"
                                  value={mealAdjustNote}
                                  onChange={(e) => setMealAdjustNote(e.target.value)}
                                  placeholder='Ej. "+1 pan", "sin queso", "quitar 1 huevo"'
                                  className="nl-card-inner min-w-0 flex-1 rounded-lg px-2.5 py-1 text-[11px] text-white placeholder-slate-500 outline-none focus:border-green-500"
                                />
                                <button
                                  type="submit"
                                  disabled={mealAdjusting || !mealAdjustNote.trim()}
                                  className="nl-cta-green shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-45"
                                >
                                  {mealAdjusting ? '...' : 'Recalcular'}
                                </button>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 7-Day Mini Chart (Clickable per day) */}
                <div className="mt-4 border-t border-[#1F3A33]/60 pt-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold uppercase tracking-wider">
                      Últimos 7 días (toca un día)
                    </span>
                    <span className="tabular-nums">
                      Meta: {profile.dailyCalorieTarget.toLocaleString('en-US')} kcal
                    </span>
                  </div>
                  <div className="grid grid-cols-7 items-end gap-1.5 pt-1">
                    {last7Days.map((day) => {
                      const isSelected = selectedWeekDayKey === day.key;
                      const heightPct =
                        day.calories > 0
                          ? Math.max(
                              14,
                              Math.min(
                                100,
                                Math.round(
                                  (day.calories /
                                    Math.max(1, profile.dailyCalorieTarget)) *
                                    100
                                )
                              )
                            )
                          : 8;
                      return (
                        <button
                          key={day.key}
                          type="button"
                          onClick={() =>
                            setSelectedWeekDayKey(isSelected ? null : day.key)
                          }
                          className={`flex flex-col items-center gap-1 rounded-xl p-1 transition ${
                            isSelected
                              ? 'bg-green-500/15 ring-1 ring-green-400/60'
                              : 'hover:bg-white/5'
                          }`}
                          title={`${day.label}: ${day.calories} kcal`}
                        >
                          <div className="flex h-12 w-full items-end justify-center rounded-lg bg-slate-800/30 p-0.5">
                            <div
                              className={`w-full rounded-md transition-all duration-300 ${
                                day.calories > 0
                                  ? day.isToday
                                    ? 'bg-gradient-to-t from-emerald-500 to-green-400'
                                    : 'bg-green-500/55'
                                  : 'bg-slate-600/25'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span
                            className={`text-[10px] tabular-nums ${
                              isSelected || day.isToday
                                ? 'font-bold text-green-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {day.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedWeekDay && (
                    <div className="nl-card-inner mt-3 space-y-2 rounded-2xl p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-white">
                          {selectedWeekDay.isToday
                            ? 'Resumen de hoy'
                            : `Resumen del ${selectedWeekDay.label}`}{' '}
                          <span className="font-mono text-[10px] font-normal text-slate-400">
                            ({selectedWeekDay.key})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedWeekDayKey(null)}
                          className="text-[11px] font-semibold text-green-400 hover:underline"
                        >
                          Cerrar
                        </button>
                      </div>

                      {selectedWeekDay.calories === 0 &&
                      selectedWeekDay.waterMl === 0 &&
                      selectedWeekDay.meals.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          Sin registros guardados ese día.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-3 text-[11px] text-slate-300 tabular-nums">
                            <span>
                              🔥 <strong className="text-white">{selectedWeekDay.calories}</strong> kcal
                            </span>
                            <span>
                              Prot: <strong className="text-sky-400">{selectedWeekDay.protein}g</strong>
                            </span>
                            {selectedWeekDay.carbs > 0 && (
                              <span>
                                Carbs: <strong className="text-amber-400">{selectedWeekDay.carbs}g</strong>
                              </span>
                            )}
                            {selectedWeekDay.fat > 0 && (
                              <span>
                                Grasas: <strong className="text-violet-400">{selectedWeekDay.fat}g</strong>
                              </span>
                            )}
                            {selectedWeekDay.waterMl > 0 && (
                              <span>
                                Agua: <strong className="text-sky-300">{(selectedWeekDay.waterMl / 1000).toFixed(2)} L</strong>
                              </span>
                            )}
                          </div>

                          {selectedWeekDay.meals.length > 0 && (
                            <div className="space-y-1 border-t border-[#1F3A33]/60 pt-2">
                              {selectedWeekDay.meals.map((m) => (
                                <div
                                  key={m.id}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="truncate text-slate-200">
                                    {m.time} • {m.title}
                                  </span>
                                  <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                                    {m.calories} kcal
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Recent Scans (visible in mobile 'history' tab and always on md+) */}
            <div
              className={`md:block ${
                mobileTab === 'history' ? 'block' : 'hidden'
              }`}
            >
              <section className="nl-card p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <History className="h-4 w-4 text-green-400" />
                    <span>Escaneos recientes ({history.length})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {history.filter((h) => h.scanMode === 'label').length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompareMode((v) => !v);
                          setCompareIds([]);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          compareMode
                            ? 'nl-verdict-apto border-green-500/40 bg-green-500/15 text-green-400'
                            : 'nl-card-inner text-slate-300 hover:border-green-500/40'
                        }`}
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        <span>{compareMode ? 'Cancelar' : 'Comparar'}</span>
                      </button>
                    )}
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          clearHistory();
                          setCompareMode(false);
                          setCompareIds([]);
                        }}
                        className="nl-card-inner inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-rose-500/40"
                      >
                        <Trash2 className="h-3 w-3" />
                        Limpiar
                      </button>
                    )}
                  </div>
                </div>

                {compareMode && (
                  <p className="mb-2.5 text-[11px] text-green-400">
                    Selecciona 2 etiquetas para compararlas lado a lado ({compareIds.length}/2).
                  </p>
                )}

                {history.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-400">
                    Aún no hay escaneos recientes.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {history.map((item) => {
                      const chip = historyChipStyle(item);
                      const isSelectedForCompare = compareIds.includes(item.id);
                      const labelSnap = item.response.labelResult;
                      const normTitle = (s: string) => s.toLowerCase().trim();
                      const isInToday = Boolean(
                        labelSnap &&
                          dailyMacros.meals.some(
                            (m) =>
                              (m.historyId && m.historyId === item.id) ||
                              normTitle(m.title) === normTitle(item.title) ||
                              normTitle(m.title).startsWith(normTitle(item.title)) ||
                              normTitle(item.title).startsWith(normTitle(m.title))
                          )
                      );

                      const openHistoryItem = () => {
                        if (compareMode) {
                          if (item.scanMode !== 'label') return;
                          setCompareIds((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : prev.length < 2
                              ? [...prev, item.id]
                              : [prev[1], item.id]
                          );
                          return;
                        }
                        setScanMode(item.scanMode);
                        setResult(item.response);
                        setActiveHistoryId(item.id);
                        if (item.previewUrl) {
                          setPreviewUrl(item.previewUrl);
                          setIsSamplePreview(true);
                        }
                        setMobileTab('scan');
                      };

                      return (
                        <div
                          key={item.id}
                          onClick={openHistoryItem}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openHistoryItem();
                            }
                          }}
                          className={`cursor-pointer rounded-2xl border p-3 text-left transition ${
                            isSelectedForCompare
                              ? 'nl-verdict-apto border-green-400 bg-green-500/15'
                              : 'nl-card-inner hover:border-green-500/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="line-clamp-1 text-xs font-semibold text-white">
                              {item.title}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                              {item.timestamp}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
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

                            {!compareMode && (
                              <div className="flex items-center gap-1.5">
                                {labelSnap &&
                                  (isInToday ? (
                                    <span className="text-[10px] font-semibold text-green-400">
                                      ✓ En hoy
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        addMacrosToDay(
                                          labelSnap.macros.calories,
                                          labelSnap.macros.proteinGrams,
                                          labelSnap.macros.carbsGrams,
                                          labelSnap.macros.fatGrams,
                                          labelSnap.productName,
                                          item.scanMode === 'meal' ? 'meal' : 'label',
                                          labelSnap,
                                          item.id
                                        );
                                      }}
                                      className="nl-verdict-apto inline-flex items-center gap-1 rounded-lg border border-green-500/40 bg-green-500/15 px-2 py-1 text-[10px] font-bold text-green-300 hover:bg-green-500/25"
                                    >
                                      <Plus className="h-3 w-3" />
                                      <span>Recuperar</span>
                                    </button>
                                  ))}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeHistoryItem(item.id);
                                  }}
                                  aria-label={`Eliminar ${item.title} del historial`}
                                  title="Eliminar del historial"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Discreet Disclaimer Footer */}
            <footer className="px-2 pt-1 text-center text-[11px] leading-relaxed text-slate-500">
              Los valores nutricionales, puntajes Fit y recetas son estimaciones
              orientativas generadas por IA y no sustituyen asesoría médica ni
              nutricional profesional.
            </footer>
          </div>
        </div>
      </main>

      {/* Floating Toast */}
      {toastMessage && (
        <div className="nl-card fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-xs font-semibold text-green-400 shadow-xl md:bottom-6">
          <span>{toastMessage}</span>
          {toastCanUndo && dailyBackup && (
            <button
              type="button"
              onClick={restoreDailyBackup}
              className="rounded-full bg-green-500/20 px-2.5 py-0.5 text-[11px] font-bold text-green-300 hover:bg-green-500/30"
            >
              Deshacer
            </button>
          )}
        </div>
      )}

      {/* Mobile 5-Access Bottom Navigation */}
      <nav
        aria-label="Navegación inferior móvil"
        className="nl-bottom-bar fixed inset-x-0 bottom-0 z-30 border-t border-[#1F3A33] bg-[#06100E]/95 px-2 pt-1.5 pb-2 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          <button
            type="button"
            onClick={() => setMobileTab('progress')}
            className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold ${
              mobileTab === 'progress' ? 'text-green-400' : 'text-slate-400'
            }`}
          >
            <Activity className="h-4.5 w-4.5" />
            <span>Progreso</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('history')}
            className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold ${
              mobileTab === 'history' ? 'text-green-400' : 'text-slate-400'
            }`}
          >
            <BarChart2 className="h-4.5 w-4.5" />
            <span>Historial</span>
          </button>

          {/* Central Glowing Twin-Leaf Scanner Button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (mobileTab === 'scan') {
                  void openCamera();
                } else {
                  setMobileTab('scan');
                }
              }}
              aria-label="Escanear alimento"
              className={`-mt-5 flex h-14 w-14 items-center justify-center rounded-full border-2 bg-[#0A1D17] shadow-[0_0_18px_rgba(74,222,128,0.45)] transition active:scale-95 ${
                mobileTab === 'scan' ? 'border-green-400' : 'border-green-500/60'
              }`}
            >
              <TwinLeafLogo className="h-7 w-7" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold text-slate-400"
          >
            <Utensils className="h-4.5 w-4.5" />
            <span>Dietas</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold text-slate-400"
          >
            <Settings className="h-4.5 w-4.5" />
            <span>Ajustes</span>
          </button>
        </div>
      </nav>

      {/* Full Detail Modal (Alerts, Sugar/Sodium, Coach Fit, or Pantry Recipes) */}
      {detailModalOpen &&
        (inspectedMeal || result) &&
        (() => {
          const modalLabelData = inspectedMeal ?? labelData;
          const modalMult = inspectedMeal ? 1 : multiplier;
          const modalScale = (v: number) => Math.round(v * modalMult * 10) / 10;
          return (
            <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
              <div className="nl-modal-card max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#1F3A33] bg-[#0F1F1B] p-5 sm:p-6 shadow-2xl">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-white">
                    {modalLabelData
                      ? modalLabelData.productName
                      : 'Ingredientes & Recetas Fit'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailModalOpen(false);
                      setInspectedMeal(null);
                      setInspectedMealId(null);
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {modalLabelData ? (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-slate-200">
                      {modalLabelData.verdictSummary}
                    </p>

                    {inspectedMeal && (
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <div className="nl-card-inner rounded-xl p-2.5 text-center">
                          <div className="text-[10px] text-slate-400">Calorías</div>
                          <div className="mt-0.5 font-bold text-white tabular-nums">
                            {Math.round(modalLabelData.macros.calories)} kcal
                          </div>
                        </div>
                        <div className="nl-card-inner rounded-xl p-2.5 text-center">
                          <div className="text-[10px] text-slate-400">Proteínas</div>
                          <div className="mt-0.5 font-bold text-sky-400 tabular-nums">
                            {modalLabelData.macros.proteinGrams} g
                          </div>
                        </div>
                        <div className="nl-card-inner rounded-xl p-2.5 text-center">
                          <div className="text-[10px] text-slate-400">Carbs</div>
                          <div className="mt-0.5 font-bold text-amber-400 tabular-nums">
                            {modalLabelData.macros.carbsGrams} g
                          </div>
                        </div>
                        <div className="nl-card-inner rounded-xl p-2.5 text-center">
                          <div className="text-[10px] text-slate-400">Grasas</div>
                          <div className="mt-0.5 font-bold text-violet-400 tabular-nums">
                            {modalLabelData.macros.fatGrams} g
                          </div>
                        </div>
                      </div>
                    )}

                    {modalLabelData.detectedItems &&
                      modalLabelData.detectedItems.length > 0 && (
                        <div className="nl-card-inner rounded-2xl p-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-green-400">
                            Alimentos detectados en el plato
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {modalLabelData.detectedItems.map((item) => (
                              <span
                                key={item}
                                className="rounded-full border border-[#1F3A33] bg-[#081512]/70 px-2.5 py-1 text-xs text-slate-200"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div className="nl-card-inner rounded-xl p-3">
                        <div className="text-slate-400">Azúcares</div>
                        <div
                          className={`mt-1 font-bold tabular-nums ${
                            modalScale(modalLabelData.macros.sugarGrams) > 10
                              ? 'text-rose-400'
                              : 'text-white'
                          }`}
                        >
                          {modalScale(modalLabelData.macros.sugarGrams)} g
                        </div>
                      </div>
                      <div className="nl-card-inner rounded-xl p-3">
                        <div className="text-slate-400">Sodio</div>
                        <div
                          className={`mt-1 font-bold tabular-nums ${
                            Math.round(modalLabelData.macros.sodiumMg * modalMult) >
                            350
                              ? 'text-amber-300'
                              : 'text-white'
                          }`}
                        >
                          {Math.round(modalLabelData.macros.sodiumMg * modalMult)} mg
                        </div>
                      </div>
                      <div className="nl-card-inner rounded-xl p-3">
                        <div className="text-slate-400">Porción</div>
                        <div className="mt-1 font-bold text-white tabular-nums">
                          {modalLabelData.macros.servingSize} ({modalMult} porción
                          {modalMult === 1 ? '' : 'es'})
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                        <ShieldAlert className="h-4 w-4" />
                        Alertas de ingredientes
                      </h3>
                      {modalLabelData.alerts.length === 0 ? (
                        <p className="text-xs text-green-400">
                          ✓ Sin ingredientes críticos para tu perfil.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {modalLabelData.alerts.map((a) => (
                            <div
                              key={a.ingredient}
                              className="nl-verdict-evitar rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs"
                            >
                              <div className="font-bold">{a.ingredient}</div>
                              <div className="mt-0.5 opacity-90">{a.reason}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {modalLabelData.fitRecommendation && (
                      <blockquote className="border-l-2 border-green-400 pl-3.5 text-xs leading-relaxed text-slate-200">
                        <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-green-400">
                          Nota del Coach Fit
                        </span>
                        {modalLabelData.fitRecommendation}
                      </blockquote>
                    )}

                    {inspectedMeal && inspectedMealId && (
                      <div className="flex items-center justify-between gap-3 border-t border-[#1F3A33]/60 pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            removeDailyMeal(inspectedMealId);
                            setDetailModalOpen(false);
                            setInspectedMeal(null);
                            setInspectedMealId(null);
                          }}
                          className="nl-verdict-evitar inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Eliminar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailModalOpen(false);
                            setInspectedMeal(null);
                            setInspectedMealId(null);
                          }}
                          className="nl-card-inner rounded-xl px-4 py-2 text-xs font-semibold text-slate-200 hover:border-green-500/40"
                        >
                          Volver
                        </button>
                      </div>
                    )}
                  </div>
                ) : pantryData ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {pantryData.detectedIngredients.map((ing) => (
                    <span
                      key={ing}
                      className="nl-verdict-apto rounded-full border border-green-500/35 bg-green-500/10 px-2.5 py-0.5 text-xs font-medium text-green-300"
                    >
                      ✓ {ing}
                    </span>
                  ))}
                </div>
                {pantryData.recipes.map((recipe: FitRecipe) => (
                  <div
                    key={recipe.title}
                    className="nl-card-inner space-y-2 rounded-2xl p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-white">
                          {recipe.title}
                        </h4>
                        <p className="text-xs text-slate-400 tabular-nums">
                          <Clock className="mr-1 inline h-3 w-3" />
                          {recipe.prepMinutes} min • {recipe.calories} kcal •{' '}
                          {recipe.proteinGrams}g prot
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          addMacrosToDay(
                            recipe.calories,
                            recipe.proteinGrams,
                            recipe.carbsGrams,
                            recipe.fatGrams,
                            recipe.title
                          )
                        }
                        className="nl-cta-green rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        + Sumar
                      </button>
                    </div>
                    <p className="text-xs text-slate-300">
                      <strong>Ingredientes:</strong> {recipe.ingredients.join(', ')}
                    </p>
                    <ol className="space-y-0.5 text-xs text-slate-300">
                      {recipe.steps.map((s, i) => (
                        <li key={s}>
                          {i + 1}. {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
          );
        })()}

      {/* Fit Profile & Rules Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
          <div className="nl-modal-card max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#1F3A33] bg-[#0F1F1B] p-5 shadow-2xl">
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
              className="nl-cta-green mt-5 w-full rounded-xl py-2.5 text-xs font-bold"
            >
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* "Ajustes" Modal */}
      {settingsModalOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
          <div className="nl-modal-card w-full max-w-sm space-y-3 rounded-3xl border border-[#1F3A33] bg-[#0F1F1B] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Ajustes
              </h2>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                toggleTheme();
                setSettingsModalOpen(false);
              }}
              className="nl-card-inner flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-semibold text-white"
            >
              <span>Cambiar a modo {theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-emerald-600" />
              )}
            </button>

            {dailyBackup && (
              <button
                type="button"
                onClick={() => {
                  restoreDailyBackup();
                  setSettingsModalOpen(false);
                }}
                className="nl-verdict-apto flex w-full items-center justify-between rounded-xl border border-green-500/40 bg-green-500/15 px-4 py-3 text-xs font-semibold text-green-300"
              >
                <span>Recuperar progreso borrado hoy</span>
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!confirmReset) {
                  setConfirmReset(true);
                  setTimeout(() => setConfirmReset(false), 4000);
                  return;
                }
                resetDayMacros();
                setSettingsModalOpen(false);
              }}
              className={`nl-card-inner flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-semibold transition ${
                confirmReset
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                  : 'text-rose-300'
              }`}
            >
              <span>
                {confirmReset
                  ? '¿Seguro? Toca otra vez para reiniciar'
                  : 'Reiniciar progreso de hoy'}
              </span>
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                clearHistory();
                setSettingsModalOpen(false);
                showToast('Historial limpiado');
              }}
              className="nl-card-inner flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-semibold text-slate-200"
            >
              <span>Limpiar historial de escaneos</span>
              <Trash2 className="h-4 w-4 text-slate-400" />
            </button>

            <p className="pt-1 text-center text-[11px] leading-relaxed text-slate-400">
              Tus datos, perfil y progreso diario se guardan únicamente de forma
              local en tu dispositivo.
            </p>
          </div>
        </div>
      )}

      {/* Side-by-Side 2-Product Comparator Modal */}
      {compareIds.length === 2 && (() => {
        const itemA = history.find((h) => h.id === compareIds[0]);
        const itemB = history.find((h) => h.id === compareIds[1]);
        const a = itemA?.response.labelResult;
        const b = itemB?.response.labelResult;
        if (!a || !b) return null;
        const cmp = compareLabelProducts(a, b);
        const rows = [
          { label: 'Fit Score', va: `${a.fitScore}/100`, vb: `${b.fitScore}/100`, win: cmp.winner },
          { label: 'Calorías', va: `${a.macros.calories} kcal`, vb: `${b.macros.calories} kcal`, win: a.macros.calories < b.macros.calories ? 'a' : b.macros.calories < a.macros.calories ? 'b' : 'tie' },
          { label: 'Proteína', va: `${a.macros.proteinGrams} g`, vb: `${b.macros.proteinGrams} g`, win: cmp.proteinWinner },
          { label: 'Azúcares', va: `${a.macros.sugarGrams} g`, vb: `${b.macros.sugarGrams} g`, win: cmp.sugarWinner },
          { label: 'Sodio', va: `${a.macros.sodiumMg} mg`, vb: `${b.macros.sodiumMg} mg`, win: a.macros.sodiumMg < b.macros.sodiumMg ? 'a' : b.macros.sodiumMg < a.macros.sodiumMg ? 'b' : 'tie' },
        ];
        return (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
            <div className="nl-modal-card w-full max-w-lg space-y-4 rounded-3xl border border-[#1F3A33] bg-[#0F1F1B] p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-green-400" />
                  <h2 className="font-display text-base font-bold text-white">
                    Comparador Fit
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    setCompareMode(false);
                  }}
                  className="rounded-lg p-1.5 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                <div className="text-slate-400">Métrica</div>
                <div className="truncate text-white">
                  {cmp.winner === 'a' && '🏆 '}
                  {a.productName}
                </div>
                <div className="truncate text-white">
                  {cmp.winner === 'b' && '🏆 '}
                  {b.productName}
                </div>
              </div>

              <div className="space-y-2">
                {rows.map((r) => (
                  <div
                    key={r.label}
                    className="nl-card-inner grid grid-cols-3 items-center gap-2 rounded-xl px-3 py-2 text-xs tabular-nums"
                  >
                    <span className="text-slate-400">{r.label}</span>
                    <span
                      className={
                        r.win === 'a'
                          ? 'font-bold text-green-400'
                          : 'text-slate-200'
                      }
                    >
                      {r.va}
                    </span>
                    <span
                      className={
                        r.win === 'b'
                          ? 'font-bold text-green-400'
                          : 'text-slate-200'
                      }
                    >
                      {r.vb}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCompareIds([]);
                  setCompareMode(false);
                }}
                className="nl-cta-green w-full rounded-xl py-2.5 text-xs font-bold"
              >
                Cerrar comparador
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function TwinLeafLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nl-leaf-grad" x1="6" y1="34" x2="35" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="55%" stopColor="#4ADE80" />
          <stop offset="100%" stopColor="#86EFAC" />
        </linearGradient>
      </defs>
      {/* Left smaller leaf */}
      <path
        d="M17.5 29C10.5 27.5 6 21.5 6 13.5C12.5 13.5 17.5 17.5 18.5 24.5"
        fill="url(#nl-leaf-grad)"
      />
      <path
        d="M10.5 18.5C13 21.5 15.5 25 17.5 29"
        stroke="#052E16"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
      {/* Right main leaf */}
      <path
        d="M18.5 31C18.5 20.5 23.5 11.5 34.5 8C34.5 19 28.5 28.5 18.5 31Z"
        fill="url(#nl-leaf-grad)"
      />
      <path
        d="M19 30.5C22.5 23 26.5 16.5 31 12"
        stroke="#052E16"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
    </svg>
  );
}

function verdictBannerClass(verdict: VerdictLevel): string {
  switch (verdict) {
    case 'apto':
      return 'nl-verdict-apto border-green-500/40 bg-green-500/15 text-green-300';
    case 'moderar':
      return 'nl-verdict-moderar border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'evitar':
      return 'nl-verdict-evitar border-rose-500/40 bg-rose-500/15 text-rose-300';
  }
}

function historyChipStyle(item: ScanHistoryItem): {
  label: string;
  className: string;
} {
  if (item.scanMode === 'pantry') {
    return {
      label: 'Recetas',
      className: 'nl-verdict-apto border-green-500/35 bg-green-500/10 text-green-300',
    };
  }
  switch (item.verdict) {
    case 'apto':
      return {
        label: 'Apto',
        className: 'nl-verdict-apto border-green-500/35 bg-green-500/10 text-green-300',
      };
    case 'moderar':
      return {
        label: 'Moderar',
        className: 'nl-verdict-moderar border-amber-500/35 bg-amber-500/10 text-amber-300',
      };
    case 'evitar':
      return {
        label: 'Evitar',
        className: 'nl-verdict-evitar border-rose-500/35 bg-rose-500/10 text-rose-300',
      };
    default:
      return {
        label: 'Escaneo',
        className: 'border-white/15 bg-white/5 text-slate-300',
      };
  }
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
  const [showRules, setShowRules] = useState(false);
  const [calcFeedback, setCalcFeedback] = useState<string | null>(null);
  const [weightInput, setWeightInput] = useState('72');
  const [heightInput, setHeightInput] = useState('174');
  const [ageInput, setAgeInput] = useState('26');
  const [calorieInput, setCalorieInput] = useState(
    String(profile.dailyCalorieTarget)
  );
  const [proteinInput, setProteinInput] = useState(
    String(profile.dailyProteinTarget)
  );
  const [activityFactor, setActivityFactor] = useState<number>(1.55);

  useEffect(() => {
    setCalorieInput(String(profile.dailyCalorieTarget));
    setProteinInput(String(profile.dailyProteinTarget));
  }, [profile.dailyCalorieTarget, profile.dailyProteinTarget]);

  function calculateFromBody() {
    const parsedWeight = Math.min(250, Math.max(35, Number(weightInput) || 72));
    const parsedHeight = Math.min(230, Math.max(120, Number(heightInput) || 174));
    const parsedAge = Math.min(99, Math.max(14, Number(ageInput) || 26));
    setWeightInput(String(parsedWeight));
    setHeightInput(String(parsedHeight));
    setAgeInput(String(parsedAge));

    const { calories, protein } = calculateBodyTargets({
      weightKg: parsedWeight,
      heightCm: parsedHeight,
      age: parsedAge,
      activityFactor,
      goal: profile.goal,
    });

    onUpdateProfile({
      ...profile,
      dailyCalorieTarget: calories,
      dailyProteinTarget: protein,
    });
    setCalorieInput(String(calories));
    setProteinInput(String(protein));
    setCalcFeedback(`✓ Metas actualizadas: ${calories} kcal • ${protein}g proteína`);
    setTimeout(() => setCalcFeedback(null), 3000);
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Tu nombre
          </span>
          <input
            type="text"
            value={profile.userName ?? ''}
            onChange={(e) =>
              onUpdateProfile({ ...profile, userName: e.target.value })
            }
            placeholder="Ej. Hancel"
            className="nl-card-inner mt-1.5 w-full rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-green-500"
          />
        </label>
      </div>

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
                    ? 'nl-verdict-apto border-green-400/60 bg-green-500/15 text-white'
                    : 'nl-card-inner text-slate-300'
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

      <div className="space-y-3 border-t border-[#1F3A33]/60 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Metas diarias
          </span>
          <button
            type="button"
            onClick={() => setShowCalc((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-400"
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
              inputMode="numeric"
              min={800}
              max={6000}
              step={50}
              value={calorieInput}
              onChange={(e) => {
                const raw = e.target.value;
                setCalorieInput(raw);
                const parsed = Number(raw);
                if (Number.isFinite(parsed) && parsed >= 800 && parsed <= 6000) {
                  onUpdateProfile({
                    ...profile,
                    dailyCalorieTarget: Math.round(parsed),
                  });
                }
              }}
              onBlur={() => {
                const clamped = Math.min(
                  6000,
                  Math.max(800, Number(calorieInput) || profile.dailyCalorieTarget)
                );
                setCalorieInput(String(clamped));
                onUpdateProfile({ ...profile, dailyCalorieTarget: clamped });
              }}
              className="nl-card-inner mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-green-500"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-400">Proteína (g)</span>
            <input
              type="number"
              inputMode="numeric"
              min={30}
              max={400}
              step={5}
              value={proteinInput}
              onChange={(e) => {
                const raw = e.target.value;
                setProteinInput(raw);
                const parsed = Number(raw);
                if (Number.isFinite(parsed) && parsed >= 30 && parsed <= 400) {
                  onUpdateProfile({
                    ...profile,
                    dailyProteinTarget: Math.round(parsed),
                  });
                }
              }}
              onBlur={() => {
                const clamped = Math.min(
                  400,
                  Math.max(30, Number(proteinInput) || profile.dailyProteinTarget)
                );
                setProteinInput(String(clamped));
                onUpdateProfile({ ...profile, dailyProteinTarget: clamped });
              }}
              className="nl-card-inner mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-xs text-white tabular-nums outline-none focus:border-green-500"
            />
          </label>
        </div>

        {showCalc && (
          <div className="nl-card-inner space-y-3 rounded-2xl p-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              <label className="block">
                <span className="text-[10px] text-slate-400">Peso (kg)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={35}
                  max={250}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="nl-card-inner mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums outline-none focus:border-green-500"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">Altura (cm)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={120}
                  max={230}
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="nl-card-inner mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums outline-none focus:border-green-500"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">Edad</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={14}
                  max={99}
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  className="nl-card-inner mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums outline-none focus:border-green-500"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-slate-400">Nivel de actividad</span>
              <select
                value={activityFactor}
                onChange={(e) => setActivityFactor(Number(e.target.value))}
                className="nl-card-inner mt-1 w-full rounded-lg px-2.5 py-2 text-xs text-white"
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
                className="nl-verdict-apto rounded-xl border border-green-500/40 bg-green-500/10 px-3.5 py-2 text-xs font-semibold text-green-300"
              >
                Calcular metas
              </button>
              {calcFeedback && (
                <span className="text-[11px] font-medium text-green-400 tabular-nums">
                  {calcFeedback}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#1F3A33]/60 pt-4">
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Reglas &amp; Restricciones ({profile.restrictions.length})
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-green-400 transition-transform ${
              showRules ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showRules && (
          <div className="mt-3 flex flex-wrap gap-2">
            {RESTRICTION_OPTIONS.map((item) => {
              const active = profile.restrictions.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => onToggleRestriction(item)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'nl-verdict-apto border-green-400/50 bg-green-500/15 text-green-300'
                      : 'nl-card-inner text-slate-300'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {item}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-[#1F3A33]/60 pt-4">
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
            className="nl-card-inner mt-2 w-full rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-green-500"
          />
        </label>
      </div>
    </div>
  );
}
