// Downloads the official feeds into data/snapshot (raw, unmodified).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { detailUrl, fetchText, scheduleUrl, SNAPSHOT_DIR } from '../src/lib/feeds';
import { mapLimit } from '../src/lib/load';
import { parseSchedule } from '../src/lib/normalize';

async function main() {
  await mkdir(path.join(SNAPSHOT_DIR, 'matches'), { recursive: true });
  const schedule = await fetchText(scheduleUrl());
  const { matches } = parseSchedule(JSON.parse(schedule));
  const files = await mapLimit(matches, 4, async (m) => ({ code: m.code, text: await fetchText(detailUrl(m.code)) }));
  // Written only after every download succeeded, so a failed run leaves no half snapshot.
  for (const f of files) await writeFile(path.join(SNAPSHOT_DIR, 'matches', `${f.code}.json`), f.text);
  await writeFile(path.join(SNAPSHOT_DIR, 'schedule.json'), schedule);
  console.log(`Saved schedule and ${files.length} match feeds to ${SNAPSHOT_DIR}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  console.error('If the site refuses scripted requests, use scripts/browser-snapshot.js (see README).');
  process.exit(1);
});
