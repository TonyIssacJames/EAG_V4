// Every YouTube selector and page event name, and nothing else. YouTube
// changes its page often, so this is the one file to fix when it does.
// The home page was checked live on 18 December 2026, and the video page's
// sidebar on 19 December 2026.
(function () {
  'use strict';

  const selectors = {
    // Fired on `document` each time YouTube finishes moving to another page.
    navigationEvent: 'yt-navigate-finish',

    // The home page. Pages visited earlier stay in the document, hidden, with
    // tiles of their own, so tiles are always looked up inside this element.
    homePage: 'ytd-browse[page-subtype="home"]',

    // One video box on the home page: the outermost element of a tile.
    tile: 'ytd-rich-item-renderer',

    // The video page (F10). It stays in the document, hidden, after leaving
    // it, so the sidebar is looked up inside it and only on a video page.
    watchPage: 'ytd-watch-flexy',
    // The list of recommended videos beside (or below) the player.
    sidebar: 'ytd-watch-next-secondary-results-renderer',
    // One video box in that list: the outermost element of a sidebar tile.
    sidebarTile: 'yt-lockup-view-model',

    // Inside a tile, on the home page and in the sidebar alike.
    videoLink: 'a.ytLockupViewModelContentImage',
    title: 'a.ytLockupMetadataViewModelTitle',
    lengthBadge: 'yt-thumbnail-badge-view-model .ytBadgeShapeText',
    // In page order: channel, views, age.
    metadataText: '.ytContentMetadataViewModelMetadataText',

    // YouTube's mini player, which sits in the bottom-right corner.
    miniPlayer: 'ytd-miniplayer',
  };

  globalThis.FomoBank = Object.assign(globalThis.FomoBank || {}, { selectors });
})();
