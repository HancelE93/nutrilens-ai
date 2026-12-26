import https from 'node:https';
import {
  FitProfile,
  LabelAnalysisResult,
  PantryAnalysisResult,
  ScanMode,
} from './types';

function postJsonIpv4(
  urlString: string,
  payload: unknown,
  timeoutMs = 22000
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const data = JSON.stringify(payload);
    const req = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        family: 4,
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 500,
            body: Buffer.concat(chunks).toString('utf-8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tiempo de espera agotado al conectar con Gemini Vision.'));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function extractBase64Parts(dataUrl: string): {
  mimeType: string;
  base64Data: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Formato de imagen inválido. Sube JPG, PNG o WEBP.');
  }
  return {
    mimeType: match[1],
    base64Data: match[2],
  };
}

function goalDescription(goal: FitProfile['goal']): string {
  switch (goal) {
    case 'cut':
      return 'Definición / pérdida de grasa (prioriza alta proteína, bajas calorías y mínimo azúcar)';
    case 'bulk':
      return 'Volumen limpio (prioriza buena proteína y carbohidratos complejos sin ultraprocesados)';
    case 'maintain':
      return 'Mantenimiento y equilibrio nutricional';
    case 'wellness':
      return 'Salud general e ingredientes naturales';
  }
}

export async function analyzeImageWithGemini(
  scanMode: ScanMode,
  imageDataUrl: string,
  profile: FitProfile,
  userNote?: string
): Promise<LabelAnalysisResult | PantryAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const { mimeType, base64Data } = extractBase64Parts(imageDataUrl);
  const restrictionsText =
    profile.restrictions.length > 0
      ? profile.restrictions.join(', ')
      : 'Ninguna restricción específica';
  const avoidancesText = profile.customAvoidances?.trim()
    ? profile.customAvoidances.trim()
    : 'Ninguna alergia o ingrediente adicional especificado';
  const noteBlock = userNote?.trim()
    ? `\n- Nota adicional del usuario (tómala muy en cuenta para cantidades o ingredientes ocultos): "${userNote.trim()}"`
    : '';

  const prompt =
    scanMode === 'label'
      ? `Eres NutriLens AI, un nutricionista deportivo experto en lectura de etiquetas.
Analiza la imagen de la etiqueta nutricional / lista de ingredientes considerando este perfil del usuario:
- Objetivo Fit: ${goalDescription(profile.goal)}
- Restricciones: ${restrictionsText}
- Alergias o ingredientes a evitar: ${avoidancesText}${noteBlock}

Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "productName": "string",
  "brandOrType": "string",
  "fitScore": number (0 a 100),
  "verdict": "apto" | "moderar" | "evitar",
  "verdictSummary": "string (máx 2 frases claras)",
  "macros": {
    "servingSize": "string",
    "calories": number,
    "proteinGrams": number,
    "carbsGrams": number,
    "sugarGrams": number,
    "fatGrams": number,
    "sodiumMg": number
  },
  "alerts": [
    { "ingredient": "string", "severity": "high" | "medium", "reason": "string" }
  ],
  "positives": ["string"],
  "fitRecommendation": "string"
}`
      : scanMode === 'meal'
      ? `Eres NutriLens AI, un nutricionista deportivo experto en estimación visual de platos de comida.
Analiza la comida o plato servido en la imagen (por ejemplo: huevos, pollo, arroz, ensalada, pasta, desayuno o almuerzo) considerando este perfil del usuario:
- Objetivo Fit: ${goalDescription(profile.goal)}
- Restricciones: ${restrictionsText}
- Alergias o ingredientes a evitar: ${avoidancesText}${noteBlock}

Estima de forma realista cada alimento visible, sus porciones aproximadas (en unidades o gramos) y calcula las calorías y macronutrientes totales de lo mostrado (o ajustado según la nota del usuario).
Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "productName": "string (nombre descriptivo del plato, ej. '3 Huevos Revueltos con Aguacate' o 'Bowl de Pollo y Arroz')",
  "brandOrType": "Estimación visual de plato",
  "fitScore": number (0 a 100),
  "verdict": "apto" | "moderar" | "evitar",
  "verdictSummary": "string (máx 2 frases claras sobre su equilibrio nutricional)",
  "macros": {
    "servingSize": "string (ej. '1 plato (~380 g)' o '3 unidades')",
    "calories": number,
    "proteinGrams": number,
    "carbsGrams": number,
    "sugarGrams": number,
    "fatGrams": number,
    "sodiumMg": number
  },
  "detectedItems": ["string (ej. '~150 g pechuga a la plancha', '~180 g arroz cocido', '1/2 aguacate')"],
  "alerts": [
    { "ingredient": "string", "severity": "high" | "medium", "reason": "string" }
  ],
  "positives": ["string"],
  "fitRecommendation": "string (consejo práctico para equilibrar o mejorar este plato)"
}`
      : `Eres NutriLens SmartPantry, un chef y nutricionista deportivo.
Identifica todos los alimentos o ingredientes visibles en esta foto y propón 3 recetas saludables y prácticas adaptadas a este perfil:
- Objetivo Fit: ${goalDescription(profile.goal)}
- Restricciones: ${restrictionsText}
- Alergias o ingredientes a evitar (EXCLUIR obligatoriamente): ${avoidancesText}${noteBlock}

Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "detectedIngredients": ["string"],
  "summary": "string",
  "recipes": [
    {
      "title": "string",
      "prepMinutes": number,
      "difficulty": "Fácil" | "Media",
      "calories": number,
      "proteinGrams": number,
      "carbsGrams": number,
      "fatGrams": number,
      "ingredients": ["string"],
      "steps": ["string"],
      "fitBenefit": "string"
    }
  ]
}`;

  const VISION_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
  ];

  async function callGeminiJson<T>(
    apiKey: string,
    parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>
  ): Promise<T> {
    const payload = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    };

    let res: { status: number; body: string } | null = null;
    for (const model of VISION_MODELS) {
      res = await postJsonIpv4(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        payload
      );
      if (res.status >= 200 && res.status < 300) {
        break;
      }
      if (res.status !== 503 && res.status !== 429) {
        break;
      }
    }

    if (!res || res.status < 200 || res.status >= 300) {
      if (res?.status === 503 || res?.status === 429) {
        throw new Error(
          'Gemini Vision está con alta demanda temporal en este momento. Intenta escanear de nuevo en unos segundos.'
        );
      }
      throw new Error(`Gemini Vision error (${res?.status ?? 500}): ${res?.body ?? ''}`);
    }

    const data = JSON.parse(res.body) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!raw) {
      throw new Error('Gemini Vision no devolvió contenido analizable.');
    }

    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    return JSON.parse(cleaned) as T;
  }

  return callGeminiJson<LabelAnalysisResult | PantryAnalysisResult>(apiKey, [
    { text: prompt },
    {
      inline_data: {
        mime_type: mimeType,
        data: base64Data,
      },
    },
  ]);
}

export async function adjustAnalysisWithGemini(
  scanMode: 'label' | 'meal',
  previousResult: LabelAnalysisResult,
  adjustmentNote: string,
  profile: FitProfile
): Promise<LabelAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const restrictionsText =
    profile.restrictions.length > 0
      ? profile.restrictions.join(', ')
      : 'Ninguna restricción específica';
  const avoidancesText = profile.customAvoidances?.trim()
    ? profile.customAvoidances.trim()
    : 'Ninguna alergia o ingrediente adicional especificado';

  const prompt = `Eres NutriLens AI. El usuario ya analizó un ${
    scanMode === 'meal' ? 'plato de comida' : 'producto'
  } y ahora quiere ajustarlo con un comentario adicional (por ejemplo: agregar otro alimento, quitar algo o corregir cantidades).

Resultado actual:
${JSON.stringify(previousResult)}

Ajuste solicitado por el usuario:
"${adjustmentNote.trim()}"

Perfil del usuario:
- Objetivo Fit: ${goalDescription(profile.goal)}
- Restricciones: ${restrictionsText}
- Alergias o ingredientes a evitar: ${avoidancesText}

Recalcula de forma realista todos los macros, el Fit Score, el veredicto, los alimentos detectados (si aplica), alertas y recomendación aplicando exactamente el ajuste pedido.
Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "productName": "string",
  "brandOrType": "string",
  "fitScore": number (0 a 100),
  "verdict": "apto" | "moderar" | "evitar",
  "verdictSummary": "string (máx 2 frases claras)",
  "macros": {
    "servingSize": "string",
    "calories": number,
    "proteinGrams": number,
    "carbsGrams": number,
    "sugarGrams": number,
    "fatGrams": number,
    "sodiumMg": number
  },
  "detectedItems": ["string"],
  "alerts": [
    { "ingredient": "string", "severity": "high" | "medium", "reason": "string" }
  ],
  "positives": ["string"],
  "fitRecommendation": "string"
}`;

  const payload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
    },
  };

  const MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
  ];

  let res: { status: number; body: string } | null = null;
  for (const model of MODELS) {
    res = await postJsonIpv4(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      payload
    );
    if (res.status >= 200 && res.status < 300) break;
    if (res.status !== 503 && res.status !== 429) break;
  }

  if (!res || res.status < 200 || res.status >= 300) {
    if (res?.status === 503 || res?.status === 429) {
      throw new Error(
        'Gemini está con alta demanda temporal en este momento. Intenta de nuevo en unos segundos.'
      );
    }
    throw new Error(`Gemini error (${res?.status ?? 500}): ${res?.body ?? ''}`);
  }

  const data = JSON.parse(res.body) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!raw) {
    throw new Error('Gemini no devolvió contenido analizable.');
  }

  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  return JSON.parse(cleaned) as LabelAnalysisResult;
}
