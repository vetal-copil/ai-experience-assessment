import { NextResponse } from 'next/server';
import { loadDataset, type Mode } from '../../../lib/load';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get('mode');
  const mode: Mode = requested === 'live' || requested === 'snapshot' ? requested : 'auto';
  try {
    return NextResponse.json(await loadDataset(mode));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
