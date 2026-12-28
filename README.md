# Statbug

Statbug is a Chrome extension that overlays live NBA player stats on top of the web page you choose, such as a streaming tab or sports page. It is built with Plasmo and React.

The extension currently has two display modes:

- Off
- Statbug

## Features

### Statbug Overlay

Statbug shows a top-screen roster bar with the 10 players currently on the court.

For each player, it shows:

- Headshot
- Name
- Jersey number and position
- Points, rebounds, assists, and personal fouls
- Foul danger states
- Click-to-expand full player stats: minutes, FG, 3PT, FT, OREB, STL, BLK, TO, and plus/minus

The bottom strip includes:

- Away and home team tabs
- Timeout dots
- Foul/bonus status
- Live play-by-play
- Expandable team stats drawers

### Any-Site Overlay Targeting

The content script is available on regular web pages, and the popup targets the active tab when Statbug is enabled. That means you can open a streaming site, sports site, or other normal web page, click the extension icon from that tab, and enable Statbug there.

Only the selected target tab receives live overlay updates. Other open tabs are turned off so split-screen browsing does not show duplicate overlays.

Chrome does not allow extensions to inject into every page type. Pages such as `chrome://`, Chrome Web Store, extension pages, and some browser-controlled pages cannot host the overlay.

### Compact Layout

Statbug switches to a compact vertical card layout on narrower windows. Compact mode uses fluid sizing so player names, stat numbers, labels, badges, headshots, and expanded stat drawers scale with the window width.

This is intended for split-screen viewing.

### Animations

- Scoring highlights the player/team.
- Rebounds flash purple.
- Assists flash blue.
- Blocks, steals, turnovers, and foul-danger events temporarily rotate into the fourth stat slot.

### TV Delay Sync

The popup includes a TV delay setting. Set the number of seconds your stream is behind live action, and Statbug will delay displayed data to better match your broadcast.

## Developer Setup

### Prerequisites

- Node.js v18 or higher
- npm
- Google Chrome

### Install

```bash
git clone https://github.com/DanteChandler/Statbug.git
cd Statbug
npm install
```

### Development Build

```bash
npm run dev
```

Plasmo outputs the development extension to:

```text
build/chrome-mv3-dev
```

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable Developer mode
3. Click Load unpacked
4. Select `build/chrome-mv3-dev`

### Production Build

```bash
npm run build
```

Plasmo outputs the production extension to:

```text
build/chrome-mv3-prod
```

## How To Use

1. Open the website where you want Statbug to appear.
2. Click the Statbug extension icon while that tab is active.
3. Select an NBA game from the popup.
4. Choose Statbug.
5. Set TV delay if needed.
6. Click players in the Statbug bar to expand their full stats.
7. Click team tabs to expand team stats.

To move Statbug to a different tab, open the popup from that tab and choose Statbug again.

## Project Structure

```text
nba-scorebug/
├── src/
│   ├── background/    # Service worker: data fetching, tab targeting, delay buffer
│   ├── content.tsx    # Content script entry
│   ├── overlay/       # Statbug bar injected into web pages
│   ├── fantasy/       # ESPN fantasy sidebar, roster sync and scoring
│   ├── popup/         # Extension popup: game selector, settings, schedule calendar
│   ├── nba/           # NBA data fetching and parsing
│   ├── simulator/     # Offline live game simulation engine (developer testing)
│   └── shared/        # Settings, types and TV delay
├── tests/             # Vitest tests, mirroring src/
├── assets/            # Extension icons
├── package.json
└── tsconfig.json
```

## Data Sources

Statbug uses NBA's public live data JSON endpoints. It first tries NBA's CDN, then falls back to NBA's mediaops S3 source if the CDN rejects extension-origin requests.

| Endpoint                                                              | Used for                         |
| --------------------------------------------------------------------- | -------------------------------- |
| `cdn.nba.com/.../todaysScoreboard_00.json`                            | Today's game list                |
| `cdn.nba.com/.../boxscore_{gameId}.json`                              | Live scores, player stats, clock |
| `cdn.nba.com/.../playbyplay_{gameId}.json`                            | Live play descriptions           |
| `nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/...` | Fallback live data source        |

The background service worker polls live game data every 5 seconds, stores a short delay buffer, and sends updates only to the selected overlay tab.

## Permissions

Statbug requests these Chrome permissions:

| Permission              | Why it is needed                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `storage`               | Saves selected game, display mode, TV delay, and selected target tab locally.                                       |
| `tabs`                  | Finds the active tab chosen by the user and sends the overlay only to that tab.                                     |
| `declarativeNetRequest` | Adjusts NBA data requests so the public NBA endpoints respond reliably from an extension context.                   |
| `<all_urls>`            | Allows Statbug to draw its overlay on the normal web page selected by the user, such as a streaming or sports site. |

Statbug does not collect analytics, sell user data, or profile browsing activity.

See [PRIVACY.md](./PRIVACY.md) for the full privacy policy.

## Release

Current version: `0.2.2`
