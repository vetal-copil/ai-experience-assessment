import { detailSchema, type Correction, type FeedAction, type FeedPerson, type FeedTeam } from './schema';
import type { ExpectedMatch, GoalType, Lineup, Player, Scorer, ScheduleMatch } from './types';

export const COMPETITION = { name: 'Olympic Games Paris 2024', season: '2024' };

const GOAL_TYPES: Record<string, GoalType> = {
  SHOT: 'open_play', // the feed does not distinguish headers
  PEN: 'penalty',
  FRD: 'free_kick',
  OG: 'own_goal',
};

const PERIOD_ORDER = ['H1', 'H2', 'ET-H1', 'ET-H2'];

/** Used only when the location string carries no ", City" suffix. */
const VENUE_CITY: Record<string, string> = {
  'Parc des Princes': 'Paris',
  'La Beaujoire Stadium': 'Nantes',
  'Geoffroy-Guichard Stadium': 'Saint-Etienne',
  'Bordeaux Stadium': 'Bordeaux',
  'Marseille Stadium': 'Marseille',
  'Nice Stadium': 'Nice',
  'Lyon Stadium': 'Lyon',
};

function personName(p: FeedPerson): string {
  const full = [p.givenName, p.familyName].filter(Boolean).join(' ');
  return full || p.TVName || p.name || 'Unknown';
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** "21'" -> 21, "90' +8" -> 98 */
export function parseMinute(when: string | undefined): number | null {
  const m = /^\s*(\d+)\s*'?\s*(?:\+\s*(\d+))?/.exec(when ?? '');
  return m ? Number(m[1]) + Number(m[2] ?? 0) : null;
}

const teamEntry = (t: FeedTeam, code: string) =>
  t.eventUnitEntries?.find((e) => e.eue_code === code)?.eue_value;

function toLineup(t: FeedTeam, warnings: string[]): Lineup {
  const name = t.participant.name;
  const startingXI: Player[] = [];
  const bench: Player[] = [];

  const athletes = [...(t.teamAthletes ?? [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || Number(a.bib) - Number(b.bib),
  );
  for (const a of athletes) {
    const matchPosition = a.eventUnitEntries?.find(
      (e) => e.eue_code === 'POSITION' && (e.eue_pos ?? '1') === '1',
    )?.eue_value;
    const squadPosition = a.athlete.registeredEvents
      ?.flatMap((r) => r.eventEntries ?? [])
      .find((e) => e.ee_code === 'POSITION')?.ee_value;
    const starter = a.eventUnitEntries?.some((e) => e.eue_code === 'STARTER' && e.eue_value === 'Y');
    (starter ? startingXI : bench).push({
      name: personName(a.athlete),
      number: toNumber(a.bib),
      position: matchPosition ?? squadPosition ?? null,
    });
  }

  const withRole = (code: string, description: RegExp) =>
    t.teamCoaches?.find(
      (c) => c.function?.functionCode === code || description.test(c.function?.description ?? ''),
    );
  // A stand-in coach counts only when no head coach is listed (Canada women).
  const head = withRole('COACH', /^head coach$/i) ?? withRole('SI_COA', /^stand-in coach$/i);
  const formation = teamEntry(t, 'FORMATION') ?? null;

  if (startingXI.length !== 11) warnings.push(`${name}: ${startingXI.length} starters instead of 11`);
  if (!formation) warnings.push(`${name}: formation missing`);
  if (!head) warnings.push(`${name}: head coach missing`);

  return { team: name, formation, coach: head ? personName(head.coach) : null, startingXI, bench };
}

export function buildExpected(match: ScheduleMatch, raw: unknown, correction?: Correction) {
  const { results } = detailSchema.parse(raw);
  const warnings: string[] = [];

  let home = results.items.find((t) => teamEntry(t, 'HOME_AWAY') === 'HOME');
  let away = results.items.find((t) => teamEntry(t, 'HOME_AWAY') === 'AWAY');
  if (!home || !away) {
    warnings.push('HOME_AWAY marker missing; used feed order');
    [home, away] = [...results.items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }
  if (home.participant.name !== match.home || away.participant.name !== match.away) {
    warnings.push('team names or home/away differ between schedule and match feeds');
  }

  const detailStart = results.schedule?.startDate;
  if (detailStart && Date.parse(detailStart) !== Date.parse(match.kickoff)) {
    warnings.push(`kickoff differs: schedule ${match.kickoff}, match feed ${detailStart}`);
  }

  const periods = new Map((results.periods ?? []).map((p) => [p.p_code, p]));
  const score = (code: string, side: 'home' | 'away') => toNumber(periods.get(code)?.[side]?.score);
  const finalScore = { home: score('TOT', 'home'), away: score('TOT', 'away') };
  const halfTime = { home: score('H1', 'home'), away: score('H1', 'away') };
  if (finalScore.home === null || finalScore.away === null) warnings.push('final score missing');
  if (halfTime.home === null || halfTime.away === null) warnings.push('half-time score missing');

  const sourceStatus = results.schedule?.status?.code ?? match.status;
  let status = sourceStatus;
  if (sourceStatus === 'FINISHED') {
    status = periods.has('PSO') ? 'PEN' : periods.has('ET-H1') || periods.has('ET-H2') ? 'AET' : 'FT';
  } else {
    warnings.push(`match status is ${sourceStatus}, not FINISHED`);
  }

  const players = new Map<string, string>();
  for (const t of results.items) {
    for (const a of t.teamAthletes ?? []) players.set(a.participantCode, personName(a.athlete));
  }

  // Shoot-out kicks are not goals in the match score, so PSO is left out.
  const goals = new Map<string, FeedAction & { period: string }>();
  for (const block of results.playByPlay ?? []) {
    for (const a of block.actions ?? []) {
      const period = a.pbpa_period ?? block.subcode ?? '';
      if (a.pbpa_Result !== 'GOAL' || period === 'PSO') continue;
      goals.set(a.pbpa_id ?? `${period}-${a.pbpa_order}-${a.pbpa_When}`, { ...a, period });
    }
  }
  const tally = { home: 0, away: 0 };
  const timed: { period: number; minute: number; order: number; scorer: Scorer }[] = [];
  for (const goal of goals.values()) {
    const competitor = goal.competitors?.[0];
    const actingSide =
      competitor?.pbpc_code === home.teamCode ? 'home' : competitor?.pbpc_code === away.teamCode ? 'away' : null;
    if (!competitor || !actingSide) {
      warnings.push(`goal at ${goal.pbpa_When}: team not identified`);
      continue;
    }
    let type = GOAL_TYPES[goal.pbpa_Action ?? ''];
    if (!type) {
      warnings.push(`goal at ${goal.pbpa_When}: unknown action "${goal.pbpa_Action}", treated as open play`);
      type = 'open_play';
    }
    // For an own goal the feed names the player's own team; the goal counts for the opponent.
    const credited = type === 'own_goal' ? (actingSide === 'home' ? 'away' : 'home') : actingSide;
    tally[credited] += 1;

    const athletes = competitor.athletes ?? [];
    const scorer = athletes.find((x) => x.pbpat_role === 'SCR') ?? athletes[0];
    const assist = athletes.find((x) => x.pbpat_role === 'ASSIST');
    const lookup = (code: string | undefined) => (code ? players.get(code) : undefined);
    const player = lookup(scorer?.pbpat_code);
    if (!player) warnings.push(`goal at ${goal.pbpa_When}: scorer not found in lineups`);
    const assistName = lookup(assist?.pbpat_code);

    const minute = parseMinute(goal.pbpa_When);
    timed.push({
      period: PERIOD_ORDER.indexOf(goal.period),
      minute: minute ?? 0,
      order: goal.pbpa_order ?? 0,
      scorer: {
        team: (credited === 'home' ? home : away).participant.name,
        player: player ?? 'Unknown',
        minute,
        ...(assistName ? { assist: assistName } : {}),
        type,
      },
    });
  }

  // Corrections only fill a shortfall, so they stop applying if the feed is ever completed.
  let added = 0;
  for (const g of correction?.goals ?? []) {
    const team = g.side === 'home' ? home : away;
    const opponent = g.side === 'home' ? away : home;
    const final = finalScore[g.side];
    const present = timed.some((t) => t.scorer.team === team.participant.name && t.minute === g.minute);
    if (present || final === null || tally[g.side] >= final) continue;

    // Names still come from the official lineups; an own-goal scorer plays for the opponent.
    const lineup = (g.type === 'own_goal' ? opponent : team).teamAthletes ?? [];
    const byBib = (bib: number) => {
      const found = lineup.find((a) => Number(a.bib) === bib);
      return found ? personName(found.athlete) : undefined;
    };
    const player = byBib(g.scorerBib);
    const assist = g.assistBib === undefined ? undefined : byBib(g.assistBib);
    if (!player || (g.assistBib !== undefined && !assist)) {
      warnings.push(`correction for minute ${g.minute}: shirt number not found in the lineup`);
      continue;
    }
    tally[g.side] += 1;
    added += 1;
    timed.push({
      period: PERIOD_ORDER.indexOf(g.period),
      minute: g.minute,
      order: 0,
      scorer: {
        team: team.participant.name,
        player,
        minute: g.minute,
        ...(assist ? { assist } : {}),
        type: g.type,
      },
    });
  }
  if (added) {
    warnings.push(
      `${added} goal(s) missing from the official play-by-play were added from data/corrections.json (source: ${correction!.source})`,
    );
  }
  const scorers = timed
    .sort((a, b) => a.period - b.period || a.minute - b.minute || a.order - b.order)
    .map((t) => t.scorer);

  for (const side of ['home', 'away'] as const) {
    if (finalScore[side] !== null && finalScore[side] !== tally[side]) {
      warnings.push(`${side} score is ${finalScore[side]} but ${tally[side]} goal events were found`);
    }
  }

  const venueName = results.schedule?.venue?.description ?? null;
  const location = results.schedule?.location?.longDescription ?? '';
  const city = location.includes(',')
    ? location.slice(location.lastIndexOf(',') + 1).trim()
    : (VENUE_CITY[venueName ?? ''] ?? null);
  if (!venueName) warnings.push('venue missing');
  if (!city) warnings.push('city missing');

  const round = results.eventUnit?.description ?? null;
  if (!round) warnings.push('round missing');

  const expected: ExpectedMatch = {
    competition: { ...COMPETITION, round },
    venue: { name: venueName, city },
    kickoff: match.kickoff,
    status,
    teams: { home: home.participant.name, away: away.participant.name },
    score: { ...finalScore, halfTime },
    scorers,
    lineups: { home: toLineup(home, warnings), away: toLineup(away, warnings) },
  };
  return { expected, warnings };
}
