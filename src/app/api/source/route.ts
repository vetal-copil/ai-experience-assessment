import { NextResponse } from 'next/server';
import { detailUrl, liveReader, scheduleUrl, snapshotReader } from '../../../lib/feeds';
import { corrections } from '../../../lib/load';
import { CODE_PATTERN } from '../../../lib/normalize';
import { scheduleSchema } from '../../../lib/schema';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get('code') ?? '';
  if (!CODE_PATTERN.test(code)) return NextResponse.json({ error: 'Invalid match code' }, { status: 400 });
  const reader = params.get('source') === 'snapshot' ? snapshotReader : liveReader;
  try {
    const [schedule, detail] = await Promise.all([reader.schedule(), reader.detail(code)]);
    return NextResponse.json({
      urls: { schedule: scheduleUrl(), match: detailUrl(code) },
      scheduleEntry: scheduleSchema.parse(schedule).schedules.find((s) => s.code === code) ?? null,
      correction: corrections[code] ?? null,
      matchFeed: detail,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
