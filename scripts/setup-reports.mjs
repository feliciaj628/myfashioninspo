// Turns on "Report a problem": walks through creating a GitHub token, checks it, saves it to
// .dev.vars (local) and Cloudflare (live site), then offers to deploy.
//
//   node scripts/setup-reports.mjs
//
// Plain Node, so it runs in PowerShell, cmd or any terminal without bash.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const REPO = 'feliciaj628/myfashioninspo';
const STAGES = 4;
const color = process.stdout.isTTY ? (code) => (s) => `\x1b[${code}m${s}\x1b[0m` : () => (s) => s;
const bold = color(1), dim = color(2), green = color(32), yellow = color(33), blue = color(34);
const todo = [];
let stageNo = 0;

// One line reader for every prompt. Readline echoes what's typed through `echo`, which drops it
// while `muted`, so a pasted token never shows on screen.
let muted = false;
const echo = new Writable({
  write(chunk, _enc, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
echo.isTTY = process.stdout.isTTY;
echo.columns = process.stdout.columns;
const rl = createInterface({ input: process.stdin, output: echo, terminal: !!process.stdin.isTTY });
const queued = [];
const waiting = [];
rl.on('line', (line) => (waiting.length ? waiting.shift()(line) : queued.push(line)));
rl.on('close', () => waiting.splice(0).forEach((w) => w(null)));
/** Prints `prompt` and resolves with the next line typed (trimmed) */
function readLine(prompt, secret = false) {
  process.stdout.write(prompt);
  muted = secret;
  return new Promise((resolve) => {
    const take = (line) => {
      muted = false;
      if (secret) process.stdout.write('\n');
      if (line === null) {
        console.log('\n  Stopped (no more input).');
        process.exit(1);
      }
      resolve(line.trim());
    };
    if (queued.length) take(queued.shift());
    else waiting.push(take);
  });
}
const pause = (q = 'Press Enter to continue') => readLine(`  ${dim(q)} `);
const confirm = async (q) => /^y/i.test(await readLine(`  ${yellow(`? ${q} [y/N]`)} `));
const askSecret = (q) => readLine(`  ${bold(q)} `, true);
const say = (s = '') => console.log(`  ${s}`);
const step = (s) => console.log(`  ${blue('•')} ${s}`);
const warn = (s) => console.log(`  ${yellow(`⚠ ${s}`)}`);
const stage = (name) => {
  if (process.stdout.isTTY) console.clear();
  console.log(`\n${bold(blue(`▸ Stage ${++stageNo}/${STAGES} · ${name}`))}`);
};

function openUrl(url) {
  say(`${green('↗ opening')} ${url}`);
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => warn(`Couldn't open a browser; visit it yourself: ${url}`)).unref();
}

/** Sets KEY=value in .dev.vars, replacing an existing line */
function writeDevVar(key, value) {
  const lines = existsSync('.dev.vars') ? readFileSync('.dev.vars', 'utf8').split(/\r?\n/) : [];
  const kept = lines.filter((l) => !l.startsWith(`${key}=`));
  while (kept.length && kept.at(-1) === '') kept.pop();
  writeFileSync('.dev.vars', [...kept, `${key}=${value}`, ''].join('\n'));
  say(`${green('✓ saved')} ${key} → .dev.vars`);
}

if (!existsSync('wrangler.jsonc')) {
  console.log('Run this from the MyFashionInspo project folder (the one with wrangler.jsonc).');
  process.exit(1);
}

if (process.stdout.isTTY) console.clear();
console.log(`\n  ${bold(blue("Turn on the 'Report a problem' button"))}\n  ${dim(`${STAGES} stages · Ctrl-C stops any time`)}\n`);
await pause('Ready? Press Enter');

stage('Create a GitHub token');
say('The site needs a key that lets it open issues on your repo (and nothing else).');
openUrl('https://github.com/settings/personal-access-tokens/new');
step('Sign in to GitHub if asked.');
step('Token name: MyFashionInspo reports');
step("Expiration: pick the longest option (or 'No expiration').");
step("Repository access: choose 'Only select repositories', then pick myfashioninspo.");
step("Permissions: click 'Add permissions' (or open Repository permissions), choose 'Issues', set it to 'Read and write'.");
step("Click 'Generate token' at the bottom, then copy the token (it starts with github_pat_).");
say(dim('GitHub shows the token only once, so keep that tab open until this is done.'));
let token = await askSecret('Paste the token here and press Enter (it stays hidden):');
while (!/^(github_pat_|ghp_)/.test(token)) {
  warn("That doesn't look like a GitHub token (it should start with github_pat_).");
  token = await askSecret('Paste it again:');
}

stage('Check the token works');
say('Asking GitHub what this token can do...');
const gh = (path, init = {}) =>
  fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'myfashioninspo-setup', 'content-type': 'application/json' },
  });
const fail = (...lines) => {
  for (const l of lines) warn(l);
  warn('Then run this again: node scripts/setup-reports.mjs');
  process.exit(1);
};
// 1. Is it a real, current token at all?
const me = await gh('/user');
if (me.status === 401) {
  fail(
    `GitHub doesn't recognise this token (got ${token.length} characters, ending in …${token.slice(-4)}).`,
    'A fine-grained token is about 93 characters. If yours is shorter, part of it was cut off when copying.',
    "GitHub only shows a token once: if that tab is closed, click 'Regenerate token' on it (or make a new one) and copy it with the copy button.",
  );
}
const owner = me.ok ? (await me.json()).login : null;
if (owner) say(`Token belongs to GitHub account: ${bold(owner)}`);
// 2. Can it see the repo? The repo is private, so it must be picked under 'Only select repositories'.
const repo = await gh(`/repos/${REPO}`);
if (!repo.ok) {
  fail(
    `The token works, but it can't see ${REPO} (GitHub answered ${repo.status}).`,
    owner && owner.toLowerCase() !== REPO.split('/')[0]
      ? `It was made on the account "${owner}", but the repo belongs to "${REPO.split('/')[0]}". Sign in to GitHub as ${REPO.split('/')[0]} and make the token there.`
      : "Edit the token on GitHub: under 'Repository access' choose 'Only select repositories' and pick myfashioninspo, then save.",
    "Also check 'Resource owner' at the top of the token page is your own account.",
  );
}
// 3. Can it open issues? An empty issue is rejected as invalid (422) only when the token may
// create issues; without the permission GitHub refuses first (403). Nothing gets created.
const probe = await gh(`/repos/${REPO}/issues`, { method: 'POST', body: '{}' });
if (probe.status === 403 || probe.status === 404) {
  fail(
    "The token can see the repo but isn't allowed to open issues.",
    "Edit the token on GitHub: under Permissions → Repository permissions, set 'Issues' to 'Read and write', then save. The token itself stays the same, so paste the same one when you re-run.",
  );
}
if (probe.status !== 422) fail(`Unexpected answer from GitHub when checking issue access: ${probe.status} ${(await probe.text()).slice(0, 200)}`);
say(green('✓ GitHub accepted the token, it can see the repo, and it can open issues.'));
await pause();

stage('Save the token for local testing');
say('This lets the button work on your computer too (npm run dev).');
writeDevVar('GITHUB_TOKEN', token);
if (!/^GITHUB_REPO=/m.test(readFileSync('.dev.vars', 'utf8'))) writeDevVar('GITHUB_REPO', REPO);
say(dim(".dev.vars is never uploaded to GitHub (it's in .gitignore)."));
await pause();

stage('Put the token on the live site and deploy');
say("Cloudflare keeps it as a hidden setting; it's never in the code or visible to visitors.");
if (await confirm('Save the token to Cloudflare now?')) {
  const put = spawnSync('npx wrangler secret put GITHUB_TOKEN', { input: token, stdio: ['pipe', 'inherit', 'inherit'], shell: true });
  if (put.status !== 0) {
    warn('That failed. If it says you are not logged in, run  npx wrangler login  and then this again.');
    todo.push('npx wrangler secret put GITHUB_TOKEN');
  }
} else todo.push('npx wrangler secret put GITHUB_TOKEN');
say();
say('Deploying publishes everything you have changed, including the new outfit rules.');
if (await confirm('Deploy now (npm run deploy)?')) {
  const deploy = spawnSync('npm run deploy', { stdio: 'inherit', shell: true });
  if (deploy.status !== 0) todo.push('npm run deploy (it failed above; send me the error)');
} else todo.push('npm run deploy');

rl.removeAllListeners('close');
rl.close();
console.log(`\n  ${bold(green('✓ Done'))}`);
if (todo.length) {
  warn('Still to do by hand:');
  for (const t of todo) say(`  - ${t}`);
}
say("Try it: open myfashioninspo.com, generate a look, click 'Report a problem' under the photo.");
say(`Reports show up at https://github.com/${REPO}/issues`);
console.log();
