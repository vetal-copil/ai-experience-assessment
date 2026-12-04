import type { MatchRecord } from './types';

export const DEFAULT_TEMPLATE = '/api/v1/matches/{date}/{gender}/{home}-vs-{away}';
export const PLACEHOLDERS = ['date', 'gender', 'home', 'away', 'code'] as const;

export const ORDERING = 'kickoff instant ascending, then match code ascending';

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function templateError(template: string): string | null {
  if (!template.startsWith('/') || template.startsWith('//')) return 'Template must start with a single "/"';
  for (const [, name] of template.matchAll(/\{([^}]*)\}/g)) {
    if (!(PLACEHOLDERS as readonly string[]).includes(name)) return `Unknown placeholder {${name}}`;
  }
  return null;
}

export function buildEndpoint(template: string, record: MatchRecord): string {
  const { kickoff, teams } = record.expected;
  const values: Record<string, string> = {
    date: kickoff.slice(0, 10), // local date at the venue, no time-zone conversion
    gender: record.gender,
    home: slugify(teams.home),
    away: slugify(teams.away),
    code: record.sourceId,
  };
  return template.replace(/\{([^}]*)\}/g, (all, name: string) => values[name] ?? all);
}

export function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const v of values) (seen.has(v) ? repeated : seen).add(v);
  return [...repeated];
}

/** No timestamps or source flags: identical data gives identical bytes. */
export function buildExport(matches: MatchRecord[], template: string) {
  return {
    competition: 'Olympic Games Paris 2024 - Football',
    endpointTemplate: template,
    ordering: ORDERING,
    matchCount: matches.length,
    matches: matches.map((m) => ({
      sourceId: m.sourceId,
      endpoint: buildEndpoint(template, m),
      expected: m.expected,
    })),
  };
}
