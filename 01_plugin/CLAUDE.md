# CLAUDE.md: how to build FOMO Bank

FOMO Bank is a Brave extension for YouTube. **What** to build is in [PRD.md](PRD.md): features (F1 to F13), data, look and feel, scope and the "Done when" tests. This file says **how** to build it. Do not copy requirements from the PRD into this file or into code comments; refer to them by number (for example "F3").

## The documents win
- PRD.md and this file are the source of truth. If the code disagrees with either, the code is wrong: fix the code.
- If the two documents disagree with each other, or a requirement looks wrong or impossible, stop and ask the user. Do not pick one quietly.
- Change a document only when the user says so. Never edit a document to match what the code happens to do.

## Tech rules
The "Tech rules" section of PRD.md is binding. On top of it:
- Build only the version the user asked for. Version 1 code has no Version 2 or 3 features, no sign-in, no extra permissions and no network requests.
- No npm packages, no bundler, no TypeScript, no CDN links. Every file is loaded as written.
- The extension runs as a content script on `https://www.youtube.com/*`. Content scripts cannot be ES modules, so files are listed in load order in `manifest.json` and share one global object, `FomoBank`. From Version 2 there is also one background script, for the toolbar badge only (F8).
- The panel is built inside a Shadow DOM root so YouTube's styles and ours cannot affect each other. The panel's styles are kept as text in `src/panel-style.js` and added inside that root with a `<style>` element, because CSS listed in the manifest reaches only the page, not the panel.

## Manifest (Version 1)
- `permissions` is `["storage"]` and nothing else. No `host_permissions`: the content script's match on youtube.com is enough.
- No background script and no toolbar pop-up. The extension's toolbar icon does nothing in Version 1. (F8 in Version 2 adds a background script; see "Toolbar badge" below.)
- The content script runs in the main page only (`all_frames` stays off), so it never runs inside players embedded on other sites.
- One page stylesheet, `src/page.css`, is listed in the manifest. It holds the single rule that hides marked tiles.
- Videos open through an ordinary link with `target="_blank"` and `rel="noopener"`. No `tabs` permission.
- As built so far in Version 2 (F7 to F10): the manifest also has an empty `action` entry and `background.service_worker`. `permissions` is still `["storage"]` only, and there are still no `host_permissions` and no network requests. Only F6 will change that.

## File layout
```
manifest.json
src/selectors.js     every YouTube selector and page event name, nothing else
src/logic.js         pure functions: time maths, dates, formatting, text parsing, list rules
src/storage.js       the only file that touches chrome.storage
src/youtube.js       finds tiles on the page, reads them, marks parked ones hidden
src/panel-style.js   the panel's styles, as text
src/panel.js         button and panel
src/page.css         the one rule that hides marked tiles
src/content.js       start-up and wiring
src/background.js    Version 2: the toolbar badge, and nothing else
tests/logic.test.js  Node tests for src/logic.js
```

## API details
**Browser (Version 1)**
- Brave uses the same extension interfaces as Chrome, under the `chrome.` name. Target Brave only. When talking to the user say "Brave", not "Chrome".
- Storage is `chrome.storage.local`, used with `await`. Three keys:
  - `version`: a number, starting at 1. Raise it whenever the shape of the stored data changes.
  - `later`: an object keyed by YouTube video id. Each entry holds `id`, `title`, `channel`, `seconds`, `viewsText`, `ageText` and `parkedAt` (a timestamp number from `Date.now()`).
  - `days`: an object keyed by local date `YYYY-MM-DD`. Each entry holds `{ seconds, count, videos }`, where `videos` is a table of video id to the seconds counted for it that day.
- Counting rules (F4, F5, F9):
  - Parking looks the video id up in today's `videos` table. If it is already there, the day's totals do not change. If not, add it and raise `seconds` and `count`.
  - "Same day" means the local date of `parkedAt` equals today's local date. A same-day Remove or Undo takes the id out of that day's `videos` table and lowers `seconds` and `count`. Neither ever goes below zero.
  - Opening a video from the Later tab follows the same rule as Remove (F9): on the day it was parked it comes off that day's totals, and on a later day `days` does not change.
  - Always look videos up by id, never by title: titles repeat, and channels change them.
- Build the date key from the local year, month and day. Never use `toISOString()` for it, because that gives the UTC date and breaks "today" (F4).
- Functions that depend on the time take `now` as an argument, so tests can pass any date. Work out today's key each time the panel opens and on every save; never keep the one from page load.
- Saving safely:
  - `storage.js` reads fresh before every change and never works from a kept copy.
  - Changes run one at a time, through a queue, so two saves cannot overwrite each other.
  - The "Later" button is disabled the moment it is pressed.
  - Listen to `chrome.storage.onChanged` so every open YouTube tab updates its counter, Later list and hiding.

**YouTube page (Version 1)**
- Checking selectors: before writing or changing anything in `src/selectors.js`, look at the live home page in this app's browser pane, where the user has signed in to YouTube. The user signs in; Claude never types passwords. Do not write selectors from memory. Confirm once in Brave too, because YouTube's layout can differ between browsers.
- YouTube moves between pages without a full reload. One "check the page" function decides everything: whether this is the home page (the address path is `/`), whether our button exists, and which tiles are hidden. (From Version 2 it also handles a video page: see "Video page" below.) Run it at start-up, on YouTube's navigation event (its name lives in `selectors.js`), and from a `MutationObserver`. Never depend on the navigation event alone.
- Batch the checks to a few per second at most, and only change a mark when its value differs. Our own changes trigger the observer, so anything else loops.
- Start-up may run more than once. It first checks whether our button already exists.
- Hiding (F3, F5): every check goes through every tile. If the tile's video is in the Later list, set `data-fomo-hidden` on it; if not, remove it. Never rely on a mark set earlier, because YouTube reuses tiles for different videos. Mark the outermost element of the tile so the grid closes the gap.
- Identify a video by its id, taken from the `v=` part of its link.
- Decide what to skip by the shape of the link and the length, never by words on the page, which change with YouTube's language. A link containing `/shorts/` is a Short. A link with `list=` is a playlist or mix. No length in `m:ss` or `h:mm:ss` form means skip, which covers live and upcoming videos. A tile with no ordinary watch link is an ad. These rules live in `logic.js`.
- A content script can read only what is in the page's elements. It cannot read YouTube's own page data.
- Two things to check on the live page before building F1, and to bring to the user if true:
  - Lengths may be missing for tiles below the visible screen, leaving fewer than 10 videos.
  - YouTube's mini player also sits in the bottom-right corner. If it covers our button, move the button up while the mini player is showing.

**Network (PRD test 8)**
- The extension contacts nothing. No `fetch`, `XMLHttpRequest`, `WebSocket` or `sendBeacon`, and no images, fonts or stylesheets loaded from any site.
- So the panel shows no thumbnails and uses fonts already on the computer.
- Opening a video in a new tab when the user clicks is not a request by the extension.

**Average and streak (Version 2 only, F7)**
- Both are worked out from `days` each time they are shown, by pure functions in `logic.js` that take `now`. Nothing new is stored.
- A day "has a save" when its `videos` table is not empty.
- Count calendar days from local year, month and day, never by dividing milliseconds by 24 hours alone: a day is 23 or 25 hours long when the clocks change.
- If the first saved day is after today (the computer's date was moved back), treat the number of days as 1. Never divide by zero or a negative number.
- Tests cover: one day, a gap of empty days, a month boundary, a streak that ends yesterday, a streak broken by an empty day, and no saves at all.

**Honest counting (Version 2 only, F9)**
- A same-day Open does to `days` exactly what a same-day Remove does. Use the one rule for both; do not write a second copy.
- This replaced the Version 1 counting rule that Open changes nothing in `days`. That still holds for an Open on a later day.

**Video page (Version 2 only, F10)**
- A video page is the address path `/watch`. `logic.js` decides the kind of page ('home', 'watch' or neither) from the path; the "check the page" function shows the button on both kinds.
- The sidebar has its own area and tile selectors in `selectors.js`. The inside of a tile (link, title, length, channel, views, age) is the same as on the home page, so those selectors and `readTile` are shared. Do not copy them.
- Every check marks parked tiles in both areas, home grid and sidebar, because a page left earlier stays in the document and is shown again without being rebuilt.
- Fullscreen is read from `document.fullscreenElement`, not from a YouTube attribute, and `fullscreenchange` triggers a page check.
- The sidebar selectors were read from a video page already open in this app's browser pane. Claude does not open a video on the user's account without asking, because that adds it to their watch history.

**Toolbar badge (Version 2 only, F8)**
- The badge is written with `chrome.action.setBadgeText`. Only a background script can do that, so F8 adds one: a service worker, `src/background.js`, listed under `background.service_worker` in the manifest, plus an empty `action` entry. This replaces the Version 1 rule "no background script". No new permission is needed.
- The background script cannot use `FomoBank` from the content scripts. It loads `src/logic.js` with `importScripts` and reads `chrome.storage.local` itself, read-only. It never writes storage.
- The total is the sum of `seconds` over every day in `days`. Never keep a separate running total: it would drift from `days`.
- Turning the total into badge text ("45m", "7h", "12d") is a pure function in `logic.js`, with tests for each boundary: under an hour, exactly 1 hour, just under and exactly 8 hours, 16 hours, and a large number of days.
- Update the badge when the service worker starts, on `chrome.runtime.onInstalled` and `onStartup`, and on `chrome.storage.onChanged`. A service worker is stopped when idle, so never rely on a variable or timer kept in it.
- An empty total sets the badge text to an empty string, which hides the badge.
- The toolbar icon still opens no pop-up.

**YouTube Data API (Version 2 only)**
- This section is for F6, which is not built. Confirm every detail below against Google's current documentation before building it.
- Adding to a playlist is `playlistItems.insert`; listing the user's playlists is `playlists.list`. Both need Google sign-in (OAuth).
- Sign in with `chrome.identity.launchWebAuthFlow`. Do not rely on `chrome.identity.getAuthToken`, which depends on a Brave setting.
- Sign-in is tied to the extension's id, which changes if the project folder is moved or renamed. Fix the id in the manifest before building F6.
- There is a daily quota, and adding to a playlist costs far more of it than reading does. Never call the API in a loop or on page load.
- Keys and client ids never go in git. Tokens are kept in `chrome.storage.local` only.

## Code style
- Modern plain JavaScript: `const` and `let`, `async`/`await`, strict equality, semicolons, two-space indent.
- Small functions with plain names. Comments explain why, not what.
- Never use `innerHTML` or similar. Build elements with `createElement` and `textContent`, because video titles are untrusted text.
- Everything we add to the page is named for us: classes and ids start with `fomo-`, attributes with `data-fomo-`.
- Keep page reading (`youtube.js`), storage (`storage.js`) and logic (`logic.js`) apart. `logic.js` never touches the page or `chrome.`.

## Errors
- The extension must never break YouTube. Wrap each entry point (start-up, event handlers, observers) in `try`/`catch`, and make sure every promise is awaited inside one or has its own `.catch`.
- No empty `catch`. Log with `console.warn` or `console.error`, always prefixed `[FOMO Bank]`.
- If the page cannot be read, show the message the PRD gives for an empty list and log which selector found nothing.
- If saving fails, do not change the counter or the list on screen, and show a short message in the panel.
- If the extension was reloaded while a YouTube tab was open, its old copy stops working and its `chrome.` calls fail. Catch that and show "Reload this page to use FOMO Bank".
- Never use `alert()`.

## Testing
- Logic tests use Node's built-in runner, with nothing to install:
  ```
  node --test
  ```
- Node only finds test files whose names end in `.test.js`. `logic.js` ends with a short export that works both ways: it adds itself to `FomoBank` in the browser and to `module.exports` in Node.
- All text handling lives in `logic.js` and is tested: length text to seconds, video id from a link, which tiles to skip. So is every counting rule: adding lengths, rounding, the midnight rollover, counting a video once per day, same-day removal, never going below zero.
- Finding elements on the page (`youtube.js`, `selectors.js`) cannot be tested by Node. It is tested by hand only.
- The PRD's "Done when" list is the acceptance test for a version. Tests 1 to 7 are done by hand in Brave, or by Claude when a browser of the user's is connected. Test 6 (changing the computer's date) is always the user's. Test 8 is checked by reading the manifest and searching the code.
- This app's browser pane cannot load the extension. It is only for looking at YouTube's page.
- To try a change: open `brave://extensions`, turn on Developer mode, choose "Load unpacked" and pick this folder. After any code change, press the reload arrow on the extension's card **and** reload the YouTube tab.
- Do not move or rename the project folder once the extension is loaded. Brave then treats it as a new extension and the saved data starts empty.
- Report results honestly: say which tests were run, which passed, and which could not be run and why. Never say a hand test passed unless the user ran it.

## How we work
- Do not write code or change a document until the user says to. "Don't change anything yet" means answer only.
- A go-ahead covers only the features the user names. Build them one at a time, in PRD order unless the user names another order. After each one, run the logic tests, tell the user which "Done when" tests to try, then stop and wait.
- If the PRD does not answer a question, ask. Do not guess.
- If something is not technically possible, say so plainly and offer the nearest thing that is.
- Explain in plain English. The user is building this for a course and should be able to follow every step.
- Commit only when the user asks.
