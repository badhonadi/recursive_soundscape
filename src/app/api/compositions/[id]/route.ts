// ============================================================
// API ROUTE: /api/compositions/[id]
// GET: single | PUT: update | DELETE: delete
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, Composition } from '@/lib/db';
import mongoose from 'mongoose';
import type { ApiResponse } from '@/types';

function getSessionId(req: NextRequest): string {
  return req.cookies.get('sessionId')?.value ?? req.headers.get('x-session-id') ?? 'anonymous';
}

function isValidId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!isValidId(params.id)) {
      return NextResponse.json({ success: false, error: 'Invalid composition ID' } satisfies ApiResponse<never>, { status: 400 });
    }

    await connectToDatabase();
    const sessionId = getSessionId(req);

    const composition = await Composition.findOne({
      _id: params.id,
      sessionId,
    }).lean();

    if (!composition) {
      return NextResponse.json({ success: false, error: 'Composition not found' } satisfies ApiResponse<never>, { status: 404 });
    }

    return NextResponse.json({ success: true, data: composition } satisfies ApiResponse<unknown>);
  } catch (error) {
    console.error('GET /api/compositions/[id] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to retrieve composition' } satisfies ApiResponse<never>, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!isValidId(params.id)) {
      return NextResponse.json({ success: false, error: 'Invalid composition ID' } satisfies ApiResponse<never>, { status: 400 });
    }

    await connectToDatabase();
    const sessionId = getSessionId(req);
    const body = await req.json();

    // Only allow updating safe fields
    const allowedUpdates: Record<string, unknown> = {};
    if (body.title) allowedUpdates.title = String(body.title).slice(0, 120).trim();
    if (body.visualizationSettings) allowedUpdates.visualizationSettings = body.visualizationSettings;

    const composition = await Composition.findOneAndUpdate(
      { _id: params.id, sessionId },
      { $set: allowedUpdates },
      { new: true }
    ).lean();

    if (!composition) {
      return NextResponse.json({ success: false, error: 'Composition not found' } satisfies ApiResponse<never>, { status: 404 });
    }

    return NextResponse.json({ success: true, data: composition } satisfies ApiResponse<unknown>);
  } catch (error) {
    console.error('PUT /api/compositions/[id] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update composition' } satisfies ApiResponse<never>, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!isValidId(params.id)) {
      return NextResponse.json({ success: false, error: 'Invalid composition ID' } satisfies ApiResponse<never>, { status: 400 });
    }

    await connectToDatabase();
    const sessionId = getSessionId(req);

    const result = await Composition.deleteOne({ _id: params.id, sessionId });

    if (result.deletedCount === 0) {
      return NextResponse.json({ success: false, error: 'Composition not found' } satisfies ApiResponse<never>, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Composition deleted' } satisfies ApiResponse<never>);
  } catch (error) {
    console.error('DELETE /api/compositions/[id] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete composition' } satisfies ApiResponse<never>, { status: 500 });
  }
}
