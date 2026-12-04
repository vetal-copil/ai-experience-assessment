// HAND-WRITTEN fixtures that follow the feed structure. Teams are real names, players are invented.
// They are not copies of official data.
export const CODE = 'FBLWTEAM11------------GPB-000400--';

const unit = (code: string, startDate: string, home?: string, away?: string) => ({
  code,
  startDate,
  status: { code: 'FINISHED' },
  ...(home && away
    ? { start: [{ sortOrder: 2, participant: { name: away } }, { sortOrder: 1, participant: { name: home } }] }
    : {}),
});

export const schedule = () => ({
  schedules: [
    unit('FBLWTEAM11------------VICTMEDAL---', '2024-08-10T19:00:00+02:00'),
    unit(CODE, '2024-07-28T19:00:00+02:00', 'Australia', 'Zambia'),
    unit('FBLMTEAM11------------GPB-000200--', '2024-07-24T17:00:00+02:00', 'Spain', 'Japan'),
    unit('FBLMTEAM11------------GPB-000100--', '2024-07-24T17:00:00+02:00', 'France', 'Guinea'),
    unit('SWMM100MFR------------FNL-000100--', '2024-07-31T20:00:00+02:00', 'A', 'B'),
  ],
});

const side = (teamName: string, teamCode: string, homeAway: 'HOME' | 'AWAY', prefix: string) => ({
  teamCode,
  participant: { name: teamName },
  eventUnitEntries: [
    { eue_code: 'HOME_AWAY', eue_value: homeAway },
    { eue_code: 'FORMATION', eue_value: '4-3-3' },
  ],
  teamCoaches: [
    { function: { functionCode: 'AST_COA', description: 'Assistant Coach' }, coach: { givenName: 'Ann', familyName: 'Assistant' } },
    { function: { functionCode: 'COACH', description: 'Head Coach' }, coach: { givenName: 'Hana', familyName: `${prefix}coach` } },
  ],
  teamAthletes: Array.from({ length: 13 }, (_, i) => ({
    order: i + 1,
    bib: String(i + 1),
    participantCode: `${prefix}${i + 1}`,
    athlete: { givenName: 'Player', familyName: `${prefix}${i + 1}`, TVName: 'IGNORED' },
    eventUnitEntries: [
      ...(i < 11 ? [{ eue_code: 'STARTER', eue_value: 'Y' }] : []),
      { eue_code: 'POSITION', eue_value: i === 0 ? 'GK' : 'MF', eue_pos: '1' },
      { eue_code: 'POSITION', eue_value: 'D03', eue_pos: '2' },
    ],
  })),
});

export const goal = (
  order: number, period: string, action: string, when: string, team: string, scorer: string, assist?: string,
) => ({
  pbpa_id: `id${order}`,
  pbpa_order: order,
  pbpa_period: period,
  pbpa_Action: action,
  pbpa_When: when,
  pbpa_Result: 'GOAL',
  competitors: [
    {
      pbpc_code: team,
      athletes: [
        { pbpat_code: scorer, ...(action === 'OG' ? {} : { pbpat_role: 'SCR' }) },
        ...(assist ? [{ pbpat_code: assist, pbpat_role: 'ASSIST' }] : []),
      ],
    },
  ],
});

const period = (code: string, home: number, away: number) => ({
  p_code: code,
  home: { score: String(home) },
  away: { score: String(away) },
});

export const detail = () => ({
  results: {
    schedule: {
      startDate: '2024-07-28T19:00:00+02:00',
      status: { code: 'FINISHED' },
      venue: { description: 'Nice Stadium' },
      location: { longDescription: 'Nice Stadium, Nice' },
    },
    eventUnit: { description: "Women's Group B" },
    periods: [period('H1', 1, 1), period('H2', 3, 2), period('TOT', 3, 2)],
    playByPlay: [
      {
        subcode: 'H2',
        actions: [
          goal(20015, 'H2', 'OG', "58'", 'ZAM', 'z4'),
          goal(20022, 'H2', 'FRD', "65'", 'AUS', 'a7'),
          goal(20051, 'H2', 'PEN', "90' +8", 'ZAM', 'z9'),
          { pbpa_id: 'var', pbpa_order: 20017, pbpa_period: 'H2', pbpa_Action: 'VAR', pbpa_When: "60'", pbpa_Result: 'CHECK_GOAL_FOUL' },
        ],
      },
      {
        subcode: 'H1',
        actions: [
          goal(10007, 'H1', 'SHOT', "45' +1", 'AUS', 'a9', 'a7'),
          goal(10002, 'H1', 'SHOT', "1'", 'ZAM', 'z9'),
        ],
      },
    ],
    items: [side('Zambia', 'ZAM', 'AWAY', 'z'), side('Australia', 'AUS', 'HOME', 'a')],
  },
});
