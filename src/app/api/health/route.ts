// ============================================================
// API ROUTE: /api/health
// Quick health check for MongoDB connectivity
// ============================================================

import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';

export async function GET() {
  try {
    await connectToDatabase();
    return NextResponse.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json(
      { status: 'error', database: 'disconnected', message: 'MongoDB unavailable' },
      { status: 503 }
    );
  }
}
