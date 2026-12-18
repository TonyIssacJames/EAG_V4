// Finds things on YouTube's page and reads them. Making sense of the text
// that is found is left to logic.js, where it can be tested.
(function () {
  'use strict';

  const FomoBank = globalThis.FomoBank;
  const { logic, selectors } = FomoBank;

  function textOf(node) {
    return node ? node.textContent.trim() : '';
  }

  function warnNothingFound(selector) {
    console.warn(`[FOMO Bank] Nothing found on the page for selector: ${selector}`);
  }

  // YouTube can show views and age in a short form beside an icon ("24k",
  // "10 yr ago") and give the full wording ("24 thousand views") as a label
  // for screen readers. The panel has no icon, so the full wording is used
  // when there is one (F2).
  function fullTextOf(node) {
    if (!node) return '';
    const label = node.getAttribute('aria-label');
    return label && label.trim() !== '' ? label.trim() : textOf(node);
  }

  function readTile(tile) {
    const link = tile.querySelector(selectors.videoLink);
    const badges = Array.from(tile.querySelectorAll(selectors.lengthBadge), textOf);
    const parts = Array.from(tile.querySelectorAll(selectors.metadataText), fullTextOf);
    return {
      href: link ? link.getAttribute('href') || '' : '',
      title: textOf(tile.querySelector(selectors.title)),
      // A thumbnail can carry other badges, so take the one that is a length.
      lengthText: badges.find((badge) => logic.parseLength(badge) !== null) || '',
      channel: parts[0] || '',
      viewsText: parts[1] || '',
      ageText: parts[2] || '',
    };
  }

  // Where the recommended videos are on each kind of page: the home page's
  // grid, or the sidebar of a video page (F10). The inside of a tile is the
  // same on both.
  const AREAS = {
    home: { area: selectors.homePage, tile: selectors.tile },
    watch: { area: `${selectors.watchPage} ${selectors.sidebar}`, tile: selectors.sidebarTile },
  };

  // The videos for the panel (F1, F10), in page order. `later` is the Later
  // list, keyed by video id; videos in it are left out. `kind` is 'home' or
  // 'watch'.
  function readVideos(later, kind) {
    const where = AREAS[kind];
    if (!where) return [];
    const area = document.querySelector(where.area);
    if (!area) {
      warnNothingFound(where.area);
      return [];
    }
    const tiles = Array.from(area.querySelectorAll(where.tile));
    if (tiles.length === 0) {
      warnNothingFound(where.tile);
      return [];
    }
    const videos = logic.pickList(tiles.map(readTile), later);
    if (videos.length === 0) {
      // Tiles exist but none could be used: say which part could not be read.
      for (const name of ['videoLink', 'title', 'lengthBadge']) {
        if (!area.querySelector(`${where.tile} ${selectors[name]}`)) {
          warnNothingFound(selectors[name]);
        }
      }
    }
    return videos;
  }

  const HIDDEN_MARK = 'data-fomo-hidden';

  // Hides every tile whose video is in the Later list and shows every other
  // tile (F3, F5). Each tile is decided again on every call, because YouTube
  // reuses tiles for different videos: a mark set earlier may be wrong now.
  function markParkedTiles(later) {
    // Both areas every time: a page left earlier stays in the document, and
    // is shown again without being rebuilt.
    for (const where of Object.values(AREAS)) markTilesIn(where, later);
  }

  function markTilesIn(where, later) {
    const area = document.querySelector(where.area);
    if (!area) return;
    for (const tile of area.querySelectorAll(where.tile)) {
      const link = tile.querySelector(selectors.videoLink);
      const id = link ? logic.videoIdFromLink(link.getAttribute('href')) : null;
      const shouldHide = logic.isParked(later, id);
      // Only touch the page when the mark is wrong, so our own changes do
      // not set off more page checks.
      if (shouldHide && !tile.hasAttribute(HIDDEN_MARK)) {
        tile.setAttribute(HIDDEN_MARK, '');
      } else if (!shouldHide && tile.hasAttribute(HIDDEN_MARK)) {
        tile.removeAttribute(HIDDEN_MARK);
      }
    }
  }

  function miniPlayer() {
    return document.querySelector(selectors.miniPlayer);
  }

  // How far the top of YouTube's mini player is from the bottom of the
  // window, or 0 when it is not showing. The button is moved above it.
  function miniPlayerHeight() {
    const player = miniPlayer();
    if (!player || getComputedStyle(player).display === 'none') return 0;
    const box = player.getBoundingClientRect();
    if (box.height === 0) return 0;
    return Math.max(0, Math.round(window.innerHeight - box.top));
  }

  FomoBank.youtube = { readVideos, markParkedTiles, miniPlayer, miniPlayerHeight };
})();
