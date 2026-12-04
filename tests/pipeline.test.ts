import { describe, expect, it } from 'vitest';
import example from '../example.json';
import { diffJson } from '../src/lib/compare';
import { buildEndpoint, buildExport, DEFAULT_TEMPLATE, slugify, templateError } from '../src/lib/endpoint';
import { buildExpected, parseMinute } from '../src/lib/expected';
import { corrections, loadFrom } from '../src/lib/load';
import { buildMockApi } from '../src/lib/mock';
import { parseSchedule } from '../src/lib/normalize';
import { CODE, detail, goal, schedule } from './fixtures';

const match = () => parseSchedule(schedule()).matches.find((m) => m.code === CODE)!;

describe('schedule', () => {
  it('keeps football matches only and reports everything skipped', () => {
    const { matches, skipped } = parseSchedule(schedule());
    expect(matches).toHaveLength(3);
    expect(skipped.map((s) => s.code.slice(0, 3)).sort()).toEqual(['FBL', 'SWM']);
  });

  it('orders by kickoff then code, whatever the input order', () => {
    const reversed = { schedules: [...schedule().schedules].reverse() };
    const codes = parseSchedule(reversed).matches.map((m) => m.code);
    expect(codes).toEqual(parseSchedule(schedule()).matches.map((m) => m.code));
    expect(codes[0]).toContain('GPB-000100');
    expect(codes[2]).toBe(CODE);
  });

  it('takes home and away from sortOrder', () => {
    expect(match()).toMatchObject({ home: 'Australia', away: 'Zambia', gender: 'women' });
  });
});

describe('expected response', () => {
  it('builds scores, venue and lineups without warnings', () => {
    const { expected, warnings } = buildExpected(match(), detail());
    expect(warnings).toEqual([]);
    expect(expected.status).toBe('FT');
    expect(expected.score).toEqual({ home: 3, away: 2, halfTime: { home: 1, away: 1 } });
    expect(expected.venue).toEqual({ name: 'Nice Stadium', city: 'Nice' });
    expect(expected.lineups.home).toMatchObject({ team: 'Australia', coach: 'Hana acoach', formation: '4-3-3' });
    expect(expected.lineups.home.startingXI).toHaveLength(11);
    expect(expected.lineups.home.bench).toHaveLength(2);
    expect(expected.lineups.home.startingXI[0]).toEqual({ name: 'Player a1', number: 1, position: 'GK' });
  });

  it('orders goals, ignores VAR, and credits own goals to the opponent', () => {
    const { scorers } = buildExpected(match(), detail()).expected;
    expect(scorers.map((s) => [s.minute, s.team, s.type])).toEqual([
      [1, 'Zambia', 'open_play'],
      [46, 'Australia', 'open_play'],
      [58, 'Australia', 'own_goal'],
      [65, 'Australia', 'free_kick'],
      [98, 'Zambia', 'penalty'],
    ]);
    expect(scorers[1].assist).toBe('Player a7');
    expect('assist' in scorers[0]).toBe(false);
  });

  it('marks shoot-outs as PEN and leaves their kicks out of the score', () => {
    const raw = detail();
    raw.results.periods.push({ p_code: 'PSO', home: { score: '3' }, away: { score: '2' } });
    raw.results.playByPlay.push({ subcode: 'PSO', actions: [goal(50001, 'PSO', 'PEN', '', 'AUS', 'a2')] });
    const { expected, warnings } = buildExpected(match(), raw);
    expect(expected.status).toBe('PEN');
    expect(expected.scorers).toHaveLength(5);
    expect(warnings).toEqual([]);
  });

  it('warns when goal events do not add up to the score', () => {
    const raw = detail();
    raw.results.playByPlay.pop();
    expect(buildExpected(match(), raw).warnings.join()).toContain('goal events');
  });

  it('uses a stand-in coach only when there is no head coach', () => {
    const raw = detail();
    for (const team of raw.results.items) {
      team.teamCoaches = [
        { function: { functionCode: 'SI_COA', description: 'Stand-in Coach' }, coach: { givenName: 'Sam', familyName: 'Standin' } },
      ];
    }
    const { expected, warnings } = buildExpected(match(), raw);
    expect(expected.lineups.home.coach).toBe('Sam Standin');
    expect(warnings).toEqual([]);
  });

  const correction = {
    reason: 'test',
    source: 'https://example.com/report',
    goals: [
      { side: 'home' as const, period: 'H1' as const, minute: 14, type: 'free_kick' as const, scorerBib: 9, assistBib: 7 },
    ],
  };

  it('fills a missing goal from a correction, in time order, and says so', () => {
    const raw = detail();
    const firstHalf = raw.results.playByPlay[1];
    firstHalf.actions = firstHalf.actions.filter((a) => a.pbpa_When === "1'"); // drop the home goal
    const { expected, warnings } = buildExpected(match(), raw, correction);
    expect(expected.scorers.map((s) => s.minute)).toEqual([1, 14, 58, 65, 98]);
    expect(expected.scorers[1]).toEqual({
      team: 'Australia', player: 'Player a9', minute: 14, assist: 'Player a7', type: 'free_kick',
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('https://example.com/report');
  });

  it('ignores a correction when the feed is already complete', () => {
    const { expected, warnings } = buildExpected(match(), detail(), correction);
    expect(expected.scorers).toHaveLength(5);
    expect(warnings).toEqual([]);
  });

  it('has a valid corrections file', () => {
    expect(Object.keys(corrections)).toContain('FBLMTEAM11------------GPA-000600--');
  });

  it('uses no key that example.json lacks', () => {
    const keys = (value: unknown, path = ''): string[] => {
      if (Array.isArray(value)) return value.flatMap((v) => keys(v, `${path}[]`));
      if (typeof value !== 'object' || value === null) return [];
      return Object.entries(value).flatMap(([k, v]) => [`${path}.${k}`, ...keys(v, `${path}.${k}`)]);
    };
    const mine = new Set(keys(buildExpected(match(), detail()).expected));
    expect([...mine].sort()).toEqual([...new Set(keys(example))].sort());
  });

  it('parses minutes', () => {
    expect([parseMinute("21'"), parseMinute("90' +8"), parseMinute(undefined)]).toEqual([21, 98, null]);
  });
});

describe('loading, endpoints and export', () => {
  const reader = (delay: (code: string) => number) => ({
    name: 'snapshot' as const,
    schedule: async () => schedule(),
    detail: async (code: string) => {
      await new Promise((r) => setTimeout(r, delay(code)));
      if (code !== CODE) throw new Error('not found');
      return detail();
    },
  });

  it('reports failed matches instead of dropping them silently', async () => {
    const data = await loadFrom(reader(() => 0));
    expect([data.scheduledCount, data.matches.length, data.errors.length]).toEqual([3, 1, 2]);
  });

  it('produces identical bytes regardless of response timing', async () => {
    const all = (delay: number) => ({ ...reader(() => 0), detail: async () => {
      await new Promise((r) => setTimeout(r, Math.random() * delay));
      return detail();
    } });
    const run = async () => JSON.stringify(buildExport((await loadFrom(all(10))).matches, DEFAULT_TEMPLATE));
    expect(await run()).toBe(await run());
  });

  it('builds readable endpoints', async () => {
    const [record] = (await loadFrom(reader(() => 0))).matches;
    expect(buildEndpoint(DEFAULT_TEMPLATE, record)).toBe('/api/v1/matches/2024-07-28/women/australia-vs-zambia');
    expect(slugify("Côte d'Ivoire")).toBe('cote-d-ivoire');
    expect(templateError('/x/{nope}')).toContain('Unknown');
    expect(templateError('//evil.example')).not.toBeNull();
  });
});

describe('comparison', () => {
  it('reports mismatched, missing and unexpected fields', () => {
    const diff = diffJson({ a: 1, b: [1, 2], c: 'x' }, { a: 2, b: [1], d: true });
    expect(diff.map((d) => `${d.kind} ${d.path}`)).toEqual([
      'mismatch $.a', 'missing $.b[1]', 'missing $.c', 'unexpected $.d',
    ]);
    expect(diffJson({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([]);
  });
});

describe('mock API', () => {
  const records = () => {
    const { expected } = buildExpected(match(), detail());
    return Array.from({ length: 5 }, (_, i) => ({ sourceId: `id-${i}`, gender: 'women' as const, expected, warnings: [] }));
  };
  const outcomes = (clean: boolean) => {
    const matches = records();
    const { responses } = buildMockApi(matches, '/m/{code}', clean);
    return matches.map((m) => {
      const body = responses.get(`/m/${m.sourceId}`);
      return body ? (diffJson(m.expected, body).length ? 'fail' : 'pass') : 'error';
    });
  };

  it('shows every outcome of the comparison', () => {
    expect(outcomes(false)).toEqual(['pass', 'fail', 'fail', 'error', 'pass']);
  });

  it('passes everything in clean mode', () => {
    expect(outcomes(true)).toEqual(Array(5).fill('pass'));
  });
});
