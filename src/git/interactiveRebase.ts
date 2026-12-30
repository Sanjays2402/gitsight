import { execFile } from 'child_process';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join, sep } from 'path';
import { promisify } from 'util';
import { Git } from './git';

const exec = promisify(execFile);
const actions = ['pick', 'reword', 'edit', 'squash', 'fixup', 'drop'] as const;

export interface RebaseStep {
  sha: string;
  action: typeof actions[number];
  message?: string;
}

// A todo subject is only a comment. Amend the subject after picking, keeping
// the body. The command must still work after an edit stop or conflict, when
// the temporary plan has already gone away.
function amendSubject(subject: string): string {
  if (!subject.trim() || /[\r\n\0]/.test(subject)) {
    throw new Error('Enter a non-empty, single-line commit subject.');
  }
  const quoted = `'${subject.replace(/'/g, "'\\''")}'`;
  return `exec { printf '%s\\n\\n' ${quoted}; git log -1 --format=%b; } | git commit --amend -F -`;
}

export async function applyRebasePlan(git: Git, plan: RebaseStep[], onto: string) {
  const base = (await git.run(['rev-parse', '--verify', '--end-of-options', `${onto}^{commit}`])).trim();
  const commits = await git.log({ branch: `${base}..HEAD`, max: plan.length + 1 });
  const remaining = new Map(commits.map(c => [c.sha, c]));
  const lines: string[] = [];
  for (const { sha, action, message } of plan) {
    const commit = remaining.get(sha);
    if (!commit || !actions.includes(action)) throw new Error('Invalid or stale rebase plan. Reopen the panel.');
    remaining.delete(sha);
    lines.push(`${action === 'reword' ? 'pick' : action} ${sha}`);
    const canRename = action === 'pick' || action === 'reword' || action === 'squash';
    if (canRename && message !== undefined && message !== commit.subject) {
      lines.push(amendSubject(message));
    }
  }
  // Never silently discard commits outside the panel's range or added since it opened.
  if (remaining.size || !lines.length) throw new Error('Incomplete rebase plan. Reopen the panel with a smaller range.');

  const dir = await mkdtemp(join(tmpdir(), 'gitsight-rebase-'));
  try {
    const todo = join(dir, 'todo');
    await writeFile(todo, lines.join('\n') + '\n');
    await exec('git', ['rebase', '-i', base], {
      cwd: git.cwd,
      env: {
        ...process.env,
        // Git appends the destination path, including on Git for Windows.
        GIT_SEQUENCE_EDITOR: 'cp "$GITSIGHT_REBASE_PLAN"',
        GITSIGHT_REBASE_PLAN: todo.split(sep).join('/'),
        GIT_EDITOR: 'true',
      },
    });
    return plan.some(step => step.action === 'edit') ? 'paused' : 'complete';
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
