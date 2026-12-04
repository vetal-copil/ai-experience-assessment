import { z } from 'zod';

// Only the fields we read are declared; the feeds carry many more.
const entry = z.looseObject({
  eue_code: z.string(),
  eue_value: z.string().optional(),
  eue_pos: z.string().optional(),
});

const person = z.looseObject({
  name: z.string().optional(),
  TVName: z.string().optional(),
  givenName: z.string().optional(),
  familyName: z.string().optional(),
  registeredEvents: z
    .array(
      z.looseObject({
        eventEntries: z
          .array(z.looseObject({ ee_code: z.string(), ee_value: z.string().optional() }))
          .optional(),
      }),
    )
    .optional(),
});
export type FeedPerson = z.infer<typeof person>;

export const scheduleSchema = z.looseObject({
  schedules: z.array(
    z.looseObject({
      code: z.string(),
      startDate: z.string().optional(),
      status: z.looseObject({ code: z.string() }).optional(),
      start: z
        .array(
          z.looseObject({
            sortOrder: z.coerce.number().optional(),
            participant: z.looseObject({ name: z.string().optional() }).optional(),
          }),
        )
        .optional(),
    }),
  ),
});

const periodSide = z.looseObject({ score: z.string().optional() });

const action = z.looseObject({
  pbpa_id: z.string().optional(),
  pbpa_order: z.coerce.number().optional(),
  pbpa_period: z.string().optional(),
  pbpa_Action: z.string().optional(),
  pbpa_Result: z.string().optional(),
  pbpa_When: z.string().optional(),
  competitors: z
    .array(
      z.looseObject({
        pbpc_code: z.string(),
        athletes: z
          .array(z.looseObject({ pbpat_code: z.string(), pbpat_role: z.string().optional() }))
          .optional(),
      }),
    )
    .optional(),
});
export type FeedAction = z.infer<typeof action>;

const team = z.looseObject({
  sortOrder: z.coerce.number().optional(),
  teamCode: z.string(),
  participant: z.looseObject({ name: z.string() }),
  eventUnitEntries: z.array(entry).optional(),
  teamCoaches: z
    .array(
      z.looseObject({
        function: z
          .looseObject({ functionCode: z.string().optional(), description: z.string().optional() })
          .optional(),
        coach: person,
      }),
    )
    .optional(),
  teamAthletes: z
    .array(
      z.looseObject({
        order: z.coerce.number().optional(),
        bib: z.coerce.string().optional(),
        participantCode: z.string(),
        athlete: person,
        eventUnitEntries: z.array(entry).optional(),
      }),
    )
    .optional(),
});
export type FeedTeam = z.infer<typeof team>;

export const detailSchema = z.looseObject({
  results: z.looseObject({
    schedule: z
      .looseObject({
        startDate: z.string().optional(),
        status: z.looseObject({ code: z.string() }).optional(),
        venue: z.looseObject({ description: z.string().optional() }).optional(),
        location: z.looseObject({ longDescription: z.string().optional() }).optional(),
      })
      .optional(),
    eventUnit: z.looseObject({ description: z.string().optional() }).optional(),
    periods: z
      .array(
        z.looseObject({
          p_code: z.string(),
          home: periodSide.optional(),
          away: periodSide.optional(),
        }),
      )
      .optional(),
    playByPlay: z
      .array(z.looseObject({ subcode: z.string().optional(), actions: z.array(action).optional() }))
      .optional(),
    items: z.array(team).length(2),
  }),
});

/** data/corrections.json: goals that the official play-by-play lacks. Players are shirt numbers. */
export const correctionsSchema = z.record(
  z.string(),
  z.strictObject({
    reason: z.string(),
    source: z.url(),
    goals: z.array(
      z.strictObject({
        side: z.enum(['home', 'away']),
        period: z.enum(['H1', 'H2', 'ET-H1', 'ET-H2']),
        minute: z.number().int().positive(),
        type: z.enum(['open_play', 'penalty', 'free_kick', 'own_goal']),
        scorerBib: z.number().int(),
        assistBib: z.number().int().optional(),
      }),
    ),
  }),
);
export type Correction = z.infer<typeof correctionsSchema>[string];
