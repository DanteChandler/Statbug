# Statbug

Chrome MV3 extension (Plasmo 0.90 + React 18 + TypeScript) that overlays live NBA stats on a web page the user picks, with an optional ESPN Fantasy sidebar. There is no backend. All source files sit in the repo root.

## Git rules

- Branch off `dev` for all work: `git checkout -b feat/<name> dev`.
- Commit whenever it makes sense, in small logical commits, but only on feature branches.
- Never commit directly to `main` or `dev`.
- Do not push or merge unless the user asks.

`tsconfig.tsbuildinfo` is tracked and changes on incremental type checks. Don't include it in a commit unless asked.

## Commands

Use npm (`yarn.lock` also exists, but the README documents npm).

```bash
npm install
npm run dev        # watch build -> build/chrome-mv3-dev
npm run build      # production build -> build/chrome-mv3-prod
npm run package    # zip the production build -> build/chrome-mv3-prod.zip

npm run typecheck  # type check without touching tsconfig.tsbuildinfo
npm test           # all tests once
npm run test:watch # rerun tests on change
npx vitest run tests/matcher.test.ts     # one test file

npx prettier --check "*.ts" "*.tsx"      # format check
```

To load it: `chrome://extensions` > Developer mode > Load unpacked > select the build folder. After reloading the extension, refresh any tab that was already open so it gets the new content script.

There is no linter. CI (`.github/workflows/ci.yml`) runs the type check, tests and build on pull requests and on pushes to `main` and `dev`.

## Testing

Tests use Vitest and live in `tests/`, named after the module they cover. Shared mocks and sample data are in `tests/helpers/`.

- Run the type check and tests before every commit, and the build too when changing entry files, dependencies or the manifest.
- New logic needs tests, including edge cases. Put it in a module without `chrome.*` or React where possible, and test it directly.
- If a test exposes a bug, tell the user before changing behaviour. Never change a test just to match broken behaviour.
- Record a confirmed bug that isn't fixed yet with `it.fails` and a `KNOWN BUG` comment. When fixing it, change `it.fails` to `it`. List them with `grep -rn "KNOWN BUG" tests`.
- Tests must not use the network or the real clock. Mock `fetch`, and use `vi.useFakeTimers` for anything timed.
- Render tests need `// @vitest-environment jsdom` as the first line.
- `createChromeMock` (`tests/helpers/chrome.ts`) is an in-memory `chrome.*`. `bootBackground` (`tests/helpers/background.ts`) loads a fresh service worker with it.
- The test timezone is US Eastern, but 12h or 24h time follows the machine's locale. Don't assert on one format.
- Vite is pinned to 6.x because 7.x needs newer `@types/node` than the project uses.

## Architecture

| File | Role |
| --- | --- |
| `background.ts` | Service worker: all polling, TV-delay buffers, tab targeting, message handling, simulator control |
| `content.tsx` | Content script: root container, `StatbugBar` (top bar), worker keepalive |
| `FantasySidebar.tsx` | Right-hand fantasy sidebar, mounted as a sibling of `StatbugBar` |
| `stat-events.ts` | Which animations a new boxscore triggers, and what the 4th stat slot shows |
| `overlay-layout.ts`, `overlay-clock.ts` | Top bar sizing and clock helpers |
| `popup.tsx` | Popup: display mode, 4th stat, ESPN URL, TV delay, game list, calendar, simulator controls |
| `nba-api.ts` | NBA.com URLs and the CDN -> S3 fallback fetch |
| `boxscore.ts` | Builds the `UPDATE_BOXSCORE` message from NBA data |
| `schedule.ts` | League schedule -> game counts by date |
| `espn.ts` | ESPN roster fetch and parsing, ESPN team ID -> NBA tricode map |
| `matcher.ts` | Name normalization, matching the ESPN roster to NBA games and boxscores |
| `fantasy.ts` | FPTS formula, sidebar sort order, name abbreviation |
| `delay.ts` | `pickDelayed`, the snapshot selection shared by both feeds |
| `format.ts` | Minutes and clock formatting |
| `settings.ts`, `types.ts` | Setting defaults, normalizers, ESPN URL parser; shared types |
| `simulator.ts`, `simulator-script.ts` | Offline game simulator: timer, and the scripted steps and mock data |

### Data flow

1. `pollTick` runs every 5s: `fetchGameData` (selected game), then `fetchFantasyData` (only in `fantasy`/`both` mode with a valid ESPN config).
2. Both use `getBoxscore`, which de-dupes requests for 2s and stamps a shared `fetchedAt`. This keeps the bar and sidebar on the same moment, so don't bypass it.
3. Snapshots go into `dataBuffer` and `fantasyBuffer` (max 120 each). Broadcasters run every 1s, choose one with `pickDelayed`, and send it to `overlayTargetTabId` only.
4. The content script receives `UPDATE_BOXSCORE` and `UPDATE_FANTASY`. The same snapshot is re-sent every second, so receivers de-dupe on `fetchedAt` / `updatedAt`. Without that, the local clocks freeze.

Fantasy snapshots skip the TV delay on manual refresh or when no roster game is live. The ESPN roster is cached for 60s.

### Settings and modes

- Settings live in `chrome.storage.local`, called directly. `@plasmohq/storage` is not installed.
- `displayMode`: `off | statbug | fantasy | both` (default `statbug`). `fourthStatMode`: `fouls | fpts` (default `fouls`).
- The content script reacts to both storage changes and runtime messages. Changing the display mode from the popup also makes the active tab the overlay target.

### Things to preserve

- **Service worker lifetime:** Chrome suspends idle workers, which kills `setInterval`. The `statbug-keepalive` port (20s ping from the overlay) and the 1-minute alarm both exist to prevent stalled polling. In-memory state is lost if the worker restarts.
- **NBA requests:** try the CDN first, then the S3 fallback. A `declarativeNetRequest` rule rewrites headers for the extension's own NBA requests only; keep its `initiatorDomains` restriction. A 403/404 on a boxscore usually means the game hasn't started.
- **New API hosts:** add them to `connect-src` in the `package.json` manifest CSP as well as to host permissions if needed. Update `PRIVACY.md` when data use or permissions change.
- **ESPN:** requests use `credentials: "include"` so private leagues work. Never read, store or log the cookies.
- **Roster matching:** only an unknown ESPN team ID or no game on today's scoreboard may drop an active player. A missing boxscore or a name mismatch must still return a card with zero stats.
- **Fullscreen:** both overlays must stay inside the `statbug-permanent-root` container, which moves into the fullscreen element.
- **Duplicated code:** `popup.tsx` has its own direct-fetch fallback that mirrors `nba-api.ts`. Change both together.

### Style

Prettier: no semicolons, double quotes, no trailing commas, sorted imports. TypeScript is not in strict mode, and `verbatimModuleSyntax` requires `import type` for types. UI uses inline styles.

## Simulator

The simulator plays a scripted LAL @ BOS 4th quarter, so the UI can be tested without live games or an ESPN account.

1. Run `npm run dev` and load `build/chrome-mv3-dev`. The simulator card always shows in dev builds. In production builds, click the popup header 5 times to toggle it.
2. Open a normal web page (not `chrome://` or the Chrome Web Store) and open the popup from that tab.
3. Pick a display mode. Use **Fantasy** or **Both** to include the sidebar; from Off or Statbug, starting the simulator uses Statbug mode.
4. Click **Start Simulation**. Stop it with the same button, or by setting the display mode to Off.

It advances every 3.5s through 11 steps (about 38s), then resets and loops:

| Step | Top bar event | Checks |
| --- | --- | --- |
| 0 | Reset to starting stats | |
| 1 | LeBron 3PT | Scoring animation |
| 2 | Davis rebound | Purple flash |
| 3 | Reaves assist, Davis dunk | Blue flash and scoring |
| 4 | White steal and layup | STL in the 4th slot |
| 5 | Hachimura foul | PF flash in `fpts` mode only |
| 6 | Brown free throws | Scoring animation |
| 7 | Porzingis block | BLK in the 4th slot |
| 8 | Holiday rebound and assist, Tatum 3PT | Several flashes at once |
| 9 | Brown's 4th foul | Foul-danger color |
| 10 | LeBron free throws | Scoring animation |

The sidebar gets 9 mock players: 5 live, 2 upcoming, 2 final. Jokić passes other live players during the loop to exercise sorting, and Giannis reaches 4 then 5 fouls to exercise the foul indicator. No ESPN URL is needed.

What it does not cover:

- NBA and ESPN fetching, roster parsing and matching, and the TV delay. While it runs, real polling is paused and mock data is sent directly to the tab.
- Turnover flashes and a 5th foul in the top bar, team bonus, substitutions, and pre-game or final states of the main game.

To add a scenario, edit `simulator-script.ts`: `applySimStep` and `getClockAndPlay` for the main game, or `OTHER_LIVE_STEPS` and `buildSimFantasySnapshot` for the sidebar. If you change the number of steps, update `SIM_STEP_COUNT`.

## Other docs

- `FANTASY_BRIEF.md` is the original spec for the fantasy feature. All four phases are implemented. Where it differs from the code, the code is right.
- `README.md` is partly out of date (display modes, project structure, permissions, version). Check the code before relying on it.
