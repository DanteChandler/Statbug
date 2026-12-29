# Statbug

Chrome MV3 extension (Plasmo 0.90 + React 18 + TypeScript) that overlays live NBA stats on a web page the user picks, with an optional ESPN Fantasy sidebar. There is no backend. Source is in `src/`, grouped by feature.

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
npx vitest run tests/fantasy/matcher.test.ts   # one test file

npx prettier --check "{src,tests}/**/*.{ts,tsx}"   # format check
```

To load it: `chrome://extensions` > Developer mode > Load unpacked > select the build folder. After reloading the extension, refresh any tab that was already open so it gets the new content script.

There is no linter. Releases are uploaded to the Chrome Web Store by hand. CI (`.github/workflows/ci.yml`) runs the type check, tests and build on pull requests and on pushes to `main` and `dev`.

## Testing

Tests use Vitest and live in `tests/`, which mirrors `src/`. Shared mocks and sample data are in `tests/helpers/`; `setup.ts` there runs before every test file.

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

```text
src/
├── content.tsx            # entry: Plasmo config, root container
├── background/            # service worker
│   ├── index.ts           # entry: startup, listeners, 5s poll and 1s broadcast timers
│   ├── message-router.ts  # messages from the popup and overlay
│   ├── main-feed.ts       # selected game: poll, buffer, broadcast
│   ├── fantasy-feed.ts    # ESPN roster sync: poll, buffer, broadcast
│   ├── live-boxscore.ts   # boxscore fetch shared by both feeds
│   ├── simulation.ts      # start, stop, handoff to and from real data
│   ├── overlay-tab.ts     # the one tab that receives data
│   ├── tv-delay.ts        # current delay
│   ├── request-headers.ts # declarativeNetRequest rule
│   └── keepalive.ts       # port and alarm
├── popup/                 # index.tsx (entry, state, tabs), style.css, schedule.ts, game-status.ts, components/
├── overlay/               # top bar
│   ├── StatbugOverlay.tsx # bar + sidebar
│   ├── StatbugBar.tsx     # layout and expand/collapse state
│   ├── useBoxscoreFeed.ts # incoming data, settings, flash timers
│   ├── useKeepalive.ts    # holds the port open
│   ├── stat-events.ts     # which stats changed, what the 4th slot shows
│   ├── player-card.ts     # props and dropdown rows shared by both cards
│   ├── streaks/           # fire and frost: StreakEffects, StreakLabel, renderer.ts (WebGL), shader.ts, timing.ts
│   ├── layout.ts, clock.ts, animations.ts, team-colors.ts
│   └── components/        # PlayerCard, CompactPlayerCard, PlayByPlayStrip, ...
├── fantasy/               # FantasySidebar, FantasyPlayerCard, and:
│   ├── espn.ts            # roster fetch and parsing, team ID -> tricode map
│   ├── matcher.ts         # ESPN roster -> NBA games and boxscores
│   ├── nicknames.ts       # first names the two sites write differently
│   └── scoring.ts         # FPTS formula, sort order, name helpers
├── nba/
│   ├── api.ts             # URLs, CDN -> S3 fallback fetch
│   ├── boxscore.ts        # builds the UPDATE_BOXSCORE message
│   ├── streaks.ts         # hot and cold teams and players, from the play-by-play
│   ├── teams.ts           # team names and logo URLs by tricode
│   ├── schedule.ts        # league schedule -> teams and times by date
│   └── format.ts          # minutes and clocks
├── simulator/             # index.ts (timer), script.ts (steps, mock data)
└── shared/                # delay.ts (pickDelayed), settings.ts, types.ts, theme.ts, overlay-support.ts (can Statbug run on this tab), TeamLogo.tsx
```

- Import with `./` inside a folder and `~folder/file` across folders (`~` is `src/`). The alias is set in both `tsconfig.json` and `vitest.config.ts`.
- Plasmo finds entry files by path. The content script must be `src/content.tsx`; `src/content/index.tsx` is not picked up.
- Don't create `src/contents/`, `src/tabs/`, `src/sandboxes/` or `src/background/messages/`. Plasmo treats files there as entry points.
- Service worker state lives in the module that owns it and is changed through its exported functions.

### Data flow

1. `pollTick` runs every 5s: `fetchGameData` (selected game), then `fetchFantasyData` (only in `fantasy`/`both` mode with a valid ESPN config). Neither downloads anything unless a tab is showing it; turning the overlay on polls straight away.
2. Both use `getBoxscore`, which de-dupes requests for 2s (60s once a game is final) and stamps a shared `fetchedAt`. This keeps the bar and sidebar on the same moment, so don't bypass it.
3. Snapshots go into `dataBuffer` and `fantasyBuffer` (max 120 each). Broadcasters run every 1s, choose one with `pickDelayed`, and send it to `overlayTargetTabId` only.
4. The content script receives `UPDATE_BOXSCORE` and `UPDATE_FANTASY`. The same snapshot is re-sent every second, so receivers de-dupe on `fetchedAt` / `updatedAt`. Without that, the sidebar's local clocks freeze.
5. When the simulator stops, `RESET_BOXSCORE` and `RESET_FANTASY` clear its mock data from the bar and sidebar.

Fantasy snapshots skip the TV delay on manual refresh, or when no roster game is live or may have just ended (`mayHaveJustEnded`: tip-off less than 5 hours ago). The ESPN roster is cached for 60s.

### Streaks

- `getStreaks` works out every streak from the full play-by-play on each poll and puts it in the `UPDATE_BOXSCORE` payload, so it follows the TV delay. It sorts by `orderNumber` because the NBA lists some plays out of order, and uses game clock only.
- An effect's `level` rises at each milestone. The overlay compares it with the previous payload (`getNewMilestones`) and plays the big animation and the 4-second label only then. A streak that was already going when the game opened gets neither.
- All effects share one WebGL context, drawn at 30fps. `prepareEffects` compiles the shader in the background when the bar appears; compiling it on first use froze the page for over a second. Don't read `LINK_STATUS` before `isReady` allows it.
- `StreakEffects` needs a positioned parent with `isolation: isolate`.

### Settings and modes

- Settings live in `chrome.storage.local`, called directly. `@plasmohq/storage` is not installed.
- `displayMode`: `off | statbug | fantasy | both` (default `statbug`). `fourthStatMode`: `fouls | fpts` (default `fouls`). `streakEffects`: boolean (default on).
- The content script reacts to both storage changes and runtime messages. Changing the display mode from the popup also makes the active tab the overlay target. The overlay is on in that tab only: the popup and sidebar ask the worker (`GET_DISPLAY_MODE`), which answers `off` for every other tab. Don't read `displayMode` from storage to decide whether a tab shows something. A failed message doesn't mean the tab is gone, as it may be loading; it is forgotten only once closed.

### Things to preserve

- **Service worker lifetime:** Chrome suspends idle workers, which kills `setInterval`. The `statbug-keepalive` port (20s ping, from the overlay's tab only) and the 1-minute alarm both exist to prevent stalled polling. In-memory state is lost if the worker restarts.
- **NBA requests:** try the CDN first, then the S3 fallback. Use `cache: "no-cache"`, not `no-store`: S3 sends about 400 KB of uncompressed play-by-play, and this skips it when nothing has changed. A `declarativeNetRequest` rule rewrites headers for the extension's own NBA requests only; keep its `initiatorDomains` restriction. A 403/404 on a boxscore usually means the game hasn't started.
- **Permissions:** ask for as few as possible, or the Chrome Web Store may reject the update. `<all_urls>` already covers `tabs.query` by URL, `tab.url` on web pages and every API host.
- **New API hosts:** add them to `connect-src` in the `package.json` manifest CSP as well as to host permissions if needed. Update `PRIVACY.md`, `README.md` and `docs/store-listing.md` when data use or permissions change.
- **ESPN:** requests use `credentials: "include"` so private leagues work. Never read, store or log the cookies.
- **Roster matching:** only an unknown ESPN team ID or no game on today's scoreboard may drop an active player. A missing boxscore or a name mismatch must still return a card with zero stats. Never match on surname alone; that can show a teammate's stats. If a player wrongly shows zeros because ESPN and NBA.com use different first names, add the pair to `src/fantasy/nicknames.ts`.
- **Fullscreen:** both overlays must stay inside the `statbug-permanent-root` container, which moves into the fullscreen element.
- **Spoilers:** with a TV delay set, the popup must not show live scores or clocks, or a final score until the delay has passed since it first saw the game finished (`holdBackFinals`). The overlay must never receive data newer than the delay: until there is some, the worker sends `WAITING_BOXSCORE` or `WAITING_FANTASY` instead.
- **Duplicated code:** `popup/schedule.ts` has a direct-fetch fallback that mirrors `nba/api.ts`. Change both together.

### Style

Prettier: no semicolons, double quotes, no trailing commas, sorted imports. TypeScript is not in strict mode, and `verbatimModuleSyntax` requires `import type` for types. The overlays use inline styles with the font and panel color from `src/shared/theme.ts`; the popup uses `src/popup/style.css`. In the popup, team colors belong to the scoreboard at the top and red to live games and errors; the rest is neutral.

## Simulator

The simulator plays a scripted LAL @ BOS 4th quarter, so the UI can be tested without live games or an ESPN account.

1. Run `npm run dev` and load `build/chrome-mv3-dev`. The simulator card always shows in dev builds. In production builds, click the popup header 5 times to toggle it.
2. Open a normal web page (not `chrome://` or the Chrome Web Store) and open the popup from that tab.
3. Pick a display mode. Use **Fantasy** or **Both** to include the sidebar; from Off or Statbug, starting the simulator uses Statbug mode.
4. Click **Start Simulation**. Stop it with the same button, or by setting the display mode to Off.

It advances every 3.5s through 19 steps (about 67s), then resets and loops:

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
| 11 | LeBron 3PT | |
| 12 | LeBron 3PT, 8-0 run | LeBron hot, faint team fire |
| 13 | Davis dunk, 10-0 run | Team on fire |
| 14 | Reaves 3PT, Tatum's 5th straight miss | Tatum cold, no new team label |
| 15 | LeBron miss, Davis basket, 15-0 run | LeBron cools off, second team milestone |
| 16 | Brown 3PT | Team fire ends |
| 17 | 7 straight Lakers misses | Team cold |
| 18 | 10 straight misses, 3 minutes without points | Second cold milestone |

The sidebar gets 9 mock players: 5 live, 2 upcoming, 2 final. Jokić passes other live players during the loop to exercise sorting, and Giannis reaches 4 then 5 fouls to exercise the foul indicator. No ESPN URL is needed.

What it does not cover:

- NBA and ESPN fetching, roster parsing and matching, and the TV delay. While it runs, real polling is paused and mock data is sent directly to the tab.
- Turnover flashes and a 5th foul in the top bar, substitutions, and pre-game or final states of the main game.

To add a scenario, edit `src/simulator/script.ts`: `applySimStep` and `getClockAndPlay` for the main game, or `OTHER_LIVE_STEPS` and `buildSimFantasySnapshot` for the sidebar. If you change the number of steps, update `SIM_STEP_COUNT`.

## Other docs

- `FANTASY_BRIEF.md` is the original spec for the fantasy feature. All four phases are implemented. Where it differs from the code, the code is right.
- `README.md` is for users and new developers. Keep it in step with features, permissions and the streak thresholds.
- `docs/store-listing.md` has the text for each field of the Chrome Web Store dashboard. Update it for each release.
