# How FOMO Bank hides parked videos

When you press "Later" on a video, it disappears from your YouTube home page and from the panel's Recommended list. This page explains how. What the feature must do is in [PRD.md](PRD.md) (F3 and F5); this page only describes how the code does it.

## The short version

The extension remembers the ids of the videos you parked. It then puts an invisible mark on every home page tile whose video is on that list, and one style rule hides anything carrying the mark. Nothing is deleted and YouTube is told nothing.

## Block diagram

```
          You press "Later"
                 |
                 v
   +-----------------------------+
   | storage.js                  |
   | saves the video's id in the |
   | Later list, kept in Brave   |
   +-----------------------------+
                 |
                 v
   +-----------------------------+       The check runs again when:
   | content.js                  | <---  - the page loads
   | "check the page"            |       - you move between YouTube pages
   +-----------------------------+       - YouTube adds more videos
                 |                       - the Later list changes
                 v
   +-----------------------------+
   | youtube.js                  |
   | for every tile on the page: |
   | is its video id in the      |
   | Later list?                 |
   +-----------------------------+
          |              |
         yes             no
          |              |
          v              v
   add the mark     take the mark off
   data-fomo-hidden
          |
          v
   +-----------------------------+
   | page.css                    |
   | hides anything that carries |
   | the mark                    |
   +-----------------------------+
          |
          v
   The tile is not drawn, and the
   other videos close the gap
```

## Step by step

### 1. Pressing "Later" saves the video's id

Every YouTube video has an 11-character id: the part after `v=` in its link. The extension saves that id, together with the title, channel and length, in its own storage in Brave. The saved list is called `later`.

File: [src/storage.js](src/storage.js)

### 2. The extension goes through every tile on the home page

For each video tile it reads the link, takes the id out of it, and asks one question: is this id in the Later list?

File: [src/youtube.js](src/youtube.js), in the function `markParkedTiles`

### 3. It puts a mark on the tiles that match

If the id is in the list, the tile gets an invisible label: the attribute `data-fomo-hidden`. If the id is not in the list, any old label is taken off.

The label goes on the outermost box of the tile, so the whole tile is affected and not just the thumbnail.

### 4. One style rule hides anything with that mark

This is the whole of [src/page.css](src/page.css):

```css
[data-fomo-hidden] { display: none !important; }
```

`display: none` tells Brave not to draw the tile and to give it no space. That is why the other videos slide over and no empty slot is left behind.

## When the check runs

Steps 2 and 3 are repeated, because YouTube keeps changing the page. The check runs:

- when the page first loads,
- when you move between YouTube pages (YouTube does this without a full reload),
- whenever YouTube adds more videos as you scroll, at most a few times a second,
- whenever the Later list changes, including from another YouTube tab.

Every run checks every tile from scratch. YouTube reuses the same tile boxes for different videos, so a mark set earlier cannot be trusted.

File: [src/content.js](src/content.js), in the function `checkPage`

## The panel's Recommended list

The panel does not use the mark. When it opens, it reads the videos from the page and skips any whose id is in the Later list, so the next video on the page takes the empty place.

File: [src/logic.js](src/logic.js), in the function `pickList`

## Getting a video back

Remove, Undo and Open all take the video's id off the Later list. The next check finds that the id is no longer there, takes the mark off the tile, and the style rule stops applying. The video shows on the home page again.

## What it does not do

- **It does not delete anything.** The tile is still in the page, only not drawn.
- **It does not tell YouTube.** The video is still among YouTube's recommendations. Switch FOMO Bank off and it shows again.
- **It only works on the home page.** The same video can still appear in search results, beside a video you are watching, or on the channel's page.
- **It only works in this Brave profile on this computer.** The Later list is not shared with your phone or another browser.
