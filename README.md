# REM — Agent Memory

Search your [REM notebook](https://rem.openonion.ai), read a person or project page, and check local upkeep from VS Code, Cursor or Windsurf. The extension runs the [ConnectOnion REM CLI](https://github.com/openonion/corem) on the editor machine. It stores no credentials and uploads no notebook data. The CLI uses its own configuration and existing `co auth` connections.

## Use REM

1. Install [ConnectOnion](https://pypi.org/project/connectonion/) and check that `co rem --help` works in a terminal. Follow the [REM setup guide](https://rem.openonion.ai) if you have no notebook yet.
2. Open the REM notebook icon in the Activity Bar. If the editor cannot find `co`, choose **Install ConnectOnion**, make sure the executable is on the editor's PATH, and reload the window.
3. Click the REM status bar item or the sidebar refresh button to run **REM: Status**. The extension also reads status at startup. The sidebar shows the CLI's report, including waiting items, last runs and the next run when reported. Hover over a truncated line to read it in full.
4. Open the Command Palette and type **REM**. For example, select **REM: Search notebook** and enter a phrase. The **REM** Output channel shows the exact command and its result. It can contain private notebook text, so review it before sharing.

The sidebar reads `co rem --help` on first open to list supported actions and their descriptions. Expand **Commands** and select the help row to see the complete help. Use **REM: Copy command** or the sidebar title's copy button for the last invocation. Inline copy buttons copy the displayed command. Copied arguments use POSIX shell quoting on macOS and Linux and PowerShell quoting on Windows. The extension passes arguments directly to the executable without a shell.

| Command Palette | CLI invocation |
| --- | --- |
| REM: Status | `co rem status` |
| REM: Search notebook | `co rem search 'query'` |
| REM: Show person/project | `co rem show 'name'` |
| REM: Open notebook in browser | `co rem open` |
| REM: Sources | `co rem sources` |
| REM: Pause upkeep | `co rem stop` |
| REM: Resume upkeep | `co rem start` |

Both upkeep actions require confirmation in the editor. Starting upkeep can approve sources and run an initial update. Choosing **Copy command** in the confirmation dialog leaves the schedule unchanged. Refresh status after a change.

## Local development

Use Node.js 22 or later and npm. From the repository root run

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Press F5 in VS Code to launch **Run REM**. Rebuild and reload the Extension Development Host after edits. The tests use a simulated editor and CLI, so they need no notebook. To check the integration manually, compare the sidebar to `co rem status`, search for a known page, copy the command, and cancel a pause request.

## Packaging

Run `npm run package` to rebuild and produce `rem-<version>.vsix`. To package an existing build run `npx @vscode/vsce package --no-dependencies`. Choose **Extensions: Install from VSIX…** to try it locally. The package includes the JavaScript bundle and no CLI or dependency tree.

## Releases

CI checks pushes and pull requests and uploads the VSIX as the **rem-vsix** artifact. For a rehearsal, run **Release REM** from GitHub Actions with **Build the VSIX without publishing** checked (the default). Unchecking it enables publishing from the selected ref.

Maintainers need access to the **openonion** publisher and Open VSX namespace. Add the following repository secrets under **Settings → Secrets and variables → Actions**.

- **VSCE_PAT** — [Create an Azure DevOps personal access token](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#get-a-personal-access-token) for all accessible organizations with the Marketplace **Manage** scope.
- **OVSX_PAT** — [Sign in to Open VSX and accept the publisher agreement](https://github.com/eclipse-openvsx/openvsx/wiki/Publishing-Extensions), then generate a token in [Access Tokens](https://open-vsx.org/user-settings/tokens).

For a release, update the version in `package.json` and the lockfile, update the changelog, and review the package-only artifact. Pushing a matching tag such as `v1.0.0` triggers the release workflow. A mismatched tag fails before packaging. The workflow builds one VSIX for both stores, uploads it as an artifact and publishes it with `@vscode/vsce` and `ovsx`. Each missing token skips its store with a warning.
