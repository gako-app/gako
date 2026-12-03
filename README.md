# Gako

[![Check](https://github.com/gako-app/gako/actions/workflows/check.yml/badge.svg)](https://github.com/gako-app/gako/actions/workflows/check.yml)

A lean desktop app for reviewing and supervising coding agents across many Git repositories at
once. For macOS, Windows and Linux.

Gako is for a base folder holding several independent repositories, as microservice codebases,
robotics workspaces and polyrepo teams have. Agents work in their own terminal interfaces; Gako
shows you what they changed in every repository, tells you which of them need you, and stays out of
the way of your editor.

![Gako with several repositories open: changed files grouped by repository on the left, a diff in the middle, and three agents on the right, one working, one waiting for approval and one finished](docs/images/gako.png)

## What it does

- **Every repository in one view.** Gako finds the repositories under a folder and lists the ones
  with changes, each with its branch, its sync state and its changed files. Worktrees sit under
  their repository, even the ones agent tools make in folders of their own. Clean repositories
  wait in a group of their own. Fetch, pull, push, switch branch or revert a file without leaving
  the list.
- **Agents in real terminals.** Start Antigravity, Claude Code, Codex, OpenCode, Pi or any other program in any
  repository, or in a folder elsewhere for a side task. The agent bar shows which agents are
  working, which have finished while you were away, and which are waiting for your approval;
  agents and shells working on the same thing can be grouped, and when Gako starts again, each
  agent comes back on its conversation.
- **Review without an editor's weight.** Read-only diffs and files with syntax highlighting,
  Markdown rendered with its changes marked, the history of a repository, a folder or a file
  (followed through renames, with any version compared to the file now), who last changed the line
  you're on, search scoped to the repositories you choose, and go to definition across all of them.
- **Your editor for editing.** Gako never edits code. "Open in editor" opens the file at the right
  line in VS Code, Zed, Cursor or the editor you configure.
- **Light.** Idle, Gako uses about a seventh of VS Code's memory on the same machine; with four
  agents running, about a quarter. See [docs/performance.md](docs/performance.md).

## Status

Version 0.29.0. Gako is used every day on macOS. It runs on Windows and
Linux, but they have had less use, and Windows hasn't been through the measurement suites yet.

## Install

Download the package for your system from the
[latest release](https://github.com/gako-app/gako/releases/latest). The packages aren't signed by
Apple or Microsoft, so macOS and Windows ask you once before opening Gako.

### macOS

For Macs with Apple silicon.

1. Open `Gako-<version>-arm64.dmg` and drag Gako to Applications.
2. Open Gako. The first time, macOS says it can't verify it: close the message, go to
   **System Settings › Privacy & Security**, and click **Open Anyway** beside Gako's name.

### Windows

For x64 Windows.

1. Unzip `Gako-<version>-windows-x64.zip` and move the `Gako` folder in it to a local disk, for
   example into `%LOCALAPPDATA%\Programs`. Started from a network drive or a redirected folder, as
   corporate profiles and remote desktop hosts often have, Chromium can't start its helper
   processes, and Gako says so and quits.
2. Run `Gako.exe` in it. The first time, SmartScreen may say "Windows protected your PC": click
   **More info**, then **Run anyway**.

### Linux

For x64 Linux. Unpack the tarball where you want to keep Gako, such as `~/.local/opt`, and run it:

```bash
mkdir -p ~/.local/opt
tar -xzf Gako-*-linux-x64.tar.gz -C ~/.local/opt
cd ~/.local/opt/gako
sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox
./gako
```

The `chrome-sandbox` line is for systems that restrict unprivileged user namespaces, such as Ubuntu
24.04 and later: there, Chromium's sandbox needs that helper owned by root and setuid, which a
tarball can't carry.

## Build from source

You need [Rust](https://rustup.rs) (via rustup), [Node.js](https://nodejs.org) (LTS or newer) and
Git. On Windows, Rust also needs the Visual Studio Build Tools with "Desktop development with C++".

```bash
git clone https://github.com/gako-app/gako.git
cd gako
npm install
npm run package
```

This builds Gako into `dist/`: `Gako.app` on macOS, and on Windows and Linux a folder with
`Gako.exe` or `gako` in it, which needs the same care as a downloaded one (see
[Install](#install)). On macOS, `npm run dmg` then makes the disk image too, which needs
`python3`.

To run Gako from the repository instead, while working on it:

```bash
npm run app -- /path/to/your/folder
```

## Using it

Gako opens the folder given on its command line (`open -a Gako --args /path/to/folder` on macOS),
or the last one it had open, or asks. **Open folder…** in the status bar picks another.

| Shortcut (macOS / elsewhere) | |
|---|---|
| ⌘P / Ctrl+P | Go to file |
| ⌘T / Ctrl+T | Go to symbol |
| ⌘F / Ctrl+F | Find in the file or diff in front |
| ⌘⇧F / Ctrl+Shift+F | Search in files (for the selected text, if any) |
| F12, or ⌘-click / Ctrl-click | Go to definition |
| Shift+F12 | Find references (by name) |
| ⌘W / Ctrl+W, Ctrl+Shift+W, Ctrl+F4 | Close the tab in front (in a terminal, Ctrl+W stays with the shell) |
| ⌘C ⌘V / Ctrl+Shift+C Ctrl+Shift+V | Copy and paste in a terminal (more in [docs/terminals.md](docs/terminals.md#copy-and-paste)) |
| ⌘, / Ctrl+, | Settings |
| Ctrl+Tab, Ctrl+Shift+Tab | Next and previous tab |
| ↑ ↓ in the sidebar | Next and previous changed file |

Settings are on the settings screen (⌘, or Ctrl+,, or the gear at the right of the status bar),
which saves them to a JSON file you can also edit by hand; both are described in
[docs/settings.md](docs/settings.md). The About window (ⓘ in the status bar) shows the version,
the licence and the third-party notices.

## Documentation

[docs/](docs/README.md) explains how each part works and why: [the Git view](docs/git.md),
[terminals and agents](docs/terminals.md), [files, search and navigation](docs/navigation.md),
[the architecture](docs/architecture.md) and [the decisions behind it](docs/decisions.md).

## Contributing

Bug reports and pull requests are welcome; [CONTRIBUTING.md](CONTRIBUTING.md) explains how. To
report a security problem, see [SECURITY.md](SECURITY.md).

## Licence

Gako is free software: you can redistribute it and/or modify it under the terms of the GNU Affero
General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).

It's distributed in the hope that it will be useful, but without any warranty; without even the
implied warranty of merchantability or fitness for a particular purpose.

Copyright © 2026 João Sena Ribeiro. Gako includes third-party software under its own licences,
listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) and in the About window.
