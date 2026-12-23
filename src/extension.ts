import * as vscode from 'vscode';
import { actions, commandLine, parseHelp, run, statusLines, summary, Action } from './cli';

const copy = 'Copy command';
const install = 'Install ConnectOnion';
const installUrl = 'https://pypi.org/project/connectonion/';

class Row extends vscode.TreeItem {
  constructor(label: string, readonly line?: string, command?: string) {
    super(label);
    this.tooltip = line || label;
    if (line) this.contextValue = 'command';
    if (command) this.command = { command, title: label };
  }
}

export function activate(context: vscode.ExtensionContext) {
  const output = vscode.window.createOutputChannel('REM');
  const bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);
  const changed = new vscode.EventEmitter<void>();
  let latest = commandLine('status');
  let status = [new Row('Reading status…', latest)];
  const commands = new Row('Commands');
  commands.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
  let menu: Row[] = [];
  let discovered = false;
  let missing = false;
  let reading = false;

  const tree = vscode.window.createTreeView('rem.notebook', {
    treeDataProvider: {
      onDidChangeTreeData: changed.event,
      getTreeItem: (row: Row) => row,
      getChildren: (parent?: Row) => parent === commands ? menu : missing
        ? [new Row(install, undefined, 'rem.install'), new Row('Retry status', commandLine('status'), 'rem.status')]
        : [commands, ...status]
    }
  });

  function showInstall() {
    return vscode.env.openExternal(vscode.Uri.parse(installUrl));
  }

  async function discover() {
    if (discovered) return;
    discovered = true;
    const line = commandLine('--help');
    const result = await run('--help');
    if (result.failed) discovered = false;
    const descriptions = parseHelp(result.output);
    menu = [new Row(line, line, 'rem.help')];
    for (const [action, description] of descriptions) {
      if (action === 'status') continue; // Already shown above the report.
      const row = new Row(commandLine(action), commandLine(action), 'rem.' + action);
      row.description = description;
      row.tooltip = row.line + '\n' + description;
      row.iconPath = new vscode.ThemeIcon('terminal');
      menu.push(row);
    }
    changed.fire();
  }

  async function execute(verb: Action | '--help', automatic = false) {
    let value: string | undefined;
    if (verb === 'show' || verb === 'search') {
      value = await vscode.window.showInputBox({
        title: commandLine(verb),
        prompt: verb === 'show' ? 'Person or project name' : 'Text to find in the notebook',
        validateInput: text => !text.trim() || text.startsWith('-') || text.includes('\0')
          ? 'Enter text that does not start with a dash.' : undefined
      });
      if (!value) return;
    }
    const line = commandLine(verb, value);
    if (verb === 'stop' || verb === 'start') {
      const action = verb === 'stop' ? 'Pause upkeep' : 'Resume upkeep';
      const detail = verb === 'stop' ? 'Turn off scheduled updates and keep existing pages.'
        : 'This can approve sources, enable scheduled updates and run the first update.';
      const choice = await vscode.window.showWarningMessage(line, { modal: true, detail }, action, copy);
      if (choice === copy) await vscode.env.clipboard.writeText(line);
      if (choice !== action) return;
    }

    latest = line;
    if (verb === 'status' && reading) {
      output.show(true);
      return;
    }
    if (verb === 'status') {
      reading = true;
      bar.text = '$(sync~spin) REM';
      bar.tooltip = line;
    }
    output.appendLine('$ ' + line);
    if (!automatic) output.show(true);
    const result = await run(verb, value);
    if (verb === 'status') reading = false;
    if (latest !== line) output.appendLine('Result of ' + line);
    output.appendLine(result.output);
    missing = result.missing;
    if (missing) {
      bar.text = '$(warning) REM: Install co';
      bar.tooltip = 'ConnectOnion was not found on PATH';
      changed.fire();
      const choice = await vscode.window.showWarningMessage(
        'REM needs the ConnectOnion CLI (co). Install it on your PATH, then reload the window.', install, copy);
      if (choice === install) await showInstall();
      if (choice === copy) await vscode.env.clipboard.writeText(line);
      return;
    }
    if (verb === 'status') {
      const lines = statusLines(result.output);
      bar.text = '$(book) REM: ' + (result.failed ? 'Status failed' : summary(lines));
      bar.tooltip = [line, ...lines.slice(0, 5)].join('\n');
      status = [new Row(line, line, 'rem.status'), ...lines.map(text => new Row(text))];
    }
    changed.fire();
    if (result.failed && !automatic) {
      const choice = await vscode.window.showErrorMessage(line + ' failed. See REM output.', copy);
      if (choice === copy) await vscode.env.clipboard.writeText(line);
    }
  }

  bar.command = 'rem.status';
  bar.show();
  context.subscriptions.push(output, bar, tree, changed,
    vscode.commands.registerCommand('rem.copy', (row?: Row) => vscode.env.clipboard.writeText(row?.line ?? latest)),
    vscode.commands.registerCommand('rem.install', showInstall),
    vscode.commands.registerCommand('rem.help', () => execute('--help')),
    ...actions.map(action => vscode.commands.registerCommand('rem.' + action, () => execute(action))),
    tree.onDidChangeVisibility(() => {
      if (tree.visible) void discover();
    })
  );
  if (tree.visible) void discover();
  void execute('status', true);
}
