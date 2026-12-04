'use client';

import { Fragment, useMemo, useState } from 'react';
import type { Difference } from '../lib/compare';
import { buildEndpoint, buildExport, DEFAULT_TEMPLATE, duplicates, ORDERING, PLACEHOLDERS, templateError } from '../lib/endpoint';
import type { Dataset, MatchRecord } from '../lib/types';

type Load = { state: 'empty' } | { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: Dataset };
type Result = { endpoint: string; outcome: 'pass' | 'fail' | 'error'; message?: string; differences: Difference[] };

const EXPECTED_MATCHES = 58;

async function readResponse<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error ?? `Request failed with HTTP ${res.status}`);
  return json as T;
}

export default function Page() {
  const [load, setLoad] = useState<Load>({ state: 'empty' });
  const [mode, setMode] = useState('auto');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [gender, setGender] = useState('all');
  const [search, setSearch] = useState('');
  const [warningsOnly, setWarningsOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [baseUrl, setBaseUrl] = useState('');
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [results, setResults] = useState<Record<string, Result>>({});

  const data = load.state === 'ready' ? load.data : null;
  const invalid = templateError(template);
  const repeated = useMemo(
    () => (data && !invalid ? duplicates(data.matches.map((m) => buildEndpoint(template, m))) : []),
    [data, template, invalid],
  );
  // Reference data must cover the whole tournament, otherwise nothing is exported.
  const complete =
    !!data && data.scheduledCount === EXPECTED_MATCHES && data.errors.length === 0 && !invalid && repeated.length === 0;

  const visible = (data?.matches ?? []).filter((m) => {
    const text = `${m.expected.teams.home} ${m.expected.teams.away} ${m.expected.kickoff} ${m.expected.competition.round}`;
    return (
      (gender === 'all' || m.gender === gender) &&
      (!warningsOnly || m.warnings.length > 0) &&
      text.toLowerCase().includes(search.trim().toLowerCase())
    );
  });

  async function generate() {
    setLoad({ state: 'loading' });
    setOpen(null);
    setSources({});
    setResults({});
    try {
      const next = await readResponse<Dataset>(await fetch(`/api/matches?mode=${mode}`));
      setLoad({ state: 'ready', data: next });
    } catch (error) {
      setLoad({ state: 'error', message: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  async function toggle(match: MatchRecord) {
    const code = match.sourceId;
    if (open === code) return setOpen(null);
    setOpen(code);
    if (sources[code] || !data) return;
    try {
      const json = await readResponse<unknown>(await fetch(`/api/source?code=${code}&source=${data.source}`));
      setSources((s) => ({ ...s, [code]: JSON.stringify(json, null, 2) }));
    } catch (error) {
      setSources((s) => ({ ...s, [code]: `Could not load source data: ${(error as Error).message}` }));
    }
  }

  function download() {
    if (!data) return;
    const json = JSON.stringify(buildExport(data.matches, template), null, 2) + '\n';
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'paris-2024-football-expected.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function compare() {
    if (!data) return;
    setComparing(true);
    setCompareError('');
    setResults({});
    try {
      const items = buildExport(data.matches, template).matches.map(({ endpoint, expected }) => ({ endpoint, expected }));
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, items }),
      });
      const json = await readResponse<{ results: Result[] }>(res);
      setResults(Object.fromEntries(json.results.map((r) => [r.endpoint, r])));
    } catch (error) {
      setCompareError((error as Error).message);
    } finally {
      setComparing(false);
    }
  }

  const outcomes = Object.values(results);
  const count = (o: Result['outcome']) => outcomes.filter((r) => r.outcome === o).length;

  return (
    <main>
      <h1>FootyScores QA reference builder</h1>
      <p className="muted">Paris 2024 Olympic football. Order: {ORDERING}. Times are local to the venue.</p>

      <div className="panel row">
        <label>Data source
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="auto">Live, snapshot as fallback</option>
            <option value="live">Live only</option>
            <option value="snapshot">Snapshot only</option>
          </select>
        </label>
        <label>Endpoint template ({PLACEHOLDERS.map((p) => `{${p}}`).join(' ')})
          <input className="wide" value={template} onChange={(e) => { setTemplate(e.target.value); setResults({}); }} />
        </label>
        <button className="primary" onClick={generate} disabled={load.state === 'loading'}>
          {load.state === 'loading' ? 'Loading…' : 'Load and generate'}
        </button>
        <button onClick={download} disabled={!complete}>Export JSON</button>
      </div>
      {invalid && <div className="panel error" role="alert">{invalid}</div>}

      {load.state === 'empty' && <div className="panel muted">No data yet. Select “Load and generate”.</div>}
      {load.state === 'loading' && <div className="panel" role="status">Downloading the schedule and match feeds…</div>}
      {load.state === 'error' && (
        <div className="panel error" role="alert">
          <p>{load.message}</p>
          <button onClick={generate}>Retry</button>
        </div>
      )}

      {data && (
        <>
          <div className="panel">
            <p>
              <strong>{data.matches.length} of {data.scheduledCount}</strong> scheduled matches generated
              {' '}(men {data.matches.filter((m) => m.gender === 'men').length}, women {data.matches.filter((m) => m.gender === 'women').length}),
              {' '}source: {data.source}
            </p>
            {data.fallbackReason && <p className="warning">Using the snapshot because live loading failed: {data.fallbackReason}</p>}
            {data.scheduledCount !== EXPECTED_MATCHES && <p className="fail" role="alert">Export is disabled: the tournament has {EXPECTED_MATCHES} matches, but the schedule lists {data.scheduledCount}.</p>}
            {data.errors.length > 0 && (
              <div className="fail" role="alert">
                <p>Export is disabled: {data.errors.length} matches failed to load.</p>
                {data.errors.slice(0, 5).map((e) => <p key={e.code}><code>{e.code}</code> {e.message}</p>)}
              </div>
            )}
            {repeated.length > 0 && <p className="fail">Export is disabled: the template gives duplicate endpoints, for example <code>{repeated[0]}</code></p>}
            {data.skipped.length > 0 && (
              <details>
                <summary>{data.skipped.length} schedule entries skipped</summary>
                {data.skipped.map((s) => <p key={s.code}><code>{s.code}</code> {s.reason}</p>)}
              </details>
            )}
          </div>

          <div className="panel row">
            <label>Tested API base URL
              <input className="wide" placeholder="http://localhost:4000" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </label>
            <button onClick={compare} disabled={!complete || !baseUrl || comparing}>{comparing ? 'Comparing…' : 'Compare all'}</button>
            {outcomes.length > 0 && (
              <span role="status"><span className="pass">{count('pass')} passed</span>, <span className="fail">{count('fail')} failed</span>, <span className="err">{count('error')} {count('error') === 1 ? 'error' : 'errors'}</span></span>
            )}
            {compareError && <span className="fail" role="alert">{compareError}</span>}
          </div>

          <div className="panel row">
            <label>Tournament
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="all">All</option><option value="men">Men</option><option value="women">Women</option>
              </select>
            </label>
            <label>Search team, date or round<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            <button onClick={() => setWarningsOnly(!warningsOnly)} aria-pressed={warningsOnly}>
              {warningsOnly ? 'Show all matches' : 'Only with warnings'}
            </button>
          </div>

          <div className="panel scroll">
            {visible.length === 0 ? <p className="muted">No matches fit these filters.</p> : (
              <table>
                <thead><tr><th>Kickoff</th><th>Round</th><th>Match</th><th>Score</th><th>Endpoint</th><th>Checks</th><th /></tr></thead>
                <tbody>
                  {visible.map((m) => {
                    const { expected: x } = m;
                    const endpoint = invalid ? '' : buildEndpoint(template, m);
                    const result = results[endpoint];
                    return (
                      <Fragment key={m.sourceId}>
                        <tr>
                          <td>{x.kickoff.slice(0, 10)} {x.kickoff.slice(11, 16)}</td>
                          <td>{x.competition.round ?? '—'}</td>
                          <td>{x.teams.home} – {x.teams.away}</td>
                          <td>{x.score.home ?? '?'}:{x.score.away ?? '?'} {x.status !== 'FT' && x.status}</td>
                          <td><code>{endpoint}</code></td>
                          <td>
                            {m.warnings.length > 0 && <div className="warning">{m.warnings.length} warning(s)</div>}
                            {result && <div className={result.outcome === 'error' ? 'err' : result.outcome}>{result.outcome}</div>}
                          </td>
                          <td><button onClick={() => toggle(m)} aria-expanded={open === m.sourceId}>{open === m.sourceId ? 'Hide' : 'Inspect'}</button></td>
                        </tr>
                        {open === m.sourceId && (
                          <tr>
                            <td colSpan={7}>
                              <p>Match code: <code>{m.sourceId}</code></p>
                              {m.warnings.map((w) => <p key={w} className="warning">{w}</p>)}
                              {result?.message && <p className="fail">{result.message}</p>}
                              {result && result.differences.length > 0 && <pre>{JSON.stringify(result.differences, null, 2)}</pre>}
                              <div className="columns">
                                <div><strong>Expected response</strong><pre>{JSON.stringify(x, null, 2)}</pre></div>
                                <div><strong>Source data</strong><pre>{sources[m.sourceId] ?? 'Loading…'}</pre></div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </main>
  );
}
