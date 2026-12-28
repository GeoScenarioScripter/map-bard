import assert from 'node:assert/strict';
import childProcess, { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { external } from './inputs.mjs';

const verifiedCli = new Set();

function terminateTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      });
    } else {
      process.kill(pid, 'SIGKILL');
    }
  } catch {
    /* Process may already have exited. */
  }
}

export function delegatedReply(model, output) {
  const events = output
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  assert.equal(events.at(-1)?.type, 'turn.completed', 'incomplete delegated reply');
  const items = events.filter((e) => e.item).map((e) => e.item);
  let httpsFallback = false;
  for (const item of items) {
    // The pinned CLI can complete the same turn over HTTPS after a socket timeout.
    if (
      item.type === 'error' &&
      item.message === 'Falling back from WebSockets to HTTPS transport. request timed out'
    ) {
      httpsFallback = true;
      continue;
    }
    if (
      item.type === 'error' &&
      /^(Model metadata for .* not found|Under-development features enabled:|Reconnecting\.\.\.)/.test(
        item.message,
      )
    )
      continue;
    assert(
      ['agent_message', 'reasoning'].includes(item.type),
      'unexpected delegated event ' +
        item.type +
        ' ' +
        (item.type === 'error' ? item.message.slice(0, 90) : ''),
    );
  }
  const usage = events.at(-1).usage;
  const content = items.filter((i) => i.type === 'agent_message').at(-1)?.text;
  assert.equal(typeof content, 'string');
  return {
    model,
    ...(httpsFallback && { httpsFallback }),
    usage: {
      prompt_tokens: usage.input_tokens,
      completion_tokens: usage.output_tokens,
      prompt_tokens_details: { cached_tokens: usage.cached_input_tokens },
    },
    choices: [{ message: { content }, finish_reason: 'stop' }],
  };
}

// No author files, repository, previous session, CLI tools or keys enter a turn.
// Only the broker can run a check, disclose a read or apply a proposed edit.
export async function delegated(pin, messages, signal) {
  const exe = process.env.MAPBARD_CODEX;
  assert(exe, 'select the delegated CLI executable');
  const cwd = mkdtempSync(external(join(tmpdir(), 'mapbard-author-')));
  const env = { ...process.env };
  for (const k of Object.keys(env))
    if (/(?:API_KEY|TOKEN|SECRET|PASSWORD|MAPBARD_|^CODEX_)/i.test(k)) delete env[k];
  const options = { cwd, env, windowsHide: true, encoding: 'utf8' };
  let closed;
  let childPid;
  try {
    const cliKey = exe + '\0' + pin.cli;
    if (!verifiedCli.has(cliKey)) {
      assert.equal(execFileSync(exe, ['--version'], { ...options, timeout: 5000 }).trim(), pin.cli);
      verifiedCli.add(cliKey);
    }
    const args = [
      'exec',
      '--ignore-user-config',
      '--ephemeral',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      ...['shell_tool', 'multi_agent', 'apps', 'plugins', 'skill_search'].flatMap((k) => [
        '--disable',
        k,
      ]),
      '--enable',
      'skip_host_skill_discovery',
      '-c',
      'suppress_unstable_features_warning=true',
      '-c',
      'web_search="disabled"',
      '-c',
      'model_reasoning_effort="' + pin.effort + '"',
      '--json',
      '-m',
      pin.id,
      '-',
    ];
    const output = await new Promise((resolve, reject) => {
      const proc = childProcess.execFile(
        exe,
        args,
        { ...options, signal, maxBuffer: 4194304 },
        (error, stdout) => {
          if (signal.aborted) return reject(signal.reason);
          if (error)
            return reject(
              new Error(
                'Delegated author failed: ' +
                  (/usage.limit|quota/i.test(stdout)
                    ? 'quota'
                    : /model_not_found/.test(stdout)
                      ? 'model unavailable'
                      : 'transport or runtime error'),
              ),
            );
          resolve(stdout);
        },
      );
      childPid = proc.pid;
      const onAbort = () => terminateTree(childPid);
      signal.addEventListener('abort', onAbort, { once: true });
      // Abort can invoke the callback before Windows releases the child's cwd.
      closed = new Promise((done) =>
        proc.once('close', () => {
          signal.removeEventListener('abort', onAbort);
          done();
        }),
      );
      proc.stdin.on('error', () => {});
      proc.stdin.end(
        'You are the isolated author. No external tools. Reply only with the next single JSON action, without markdown. Here is the ordered broker transcript.\n' +
          JSON.stringify(messages),
      );
    });
    return delegatedReply(pin.id, output);
  } finally {
    await closed;
    try {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      /* Never let transient directory cleanup mask the primary timeout or worker outcome. */
    }
  }
}
