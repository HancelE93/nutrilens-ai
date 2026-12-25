import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBodyTargets, compareLabelProducts } from '../src/lib/fit-calc.ts';
import type { LabelAnalysisResult } from '../src/lib/types.ts';

test('calculateBodyTargets computes deficit for cut and surplus for bulk', () => {
  const base = { weightKg: 75, heightCm: 175, age: 28, activityFactor: 1.55 };
  const cut = calculateBodyTargets({ ...base, goal: 'cut' });
  const bulk = calculateBodyTargets({ ...base, goal: 'bulk' });

  assert.ok(cut.calories < bulk.calories);
  assert.ok(cut.calories >= 1200);
  assert.equal(cut.protein, Math.round(75 * 2.1));
  assert.equal(bulk.protein, Math.round(75 * 1.9));
});

test('calculateBodyTargets clamps minimum calories to 1200 kcal', () => {
  const low = calculateBodyTargets({
    weightKg: 40,
    heightCm: 145,
    age: 65,
    activityFactor: 1.2,
    goal: 'cut',
  });
  assert.ok(low.calories >= 1200);
});

test('compareLabelProducts identifies higher Fit Score, higher protein and lower sugar', () => {
  const yogurt: LabelAnalysisResult = {
    productName: 'Yogur Griego 0%',
    brandOrType: 'Lácteo',
    fitScore: 94,
    verdict: 'apto',
    verdictSummary: 'Alto en proteína.',
    macros: {
      servingSize: '170 g',
      calories: 112,
      proteinGrams: 18,
      carbsGrams: 6,
      sugarGrams: 0,
      fatGrams: 0.4,
      sodiumMg: 55,
    },
    alerts: [],
    positives: [],
    fitRecommendation: 'Ideal.',
  };

  const snack: LabelAnalysisResult = {
    productName: 'Barra Comercial',
    brandOrType: 'Snack',
    fitScore: 28,
    verdict: 'evitar',
    verdictSummary: 'Alto en azúcar.',
    macros: {
      servingSize: '55 g',
      calories: 258,
      proteinGrams: 4.5,
      carbsGrams: 37,
      sugarGrams: 24,
      fatGrams: 9.5,
      sodiumMg: 390,
    },
    alerts: [],
    positives: [],
    fitRecommendation: 'Evitar.',
  };

  const cmp = compareLabelProducts(yogurt, snack);
  assert.equal(cmp.winner, 'a');
  assert.equal(cmp.proteinWinner, 'a');
  assert.equal(cmp.sugarWinner, 'a');
});
