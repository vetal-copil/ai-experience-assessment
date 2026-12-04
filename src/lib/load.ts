import correctionsFile from '../../data/corrections.json';
import { buildExpected } from './expected';
import { liveReader, snapshotReader, type Reader } from './feeds';
import { parseSchedule } from './normalize';
import { correctionsSchema } from './schema';
import type { Dataset, MatchRecord } from './types';

export const corrections = correctionsSchema.parse(correctionsFile);

export async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await run(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function loadFrom(reader: Reader): Promise<Dataset> {
  const { matches: scheduled, skipped } = parseSchedule(await reader.schedule());
  const errors: Dataset['errors'] = [];

  // Results keep the schedule order regardless of which request finishes first.
  const records = await mapLimit(scheduled, 4, async (match): Promise<MatchRecord | null> => {
    try {
      const raw = await reader.detail(match.code);
      const { expected, warnings } = buildExpected(match, raw, corrections[match.code]);
      return { sourceId: match.code, gender: match.gender, expected, warnings };
    } catch (error) {
      errors.push({ code: match.code, message: message(error).slice(0, 300) });
      return null;
    }
  });

  errors.sort((a, b) => (a.code < b.code ? -1 : 1));
  return {
    source: reader.name,
    scheduledCount: scheduled.length,
    matches: records.filter((r): r is MatchRecord => r !== null),
    skipped,
    errors,
  };
}

export type Mode = 'auto' | 'live' | 'snapshot';

/** "auto" uses live feeds and switches to the snapshot as a whole; sources are never mixed. */
export async function loadDataset(mode: Mode): Promise<Dataset> {
  if (mode === 'snapshot') return loadFrom(snapshotReader);
  if (mode === 'live') return loadFrom(liveReader);

  let live: Dataset | null = null;
  let reason: string;
  try {
    live = await loadFrom(liveReader);
    if (live.errors.length === 0) return live;
    reason = `${live.errors.length} live match feeds failed: ${live.errors[0].message}`;
  } catch (error) {
    reason = message(error);
  }
  try {
    return { ...(await loadFrom(snapshotReader)), fallbackReason: reason };
  } catch {
    if (live) return live;
    throw new Error(`Live feeds failed (${reason}) and no snapshot is available. Run "npm run snapshot".`);
  }
}
