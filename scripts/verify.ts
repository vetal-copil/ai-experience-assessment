// Checks the snapshot end to end. Exit code 1 on missing, failed or duplicate matches.
import { buildEndpoint, DEFAULT_TEMPLATE, duplicates } from '../src/lib/endpoint';
import { snapshotReader } from '../src/lib/feeds';
import { loadFrom } from '../src/lib/load';

async function main() {
  const data = await loadFrom(snapshotReader);
  const men = data.matches.filter((m) => m.gender === 'men').length;
  const women = data.matches.length - men;
  const repeated = duplicates(data.matches.map((m) => buildEndpoint(DEFAULT_TEMPLATE, m)));

  console.log(`Matches: ${data.matches.length} (men ${men}, women ${women}); expected 58 (32 + 26)`);
  for (const s of data.skipped) console.log(`skipped ${s.code}: ${s.reason}`);
  for (const e of data.errors) console.log(`ERROR ${e.code}: ${e.message}`);
  for (const d of repeated) console.log(`DUPLICATE ${d}`);
  for (const m of data.matches) for (const w of m.warnings) console.log(`warning ${m.sourceId}: ${w}`);

  if (men !== 32 || women !== 26 || data.errors.length || repeated.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
