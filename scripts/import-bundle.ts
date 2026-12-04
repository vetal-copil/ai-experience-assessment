import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SNAPSHOT_DIR } from '../src/lib/feeds';
import { CODE_PATTERN } from '../src/lib/normalize';

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npm run import-bundle -- path/to/footy-bundle.json');
  const bundle = JSON.parse(await readFile(file, 'utf8'));
  await mkdir(path.join(SNAPSHOT_DIR, 'matches'), { recursive: true });
  let count = 0;
  for (const [code, detail] of Object.entries(bundle.matches)) {
    if (!CODE_PATTERN.test(code)) throw new Error(`Unexpected match code: ${code}`);
    await writeFile(path.join(SNAPSHOT_DIR, 'matches', `${code}.json`), JSON.stringify(detail));
    count++;
  }
  await writeFile(path.join(SNAPSHOT_DIR, 'schedule.json'), JSON.stringify(bundle.schedule));
  console.log(`Imported schedule and ${count} match feeds`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
