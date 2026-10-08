// POST /api/report-image: a "Report a problem" from an outfit card becomes a GitHub issue.
// The token stays on the server. Needs GITHUB_TOKEN (fine-grained, Issues: read & write on the
// repo) and GITHUB_REPO ("owner/name").

import { issueFor, parseReport } from '../src/imageReport.js';

export async function POST(request: Request): Promise<Response> {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim();
  if (!token || !repo) return Response.json({ error: 'Reporting is not set up on this site yet.' }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Report must be JSON' }, { status: 400 });
  }
  const report = parseReport(body);
  if (typeof report === 'string') return Response.json({ error: report }, { status: 400 });

  const gh = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'myfashioninspo-report',
    },
    body: JSON.stringify(issueFor(report, new URL(request.url).origin)),
  });
  if (!gh.ok) {
    // Detail goes to the function logs; the visitor gets a plain message
    console.error('GitHub issue create failed', gh.status, await gh.text());
    return Response.json({ error: "Couldn't save the report. Please try again later." }, { status: 502 });
  }
  const created = (await gh.json()) as { number: number };
  return Response.json({ ok: true, issue: created.number });
}
