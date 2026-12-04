import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CODE_PATTERN } from './normalize';

export const FEED_BASE = 'https://stacy.olympics.com/OG2024/data';
export const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshot');

export const scheduleUrl = () => `${FEED_BASE}/SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json`;
export const detailUrl = (code: string) =>
  `${FEED_BASE}/RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=${code}~lang=ENG.json`;

export interface Reader {
  name: 'live' | 'snapshot';
  schedule(): Promise<unknown>;
  detail(code: string): Promise<unknown>;
}

export async function fetchText(url: string, attempts = 3): Promise<string> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'footyscores-qa/1.0' },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      });
      if (res.ok) return await res.text();
      last = new Error(`HTTP ${res.status} from ${url}`);
      if (res.status < 500 && res.status !== 429) break; // retrying will not help
    } catch (error) {
      // fetch() reports only "fetch failed"; the useful part is in the cause.
      const cause = (error as { cause?: { code?: string; message?: string } }).cause;
      const detail = cause?.code ?? cause?.message ?? (error as Error).message;
      last = new Error(`Could not fetch ${url}: ${detail}`);
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw last;
}

function assertCode(code: string) {
  if (!CODE_PATTERN.test(code)) throw new Error('Invalid match code');
}

export const liveReader: Reader = {
  name: 'live',
  schedule: async () => JSON.parse(await fetchText(scheduleUrl())),
  detail: async (code) => {
    assertCode(code);
    return JSON.parse(await fetchText(detailUrl(code)));
  },
};

const readJson = async (file: string) => JSON.parse(await readFile(file, 'utf8'));

export const snapshotReader: Reader = {
  name: 'snapshot',
  schedule: () => readJson(path.join(SNAPSHOT_DIR, 'schedule.json')),
  detail: async (code) => {
    assertCode(code);
    return readJson(path.join(SNAPSHOT_DIR, 'matches', `${code}.json`));
  },
};
