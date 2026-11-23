import { NextResponse } from 'next/server';
import { loadSession } from '@/lib/session';

export async function GET() {
  try {
    return NextResponse.json(await loadSession());
  } catch (error) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: 'Sitzung konnte nicht geladen werden' } },
      { status: 500 }
    );
  }
}
