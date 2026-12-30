import * as assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, TestContext } from 'node:test';
import { Git } from '../../src/git/git';
import { applyRebasePlan, RebaseStep } from '../../src/git/interactiveRebase';

async function fixture(t: TestContext, names: string[]) {
  const root = mkdtempSync(join(tmpdir(), "GitSight's test "));
  const temp = join(root, 'temp files');
  mkdirSync(temp);
  const env = { TMP: temp, TEMP: temp, TMPDIR: temp, GIT_CONFIG_GLOBAL: join(root, 'empty'), GIT_CONFIG_NOSYSTEM: '1' };
  const original = new Map(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  });

  const git = new Git(join(root, 'repo'));
  mkdirSync(git.cwd);
  await git.run(['init', '-q']);
  await git.run(['config', 'user.name', 'Fixture']);
  await git.run(['config', 'user.email', 'fixture@example.invalid']);
  await git.run(['commit', '--allow-empty', '-m', 'base']);
  const plan: RebaseStep[] = [];
  for (const name of names) {
    writeFileSync(join(git.cwd, name), name);
    await git.run(['add', name]);
    await git.run(['commit', '-m', name, '-m', `Body of ${name}`]);
    plan.push({ sha: await git.headSha(), action: 'pick', message: name });
  }
  return { git, plan, temp };
}

test('reword writes a literal subject, keeps the body and leaves other picks alone', async t => {
  const { git, plan, temp } = await fixture(t, ['one', 'two']);
  const subject = `Update team's "release $5" notes — now 50% shorter`;
  plan[0] = { ...plan[0], action: 'reword', message: subject };
  assert.equal(await applyRebasePlan(git, plan, 'HEAD~2'), 'complete');
  assert.equal((await git.run(['log', '-1', '--format=%B', 'HEAD~1'])).trim(), `${subject}\n\nBody of one`);
  assert.equal((await git.run(['log', '-1', '--format=%s'])).trim(), 'two');
  assert.deepEqual(readdirSync(temp), []);
});

test('reorder, squash, fixup and drop affect both history and file contents', async t => {
  const { git, plan: [one, two, three, four, five] } = await fixture(t, ['one', 'two', 'three', 'four', 'five']);
  await applyRebasePlan(git, [
    three, { ...one, action: 'squash' }, { ...two, action: 'fixup' }, { ...four, action: 'drop' }, five,
  ], 'HEAD~5');
  assert.equal((await git.run(['log', '--format=%s'])).trim(), 'five\nthree\nbase');
  const combined = await git.run(['log', '-1', '--format=%B', 'HEAD~1']);
  assert.match(combined, /Body of three/);
  assert.match(combined, /Body of one/);
  assert.doesNotMatch(combined, /Body of two/);
  assert.equal((await git.run(['ls-files'])).trim(), 'five\none\nthree\ntwo');
});

test('an edited squash subject names the combined commit and preserves both bodies', async t => {
  const { git, plan } = await fixture(t, ['one', 'two']);
  plan[1] = { ...plan[1], action: 'squash', message: 'Combined changes' };
  await applyRebasePlan(git, plan, 'HEAD~2');
  assert.equal((await git.run(['log', '--format=%s'])).trim(), 'Combined changes\nbase');
  const body = await git.run(['log', '-1', '--format=%b']);
  assert.match(body, /Body of one/);
  assert.match(body, /Body of two/);
});

test('edit reports a pause and a later reword survives temporary file cleanup', async t => {
  const { git, plan, temp } = await fixture(t, ['one', 'two']);
  plan[0].action = 'edit';
  plan[1] = { ...plan[1], action: 'reword', message: 'later' };
  assert.equal(await applyRebasePlan(git, plan, 'HEAD~2'), 'paused');
  assert.deepEqual(readdirSync(temp), []);
  await git.run(['rebase', '--continue']);
  assert.equal((await git.run(['log', '-1', '--format=%s'])).trim(), 'later');
});

test('incomplete plans and dirty worktrees leave history and temporary files alone', async t => {
  const { git, plan, temp } = await fixture(t, ['one', 'two']);
  const head = await git.headSha();
  await assert.rejects(applyRebasePlan(git, plan.slice(1), 'HEAD~2'), /Incomplete/);
  writeFileSync(join(git.cwd, 'one'), 'local changes');
  await assert.rejects(applyRebasePlan(git, plan, 'HEAD~2'));
  assert.equal(await git.headSha(), head);
  assert.deepEqual(readdirSync(temp), []);
});
