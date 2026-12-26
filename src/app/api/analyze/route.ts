import { NextRequest, NextResponse } from 'next/server';
import {
  adjustAnalysisWithGemini,
  analyzeImageWithGemini,
} from '@/lib/gemini-vision';
import { SAMPLE_PRESETS } from '@/lib/sample-scans';
import {
  AnalyzeResponse,
  FitProfile,
  LabelAnalysisResult,
  PantryAnalysisResult,
  ScanMode,
} from '@/lib/types';

interface AnalyzeRequestBody {
  scanMode?: ScanMode;
  sampleId?: string;
  imageDataUrl?: string;
  userNote?: string;
  previousResult?: LabelAnalysisResult;
  adjustmentNote?: string;
  profile?: FitProfile;
}

const DEFAULT_PROFILE: FitProfile = {
  goal: 'cut',
  restrictions: ['Bajo en Azúcar', 'Alto en Proteína'],
  dailyCalorieTarget: 2100,
  dailyProteinTarget: 150,
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AnalyzeRequestBody;
    const scanMode: ScanMode =
      body.scanMode === 'pantry'
        ? 'pantry'
        : body.scanMode === 'meal'
        ? 'meal'
        : 'label';
    const profile = body.profile ?? DEFAULT_PROFILE;

    // 1. Sample preset evaluation (instant interactive demo)
    if (body.sampleId) {
      const preset = SAMPLE_PRESETS.find((p) => p.id === body.sampleId);
      if (!preset) {
        return NextResponse.json(
          { error: 'Ejemplo no encontrado.' },
          { status: 404 }
        );
      }

      if (
        (preset.scanMode === 'label' || preset.scanMode === 'meal') &&
        preset.evaluateLabel
      ) {
        const res: AnalyzeResponse = {
          scanMode: preset.scanMode,
          engine: 'demo',
          labelResult: preset.evaluateLabel(profile),
        };
        return NextResponse.json(res);
      }

      if (preset.scanMode === 'pantry' && preset.evaluatePantry) {
        const res: AnalyzeResponse = {
          scanMode: 'pantry',
          engine: 'demo',
          pantryResult: preset.evaluatePantry(profile),
        };
        return NextResponse.json(res);
      }
    }

    // 1b. Text-based adjustment of an existing label/meal result
    if (body.previousResult && body.adjustmentNote?.trim()) {
      const adjustMode: 'label' | 'meal' =
        scanMode === 'meal' ? 'meal' : 'label';
      if (process.env.GEMINI_API_KEY) {
        const adjusted = await adjustAnalysisWithGemini(
          adjustMode,
          body.previousResult,
          body.adjustmentNote,
          profile
        );
        const res: AnalyzeResponse = {
          scanMode: adjustMode,
          engine: 'gemini-vision',
          labelResult: adjusted,
        };
        return NextResponse.json(res);
      }

      const res: AnalyzeResponse = {
        scanMode: adjustMode,
        engine: 'demo',
        labelResult: {
          ...body.previousResult,
          verdictSummary: `${body.previousResult.verdictSummary} (Ajuste "${body.adjustmentNote.trim()}" aplicado en Modo Demo; agrega GEMINI_API_KEY para recálculo real).`,
          detectedItems: [
            ...(body.previousResult.detectedItems ?? []),
            body.adjustmentNote.trim(),
          ],
        },
      };
      return NextResponse.json(res);
    }

    // 2. Real uploaded / camera photo
    if (!body.imageDataUrl) {
      return NextResponse.json(
        { error: 'Captura una foto o selecciona un ejemplo para analizar.' },
        { status: 400 }
      );
    }

    if (process.env.GEMINI_API_KEY) {
      const parsed = await analyzeImageWithGemini(
        scanMode,
        body.imageDataUrl,
        profile,
        body.userNote
      );
      const response: AnalyzeResponse =
        scanMode === 'label' || scanMode === 'meal'
          ? {
              scanMode,
              engine: 'gemini-vision',
              labelResult: parsed as LabelAnalysisResult,
            }
          : {
              scanMode: 'pantry',
              engine: 'gemini-vision',
              pantryResult: parsed as PantryAnalysisResult,
            };
      return NextResponse.json(response);
    }

    // 3. Graceful Demo fallback when GEMINI_API_KEY is not configured yet
    const fallbackPreset =
      scanMode === 'pantry'
        ? SAMPLE_PRESETS[2]
        : scanMode === 'meal'
        ? SAMPLE_PRESETS[3] ?? SAMPLE_PRESETS[0]
        : SAMPLE_PRESETS[0];
    const response: AnalyzeResponse =
      scanMode === 'label' || scanMode === 'meal'
        ? {
            scanMode,
            engine: 'demo',
            labelResult: {
              ...fallbackPreset.evaluateLabel!(profile),
              productName:
                scanMode === 'meal'
                  ? 'Plato Escaneado (Modo Demo)'
                  : 'Producto Escaneado (Modo Demo)',
              verdictSummary:
                'Análisis simulado en Modo Demo. Agrega GEMINI_API_KEY en .env.local para analizar fotos reales.',
            },
          }
        : {
            scanMode: 'pantry',
            engine: 'demo',
            pantryResult: {
              ...fallbackPreset.evaluatePantry!(profile),
              summary:
                'Recetas generadas en Modo Demo. Agrega GEMINI_API_KEY para reconocimiento real de los alimentos en tu foto.',
            },
          };

    return NextResponse.json(response);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error analizando la imagen.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
