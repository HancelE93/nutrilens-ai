import {
  FitProfile,
  LabelAnalysisResult,
  PantryAnalysisResult,
  ScanMode,
} from './types';

export interface SampleScanPreset {
  id: string;
  scanMode: ScanMode;
  label: string;
  subtitle: string;
  badge: string;
  previewSvg: string;
  evaluateLabel?: (profile: FitProfile) => LabelAnalysisResult;
  evaluatePantry?: (profile: FitProfile) => PantryAnalysisResult;
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SAMPLE_PRESETS: SampleScanPreset[] = [
  {
    id: 'sample-yogurt',
    scanMode: 'label',
    label: 'Yogur Griego Proteico 0%',
    subtitle: 'Etiqueta Fit • Alta proteína',
    badge: '92/100',
    previewSvg: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="420" height="260" viewBox="0 0 420 260">
        <rect width="420" height="260" rx="16" fill="#0f172a"/>
        <rect x="20" y="20" width="380" height="220" rx="12" fill="#f8fafc"/>
        <rect x="20" y="20" width="380" height="44" rx="12" fill="#059669"/>
        <text x="38" y="48" fill="#ffffff" font-family="Arial, sans-serif" font-size="16" font-weight="bold">INFORMACIÓN NUTRICIONAL • YOGUR GRIEGO 0%</text>
        <text x="38" y="88" fill="#0f172a" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Porción: 170 g • Energía: 112 kcal</text>
        <line x1="38" y1="100" x2="382" y2="100" stroke="#cbd5e1"/>
        <text x="38" y="122" fill="#0f172a" font-family="Arial, sans-serif" font-size="13">Proteínas: 18.0 g  |  Grasas totales: 0.4 g</text>
        <text x="38" y="144" fill="#0f172a" font-family="Arial, sans-serif" font-size="13">Carbohidratos: 6.2 g (Azúcares añadidos: 0 g)</text>
        <text x="38" y="166" fill="#0f172a" font-family="Arial, sans-serif" font-size="13">Sodio: 55 mg  |  Calcio: 20% VD</text>
        <text x="38" y="198" fill="#334155" font-family="Arial, sans-serif" font-size="11">Ingredientes: Leche descremada pasteurizada, cultivos lácticos vivos.</text>
        <text x="38" y="216" fill="#059669" font-family="Arial, sans-serif" font-size="11" font-weight="bold">Sin azúcar añadida • Sin gluten • Sin conservantes</text>
      </svg>
    `),
    evaluateLabel: (profile) => {
      const hasLactoseRestriction =
        profile.restrictions.includes('Sin Lactosa') ||
        profile.restrictions.includes('Vegano');

      if (hasLactoseRestriction) {
        return {
          productName: 'Yogur Griego Proteico Natural 0%',
          brandOrType: 'Lácteo fermentado alto en proteína',
          fitScore: 34,
          verdict: 'evitar',
          verdictSummary:
            'Aunque sus macros son excelentes (18 g de proteína), contiene leche descremada y choca con tu restricción activa.',
          macros: {
            servingSize: '170 g',
            calories: 112,
            proteinGrams: 18,
            carbsGrams: 6.2,
            sugarGrams: 0,
            fatGrams: 0.4,
            sodiumMg: 55,
          },
          alerts: [
            {
              ingredient: 'Leche descremada pasteurizada',
              severity: 'high',
              reason: 'Incompatible con tu perfil Sin Lactosa / Vegano.',
            },
          ],
          positives: [
            '18 g de proteína completa por porción',
            '0 g de azúcares añadidos',
          ],
          fitRecommendation:
            'Reemplázalo por yogur de soya fortificado o bebida vegetal proteica sin azúcar.',
        };
      }

      return {
        productName: 'Yogur Griego Proteico Natural 0%',
        brandOrType: 'Lácteo fermentado alto en proteína',
        fitScore: 94,
        verdict: 'apto',
        verdictSummary:
          'Excelente densidad proteica (18 g en solo 112 kcal), 0 g de azúcar añadida e ingredientes limpios.',
        macros: {
          servingSize: '170 g',
          calories: 112,
          proteinGrams: 18,
          carbsGrams: 6.2,
          sugarGrams: 0,
          fatGrams: 0.4,
          sodiumMg: 55,
        },
        alerts: [],
        positives: [
          '18 g de proteína de alto valor biológico por 112 kcal',
          '0 g de azúcares añadidos y solo 55 mg de sodio',
          'Lista de ingredientes corta y libre de ultraprocesados',
        ],
        fitRecommendation:
          profile.goal === 'cut'
            ? 'Ideal para etapa de definición: aporta saciedad máxima con muy pocas calorías.'
            : 'Excelente base post-entreno; puedes combinarlo con avena o frutos rojos.',
      };
    },
  },
  {
    id: 'sample-snack',
    scanMode: 'label',
    label: 'Barra "Fitness" Comercial',
    subtitle: 'Etiqueta con azúcares ocultos',
    badge: '31/100',
    previewSvg: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="420" height="260" viewBox="0 0 420 260">
        <rect width="420" height="260" rx="16" fill="#0f172a"/>
        <rect x="20" y="20" width="380" height="220" rx="12" fill="#f8fafc"/>
        <rect x="20" y="20" width="380" height="44" rx="12" fill="#e11d48"/>
        <text x="38" y="48" fill="#ffffff" font-family="Arial, sans-serif" font-size="15" font-weight="bold">BARRA CRUNCH "ENERGY FIT" • 55 g</text>
        <text x="38" y="88" fill="#0f172a" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Porción: 1 barra (55 g) • Energía: 258 kcal</text>
        <line x1="38" y1="100" x2="382" y2="100" stroke="#cbd5e1"/>
        <text x="38" y="122" fill="#0f172a" font-family="Arial, sans-serif" font-size="13">Proteínas: 4.5 g  |  Grasas saturadas: 6.8 g</text>
        <text x="38" y="144" fill="#be123c" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Carbohidratos: 37 g (Azúcares: 24 g)</text>
        <text x="38" y="166" fill="#0f172a" font-family="Arial, sans-serif" font-size="13">Sodio: 390 mg</text>
        <text x="38" y="196" fill="#334155" font-family="Arial, sans-serif" font-size="11">Ingredientes: Jarabe de maíz de alta fructosa, harina de trigo,</text>
        <text x="38" y="212" fill="#334155" font-family="Arial, sans-serif" font-size="11">aceite de palma parcialmente hidrogenado, maltodextrina, cacao.</text>
      </svg>
    `),
    evaluateLabel: (profile) => {
      const alerts = [
        {
          ingredient: 'Jarabe de maíz de alta fructosa + Maltodextrina',
          severity: 'high' as const,
          reason:
            '24 g de azúcares simples de absorción rápida (pico glucémico alto).',
        },
        {
          ingredient: 'Aceite de palma parcialmente hidrogenado',
          severity: 'high' as const,
          reason: 'Fuente de grasas saturadas/trans poco recomendables.',
        },
      ];

      if (profile.restrictions.includes('Sin Gluten')) {
        alerts.unshift({
          ingredient: 'Harina de trigo',
          severity: 'high',
          reason: 'Contiene gluten — incompatible con tu restricción Sin Gluten.',
        });
      }

      return {
        productName: 'Barra Crunch "Energy Fit"',
        brandOrType: 'Snack comercial ultraprocesado',
        fitScore: 28,
        verdict: 'evitar',
        verdictSummary:
          'Marketing engañoso: contiene 24 g de azúcar y solo 4.5 g de proteína, además de grasas hidrogenadas y jarabe de maíz.',
        macros: {
          servingSize: '55 g (1 barra)',
          calories: 258,
          proteinGrams: 4.5,
          carbsGrams: 37,
          sugarGrams: 24,
          fatGrams: 9.5,
          sodiumMg: 390,
        },
        alerts,
        positives: ['Formato portátil de 258 kcal'],
        fitRecommendation:
          'Evítala si buscas definición o cuidar tu glucosa. Opta por un puñado de almendras + fruta o una barra con ≥15 g de proteína y <3 g de azúcar.',
      };
    },
  },
  {
    id: 'sample-pantry',
    scanMode: 'pantry',
    label: 'Despensa Fit (Nevera)',
    subtitle: 'Pollo, huevos, aguacate, espinaca...',
    badge: '3 Recetas',
    previewSvg: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="420" height="260" viewBox="0 0 420 260">
        <rect width="420" height="260" rx="16" fill="#0f172a"/>
        <rect x="20" y="20" width="380" height="220" rx="12" fill="#091526" stroke="#10b981" stroke-width="2"/>
        <text x="40" y="54" fill="#34d399" font-family="Arial, sans-serif" font-size="16" font-weight="bold">VISTA DE NEVERA / INGREDIENTES DETECTADOS</text>
        <rect x="40" y="76" width="160" height="44" rx="8" fill="#1e293b"/>
        <text x="54" y="103" fill="#f8fafc" font-family="Arial, sans-serif" font-size="13">🍗 Pechuga de pollo</text>
        <rect x="216" y="76" width="164" height="44" rx="8" fill="#1e293b"/>
        <text x="230" y="103" fill="#f8fafc" font-family="Arial, sans-serif" font-size="13">🥚 Huevos frescos</text>
        <rect x="40" y="132" width="160" height="44" rx="8" fill="#1e293b"/>
        <text x="54" y="159" fill="#f8fafc" font-family="Arial, sans-serif" font-size="13">🥑 Aguacate</text>
        <rect x="216" y="132" width="164" height="44" rx="8" fill="#1e293b"/>
        <text x="230" y="159" fill="#f8fafc" font-family="Arial, sans-serif" font-size="13">🥬 Espinaca + Tomate</text>
        <rect x="40" y="188" width="340" height="36" rx="8" fill="#064e3b"/>
        <text x="58" y="211" fill="#a7f3d0" font-family="Arial, sans-serif" font-size="12" font-weight="bold">🌾 Avena en hojuelas + Aceite de oliva extra virgen</text>
      </svg>
    `),
    evaluatePantry: (profile) => {
      const isVegan = profile.restrictions.includes('Vegano');
      const ingredients = isVegan
        ? ['Aguacate', 'Espinaca fresca', 'Tomate cherry', 'Avena en hojuelas', 'Aceite de oliva']
        : [
            'Pechuga de pollo',
            'Huevos frescos',
            'Aguacate',
            'Espinaca fresca',
            'Tomate cherry',
            'Avena en hojuelas',
          ];

      return {
        detectedIngredients: ingredients,
        summary:
          'Ingredientes naturales de alta densidad nutricional ideales para comidas ricas en proteína, fibra y grasas saludables.',
        recipes: isVegan
          ? [
              {
                title: 'Bowl Verde de Avena Salada & Aguacate',
                prepMinutes: 12,
                difficulty: 'Fácil',
                calories: 410,
                proteinGrams: 14,
                carbsGrams: 44,
                fatGrams: 19,
                ingredients: [
                  '60 g de avena en hojuelas',
                  '1/2 aguacate en láminas',
                  '1 taza de espinaca fresca',
                  'Tomates cherry + 1 cdta aceite de oliva',
                ],
                steps: [
                  'Cocina la avena con agua y pizca de sal por 5 minutos.',
                  'Saltea la espinaca con los tomates cherry 2 minutos.',
                  'Sirve en bowl y corona con aguacate y aceite de oliva.',
                ],
                fitBenefit: 'Energía sostenida y grasas monoinsaturadas.',
              },
            ]
          : [
              {
                title: 'Bowl Proteico Post-Entreno de Pollo & Aguacate',
                prepMinutes: 15,
                difficulty: 'Fácil',
                calories: 465,
                proteinGrams: 44,
                carbsGrams: 16,
                fatGrams: 24,
                ingredients: [
                  '180 g de pechuga de pollo a la plancha',
                  '1/2 aguacate en cubos',
                  '2 tazas de espinaca fresca + tomate cherry',
                  '1 cdta de aceite de oliva + limón',
                ],
                steps: [
                  'Sella la pechuga de pollo en sartén caliente 4 min por lado.',
                  'Arma la base con espinaca y tomates cherry cortados.',
                  'Añade el pollo laminado y el aguacate con limón.',
                ],
                fitBenefit:
                  '44 g de proteína magra con muy bajos carbohidratos; ideal para recuperación muscular y definición.',
              },
              {
                title: 'Omelette Power de Espinaca & Tomate',
                prepMinutes: 10,
                difficulty: 'Fácil',
                calories: 340,
                proteinGrams: 24,
                carbsGrams: 8,
                fatGrams: 23,
                ingredients: [
                  '3 huevos enteros (o 2 huevos + 2 claras)',
                  '1 taza de espinaca picada',
                  '4 tomates cherry + 1/4 aguacate',
                ],
                steps: [
                  'Bate los huevos con una pizca de sal y pimienta.',
                  'Saltea la espinaca y tomates 1 minuto, vierte los huevos.',
                  'Dobla el omelette al cuajar y sirve con aguacate.',
                ],
                fitBenefit: 'Desayuno rápido alto en proteína y micronutrientes.',
              },
              {
                title: 'Tortitas Fit de Avena & Clara de Huevo',
                prepMinutes: 12,
                difficulty: 'Fácil',
                calories: 315,
                proteinGrams: 20,
                carbsGrams: 36,
                fatGrams: 9,
                ingredients: [
                  '50 g de avena en hojuelas',
                  '2 huevos (o 3 claras)',
                  'Canela al gusto',
                ],
                steps: [
                  'Licúa la avena con los huevos y canela hasta obtener mezcla homogénea.',
                  'Cocina en sartén antiadherente 2 min por lado.',
                ],
                fitBenefit: 'Carbohidratos complejos ideales antes de entrenar.',
              },
            ],
      };
    },
  },
  {
    id: 'sample-meal',
    scanMode: 'meal',
    label: 'Bowl Pollo & Aguacate',
    subtitle: 'Plato servido • Estimación visual',
    badge: '95/100',
    previewSvg: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" width="420" height="260" viewBox="0 0 420 260">
        <rect width="420" height="260" rx="16" fill="#071310"/>
        <circle cx="210" cy="130" r="96" fill="#0f231d" stroke="#22c55e" stroke-width="3"/>
        <circle cx="210" cy="130" r="78" fill="#132b24"/>
        <ellipse cx="176" cy="116" rx="34" ry="22" fill="#f59e0b" opacity="0.9"/>
        <ellipse cx="242" cy="112" rx="30" ry="20" fill="#84cc16" opacity="0.9"/>
        <ellipse cx="210" cy="156" rx="44" ry="22" fill="#e2e8f0" opacity="0.9"/>
        <text x="210" y="246" text-anchor="middle" fill="#86efac" font-family="Arial, sans-serif" font-size="12" font-weight="bold">PLATO DEMO • POLLO + ARROZ + AGUACATE</text>
      </svg>
    `),
    evaluateLabel: (profile) => {
      const isVegan = profile.restrictions.includes('Vegano');
      if (isVegan) {
        return {
          productName: 'Bowl de Pollo a la Plancha y Aguacate',
          brandOrType: 'Estimación visual de plato',
          fitScore: 28,
          verdict: 'evitar',
          verdictSummary:
            'Contiene pechuga de pollo a la plancha, incompatible con tu restricción Vegano.',
          macros: {
            servingSize: '1 plato (~410 g)',
            calories: 520,
            proteinGrams: 42,
            carbsGrams: 46,
            sugarGrams: 3,
            fatGrams: 18,
            sodiumMg: 310,
          },
          detectedItems: [
            '~160 g pechuga de pollo a la plancha',
            '~160 g arroz cocido',
            '½ aguacate + hojas verdes',
          ],
          alerts: [
            {
              ingredient: 'Pechuga de pollo',
              severity: 'high',
              reason: 'No apto para alimentación vegana.',
            },
          ],
          positives: [
            'Grasas saludables del aguacate y vegetales frescos',
          ],
          fitRecommendation:
            'Sustituye el pollo por 160 g de tofu sellado o tempeh para mantener un perfil proteico alto.',
        };
      }

      return {
        productName: 'Bowl de Pollo a la Plancha y Aguacate',
        brandOrType: 'Estimación visual de plato',
        fitScore: 95,
        verdict: 'apto',
        verdictSummary:
          'Plato muy completo y saciante: 42 g de proteína magra, carbohidratos moderados y grasas saludables.',
        macros: {
          servingSize: '1 plato (~410 g)',
          calories: 520,
          proteinGrams: 42,
          carbsGrams: 46,
          sugarGrams: 3,
          fatGrams: 18,
          sodiumMg: 310,
        },
        detectedItems: [
          '~160 g pechuga de pollo a la plancha',
          '~160 g arroz cocido',
          '½ aguacate + ensalada verde',
        ],
        alerts: [],
        positives: [
          '42 g de proteína de alta calidad en una sola comida',
          'Grasas monoinsaturadas del aguacate',
          'Bajo en azúcares añadidos y sodio controlado',
        ],
        fitRecommendation:
          profile.goal === 'cut'
            ? 'Excelente almuerzo para definición; si quieres menos calorías, pide o sirve media porción de arroz.'
            : 'Comida equilibrada ideal para almuerzo o post-entrenamiento.',
      };
    },
  },
];
