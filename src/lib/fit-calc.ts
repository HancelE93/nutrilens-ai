import type { FitGoal, LabelAnalysisResult } from './types';

export interface BodyMetricsInput {
  weightKg: number;
  heightCm: number;
  age: number;
  activityFactor: number;
  goal: FitGoal;
}

export function calculateBodyTargets(input: BodyMetricsInput): {
  calories: number;
  protein: number;
} {
  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + 5;
  const tdee = bmr * input.activityFactor;
  const offset =
    input.goal === 'cut' ? -400 : input.goal === 'bulk' ? 300 : 0;
  const calories = Math.max(1200, Math.round((tdee + offset) / 10) * 10);
  const proteinPerKg =
    input.goal === 'cut' ? 2.1 : input.goal === 'bulk' ? 1.9 : 1.6;
  const protein = Math.round(input.weightKg * proteinPerKg);

  return { calories, protein };
}

export function compareLabelProducts(
  a: LabelAnalysisResult,
  b: LabelAnalysisResult
): {
  winner: 'a' | 'b' | 'tie';
  proteinWinner: 'a' | 'b' | 'tie';
  sugarWinner: 'a' | 'b' | 'tie';
} {
  const winner =
    a.fitScore > b.fitScore ? 'a' : b.fitScore > a.fitScore ? 'b' : 'tie';
  const proteinWinner =
    a.macros.proteinGrams > b.macros.proteinGrams
      ? 'a'
      : b.macros.proteinGrams > a.macros.proteinGrams
      ? 'b'
      : 'tie';
  const sugarWinner =
    a.macros.sugarGrams < b.macros.sugarGrams
      ? 'a'
      : b.macros.sugarGrams < a.macros.sugarGrams
      ? 'b'
      : 'tie';

  return { winner, proteinWinner, sugarWinner };
}
