// The background script (F8). Its only job is the small badge on the
// toolbar icon showing the total time saved. A page's content scripts are
// not allowed to write on the toolbar icon, so this cannot live there.
//
// Brave stops this script when it is idle and starts it again when one of
// the events below fires, so nothing is kept in variables between runs.
'use strict';

importScripts('logic.js');

const { logic } = globalThis.FomoBank;

async function updateBadge() {
  try {
    const state = logic.normalizeState(await chrome.storage.local.get(['days']));
    await chrome.action.setBadgeText({ text: logic.badgeText(logic.totalSeconds(state.days)) });
  } catch (error) {
    console.error('[FOMO Bank] Could not update the toolbar badge.', error);
  }
}

async function setBadgeColour() {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#2ba640' });
  } catch (error) {
    console.error('[FOMO Bank] Could not set the badge colour.', error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setBadgeColour();
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  setBadgeColour();
  updateBadge();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'days' in changes) updateBadge();
});

// Also on every start of this script, in case an event was missed.
updateBadge();
