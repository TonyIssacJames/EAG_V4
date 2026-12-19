# PRD: FOMO Bank (Brave extension for YouTube)

## Problem
I open YouTube and watch recommended videos out of fear of missing out, not because I chose to. I have no quick way to say "not now" and no feedback on how much time that choice gives me back.

## Who it's for
Me: one person who watches a lot of YouTube in Brave on a desktop and wants to watch on purpose, not by reflex.

## What it does
It shows my top 10 YouTube recommendations in one small panel, lets me park any of them for later with one click so they stop showing, and counts the minutes I chose not to watch today.

## Features

**Version 1 (smallest useful thing)**
- F1. A small round button fixed in the bottom-right corner of the YouTube home page. Hovering over it or clicking it opens a panel listing the first 10 recommended videos.
  - The button shows only on the home page, including when I come back to it without a page reload. (From Version 2 it also shows on a video page: see F10.)
  - The panel closes about half a second after the pointer leaves both the button and the panel, however it was opened. Pressing Esc also closes it.
  - The list is read fresh from the page each time the panel opens, in page order (left to right, top to bottom).
  - It skips Shorts, ads, live streams, playlists and mixes, videos with no length shown, and videos already parked.
  - If fewer than 10 are found it shows those. If none are found it says "No recommendations found on this page".
- F2. Each row shows title, channel, length, view count and age, as YouTube shows them (e.g. "1.2M views", "3 days ago").
- F3. Each row has a "Later" button. It moves the video into a Later list kept inside the extension. The row greys out and says "Parked" with an Undo link; the list does not refill until the panel is next opened. While a video is in the Later list, the extension hides it on the YouTube home page and leaves it out of the panel, even if YouTube recommends it again. (From Version 2 it is hidden in a video page's sidebar too: see F10.)
- F4. A counter at the top of the panel, "Saved today: 1h 24m", which goes up by the video's length each time I press "Later". "Today" starts at midnight on my computer's clock. Lengths are added up in seconds and the total is shown rounded down to whole minutes. A video adds to a day's total at most once, even if I park it again that day after opening it.
- F5. A Later tab in the panel, newest first. Each row shows title, channel, length and the date I parked it, with Open and Remove buttons.
  - Opening plays it in a new tab and takes it off the list. From Version 2 (F9), opening it on the day it was parked also takes its length back off "Saved today"; on a later day the counter does not change.
  - Removing a video (or pressing Undo) on the day it was parked takes its length back off "Saved today". Removing it on a later day leaves earlier days' totals as they were.
  - Once a video is off the list it is no longer hidden.

**Version 2**
- F6. Sign in with Google and also copy parked videos to a YouTube playlist of my own (for example "FOMO Later"), so I can watch them on my phone or TV.
- F7. Average time saved per day, and a streak of days with at least one save, shown as one small line under "Saved today" in the panel (for example "Average 34m a day · 5-day streak").
  - The average is my total time saved over all time, divided by the number of calendar days from my first save up to and including today. Days with nothing saved count as days. It is shown rounded down to whole minutes.
  - "First save" means the earliest day that still has a counted video.
  - The streak is the number of days in a row with at least one save, ending today. If I have not saved anything yet today, a streak that ran through yesterday still shows.
  - Before my first save the line is not shown.
- F8. My total time saved over all time, shown as a small badge on the extension's toolbar icon. The round button on the YouTube page does not change, and the panel keeps showing "Saved today".
  - Under 1 hour it shows whole minutes (for example "45m"). From 1 hour up to 8 hours it shows whole hours ("1h" to "7h").
  - From 8 hours on it shows days, where every 8 hours saved counts as one day: 8 to 16 hours is "1d", 16 to 24 hours is "2d", and so on ("45d", "120d"). It never switches to months.
  - It always rounds down: 7h 59m shows "7h" and 15h 59m shows "1d".
  - With nothing saved the badge is empty. A same-day Remove or Undo lowers the total, so the badge can go down.
- F9. Honest counting: if I watch a parked video the same day, its minutes come off the counter.
  - "Watch" means pressing Open in the Later tab on the day the video was parked. Its length comes off "Saved today" and off the toolbar badge. Parking it again that day puts the length back, once.
  - Pressing Open on a later day changes nothing. Opening the video any other way, such as from search, is not noticed.
  - This replaced the Version 1 rule that Open never changes the counter. F5 and test 7 are reworded to match.
- F10. The panel also works on a video page, using the sidebar recommendations.
  - The round button shows on a video page in the same bottom-right corner. Its panel lists the first 10 videos from the recommendations beside the player, with the same skipping rules as F1.
  - The counter, the average and streak line and the Later tab are the same as on the home page.
  - Videos in the Later list are hidden in the sidebar too, and come back when they leave the list.
  - The button is hidden while a video is fullscreen.

**Version 3**
- F11. History view with charts by week and by month.
- F12. Exact release date and like count for each video, from the YouTube API.
- F13. Export my history as a CSV file.

## Data
- Per video: id, title, channel, length in seconds, views (as the text YouTube shows), age text, date and time parked (my computer's clock).
- Per day: total seconds saved, number of videos parked, and which videos were counted.
- Everything is stored in the browser on my computer. Version 1 sends nothing anywhere.

## Look and feel
Small, calm and quick. A dark panel about 400px wide; always dark in Version 1, even when YouTube is in light mode. One big number (time saved today) at the top, then the list. No pop-ups, sounds or nagging. A small "+12 min" animation when I park a video.

## Tech rules
- Brave extension, Manifest V3 (the same extension format Chrome uses).
- Plain HTML, CSS and JavaScript. No frameworks and no build step.
- Permission for youtube.com only, plus storage.
- Version 1 reads the videos from the YouTube page itself, because YouTube's API does not offer personal recommendations. All page selectors live in one file, since YouTube changes its page often.
- On the YouTube page the extension only reads and hides. It never clicks YouTube's own buttons and never tells YouTube that a video was watched or is not wanted.
- Version 2 uses the YouTube Data API with Google sign-in, only for playlists.
- Loads from a folder through brave://extensions (Developer mode).

## Out of scope
- Phones, the YouTube app and other video sites. Parked videos are hidden only in this Brave profile.
- Blocking YouTube or setting time limits.
- YouTube's own "Watch Later" list (the API does not allow it).
- Marking a video as watched, or pressing "Not interested" for me.
- Shorts, live streams and ads in the list.
- A toolbar pop-up. The extension's toolbar icon does nothing in Version 1. From Version 2 it carries a badge (F8), and clicking it still opens nothing.
- Accounts, syncing between computers, publishing to the web store.

## Done when
1. The extension loads in Brave from the folder: its card in brave://extensions shows no Errors button, and the console on the YouTube home page shows no errors from the extension.
2. On the YouTube home page, within 1 second of hovering over the button, the panel shows the first 10 regular videos in page order, skipping Shorts, ads and live streams, each with title, channel, length, views and age.
3. After parking two videos, "Saved today" equals their two lengths added together, rounded down to whole minutes (for example 12:34 and 10:40 show 23m). Both appear in the Later tab and both disappear from the home page straight away.
4. A parked row says "Parked" and cannot be parked again. After reloading the page the same video is not offered and the counter is unchanged.
5. After closing and reopening Brave, the counter and the Later list show the same values, and no parked video shows on the home page or in the panel.
6. With the computer date moved to tomorrow and the YouTube page reloaded, "Saved today" shows 0 and the Later list is unchanged. (Set the date back afterwards.)
7. Removing a video from the Later tab on the day it was parked takes it off the list and lowers "Saved today" by its length, and it stays off after a reload. Opening a video from the Later tab on the day it was parked plays it in a new tab, takes it off the list and lowers "Saved today" by its length (F9); parking that same video again the same day puts the length back, once.
8. The manifest asks only for youtube.com and storage, and the code makes no network requests.

## Status
**Version 1 (F1 to F5) is done.** Accepted on 19 December 2026 as extension version 1.0.0; version 1.0.1 fixed the issue below. Version 2 is in progress (see the end of this section). Version 3 is not started.

Results of the "Done when" tests:

| Test | Result | How it was checked |
|------|--------|--------------------|
| 1 | Passed | By hand in Brave |
| 2 | Passed | By hand in Brave |
| 3 | Passed | By hand in Brave |
| 4 | Passed | By hand in Brave |
| 5 | Passed | By hand in Brave |
| 6 | Not run by hand | Accepted without the hand test. The midnight rule passes the logic tests, and passed a trial run on the live home page with the clock moved a day ahead, outside Brave. |
| 7 | Passed | By hand in Brave |
| 8 | Passed | By reading the manifest and searching the code |

Issues found after acceptance:
- While YouTube's mini player was showing, the button moved above it as intended, but the top of the panel (the counter and the two tabs) was cut off the screen. Fixed in 1.0.1 and confirmed by hand in Brave on 19 December 2026.

**Version 2 is in progress.** The extension is at version 1.4.0.

| Feature | State | How it was checked |
|---------|-------|--------------------|
| F6 | Not started | Left for later by choice. It needs a Google Cloud project set up first. |
| F7 | Built | Logic tests, and by hand in Brave on 19 December 2026 |
| F8 | Built | Logic tests, and by hand in Brave on 19 December 2026 |
| F9 | Built | Logic tests, and by hand in Brave on 19 December 2026 |
| F10 | Built | Logic tests, and by hand in Brave on 19 December 2026 |

Notes:
- Test 7 above was passed under its Version 1 wording, before F9 changed what Open does. The new Open rule was checked by hand as part of F9.
- Version 2 has no "Done when" tests of its own yet.
