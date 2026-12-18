// The round button and the panel it opens (F1 to F5). Everything is built
// inside a Shadow DOM root so YouTube's styles and ours cannot affect each
// other.
(function () {
  'use strict';

  const FomoBank = globalThis.FomoBank;
  const { logic } = FomoBank;

  const ROOT_ID = 'fomo-root';
  const CLOSE_DELAY_MS = 500;
  const MINI_PLAYER_GAP_PX = 12;
  const ADDED_NOTE_MS = 1600;
  const EMPTY_MESSAGE = 'No recommendations found on this page';
  const EMPTY_LATER_MESSAGE = 'Nothing parked yet';
  const STALE_MESSAGE = 'Reload this page to use FOMO Bank';
  const SAVE_FAILED_MESSAGE = 'Could not save. Please try again.';

  let host = null;
  let button = null;
  let panel = null;
  let counter = null;
  let counterFigure = null;
  let counterValue = null;
  let recommendedTab = null;
  let laterTab = null;
  let notice = null;
  let message = null;
  let recommendedList = null;
  let laterListBox = null;
  let closeTimer = null;

  // Which tab is showing, the rows now in the Recommended tab, the message
  // that tab shows when it has no rows, and the Later list as last given to
  // setLater().
  let currentTab = 'recommended';
  let recommendedRows = [];
  let recommendedMessage = null;
  let later = {};

  // Set by mount(): how the panel reads videos, saves changes, and wraps its
  // event handlers so an error never reaches YouTube's page.
  let loadVideos = () => [];
  let savedToday = () => 0;
  let statsLine = () => '';
  let stats = null;
  let parkVideo = null;
  let unparkVideo = null;
  let openVideo = null;
  let guard = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // After the extension is reloaded, the copy still sitting in an open tab
  // stops working. `chrome.runtime.id` goes missing when that happens.
  function extensionAlive() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch (error) {
      console.warn('[FOMO Bank] The extension was reloaded; this page needs a reload.', error);
      return false;
    }
  }

  function showNotice(text) {
    notice.textContent = text;
    notice.hidden = false;
  }

  function clearNotice() {
    notice.hidden = true;
  }

  // Saving failed: nothing on screen changes, and a short message says so.
  function showSaveError(error) {
    console.error('[FOMO Bank] Could not save.', error);
    showNotice(extensionAlive() ? SAVE_FAILED_MESSAGE : STALE_MESSAGE);
  }

  // The counter at the top of the panel: "Saved today: 1h 24m" (F4).
  function setSaved(seconds) {
    if (counterValue === null) return;
    const text = logic.formatSaved(seconds);
    if (counterValue.textContent === text) return;
    counterValue.textContent = text;
    counter.setAttribute('aria-label', `Saved today: ${text}`);
  }

  function clearAdded() {
    for (const note of counterFigure.querySelectorAll('.fomo-added')) note.remove();
  }

  // The line under the counter with the average and the streak (F7). It is
  // hidden before the first save, when there is nothing to say.
  function setStats(text) {
    if (stats === null) return;
    if (stats.textContent !== text) stats.textContent = text;
    if (stats.hidden !== (text === '')) stats.hidden = text === '';
  }

  // The small "+12 min" that rises beside the counter when a video is
  // parked. It removes itself when its animation ends. The timer is a
  // fallback, because a browser does not run animations in a hidden tab.
  function showAdded(seconds) {
    clearAdded();
    const added = element('span', 'fomo-added', logic.formatAdded(seconds));
    added.addEventListener('animationend', () => added.remove());
    setTimeout(() => added.remove(), ADDED_NOTE_MS);
    counterFigure.append(added);
  }

  function detailsLine(parts) {
    const details = element('div', 'fomo-details');
    for (const part of parts) details.append(element('span', 'fomo-detail', part));
    return details;
  }

  // ---- Recommended tab (F1 to F3) ----

  // Shows a Recommended row as parked (greyed out, "Parked", Undo link) or
  // as not parked ("Later" button). Does nothing if it already looks right.
  function setRowParked(row, parked) {
    if (row.parked === parked) return;
    row.parked = parked;
    row.item.classList.toggle('fomo-parked', parked);

    if (parked) {
      const undo = element('button', 'fomo-undo', 'Undo');
      undo.type = 'button';
      undo.addEventListener(
        'click',
        guard('Undoing a parked video', async () => {
          undo.disabled = true;
          try {
            await unparkVideo(row.video.id);
          } catch (error) {
            undo.disabled = false;
            showSaveError(error);
            return;
          }
          clearNotice();
          setRowParked(row, false);
        })
      );
      row.side.replaceChildren(element('span', 'fomo-parked-label', 'Parked'), undo);
      return;
    }

    const laterButton = element('button', 'fomo-later', 'Later');
    laterButton.type = 'button';
    laterButton.addEventListener(
      'click',
      guard('Parking a video', async () => {
        // Disabled the moment it is pressed, so a double-click saves once.
        laterButton.disabled = true;
        let result;
        try {
          result = await parkVideo(row.video);
        } catch (error) {
          laterButton.disabled = false;
          showSaveError(error);
          return;
        }
        clearNotice();
        setRowParked(row, true);
        if (result.addedSeconds > 0) showAdded(result.addedSeconds);
      })
    );
    row.side.replaceChildren(laterButton);
  }

  function recommendedRow(video) {
    const item = element('li', 'fomo-row');
    const text = element('div', 'fomo-text');
    text.append(element('div', 'fomo-title', video.title), detailsLine(logic.rowDetails(video)));
    const side = element('div', 'fomo-side');
    item.append(text, side);
    const row = { video, item, side, parked: null };
    setRowParked(row, logic.isParked(later, video.id));
    return row;
  }

  // The list is read fresh from the page each time the panel opens (F1).
  function renderRecommended() {
    recommendedList.replaceChildren();
    recommendedRows = [];
    recommendedMessage = null;
    if (!extensionAlive()) {
      recommendedMessage = STALE_MESSAGE;
      return;
    }
    let videos = [];
    try {
      videos = loadVideos();
    } catch (error) {
      // A page that cannot be read is shown the same way as an empty one.
      console.error('[FOMO Bank] Could not read the videos on this page.', error);
    }
    if (videos.length === 0) {
      recommendedMessage = EMPTY_MESSAGE;
      return;
    }
    for (const video of videos) {
      const row = recommendedRow(video);
      recommendedRows.push(row);
      recommendedList.append(row.item);
    }
  }

  // ---- Later tab (F5) ----

  function laterRow(entry) {
    const item = element('li', 'fomo-row');
    const text = element('div', 'fomo-text');
    text.append(element('div', 'fomo-title', entry.title), detailsLine(logic.laterDetails(entry)));

    // An ordinary link, so the browser opens the new tab itself. Opening
    // also takes the video off the list, and counts as watching it (F9).
    const openLink = element('a', 'fomo-open', 'Open');
    openLink.href = logic.watchPath(entry.id);
    openLink.target = '_blank';
    openLink.rel = 'noopener';
    const opened = guard('Opening a parked video', async () => {
      try {
        await openVideo(entry.id);
      } catch (error) {
        showSaveError(error);
        return;
      }
      clearNotice();
    });
    openLink.addEventListener('click', opened);
    // A middle-click opens the link too, and does not count as a click.
    openLink.addEventListener(
      'auxclick',
      guard('Opening a parked video', (event) => (event.button === 1 ? opened() : undefined))
    );

    const remove = element('button', 'fomo-remove', 'Remove');
    remove.type = 'button';
    remove.addEventListener(
      'click',
      guard('Removing a parked video', async () => {
        remove.disabled = true;
        try {
          await unparkVideo(entry.id);
        } catch (error) {
          remove.disabled = false;
          showSaveError(error);
          return;
        }
        clearNotice();
      })
    );

    const side = element('div', 'fomo-side');
    side.append(openLink, remove);
    item.append(text, side);
    return item;
  }

  function renderLater() {
    laterListBox.replaceChildren();
    for (const entry of logic.laterList(later)) laterListBox.append(laterRow(entry));
  }

  // ---- Tabs ----

  function showTab(name) {
    currentTab = name;
    const onLater = name === 'later';
    recommendedTab.setAttribute('aria-selected', String(!onLater));
    laterTab.setAttribute('aria-selected', String(onLater));
    recommendedList.hidden = onLater;
    laterListBox.hidden = !onLater;
    if (onLater) renderLater();

    let text = null;
    if (onLater) {
      if (logic.laterList(later).length === 0) text = EMPTY_LATER_MESSAGE;
    } else {
      text = recommendedMessage;
    }
    message.textContent = text === null ? '' : text;
    message.hidden = text === null;
  }

  // Called whenever the saved Later list changes, in this tab or another.
  function setLater(next) {
    later = next;
    if (laterTab === null) return;
    const count = logic.laterList(later).length;
    laterTab.textContent = count > 0 ? `Later (${count})` : 'Later';
    for (const row of recommendedRows) setRowParked(row, logic.isParked(later, row.video.id));
    if (isOpen() && currentTab === 'later') showTab('later');
  }

  // ---- Opening and closing ----

  function cancelClose() {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function isOpen() {
    return panel !== null && !panel.hidden;
  }

  function open() {
    cancelClose();
    if (isOpen()) return;
    clearNotice();
    clearAdded();
    setSaved(savedToday());
    setStats(statsLine());
    renderRecommended();
    showTab('recommended');
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }

  function close() {
    cancelClose();
    if (!isOpen()) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  function tabButton(label, name) {
    const tab = element('button', 'fomo-tab', label);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.addEventListener(
      'click',
      guard('Switching tabs', () => {
        clearNotice();
        showTab(name);
      })
    );
    return tab;
  }

  function build() {
    host = document.createElement('div');
    host.id = ROOT_ID;
    const root = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = FomoBank.panelStyle;

    const wrap = element('div', 'fomo-wrap');

    panel = element('div', 'fomo-panel');
    panel.hidden = true;

    counter = element('div', 'fomo-counter');
    counter.setAttribute('role', 'status');
    counter.setAttribute('aria-label', 'Saved today: 0m');
    counter.append(element('div', 'fomo-counter-label', 'Saved today'));
    counterFigure = element('div', 'fomo-counter-figure');
    counterValue = element('span', 'fomo-counter-value', '0m');
    counterFigure.append(counterValue);
    counter.append(counterFigure);
    stats = element('div', 'fomo-stats');
    stats.hidden = true;
    counter.append(stats);

    const tabs = element('div', 'fomo-tabs');
    tabs.setAttribute('role', 'tablist');
    recommendedTab = tabButton('Recommended', 'recommended');
    laterTab = tabButton('Later', 'later');
    tabs.append(recommendedTab, laterTab);

    notice = element('p', 'fomo-notice');
    notice.hidden = true;
    message = element('p', 'fomo-message');
    message.hidden = true;
    recommendedList = element('ol', 'fomo-list');
    laterListBox = element('ol', 'fomo-list');
    laterListBox.hidden = true;
    panel.append(counter, tabs, notice, message, recommendedList, laterListBox);

    button = element('button', 'fomo-button', '\u23F3');
    button.type = 'button';
    button.setAttribute('aria-label', 'FOMO Bank: show recommended videos');
    button.setAttribute('aria-expanded', 'false');

    // Hovering or clicking opens the panel. It closes about half a second
    // after the pointer leaves both the button and the panel.
    const startClose = guard('Closing the panel', () => {
      cancelClose();
      closeTimer = setTimeout(guard('Closing the panel', close), CLOSE_DELAY_MS);
    });
    const openNow = guard('Opening the panel', open);
    const keepOpen = guard('Keeping the panel open', cancelClose);

    button.addEventListener('pointerenter', openNow);
    button.addEventListener('click', openNow);
    button.addEventListener('pointerleave', startClose);
    panel.addEventListener('pointerenter', keepOpen);
    panel.addEventListener('pointerleave', startClose);

    document.addEventListener(
      'keydown',
      guard('Closing the panel with Esc', (event) => {
        if (event.key === 'Escape' && isOpen()) close();
      }),
      true
    );

    wrap.append(panel, button);
    root.append(style, wrap);
    document.documentElement.append(host);
  }

  // Start-up may run more than once, so this first checks whether our button
  // already exists. One left behind by an older copy of the extension is
  // replaced, because that copy can no longer do anything.
  function mount(options) {
    if (host !== null && host.isConnected) return;
    const leftover = document.getElementById(ROOT_ID);
    if (leftover) leftover.remove();
    loadVideos = options.loadVideos;
    savedToday = options.savedToday;
    statsLine = options.statsLine;
    parkVideo = options.park;
    unparkVideo = options.unpark;
    openVideo = options.open;
    guard = options.guard;
    build();
    setLater(later);
  }

  // The button shows only on the home page (F1).
  function setVisible(visible) {
    if (host === null) return;
    if (host.hidden === !visible) return;
    host.hidden = !visible;
    if (!visible) close();
  }

  // YouTube's mini player sits in the same corner and would cover the button,
  // so the button is lifted above it while it is showing. 0 puts it back.
  function setLift(pixels) {
    if (host === null) return;
    // Set as a custom property, not as `bottom` itself, so the panel's
    // styles can also use it to limit the panel's height.
    const bottom = pixels > 0 ? `${pixels + MINI_PLAYER_GAP_PX}px` : '';
    if (host.style.getPropertyValue('--fomo-bottom') === bottom) return;
    if (bottom === '') {
      host.style.removeProperty('--fomo-bottom');
    } else {
      host.style.setProperty('--fomo-bottom', bottom);
    }
  }

  FomoBank.panel = { mount, setVisible, setLift, setSaved, setStats, setLater };
})();
