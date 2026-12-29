# Privacy Policy

Effective date: December 29, 2026

Statbug is a Chrome extension that overlays live NBA player and team stats on the browser tab selected by the user. It includes an optional ESPN Fantasy Basketball sidebar. It is an unofficial fan project, not affiliated with the NBA or ESPN.

## Data Collection

Statbug does not send any user data to the developer, and the developer has no servers that receive it. Statbug does not sell user data or share it with advertisers or data brokers.

The extension does not use analytics, advertising trackers, affiliate tracking, or user profiling.

## Local Storage

Statbug stores a small amount of data locally in Chrome storage:

- Selected NBA game ID
- Selected overlay target tab ID
- Display mode, fourth stat slot choice, and whether the fantasy sidebar is collapsed
- TV delay and streak effects settings
- Today's finished games and when the popup first saw each one, so that a TV delay can hold back final scores
- Developer mode setting
- A cached copy of the NBA schedule (teams and start times), and when it was fetched
- If you set up the fantasy sidebar: your ESPN team URL, the league ID, team ID and season taken from it, and the status of the last ESPN request (such as whether you need to sign in)

This data is used only to make the extension work. Removing the extension deletes it.

## ESPN Fantasy (Optional)

If you paste your ESPN team URL into Statbug and turn on the Fantasy or Both display mode, the extension requests your league's roster data from ESPN (`lm-api-reads.fantasy.espn.com`).

- The request includes your league ID, team ID and season.
- Your browser attaches your existing ESPN cookies to the request, so that private leagues work. Statbug does not read or store these cookies, and never asks for your ESPN password.
- Statbug uses the player names, teams and lineup positions in the response to show your active players. The roster is held temporarily in memory and is not saved to storage.

ESPN handles these requests under its own privacy policy. If you do not set up the fantasy sidebar, Statbug makes no requests to ESPN.

## NBA Data

Statbug fetches public NBA data, including scoreboards, box scores, play-by-play, schedules, player headshots and team logos, from:

- `cdn.nba.com`
- `nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com`

It requests this data when you open the popup and while the overlay is on.

As with any web request, these services receive standard information such as your IP address. The overlay's logos and player photos load as part of the page you are on, so your browser may also tell `cdn.nba.com` which site that is (for example `https://example.com`).

## Website Access

Statbug asks for access to web pages so it can draw the overlay on the tab selected by the user, including streaming or sports websites. The extension does not read, collect or transmit page contents.

## Chrome Permissions

Statbug uses:

- `storage` to save the data listed above.
- `alarms` to restart live updates if Chrome suspends the extension.
- `declarativeNetRequest` to adjust request headers on NBA data requests so that they work reliably.
- `<all_urls>` so the overlay can appear on the user-selected web page, and to request NBA data and your ESPN fantasy roster.

## Limited Use

Statbug's use of information complies with the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact

For questions or support, use the project repository:

https://github.com/DanteChandler/Statbug
