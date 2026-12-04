export type Gender = 'men' | 'women';

export interface ScheduleMatch {
  code: string;
  gender: Gender;
  kickoff: string;
  status: string;
  home: string;
  away: string;
}

export interface Player {
  name: string;
  number: number | null;
  position: string | null;
}

export interface Lineup {
  team: string;
  formation: string | null;
  coach: string | null;
  startingXI: Player[];
  bench: Player[];
}

export type GoalType = 'open_play' | 'penalty' | 'free_kick' | 'own_goal';

export interface Scorer {
  team: string;
  player: string;
  minute: number | null;
  assist?: string;
  type: GoalType;
}

/** Mirrors example.json key for key. */
export interface ExpectedMatch {
  competition: { name: string; season: string; round: string | null };
  venue: { name: string | null; city: string | null };
  kickoff: string;
  status: string;
  teams: { home: string; away: string };
  score: {
    home: number | null;
    away: number | null;
    halfTime: { home: number | null; away: number | null };
  };
  scorers: Scorer[];
  lineups: { home: Lineup; away: Lineup };
}

export interface MatchRecord {
  sourceId: string;
  gender: Gender;
  expected: ExpectedMatch;
  warnings: string[];
}

export interface Dataset {
  source: 'live' | 'snapshot';
  fallbackReason?: string;
  scheduledCount: number;
  matches: MatchRecord[];
  skipped: { code: string; reason: string }[];
  errors: { code: string; message: string }[];
}
