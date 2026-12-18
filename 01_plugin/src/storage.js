// The only file that touches chrome.storage. The rules for what a change
// does to the saved data live in logic.js; this file reads, applies one
// change at a time, and writes.
(function () {
  'use strict';

  const FomoBank = globalThis.FomoBank;
  const { logic } = FomoBank;

  // Raise this whenever the shape of the saved data changes.
  const VERSION = 1;
  const KEYS = ['later', 'days'];

  let queue = Promise.resolve();

  async function readState() {
    return logic.normalizeState(await chrome.storage.local.get(KEYS));
  }

  // Changes run one at a time, and each reads the saved data fresh first,
  // so two saves (a fast double-click, or two YouTube tabs) cannot overwrite
  // each other. Nothing here works from a kept copy. The result gives the
  // saved data as it was just before the change and as it is after.
  function change(action) {
    const result = queue.then(async () => {
      const state = await readState();
      const next = action(state);
      if (next !== state) {
        await chrome.storage.local.set({ version: VERSION, later: next.later, days: next.days });
      }
      return { before: state, after: next };
    });
    // The queue carries on after a failed save. The failure itself goes to
    // whoever asked for the change, through `result`.
    queue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  function park(video, now) {
    return change((state) => logic.park(state, video, now));
  }

  function unpark(id, now) {
    return change((state) => logic.unpark(state, id, now));
  }

  function open(id, now) {
    return change((state) => logic.open(state, id, now));
  }

  // Calls `listener` whenever the saved data changes, in this tab or in
  // another one, so every open YouTube tab stays in step.
  function onChange(listener) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (!('later' in changes) && !('days' in changes)) return;
      listener();
    });
  }

  FomoBank.storage = { readState, park, unpark, open, onChange };
})();
