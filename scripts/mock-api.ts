// A local stand-in for the tested API, built from data/snapshot.
// Usage: npm run mock-api [-- --clean] [-- --template "/api/{code}"]      Port: MOCK_PORT (default 4000)
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { buildEndpoint, DEFAULT_TEMPLATE, duplicates, templateError } from '../src/lib/endpoint';
import { snapshotReader } from '../src/lib/feeds';
import { loadFrom } from '../src/lib/load';
import { buildMockApi } from '../src/lib/mock';

async function main() {
  const { values } = parseArgs({
    options: { clean: { type: 'boolean', default: false }, template: { type: 'string', default: DEFAULT_TEMPLATE } },
  });
  const invalid = templateError(values.template);
  if (invalid) throw new Error(invalid);

  const data = await loadFrom(snapshotReader).catch((error: NodeJS.ErrnoException) => {
    throw error.code === 'ENOENT' ? new Error('No snapshot found. Run "npm run snapshot" first.') : error;
  });
  if (data.errors.length) throw new Error(`${data.errors.length} matches failed to load. Run "npm run verify".`);
  if (duplicates(data.matches.map((m) => buildEndpoint(values.template, m))).length) {
    throw new Error('The template gives duplicate endpoints');
  }

  const { responses, defects } = buildMockApi(data.matches, values.template, values.clean);
  const port = Number(process.env.MOCK_PORT ?? 4000);

  const server = createServer((req, res) => {
    const body = responses.get(req.url ?? '');
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body ?? { error: 'Not found' }));
  });
  server.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Mock API for ${data.matches.length} matches: http://localhost:${port}`);
    for (const d of defects) console.log(`  deliberate defect: ${d.endpoint}  ${d.defect}`);
    if (!defects.length) console.log('  no deliberate defects: every match should pass');
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
