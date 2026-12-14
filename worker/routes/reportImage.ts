// POST /api/report-image: a "Report a problem" from an outfit card becomes a GitHub issue.
// The token stays on the server. Needs GITHUB_TOKEN (fine-grained, Issues: read & write on the
// repo) and GITHUB_REPO ("owner/name").
//
// Signed-in accounts only, at most REPORTS_PER_DAY each and SITE_REPORTS_PER_DAY in all, so the
// owner's token can't be used to flood the repo; the free text can't carry links (see issueFor).

import { issueFor, parseReport } from '../../src/client/imageReport.js';
import { currentUser } from '../auth.js';
import { setting, type Env } from '../env.js';
import { signedImagePath } from '../imageLink.js';
import { redis } from '../redis.js';

const REPORTS_PER_DAY = 10;
const SITE_REPORTS_PER_DAY = 100;

export async function postReportImage(request: Request, env: Env): Promise<Response> {
  const token = setting(env, 'GITHUB_TOKEN');
  const repo = setting(env, 'GITHUB_REPO');
  if (!token || !repo) return Response.json({ error: 'Reporting is not set up on this site yet.' }, { status: 503 });
  const imageSecret = setting(env, 'IMAGE_LINK_SECRET');
  const db = redis(env);
  const user = await currentUser(db, request);
  if (!db || !user) return Response.json({ error: 'Sign in to report a problem.' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Report must be JSON' }, { status: 400 });
  }
  const report = parseReport(body);
  if (typeof report === 'string') return Response.json({ error: report }, { status: 400 });

  // Counted only for well-formed reports, so a typo doesn't use one up
  const day = new Date().toISOString().slice(0, 10);
  const counts = await db.pipeline([
    ['INCR', `report:${day}:u:${user.id}`],
    ['EXPIRE', `report:${day}:u:${user.id}`, 86_400, 'NX'],
    ['INCR', `report:${day}:site`],
    ['EXPIRE', `report:${day}:site`, 86_400, 'NX'],
  ]);
  if (Number(counts[0]) > REPORTS_PER_DAY || Number(counts[2]) > SITE_REPORTS_PER_DAY) {
    return Response.json({ error: "Thanks! That's a lot of reports today. Please try again tomorrow." }, { status: 429 });
  }

  const gh = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'myfashioninspo-report',
    },
    // The report's outfit already passed the same validation as images, so it can be signed into a
    // link that re-renders the reported picture (from the cache when it's there)
    body: JSON.stringify(issueFor(report, imageSecret ? `${new URL(request.url).origin}${signedImagePath(report.image, imageSecret)}` : null)),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!gh?.ok) {
    // Detail goes to the logs; the visitor gets a plain message
    console.error('GitHub issue create failed', gh?.status, await gh?.text().catch(() => ''));
    return Response.json({ error: "Couldn't save the report. Please try again later." }, { status: 502 });
  }
  const created = (await gh.json()) as { number: number };
  return Response.json({ ok: true, issue: created.number });
}
