import { scheduleSchema } from './schema';
import type { ScheduleMatch } from './types';

export const CODE_PATTERN = /^FBL[MW]TEAM11-+[A-Z0-9-]+$/;

/** Kickoff instant ascending, then match code. Plain comparison: no locale dependency. */
export function compareByKickoff(
  a: { kickoff: string; code: string },
  b: { kickoff: string; code: string },
): number {
  const diff = Date.parse(a.kickoff) - Date.parse(b.kickoff);
  if (diff !== 0) return diff;
  return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
}

export function parseSchedule(raw: unknown) {
  const { schedules } = scheduleSchema.parse(raw);
  const matches: ScheduleMatch[] = [];
  const skipped: { code: string; reason: string }[] = [];
  const seen = new Set<string>();

  for (const unit of schedules) {
    const { code } = unit;
    const skip = (reason: string) => skipped.push({ code, reason });

    if (!CODE_PATTERN.test(code)) {
      skip('not a football match code');
      continue;
    }
    const sides = [...(unit.start ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const [home, away] = sides.map((s) => s.participant?.name);
    if (sides.length !== 2 || !home || !away) {
      skip('does not have two teams (for example a victory ceremony)');
      continue;
    }
    if (!unit.startDate || Number.isNaN(Date.parse(unit.startDate))) {
      skip('missing or invalid kickoff time');
      continue;
    }
    if (seen.has(code)) {
      skip('duplicate match code');
      continue;
    }
    seen.add(code);
    matches.push({
      code,
      gender: code[3] === 'M' ? 'men' : 'women',
      kickoff: unit.startDate,
      status: unit.status?.code ?? 'UNKNOWN',
      home,
      away,
    });
  }

  matches.sort(compareByKickoff);
  return { matches, skipped };
}
