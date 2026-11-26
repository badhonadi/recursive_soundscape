// ============================================================
// API ROUTE: /api/compositions
// GET: list compositions | POST: create composition
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, Composition } from '@/lib/db';
import type { ApiResponse } from '@/types';

function getSessionId(req: NextRequest): string {
  return req.cookies.get('sessionId')?.value ?? req.headers.get('x-session-id') ?? 'anonymous';
}

function isDatabaseUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; message?: string };
  const msg = err.message ?? '';
  const name = err.name ?? '';
  return (
    name.includes('Mongo') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('timed out') ||
    msg.includes('ENOTFOUND')
  );
}

export async function GET(req: NextRequest) {
  try {
    await connectToDatabase();
    const sessionId = getSessionId(req);
    const { searchParams } = new URL(req.url);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') ?? '20') || 20));
    const skip = Math.max(0, parseInt(searchParams.get('skip') ?? '0') || 0);

    const compositions = await Composition.find({ sessionId })
      .select('-__v')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip)
      .lean();

    // Avoid redundant countDocuments query when all matching docs fit in this page
    const total = (skip === 0 && compositions.length < limit)
      ? compositions.length
      : await Composition.countDocuments({ sessionId });

    return NextResponse.json({
      success: true,
      data: { compositions, total },
    } satisfies ApiResponse<{ compositions: unknown[]; total: number }>);
  } catch (error) {
    console.error('GET /api/compositions error:', error);
    const isDatabaseError = isDatabaseUnavailable(error);
    return NextResponse.json(
      {
        success: false,
        error: isDatabaseError
          ? 'Database unavailable. Please ensure MongoDB is running.'
          : 'Failed to retrieve compositions.',
      } satisfies ApiResponse<never>,
      { status: isDatabaseError ? 503 : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectToDatabase();
    const sessionId = getSessionId(req);
    const body = await req.json();

    // Validate required fields
    const { title, algorithm, recursionParameters, musicalParameters } = body;
    if (!title || !algorithm || !recursionParameters || !musicalParameters) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: title, algorithm, recursionParameters, musicalParameters' } satisfies ApiResponse<never>,
        { status: 400 }
      );
    }

    // Sanitize
    const sanitizedTitle = String(title).slice(0, 120).trim();
    if (!sanitizedTitle) {
      return NextResponse.json(
        { success: false, error: 'Title cannot be empty' } satisfies ApiResponse<never>,
        { status: 400 }
      );
    }

    const composition = await Composition.create({
      title: sanitizedTitle,
      algorithm: String(algorithm),
      recursionParameters: {
        depth: Number(recursionParameters.depth) || 6,
        branchingFactor: Number(recursionParameters.branchingFactor) || 2,
        seed: Number(recursionParameters.seed) || 42,
        complexity: Number(recursionParameters.complexity) || 0.5,
        variation: Number(recursionParameters.variation) || 0.2,
        angle: Number(recursionParameters.angle) || 30,
      },
      musicalParameters: {
        key: String(musicalParameters.key || 'C'),
        scale: String(musicalParameters.scale || 'pentatonic-major'),
        tempo: Number(musicalParameters.tempo) || 72,
        duration: Number(musicalParameters.duration) || 60,
        ambientFrequency: Number(musicalParameters.ambientFrequency) || 110,
      },
      visualizationSettings: body.visualizationSettings ?? {
        colorScheme: 'aurora',
        showParticles: true,
        animationSpeed: 1,
      },
      audioMetadata: body.audioMetadata ?? {},
      sessionId,
    });

    return NextResponse.json(
      { success: true, data: composition, message: 'Composition saved successfully' } satisfies ApiResponse<unknown>,
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/compositions error:', error);
    const isDatabaseError = isDatabaseUnavailable(error);
    return NextResponse.json(
      {
        success: false,
        error: isDatabaseError
          ? 'Database unavailable. Please ensure MongoDB is running.'
          : 'Failed to save composition.',
      } satisfies ApiResponse<never>,
      { status: isDatabaseError ? 503 : 500 }
    );
  }
}
