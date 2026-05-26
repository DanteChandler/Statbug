# Privacy Policy

Effective date: May 26, 2026

Statbug is a Chrome extension that overlays live NBA player and team stats on the browser tab selected by the user.

## Data Collection

Statbug does not collect, sell, transmit, or share personal information.

The extension does not use analytics, advertising trackers, affiliate tracking, or user profiling.

## Local Storage

Statbug stores a small amount of extension preference data locally in Chrome storage:

- Selected NBA game ID
- Display mode
- TV delay setting
- Selected overlay target tab ID

This information stays in the user's browser and is used only to make the extension work.

## Website Access

Statbug asks for access to regular web pages so it can draw the overlay on the tab selected by the user, including streaming or sports websites. The extension does not read page contents for analytics or profiling.

## NBA Data

Statbug fetches public NBA live data from NBA endpoints, including:

- `cdn.nba.com`
- `nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com`

This data is used to show NBA game, player, team, and play-by-play information in the overlay.

## Chrome Permissions

Statbug uses:

- `storage` to save extension preferences locally.
- `tabs` to target the active tab selected by the user.
- `declarativeNetRequest` to make NBA live data requests work reliably.
- `<all_urls>` so the overlay can appear on the user-selected web page.

## Contact

For questions or support, use the project repository:

https://github.com/DanteChandler/Statbug
