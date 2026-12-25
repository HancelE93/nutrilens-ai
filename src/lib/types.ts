export type FitGoal = 'cut' | 'bulk' | 'maintain' | 'wellness';

export type ScanMode = 'label' | 'meal' | 'pantry';

export type VerdictLevel = 'apto' | 'moderar' | 'evitar';

export interface FitProfile {
  userName?: string;
  goal: FitGoal;
  restrictions: string[];
  customAvoidances?: string;
  dailyCalorieTarget: number;
  dailyProteinTarget: number;
}

export interface MacroBreakdown {
  servingSize: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  sugarGrams: number;
  fatGrams: number;
  sodiumMg: number;
}

export interface IngredientAlert {
  ingredient: string;
  severity: 'high' | 'medium';
  reason: string;
}

export interface LabelAnalysisResult {
  productName: string;
  brandOrType: string;
  fitScore: number; // 0 - 100
  verdict: VerdictLevel;
  verdictSummary: string;
  macros: MacroBreakdown;
  alerts: IngredientAlert[];
  positives: string[];
  detectedItems?: string[];
  fitRecommendation: string;
}

export interface FitRecipe {
  title: string;
  prepMinutes: number;
  difficulty: 'Fácil' | 'Media';
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  ingredients: string[];
  steps: string[];
  fitBenefit: string;
}

export interface PantryAnalysisResult {
  detectedIngredients: string[];
  summary: string;
  recipes: FitRecipe[];
}

export interface AnalyzeResponse {
  scanMode: ScanMode;
  engine: 'gemini-vision' | 'demo';
  labelResult?: LabelAnalysisResult;
  pantryResult?: PantryAnalysisResult;
}

export interface ScanHistoryItem {
  id: string;
  timestamp: string;
  scanMode: ScanMode;
  title: string;
  verdict?: VerdictLevel;
  fitScore?: number;
  previewUrl?: string;
  macros?: { calories: number; proteinGrams: number };
  response: AnalyzeResponse;
}
