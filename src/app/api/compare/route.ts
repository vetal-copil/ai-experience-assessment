import { NextResponse } from 'next/server';
import { z } from 'zod';
import { diffJson } from '../../../lib/compare';
import { mapLimit } from '../../../lib/load';

export const maxDuration = 60;

const body = z.object({
  baseUrl: z.url({ protocol: /^https?$/ }),
  items: z
    .array(z.object({ endpoint: z.string().regex(/^\/(?!\/)/), expected: z.unknown() }))
    .min(1)
    .max(100),
});

// The server makes these requests, so targets are allow-listed to prevent SSRF.
function isAllowed(url: URL): boolean {
  const listed = (process.env.COMPARE_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (listed.length) return listed.includes(url.origin);
  return process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(url.hostname);
}

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid base URL or request' }, { status: 400 });

  const base = parsed.data.baseUrl.replace(/\/+$/, '');
  if (!isAllowed(new URL(base))) {
    return NextResponse.json(
      { error: `Origin ${new URL(base).origin} is not allowed. Add it to COMPARE_ALLOWED_ORIGINS.` },
      { status: 403 },
    );
  }

  const results = await mapLimit(parsed.data.items, 5, async ({ endpoint, expected }) => {
    try {
      const url = new URL(base + endpoint);
      if (!isAllowed(url)) throw new Error('Origin not allowed');
      const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), cache: 'no-store' });
      if (!res.ok) return { endpoint, outcome: 'error' as const, message: `HTTP ${res.status}`, differences: [] };
      const differences = diffJson(expected, await res.json());
      return { endpoint, outcome: differences.length ? ('fail' as const) : ('pass' as const), differences };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Request failed';
      return { endpoint, outcome: 'error' as const, message, differences: [] };
    }
  });
  return NextResponse.json({ results });
}
