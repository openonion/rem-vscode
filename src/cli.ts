import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { stripVTControlCharacters } from 'node:util';

export const actions = ['status', 'search', 'show', 'open', 'sources', 'stop', 'start'] as const;
export type Action = typeof actions[number];
export type Verb = Action | '--help';

export function commandLine(verb: Verb, value?: string, windows = process.platform === 'win32') {
  const base = 'co rem ' + verb;
  if (value === undefined) return base;
  // Quote for POSIX shells or PowerShell. Execution always bypasses the shell.
  const escaped = windows ? value.replaceAll("'", "''") : value.replaceAll("'", "'\\''");
  return base + " '" + escaped + "'";
}

export function parseHelp(help: string) {
  const descriptions = new Map<Action, string>();
  for (const line of help.split(/\r?\n/)) {
    const match = line.match(/^\s*([a-z]+)\s+(.+)$/);
    const action = actions.find(name => name === match?.[1]);
    if (match && action) descriptions.set(action, match[2].trim());
  }
  return descriptions;
}

export function statusLines(output: string) {
  return output.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function summary(lines: string[]) {
  const headline = lines[0]?.replace(/^co rem status\s*[·:-]?\s*/i, '');
  const waiting = lines.find(line => /^waiting on you/i.test(line))?.match(/\d+/)?.[0];
  return waiting ? waiting + ' waiting' : headline?.slice(0, 50) || 'Status';
}

export function run(verb: Verb, value?: string) {
  const args = ['rem', verb];
  if (value !== undefined) args.push(value);
  return new Promise<{ output: string; failed: boolean; missing: boolean }>(resolve => {
    const child = execFile('co', args, {
      cwd: homedir(), windowsHide: true, maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: '1' }
    }, (error, stdout, stderr) => {
      const output = [stdout, stderr].filter(Boolean).join('\n') || error?.message || '';
      resolve({ output: stripVTControlCharacters(output).trimEnd(),
        failed: !!error, missing: error?.code === 'ENOENT' });
    });
    child.stdin?.end();
  });
}
