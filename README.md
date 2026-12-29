# Statbug

Statbug is a Chrome extension that shows live NBA stats on top of the web page you choose, such as the tab you're streaming a game in. It can also show your ESPN Fantasy Basketball team in a sidebar.

[Install it from the Chrome Web Store](https://chromewebstore.google.com/detail/fcjhddblmkpdlknemkonogpbgmkeggle)

Statbug is an unofficial fan project. It is not affiliated with, endorsed by or sponsored by the NBA, its teams or ESPN. Team names, logos and player photos belong to their owners.

## Display modes

| Mode    | What it shows                               |
| ------- | ------------------------------------------- |
| Off     | Nothing                                     |
| Statbug | The top bar, for one game you pick          |
| Fantasy | The sidebar, with your ESPN team's players  |
| Both    | The top bar, with the sidebar underneath it |

The overlay is on in one tab at a time. It also works in fullscreen.

## Features

### Top bar

The top bar shows the 10 players on court. Each card has the player's photo, name, jersey number, position, points, rebounds, assists and a fourth stat.

- **Fourth stat:** personal fouls by default, or fantasy points. Blocks, steals and turnovers take over this slot for 10 seconds when they happen. So do 4th and 5th fouls, or every foul if the slot shows fantasy points.
- **Full stat line:** click a player for minutes, shooting, offensive rebounds, steals, blocks, turnovers and plus/minus.
- **Team stats:** click a team in the strip under the cards.
- **Latest play:** shown in the middle of the strip, with timeouts left beside each team in wide windows.
- **Flashes:** scoring, rebounds and assists each have their own animation.

Below 1300px wide, the bar switches to a compact layout that suits split-screen viewing.

### Streaks

Teams and players catch fire when they're hot and frost over when they're cold. You can turn this off in the popup.

|        | Hot                                                               | Cold                                            |
| ------ | ----------------------------------------------------------------- | ----------------------------------------------- |
| Team   | A 10-0 run, with a faint glow from 8-0                            | 7 straight misses, or 3 minutes without a point |
| Player | 3 baskets within 3 minutes, or 5 in a row over any length of time | 5 straight misses                               |

Times are game clock. Free throws count towards a team's run, but not towards a player's streak or a team's misses.

### Fantasy sidebar

Paste your ESPN team URL into the popup's Fantasy tab, then choose Fantasy or Both. The sidebar lists the players in your active lineup who have a game today, with their fantasy points, points, rebounds, assists and game clock. Live games come first, then upcoming games, then finished ones. Bench and IR players are left out.

- Private leagues work if you're signed in to ESPN in the same Chrome profile.
- Fantasy points use ESPN's standard points scoring. If your league has custom scoring, the totals will differ from ESPN's.
- The ↻ button updates the sidebar straight away. It skips the TV delay, so it can show you a spoiler.

### TV delay

Set how many seconds your stream is behind live, up to 120. Statbug holds its stats back to match, and the popup hides live scores and results that have only just come in.

### Schedule

The popup's Schedule tab is a monthly calendar of NBA games. Click a day to see its games and start times in your time zone.

## How to use

1. Open the page you're watching on.
2. Click the Statbug icon and pick a game in the Games tab.
3. Choose Statbug or Both. For Fantasy or Both, add your ESPN team URL in the Fantasy tab.
4. Set a TV delay if your stream is behind, and click Save.

To move Statbug to another tab, open the popup from that tab and choose a mode there.

If the popup says to refresh the page, the page was already open when Statbug was installed or updated. Chrome doesn't let extensions run on some pages, including `chrome://` pages and the Chrome Web Store.

## Data sources

| Source                                               | Used for                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| `cdn.nba.com`                                        | Today's games, box scores, play-by-play, schedule, logos and photos |
| `nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com` | Fallback for the same data, except logos and photos                 |
| `lm-api-reads.fantasy.espn.com`                      | Your ESPN roster, only if you set up the sidebar                    |

While the overlay is on, Statbug checks for new game data every 5 seconds. There is no Statbug server.

## Permissions and privacy

| Permission              | Why it is needed                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `storage`               | Saves your settings on your computer                                                                |
| `alarms`                | Restarts live updates if Chrome suspends the extension                                              |
| `declarativeNetRequest` | Changes the headers on Statbug's own NBA data requests, which the NBA's server can otherwise reject |
| `<all_urls>`            | Lets the overlay appear on whichever site you watch on, and lets Statbug request NBA and ESPN data  |

Statbug has no analytics or ads, and sends nothing to the developer. Its use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. See the [privacy policy](./PRIVACY.md) for details.

## Development

You need Node.js (CI uses version 24), npm and Chrome.

```bash
git clone https://github.com/DanteChandler/Statbug.git
cd Statbug
npm install
npm run dev
```

Then load it in Chrome:

1. Open `chrome://extensions` and turn on Developer mode.
2. Click Load unpacked and choose `build/chrome-mv3-dev`.

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Builds to `build/chrome-mv3-dev` and rebuilds on changes  |
| `npm run build`     | Production build, to `build/chrome-mv3-prod`              |
| `npm run package`   | Zips the production build, to `build/chrome-mv3-prod.zip` |
| `npm run typecheck` | Type check                                                |
| `npm test`          | Runs all tests                                            |

To try Statbug when no games are on, use the simulator. It plays a scripted Lakers at Celtics 4th quarter. Its card always shows in the popup of a development build. In a production build, click the Statbug title in the popup 5 times to show it.

```text
src/
├── content.tsx    # content script entry
├── background/    # service worker: data fetching, TV delay, which tab has the overlay
├── overlay/       # top bar and streak effects
├── fantasy/       # sidebar, ESPN roster and fantasy scoring
├── popup/         # game picker, settings and schedule
├── nba/           # NBA data fetching, parsing and streaks
├── simulator/     # scripted game for testing
└── shared/        # settings, types and TV delay
tests/             # Vitest tests, mirroring src/
docs/              # Chrome Web Store text
```

[CLAUDE.md](./CLAUDE.md) covers the architecture in more depth. Releases are uploaded to the Chrome Web Store by hand, using the text in [docs/store-listing.md](./docs/store-listing.md).
