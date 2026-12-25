import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    geminiVision: Boolean(process.env.GEMINI_API_KEY),
  });
}
