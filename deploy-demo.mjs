// Pull-based Windows deployment. Run this from a reviewed, trusted checkout.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join, resolve } from 'node:path';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { available, database } from './demo-db.mjs';

const repo = 'f2024-0671-MAK/FoodBridge';
const remote = 'https://github.com/' + repo + '.git';
const branch = 'feature/ci';
const owner = 'Sidrah-Naz';
const home = resolve(process.env.DEMO_HOME || 'E:/DevOps/demo');
const stateFile = join(home, 'versions.json');
const port = 3000;
const rollback = process.argv.includes('--rollback');
const offline = rollback || process.argv.includes('--offline');
const shaPattern = /^[a-f0-9]{40}$/;
const log = message => console.log(new Date().toISOString(), message);
const run = promisify(execFile);
mkdirSync(join(home, 'releases'), { recursive: true });
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
function save() {
  writeFileSync(stateFile + '.tmp', JSON.stringify(state, null, 2));
  renameSync(stateFile + '.tmp', stateFile);
}

async function api(path) {
  const res = await fetch('https://api.github.com/repos/' + repo + '/' + path, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FoodBridge-demo' },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw Error('GitHub returned HTTP ' + res.status);
  return res.json();
}

async function git(args, cwd = home) {
  const result = await run('git', ['-c', 'credential.helper=', '-c', 'http.sslBackend=openssl', ...args],
    { cwd, windowsHide: true, timeout: 90000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return result.stdout.trim();
}
async function tip() {
  const value = (await git(['ls-remote', '--exit-code', remote, 'refs/heads/' + branch])).split(/\s/)[0];
  if (!shaPattern.test(value)) throw Error('Invalid branch tip');
  return value;
}

// Never use a pull request, fork, arbitrary artifact URL or a stale green run.
async function released(sha) {
  const query = new URLSearchParams({ event: 'push', branch, head_sha: sha, per_page: 5 });
  const runs = await api('actions/runs?' + query);
  const latest = runs.workflow_runs.find(r => r.path === '.github/workflows/ci.yml');
  if (!latest || latest.head_repository?.full_name !== repo || latest.head_sha !== sha ||
      latest.head_branch !== branch || latest.event !== 'push' || latest.actor.login !== owner ||
      latest.triggering_actor?.login !== owner || latest.conclusion !== 'success') return false;
  const jobs = await api('actions/runs/' + latest.id + '/jobs');
  if (!jobs.jobs.some(j => j.name === 'Release demo revision' && j.conclusion === 'success')) return false;
  const commit = await api('commits/' + sha);
  if (commit.sha !== sha || commit.author?.login !== owner || !commit.commit.verification.verified) return false;
  const tree = commit.commit.tree.sha;
  const files = await api('actions/runs/' + latest.id + '/artifacts');
  const exists = files.artifacts.some(a => !a.expired && a.name === 'foodbridge-' + sha + '-' + tree);
  return exists ? tree : false;
}

async function stage(sha, tree) {
  const dir = mkdtempSync(join(home, 'releases', sha.slice(0, 10) + '-'));
  // Fetch the same Git tree as the release, without a private artifact download token.
  await git(['clone', '--config', 'core.autocrlf=false', '--single-branch', '--depth=1', '--branch', branch, remote, dir]);
  if (await git(['rev-parse', 'HEAD'], dir) !== sha || await git(['rev-parse', 'HEAD^{tree}'], dir) !== tree)
    throw Error('A newer push superseded this revision');
  const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  await run(process.execPath, [npm, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit',
    '--no-fund', '--prefer-offline', '--cache', join(home, '..', 'npm-cache')], {
    cwd: dir, windowsHide: true, timeout: 180000
  });
  return { dir, sha };
}

let active, candidate, store, stopping = false;
async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const closed = once(child, 'exit');
  child.kill();
  await closed;
}
async function healthy(target, sha) {
  const base = 'http://127.0.0.1:' + target;
  const response = await fetch(base + '/api/ready', { signal: AbortSignal.timeout(3000) });
  const info = await response.json();
  if (!response.ok || !info.success || info.revision !== sha || info.database !== 'ready') return false;
  const page = await fetch(base + '/', { signal: AbortSignal.timeout(3000) });
  return page.ok && (await page.text()).includes('Food Bridge');
}
async function launch(version, target) {
  if (!version || !shaPattern.test(version.sha)) throw Error('No usable release');
  await available(target);
  if (stopping) throw Error('Stopping');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: version.dir, windowsHide: true, stdio: 'ignore',
    env: { ...store.env, PORT: String(target), APP_HOST: '127.0.0.1', APP_REVISION: version.sha,
      SystemRoot: process.env.SystemRoot, ALLOWED_ORIGINS: 'http://localhost:3000,http://127.0.0.1:3000' }
  });
  candidate = child;
  for (let n = 0; n < 35 && child.exitCode === null && !stopping; n++) {
    await sleep(400);
    if (await healthy(target, version.sha).catch(() => false)) return child;
  }
  await stop(child);
  throw Error('Release failed the home page or database readiness check');
}
async function switchTo(next) {
  const previous = state.current;
  await stop(active);
  try {
    active = await launch(next, port);
    candidate = null;
    if (previous && next.sha !== previous.sha) state.previous = previous;
    state.current = next;
    delete state.failed;
    save();
    log('Live at http://localhost:3000/  ' + next.sha);
  } catch (error) {
    await stop(active);
    if (previous && !stopping) {
      active = await launch(previous, port);
      candidate = null;
      state.current = previous;
      log('Restored ' + previous.sha);
    }
    throw error;
  }
}

async function update() {
  const sha = await tip();
  if (sha === state.current?.sha || sha === state.failed) return;
  const tree = await released(sha);
  if (!tree) {
    log('Waiting for a trusted successful release of ' + sha.slice(0, 10));
    return;
  }
  log('Preparing ' + sha);
  const next = await stage(sha, tree);
  if (await tip() !== sha) return;
  await available(3101);
  try {
    // Keep the old site serving while testing the candidate on another port.
    await stop(await launch(next, 3101));
    candidate = null;
    if (await tip() !== sha) return;
    await switchTo(next);
  } catch (err) {
    state.failed = sha;
    save();
    throw err;
  }
}
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  await stop(candidate);
  await stop(active);
  store?.stop();
  process.exit(code);
}
try {
  await available(port);
  if (rollback && !state.previous) throw Error('No previous release saved');
  if (offline && !state.current) throw Error('Deploy a release online first');
  store = await database(home, 33306);
  process.on('SIGINT', () => shutdown());
  process.on('SIGTERM', () => shutdown());
  store.db.once('exit', () => { if (!stopping) { log('Database stopped'); shutdown(1); } });
  const stopFile = join(home, 'stop.request');
  setInterval(() => {
    if (existsSync(stopFile)) { unlinkSync(stopFile); shutdown(); }
  }, 1500);
  if (state.current) await switchTo(rollback ? state.previous : state.current);
  log(offline ? 'Offline mode' : 'Watching ' + repo + ' ' + branch);
  for (;;) {
    if (!offline) {
      try { await update(); }
      catch (e) { log('Update held. ' + e.message.split('\n')[0]); }
    }
    await sleep(75000);
    if (active && !await healthy(port, state.current.sha).catch(() => false)) {
      log('Restarting the current release');
      await switchTo(state.current);
    }
  }
} catch (err) {
  log(err.message.split('\n')[0]);
  await shutdown(1);
}
