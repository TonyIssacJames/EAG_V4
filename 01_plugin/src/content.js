// Start-up and wiring. One "check the page" function decides everything that
// depends on where we are on YouTube, and it is run again whenever the page
// or the saved data may have changed.
(function () {
  'use strict';

  const { logic, selectors, storage, youtube, panel } = globalThis.FomoBank;

  // YouTube changes its page thousands of times while loading, so checks are
  // batched: at most one every CHECK_DELAY_MS.
  const CHECK_DELAY_MS = 300;
  let checkTimer = null;
  let watchedMiniPlayer = null;

  // The saved data as last read from storage. It only decides what to show
  // and hide; a change never starts from it (storage.js reads fresh).
  let later = {};
  let days = {};

  // "Today" is worked out from the clock every time this is asked, never
  // kept from page load, so the counter starts again at midnight (F4).
  function statsLine() {
    return logic.statsLine(days, Date.now());
  }

  function savedToday() {
    return logic.savedSeconds(days, Date.now());
  }

  function report(what, error) {
    console.error(`[FOMO Bank] ${what} failed.`, error);
  }

  // The extension must never break YouTube, so every entry point runs inside
  // this wrapper, which logs the error and carries on. It also catches a
  // failure that arrives later, from an action that waits on something.
  function guard(what, action) {
    return function guarded(...args) {
      try {
        const result = action.apply(this, args);
        if (result && typeof result.catch === 'function') {
          result.catch((error) => report(what, error));
        }
        return result;
      } catch (error) {
        report(what, error);
        return undefined;
      }
    };
  }

  // Showing and hiding the mini player changes its attributes, not the
  // page's list of elements, so it gets a watcher of its own once it exists.
  function watchMiniPlayer() {
    const player = youtube.miniPlayer();
    if (!player || player === watchedMiniPlayer) return;
    watchedMiniPlayer = player;
    new MutationObserver(scheduleCheck).observe(player, { attributes: true });
  }

  function pageKind() {
    return logic.pageKind(location.pathname);
  }

  function checkPage() {
    const kind = pageKind();
    // Never over a fullscreen video (F10).
    const fullscreen = document.fullscreenElement !== null;
    panel.setVisible(kind !== null && !fullscreen);
    if (kind === null) return;
    youtube.markParkedTiles(later);
    watchMiniPlayer();
    panel.setLift(youtube.miniPlayerHeight());
  }

  const runCheck = guard('Checking the page', () => {
    checkTimer = null;
    checkPage();
  });

  const scheduleCheck = guard('Scheduling a page check', () => {
    if (checkTimer !== null) return;
    checkTimer = setTimeout(runCheck, CHECK_DELAY_MS);
  });

  // Takes a state that storage just read or saved, and brings the page into
  // line with it straight away.
  function useState(state) {
    later = state.later;
    days = state.days;
    panel.setSaved(savedToday());
    panel.setStats(statsLine());
    panel.setLater(later);
    checkPage();
  }

  const refresh = guard('Reading the saved data', async () => {
    useState(await storage.readState());
  });

  // Saves one change, updates the page, and reports how many seconds the
  // change added to today, so the panel can show "+12 min".
  async function save(change) {
    const now = Date.now();
    const { before, after } = await change(now);
    useState(after);
    return {
      addedSeconds: logic.savedSeconds(after.days, now) - logic.savedSeconds(before.days, now),
    };
  }

  const start = guard('Start-up', () => {
    panel.mount({
      loadVideos: () => youtube.readVideos(later, pageKind()),
      savedToday,
      statsLine,
      park: (video) => save((now) => storage.park(video, now)),
      unpark: (id) => save((now) => storage.unpark(id, now)),
      open: (id) => save((now) => storage.open(id, now)),
      guard,
    });
    checkPage();

    // Read the saved data now, and again whenever it changes in any tab.
    refresh();
    storage.onChange(refresh);

    // YouTube moves between pages without a full reload. Its own navigation
    // event is the quick signal; the observer is the fallback, because that
    // event's name may change.
    document.addEventListener(selectors.navigationEvent, scheduleCheck);
    // Going in or out of fullscreen changes no elements, so it is watched too.
    document.addEventListener('fullscreenchange', scheduleCheck);
    new MutationObserver(scheduleCheck).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });

  start();
})();
