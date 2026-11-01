# Project Brief: ESPN NBA Fantasy Integration & Display Modes

## CRITICAL GIT RULE
Before modifying any code, verify we are working on a new feature branch branched off `dev` (e.g., `git checkout -b feat/espn-fantasy-integration dev`). Do NOT commit directly to `main` or `dev`.

## Architectural Overview
We are expanding NBA Statbug (React + Plasmo Chrome Extension) to support ESPN NBA Fantasy tracking. This update introduces:
1. **Four Display Modes**: `off` | `statbug` | `fantasy` | `both`
2. **Independent 4th-Slot Stat Toggle**: Standard (`PF` default) vs. Fantasy (`FPTS` default, with `PF` downgraded to a 10-second transient event stat alongside `STL` and `BLK`).
3. **Automated ESPN Roster Sync**: Background service worker fetching the user's active daily lineup from ESPN's v3 Fantasy API (`credentials: 'include'`) and matching players to our existing NBA live stat feed.
4. **10% Right-Hand Fantasy Sidebar**: A translucent vertical overlay displaying active roster players with games today, collapsible in both normal and fullscreen views.

Execute this implementation strictly in the 4 sequential phases below. Stop after each phase so we can test and verify before moving to the next.

---

## PHASE 1: State Management, Storage Schema & Scoring Engine

### 1.1 Storage & Settings Schema (`@plasmohq/storage`)
Update our extension settings state and popup UI controls to store and manage the following properties:
- `displayMode`: `'off' | 'statbug' | 'fantasy' | 'both'` (Default: `'statbug'`)
- `fourthStatMode`: `'fouls' | 'fpts'` (Default: `'fouls'` — independent toggle)
- `espnLeagueUrl`: `string` (User pastes their ESPN Fantasy team URL, e.g., `https://fantasy.espn.com/basketball/team?leagueId=123456&teamId=1&seasonId=2027`)
- `espnConfig`: `{ leagueId: string; teamId: number; seasonId: number } | null` (Parsed automatically from `espnLeagueUrl`)

### 1.2 ESPN Standard H2H Points Formula Utility
Create a pure utility function `calculateEspnFantasyPoints(playerStats)` that computes real-time fantasy points from our existing NBA live player boxscore object using ESPN's standard H2H Points weights:
- **Point (PTS)**: `+1`
- **Three-Pointer Made (3PM / FG3M)**: `+1`
- **Field Goal Attempted (FGA)**: `-1`
- **Field Goal Made (FGM)**: `+2`
- **Free Throw Attempted (FTA)**: `-1`
- **Free Throw Made (FTM)**: `+1`
- **Rebound (REB)**: `+1`
- **Assist (AST)**: `+2`
- **Steal (STL)**: `+4`
- **Block (BLK)**: `+4`
- **Turnover (TO / TOV)**: `-2`

*Formula verification:*
`FPTS = (PTS * 1) + (FG3M * 1) - (FGA * 1) + (FGM * 2) - (FTA * 1) + (FTM * 1) + (REB * 1) + (AST * 2) + (STL * 4) + (BLK * 4) - (TOV * 2)`

---

## PHASE 2: Main Statbug 4th-Slot `FPTS` Toggle & 10s Transient Flash Logic

### 2.1 Persistent 4th Slot Logic
Update the main top-of-screen Statbug player stat display component:
- Read `fourthStatMode` from storage.
- If `fourthStatMode === 'fouls'`, keep existing behaviour (`PTS | REB | AST | PF`, where transient events temporarily replace `PF`).
- If `fourthStatMode === 'fpts'`, the baseline 4th slot displays `FPTS` (calculated live via `calculateEspnFantasyPoints`).

### 2.2 Transient Stat Override (10-Second Flash)
When `fourthStatMode === 'fpts'`:
- Downgrade Personal Fouls (`PF`) to a transient event trigger, identical to Steals (`STL`) and Blocks (`BLK`).
- When a player records a delta increase in `STL`, `BLK`, or `PF`, temporarily override the `FPTS` 4th slot with the triggered stat (`STL`, `BLK`, or `PF`) for **10 seconds** (`10000ms`), then revert cleanly to `FPTS`.
- Ensure timer cleanup on component unmount or subsequent stat triggers to prevent race conditions.

---

## PHASE 3: Automated ESPN Fantasy Roster Sync & NBA Player Matcher

### 3.1 Manifest Permissions
In `package.json` (Plasmo manifest overrides), add host permissions for ESPN API requests:
- `"host_permissions": ["*://*.espn.com/*"]`

### 3.2 Background Service Worker API Fetcher
Create a background message handler / service worker module to fetch the user's active roster:
- **Endpoint**: `https://lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons/${seasonId}/segments/0/leagues/${leagueId}?forTeamId=${teamId}&view=mRoster`
- **Fetch Options**: `{ method: 'GET', credentials: 'include' }` (This automatically attaches the user's active `swid` and `espn_s2` session cookies from Chrome if their league is private, without manual token entry).
- **Active Lineup Filter**:
  - Locate the team matching `teamId`, then iterate over `roster.entries`.
  - Filter **OUT** Bench and IR slots (`lineupSlotId === 12` is Bench, `lineupSlotId === 13` is IR). Only retain active starting slots (`lineupSlotId` 0 through 11).

### 3.3 NBA Feed <-> ESPN Athlete Matcher
Since our live game tracker uses NBA.com player data and the roster list comes from ESPN:
- Extract `playerPoolEntry.player.fullName` and `proTeamId` from ESPN's response.
- Create a normalization helper (`normalizePlayerName(name)`) that strips diacritics/accents (e.g., `Nikola Jokić` -> `nikola jokic`), removes suffixes (`Jr.`, `III`, `Sr.`), and lowercases the string.
- Cross-reference the normalized active ESPN roster against today's NBA scoreboard/boxscore feed:
  - Exclude active roster players whose NBA team does **not** have a scheduled game today.
  - Attach today's live NBA boxscore stats, game clock/status (`Pre-Game Start Time`, `Live Qtr + Clock`, or `FINAL`), and calculated `FPTS` to each matched player.

---

## PHASE 4: 10% Right-Hand Fantasy Sidebar Overlay

### 4.1 Conditional Mounting & Fullscreen Support
- Render the Fantasy Sidebar inside the same root/fullscreen-aware overlay container used by the top Statbug so it stays visible during HTML5 Fullscreen video playback.
- Render conditions:
  - Visible when `displayMode === 'fantasy'` or `displayMode === 'both'`.
  - Main top Statbug is visible when `displayMode === 'statbug'` or `displayMode === 'both'`.

### 4.2 Positioning, Width & Collapse Toggle
- **Container Styling**:
  - `position: fixed; top: 0; right: 0; width: 10vw; max-height: 100vh;`
  - Translucent dark glassmorphism background matching the existing top Statbug aesthetic.
  - `z-index: 2147483647; pointer-events: auto; overflow-y: auto;` (Hide scrollbar visually while keeping scroll functionality).
- **Collapse Button**:
  - Include a subtle, persistent toggle tab/chevron on the top-right edge that collapses the `10vw` panel horizontally off-screen (`transform: translateX(100%)`) leaving only a small tab to re-expand it during live or fullscreen viewing.

### 4.3 Player Card Hierarchy & Sorting
- **Sorting Order**:
  1. Live in-progress games first (sorted descending by live `FPTS`).
  2. Upcoming games today second (sorted by tip-off time).
  3. Finished (`FINAL`) games at the bottom (sorted descending by `FPTS`).
- **Compact Card Layout (optimized for `10vw` width)**:
  - **Top Row**: Player Name (Abbreviated first name + Last name, e.g., `L. James`), Team Tricode, and Game Status Pill (`Q3 4:12` in green/red, `7:30 PM` muted, or `FINAL`).
  - **Middle/Main Row**: Prominent bold `FPTS` total.
  - **Bottom Sub-Row**: Compact slash line `PTS / REB / AST` (plus a subtle foul trouble indicator if `PF >= 4`).