# FootyScores QA reference builder

Web app that builds the expected FootyScores API response and endpoint path for every football match of
Paris 2024, exports them as JSON, and compares them with a tested API.

![Match list with comparison results](docs/overview.png)

![Inspecting a failed match: differences, expected response and source data](docs/inspect.png)

*The screenshots show invented sample data and the mock API, not official results.*

## Run

Requires Node.js 22.12 or newer.

```bash
npm install
npm run snapshot   # recommended: save the official feeds to data/snapshot/
npm run verify     # check the snapshot: 58 matches, no failures, no duplicate endpoints
npm run dev        # http://localhost:3000
```

Quality checks: `npm test`, `npm run typecheck`.

Behind an HTTP proxy, Node ignores `HTTPS_PROXY` unless you also set `NODE_USE_ENV_PROXY=1` (recent Node versions).

### If the site refuses scripted requests

1. Open https://stacy.olympics.com/en/paris-2024/competition-schedule in a browser.
2. Paste `scripts/browser-snapshot.js` into the DevTools console. It downloads `footy-bundle.json`.
3. Run `npm run import-bundle -- path/to/footy-bundle.json`, then `npm run verify`.

## Deploy

**Node server**

```bash
npm ci && npm run build
COMPARE_ALLOWED_ORIGINS=https://api.example.com npm start
```

**Vercel:** import the repository (no extra configuration) and set `COMPARE_ALLOWED_ORIGINS`.
Commit `data/snapshot/` first, so the app still works if the host cannot reach the feeds.
Loading 59 feeds must fit within the function time limit of your plan.

| Variable | Meaning |
| --- | --- |
| `COMPARE_ALLOWED_ORIGINS` | Comma-separated origins the comparison may call. Required in production. In `npm run dev`, localhost is allowed when unset. |

## How data is retrieved and parsed

The schedule page is a JavaScript app, so the app reads the JSON feeds behind it instead of scraping HTML.
These feeds are not a documented public API and may change.

| Feed | Used for |
| --- | --- |
| `/OG2024/data/SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json` | List of matches, kickoff time |
| `/OG2024/data/RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult={code}~lang=ENG.json` | Score, goals, lineups, venue, round |

* Only codes starting with `FBL[MW]TEAM11` and having two named teams are matches. Other entries, such as
  victory ceremonies, are skipped and listed in the UI with the reason.
* Feeds are validated with zod (`src/lib/schema.ts`).
* Source modes: live, snapshot, or live with snapshot fallback. The fallback replaces the whole dataset;
  sources are never mixed.
* Export and comparison are disabled if the schedule does not list exactly 58 matches or any match fails to
  load. Failed matches are listed.

## Ordering and determinism

Matches are sorted by kickoff instant ascending, then by match code ascending. Goals are sorted by period,
minute and feed sequence number; players by feed order. The export has no timestamps, so the same input and
endpoint template give the same bytes.

## Endpoint and export format

`example.json` is a response body and defines no URL. **Assumption:** the endpoint path is

```
/api/v1/matches/{date}/{gender}/{home}-vs-{away}
```

The template can be changed in the UI (`{date} {gender} {home} {away} {code}`); duplicate results block export.

```json
{
  "competition": "Olympic Games Paris 2024 - Football",
  "endpointTemplate": "...",
  "ordering": "...",
  "matchCount": 58,
  "matches": [{ "sourceId": "...", "endpoint": "...", "expected": { "...": "same structure as example.json" } }]
}
```

## Assumptions about missing or inconsistent data

| Topic | Rule |
| --- | --- |
| `competition` | name `Olympic Games Paris 2024`, season `2024`, round from the feed (it includes Men's/Women's) |
| `kickoff` | Scheduled start from the schedule feed with its original offset. A different time in the match feed raises a warning |
| `status` | `FT`, `AET` (extra time) or `PEN` (shoot-out). Any other source status is passed through with a warning |
| `score` | Final score including extra time, excluding the shoot-out. `example.json` has no field for shoot-out results |
| `minute` | Stoppage time is added: `45' +1` becomes `46`. This can equal a second-half minute |
| Goal `type` | `open_play`, `penalty`, `free_kick`, `own_goal`. The last two extend the values in the example. **Headers cannot be detected**, so a headed goal is `open_play` |
| Own goals | `team` is the side credited with the goal; `player` is who scored it |
| `assist` | Omitted when there is none, as in the example |
| Names | Given name plus family name |
| `coach` | Head coach; if none is listed, the stand-in coach (Canada women) |
| `position` | The feed's `GK`/`DF`/`MF`/`FW`, not detailed roles such as `RB` |
| `venue.city` | Text after the last comma of the location, otherwise a fixed venue list, otherwise `null` |
| Missing values | `null` (or `Unknown` for an unidentified scorer) with a warning shown in the UI |

A warning is also raised when goal events do not add up to the final score or a team does not have 11 starters.

## Corrections to the official data

`data/corrections.json` fills goals that the official play-by-play lacks. It is the only data not taken from
the official feeds, and each use raises a warning with the source link.

| Match | Problem | Added | Source |
| --- | --- | --- | --- |
| USA 3:0 Guinea (`GPA-000600`, men) | Only the 75' goal is in the play-by-play | 14' free kick, 31' with assist | U.S. Soccer match report |

Players are referenced by shirt number, so names still come from the official lineups. A correction applies
only while the feed has fewer goals than the score. To use official data alone, set the file to `{}`; the
match then keeps one scorer and a warning.

## API comparison

Enter the tested API's base URL and select **Compare all**. For each match the server requests
`baseUrl + endpoint` and compares the JSON: key order is ignored, array order matters. Results are pass,
fail (with differing paths) or error (HTTP status, timeout, invalid JSON). Redirects are not followed.

### Try it with the mock API

There is a local stand-in for the tested API, built from `data/snapshot/` (run `npm run snapshot` first).

```bash
npm run mock-api   # terminal 1, http://localhost:4000
npm run dev        # terminal 2, http://localhost:3000
```

In the app choose **Snapshot only**, select **Load and generate**, enter `http://localhost:4000` and select
**Compare all**. The mock has three deliberate defects (the 2nd, 3rd and 4th match in output order: wrong
score, missing city, HTTP 404), so the expected result is 55 passed, 2 failed, 1 error. It prints the
affected endpoints on start.

* `npm run mock-api -- --clean` serves every match without defects.
* `npm run mock-api -- --template "/api/{code}"` matches a changed endpoint template.
* `MOCK_PORT` changes the port. With `npm start`, set `COMPARE_ALLOWED_ORIGINS=http://localhost:4000`.

The mock is generated from the same data as the expected values. It demonstrates the comparison; it says
nothing about whether that data is correct.

## Testing status

Unit tests use hand-written fixtures that follow the feed structure (`tests/fixtures.ts`). `npm run verify`
checks completeness and internal consistency of the official data, not the correctness of every field:
spot-check several matches, including one with a shoot-out and one with an own goal.
