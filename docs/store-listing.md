# Chrome Web Store text for 0.4.0

Text for each field of the [developer dashboard](https://chrome.google.com/webstore/devconsole), in the order of its tabs. On GitHub, each box has a copy button.

## Package

Upload `chrome-mv3-prod.zip`, built from `main`. The name, version and short summary come from the zip and can't be edited in the dashboard. The summary is:

> Live NBA player stats and your ESPN fantasy team on top of the web page you choose. Unofficial.

## Store listing

### Description

```text
Statbug puts live NBA stats on top of the page you're watching on, so you don't need a second screen.

Statbug is an unofficial fan project. It is not affiliated with, endorsed by or sponsored by the NBA, its teams or ESPN.

TOP BAR
• See the 10 players on court, with points, rebounds, assists and fouls
• Click a player for their full stat line, or a team for its team stats
• Follow the latest play
• Steals, blocks, turnovers and foul trouble pop up as they happen
• Teams and players catch fire when they're hot and frost over when they're cold

FANTASY SIDEBAR (OPTIONAL)
• Paste your ESPN Fantasy Basketball team URL to see your active players who have a game today
• Fantasy points update live, using ESPN's standard points scoring
• Private leagues work if you're signed in to ESPN in the same Chrome profile

NO SPOILERS
• Set how far your stream is behind, up to 120 seconds, and Statbug holds its stats back to match

ALSO INCLUDED
• Monthly NBA schedule, with start times in your time zone
• Compact layout for split-screen viewing
• Works in fullscreen

HOW TO USE IT
1. Open the page you're watching on.
2. Click the Statbug icon and pick a game.
3. Choose Statbug, Fantasy or Both.
If Statbug asks you to refresh the page, refresh it and open Statbug again.

NEW IN 0.4.0
• Fantasy sidebar for ESPN leagues
• Fire and frost streak effects
• Redesigned popup and top bar
• Better spoiler protection with a TV delay
• Less data downloaded, and one less permission: Statbug no longer asks for "tabs"

PRIVACY
Statbug has no ads or analytics, and sends nothing to the developer. Your settings stay in your browser. If you set up the fantasy sidebar, Statbug requests your roster from ESPN using your existing ESPN sign-in.

Statbug shows stats only. It does not stream or link to games.
```

### Other fields

- **Category:** Entertainment (no change)
- **Language:** English (United Kingdom) (no change)
- **Screenshots:** up to 5, at 1280x800. Replace any that show the old design.

Homepage URL:

```text
https://github.com/DanteChandler/Statbug
```

Support URL:

```text
https://github.com/DanteChandler/Statbug/issues
```

## Privacy practices

### Single purpose

```text
Statbug shows live NBA stats in an overlay on the web page the user chooses. The top bar covers one game, and the optional sidebar covers the NBA players on the user's own ESPN fantasy team.
```

### Permission justifications

`alarms`:

```text
A one-minute alarm restarts live score updates if Chrome has suspended the extension's service worker. Without it, the stats on screen would stop updating during a game.
```

`declarativeNetRequest`:

```text
One rule changes the headers on Statbug's own requests for public NBA stats: it removes Origin and sets Referer to https://www.nba.com/. The NBA's server can reject requests that carry an extension's origin. The rule only covers NBA stats files and only requests made by Statbug itself (initiatorDomains is set to the extension's ID). It never blocks, redirects or changes requests made by websites.
```

`storage`:

```text
Saves the user's settings on their own device: chosen game, display mode, TV delay, streak effects and, if they add one, their ESPN team URL. It also keeps a copy of the NBA schedule for a day so it isn't downloaded each time.
```

Host permission (`<all_urls>`):

```text
Users watch games on many different sites, so Statbug can't list them in advance. It needs access to every site to draw its overlay on the page the user picks, and the overlay appears in one tab at a time, only after the user turns it on. Statbug does not read, collect or change the page's own content. The same permission covers its requests for NBA stats (cdn.nba.com and the NBA's Amazon S3 bucket) and, if the user sets up the fantasy sidebar, their ESPN roster (lm-api-reads.fantasy.espn.com).
```

### Remote code

Choose **No, I am not using remote code**. All of Statbug's code is in the zip. It only downloads data and images.

### Data usage

Tick **Authentication information**, and leave the other types unticked.

- **Why:** for the fantasy sidebar, Chrome attaches the user's ESPN sign-in cookies to Statbug's request to ESPN. Statbug never reads or stores them, but Google counts using authentication cookies as handling user data. This is a cautious reading of the policy, not a certain one. Under-declaring is the bigger risk in a review.
- **What changes:** the current listing says Statbug doesn't collect or use data. After this, it will list authentication information.

Then tick all three certifications. They are true of the code: data is not sold, not used for anything unrelated to the single purpose, and not used for credit or lending.

### Privacy policy URL

```text
https://github.com/DanteChandler/Statbug/blob/main/PRIVACY.md
```

This is the same link as now. It shows the new policy once `dev` is merged into `main`, so submit after that merge.

## Test instructions

Leave the username and password empty.

```text
No account needed. To test without a live game:
1. Open any normal site, e.g. https://example.com
2. Open the Statbug popup and click the "Statbug" title 5 times. A Simulator card appears.
3. Choose Both.
4. Click Start Simulation. A scripted game plays in the top bar and a sample fantasy team in the sidebar.
5. Click a player or team for more stats. Click Off to finish.
Real use: pick a game in the popup, then choose Statbug. ESPN sign-in is only for private leagues.
```

## Submitting

Untick automatic publishing in the last dialog if you want to choose the release moment. You then have 30 days after approval to publish.
