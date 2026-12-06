# Working on Da Librarby

## Every session

- **Start by reading `SPEC.md`**: at least §1 Overview, §17 Cleanup candidates and the §20 Change log,
  then the sections the work touches. It is the map of the whole app: what it does, how, where, and why.
- **Every change to the app updates `SPEC.md` in the same commit**: rewrite the affected section so it
  describes the app as it now is, add a dated line to the Change log, and keep §17 (cleanup) and
  §18 (ideas) current. If you notice the spec is wrong or missing something, fix it.
- **Commit and push** at sensible milestones (the owner wants Claude to handle git fully). Ask before
  force-pushing or rewriting history, and before publishing a GitHub release (it notifies every
  installed copy).

## The owner

- Not a programmer, and wants to stay away from the technical side: explain decisions in plain
  language, keep technical detail out of replies, and solve problems independently before asking.
  Only come back with real decisions (taste, how their files are organised, accounts, releases).
- The repository is public: no personal data, no screenshots of their library, no copyrighted game
  files (see SPEC §16).

## Building and checking

- After changing the app, rebuild and reinstall it: `powershell -ExecutionPolicy Bypass -File scripts/install.ps1`.
  The owner uses the installed app (Start Menu / desktop shortcut), not `tauri dev`. Closing and
  relaunching it for this is fine.
- Test parsing and matching changes against the real folder names (`cargo test` in `src-tauri`, plus
  the ignored real-folder tests in SPEC §15.3). Type-check the frontend with `npx tsc --noEmit`, run its checks with `npm test` and `npm run lint` (and `cargo clippy` for Rust): all clean, keep them so. Add a check when you change or add logic that can be tested without a screen (SPEC §15.3).
- The look comes from switchable themes in `src/theme` (see its README and SPEC §12). New interface
  pieces must use the theme variables rather than fixed colours or fonts, and be checked in every
  theme (Velvet, Paper, Neon, Mochi, Snowdin, Hollow's Eve), including the small previews in
  Settings → Appearance. Look at them with the dev copy and `scripts/shot.mjs` (SPEC §15.4), never
  by touching the owner's own app.
- Keep the performance goal in mind (144 fps, SPEC §14) and its lessons when adding per-cover or
  animated things. Ask before running the 15-minute stress test.
- Claude's desktop app sandboxes child processes: their writes to AppData are redirected to
  `%LOCALAPPDATA%\Packages\Claude_*\LocalCache`. So `tauri dev` runs use a private test database,
  separate from the owner's real one. `scripts/install.ps1` starts the install step through WMI
  (`Win32_Process.Create`) so it lands in the real location; launch the installed app the same way
  when checking it against the owner's real data. Never wipe the owner's watch history.

## Tools

- If a tool would genuinely help (a debugger, a profiler, a database viewer, a command-line
  utility, a language runtime), install it rather than working around its absence: the owner is
  happy for Claude to do this. Use official sources only (winget, npm, cargo/rustup, the
  maker's own site), mention it in a line to the owner, and record it in SPEC §15.1.
- If something is missing that you can't install yourself, say so plainly instead of silently
  working around it.
