import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { commandLine, parseHelp, summary } from '../src/cli';

test('command copy preserves literal shell arguments', () => {
  const value = "A's $HOME \"demo\"; $(echo hello)";
  const line = commandLine('search', value, false);
  assert.equal(execFileSync('sh', ['-c', 'co() { printf %s "$3"; }; ' + line], {encoding: 'utf8'}), value);
  assert.equal(commandLine('show', "O'Neil", true), "co rem show 'O''Neil'");
});

test('help limits sidebar actions to supported verbs', () => {
  assert.deepEqual([...parseHelp('Read\n  show    Print one page.\n  remove    Delete.\n')],
    [['show', 'Print one page.']]);
  assert.equal(summary(['co rem status · paused']), 'paused');
});

// Exercise the bundled entry point with an in-memory editor and CLI.
function editor(missing = false) {
  const commands = new Map<string, Function>();
  const calls: string[][] = [];
  const bar = { text: '', show() {} };
  const state = { answer: '', clipboard: '', output: '', warning: '', installed: false };
  let rows!: (parent?: unknown) => {label: string}[];
  const vscode = {
    TreeItem: class { constructor(public label: string) {} },
    EventEmitter: class { fire() {} },
    ThemeIcon: class {},
    TreeItemCollapsibleState: {Collapsed: 1},
    StatusBarAlignment: { Left: 1 },
    Uri: { parse: String },
    commands: { registerCommand: (id: string, callback: Function) => commands.set(id, callback) },
    env: {
      clipboard: { writeText: (text: string) => state.clipboard = text },
      openExternal: () => state.installed = true
    },
    window: {
      createStatusBarItem: () => bar,
      createOutputChannel: () => ({ appendLine: (s: string) => state.output += s + '\n', show() {} }),
      createTreeView: (_: string, options: any) => {
        rows = options.treeDataProvider.getChildren;
        return { visible: true, onDidChangeVisibility() {} };
      },
      showInputBox: () => 'Ada $(date)',
      showWarningMessage: (message: string) => {
        state.warning = message;
        return state.answer;
      }
    }
  };
  function execFile(file: string, args: string[], options: any, done: Function) {
    assert.equal(file, 'co');
    assert.ok(!options.shell);
    calls.push(args);
    const response = args[1] === '--help' ? '  show   Print one page.'
      : 'Waiting on you   3 of 10\nLast run yesterday\nNext run tomorrow';
    done(missing ? {code: 'ENOENT'} : null, response, '');
    return {};
  }
  const bundle = buildSync({entryPoints: ['src/extension.ts'], platform: 'node',
    bundle: true, external: ['vscode'], write: false}).outputFiles[0].text;
  const mod = {exports: {} as any};
  new Function('module', 'require', bundle)(mod, (id: string) =>
    id === 'vscode' ? vscode : id === 'node:child_process' ? {execFile} : require(id));
  mod.exports.activate({subscriptions: []});
  return { calls, bar, state, rows, invoke: (verb: string) => commands.get('rem.' + verb)!() };
}

test('status, discovery, execution, copying and modal consent', async () => {
  const {calls, bar, rows, state, invoke} = editor();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(bar.text, /3 waiting/);
  assert.ok(rows().some(row => row.label === 'Next run tomorrow'));
  assert.ok(rows(rows()[0]).some(row => row.label === 'co rem show'));
  assert.deepEqual(calls.splice(0), [['rem', '--help'], ['rem', 'status']]);
  for (const verb of ['search', 'show', 'open', 'sources', 'status'] as const) {
    await invoke(verb);
    const value = ['search', 'show'].includes(verb) ? 'Ada $(date)' : undefined;
    assert.deepEqual(calls.splice(0), [value ? ['rem', verb, value] : ['rem', verb]]);
    await invoke('copy');
    assert.equal(state.clipboard, commandLine(verb, value));
    assert.ok(state.output.includes('$ ' + state.clipboard));
  }
  for (const verb of ['stop', 'start']) {
    state.answer = '';
    await invoke(verb);
    assert.equal(state.warning, 'co rem ' + verb);
    assert.equal(calls.length, 0);
    state.answer = verb === 'stop' ? 'Pause upkeep' : 'Resume upkeep';
    await invoke(verb);
    assert.deepEqual(calls.splice(0), [['rem', verb]]);
  }
});

test('missing CLI offers installation and a retry', async () => {
  const {state, rows, invoke} = editor(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(state.warning, /ConnectOnion/);
  assert.deepEqual(rows().map(row => row.label), ['Install ConnectOnion', 'Retry status']);
  await invoke('install');
  assert.ok(state.installed);
});
