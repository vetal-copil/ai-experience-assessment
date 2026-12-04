import { buildEndpoint } from './endpoint';
import type { MatchRecord } from './types';

/**
 * Responses of a fake FootyScores API for trying out the comparison. Matches are answered with the
 * generated data, except three deliberate defects (in output order) so that every outcome is visible.
 */
export function buildMockApi(matches: MatchRecord[], template: string, clean = false) {
  const responses = new Map<string, unknown>(); // an endpoint that is absent answers 404
  const defects: { endpoint: string; defect: string }[] = [];

  matches.forEach((match, index) => {
    const endpoint = buildEndpoint(template, match);
    const body = structuredClone(match.expected);
    if (!clean && index === 1) {
      body.score.home = (body.score.home ?? 0) + 1;
      defects.push({ endpoint, defect: 'wrong home score (expect: fail)' });
    } else if (!clean && index === 2) {
      delete (body.venue as { city?: string | null }).city;
      defects.push({ endpoint, defect: 'venue.city missing (expect: fail)' });
    } else if (!clean && index === 3) {
      defects.push({ endpoint, defect: 'HTTP 404 (expect: error)' });
      return;
    }
    responses.set(endpoint, body);
  });

  return { responses, defects };
}
