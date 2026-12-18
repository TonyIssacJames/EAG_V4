// Pure rules for FOMO Bank. Nothing in this file touches the page or `chrome.`,
// so every rule here can be tested with Node (see tests/logic.test.js).
(function () {
  'use strict';

  const LIST_SIZE = 10;
  const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
  const LENGTH = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/;

  // The button shows only on YouTube's home page (F1).
  // Which kind of page an address path is: 'home', 'watch' (a video page,
  // F10) or null for every page the extension leaves alone.
  function pageKind(pathname) {
    if (pathname === '/') return 'home';
    if (pathname === '/watch') return 'watch';
    return null;
  }

  function isHomePath(pathname) {
    return pathname === '/';
  }

  // "12:34" -> 754 and "1:02:03" -> 3723. Anything else gives null, which is
  // how live and upcoming videos are told apart without reading words that
  // change with YouTube's language.
  function parseLength(text) {
    if (typeof text !== 'string') return null;
    const match = text.trim().match(LENGTH);
    if (!match) return null;
    const hours = match[1] === undefined ? 0 : Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    if (seconds > 59) return null;
    if (match[1] !== undefined && minutes > 59) return null;
    return hours * 3600 + minutes * 60 + seconds;
  }

  function toUrl(href) {
    if (typeof href !== 'string' || href.trim() === '') return null;
    try {
      return new URL(href, 'https://www.youtube.com');
    } catch (error) {
      // A link that cannot be parsed is treated as "not a video".
      return null;
    }
  }

  // Sorts a tile's link by its shape: 'short', 'list' (playlist or mix),
  // 'video', or 'other' (ads and anything unknown).
  function linkKind(href) {
    const url = toUrl(href);
    if (!url) return 'other';
    if (url.pathname.startsWith('/shorts/')) return 'short';
    if (url.searchParams.has('list')) return 'list';
    const id = url.searchParams.get('v');
    if (url.pathname === '/watch' && id !== null && VIDEO_ID.test(id)) return 'video';
    return 'other';
  }

  // The video id is the `v=` part of an ordinary watch link.
  function videoIdFromLink(href) {
    const url = toUrl(href);
    if (!url || url.pathname !== '/watch') return null;
    const id = url.searchParams.get('v');
    return id !== null && VIDEO_ID.test(id) ? id : null;
  }

  // Why a tile is left out of the list (F1), or null for a regular video.
  function skipReason(tile) {
    const kind = linkKind(tile.href);
    if (kind !== 'video') return kind;
    if (parseLength(tile.lengthText) === null) return 'no-length';
    return null;
  }

  // The first `size` regular videos in page order, leaving out anything
  // skipped, anything already in the Later list, and repeats.
  function pickList(tiles, later, size) {
    const parked = later || {};
    const limit = size === undefined ? LIST_SIZE : size;
    const picked = [];
    const seen = new Set();
    for (const tile of tiles) {
      if (picked.length >= limit) break;
      if (skipReason(tile) !== null) continue;
      const id = videoIdFromLink(tile.href);
      if (seen.has(id) || Object.hasOwn(parked, id)) continue;
      seen.add(id);
      picked.push({
        id,
        title: tile.title,
        channel: tile.channel,
        seconds: parseLength(tile.lengthText),
        lengthText: tile.lengthText.trim(),
        viewsText: tile.viewsText,
        ageText: tile.ageText,
      });
    }
    return picked;
  }

  // The details shown under a row's title (F2), in order, leaving out any
  // that YouTube did not show for this video.
  function rowDetails(video) {
    return [video.channel, video.lengthText, video.viewsText, video.ageText].filter(
      (part) => typeof part === 'string' && part.trim() !== ''
    );
  }

  function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  // Saved data as read from storage, with anything missing or damaged
  // replaced by an empty table.
  function normalizeState(stored) {
    const source = isRecord(stored) ? stored : {};
    return {
      later: isRecord(source.later) ? source.later : {},
      days: isRecord(source.days) ? source.days : {},
    };
  }

  // Videos are always looked up by id, never by title: titles repeat, and
  // channels change them.
  function isParked(later, id) {
    return typeof id === 'string' && isRecord(later) && Object.hasOwn(later, id);
  }

  // The day a moment belongs to, as YYYY-MM-DD on the computer's own clock.
  // Built from the local year, month and day: toISOString() would give the
  // UTC date, which is the wrong day for part of every day (F4).
  function dateKey(now) {
    const date = new Date(now);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  // The table of videos counted on one day: video id -> seconds counted.
  function videosCounted(days, key) {
    const day = isRecord(days) && Object.hasOwn(days, key) ? days[key] : null;
    return isRecord(day) && isRecord(day.videos) ? day.videos : {};
  }

  // A day's record, with its totals worked out from the table so the three
  // can never disagree and a total can never go below zero.
  function dayRecord(videos) {
    let seconds = 0;
    for (const value of Object.values(videos)) {
      if (Number.isFinite(value) && value > 0) seconds += value;
    }
    return { seconds, count: Object.keys(videos).length, videos };
  }

  // Seconds saved on the day `now` falls in (F4). Worked out afresh from
  // `now` every time, so it starts again at midnight.
  function savedSeconds(days, now) {
    return dayRecord(videosCounted(days, dateKey(now))).seconds;
  }

  // "Saved today" is shown rounded down to whole minutes: 45m, 1h 24m (F4).
  function formatSaved(seconds) {
    const total = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    const minutes = Math.floor(total / 60);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
  }

  // The small "+12 min" shown when a video is parked.
  function formatAdded(seconds) {
    return seconds >= 60 ? `+${Math.floor(seconds / 60)} min` : `+${seconds} sec`;
  }

  // Puts a video into the Later list (F3) and counts its length towards
  // today (F4). A video adds to a day's total at most once, so if it is
  // already in today's table only the Later list changes. Returns the same
  // state object when the video is already in the Later list.
  function park(state, video, now) {
    if (isParked(state.later, video.id)) return state;
    const entry = {
      id: video.id,
      title: video.title,
      channel: video.channel,
      seconds: video.seconds,
      viewsText: video.viewsText,
      ageText: video.ageText,
      parkedAt: now,
    };
    const later = { ...state.later, [video.id]: entry };
    const key = dateKey(now);
    const counted = videosCounted(state.days, key);
    if (Object.hasOwn(counted, video.id)) return { ...state, later };
    const days = { ...state.days, [key]: dayRecord({ ...counted, [video.id]: video.seconds }) };
    return { ...state, later, days };
  }

  // Takes a video off the Later list (Undo, or Remove in F5). On the day it
  // was parked this also takes its length back off that day; on a later day
  // the earlier day's totals stay as they were. Returns the same state
  // object when the video was not in the list.
  function unpark(state, id, now) {
    if (!isParked(state.later, id)) return state;
    const entry = state.later[id];
    const later = { ...state.later };
    delete later[id];
    const key = dateKey(now);
    if (dateKey(entry.parkedAt) !== key) return { ...state, later };
    const counted = videosCounted(state.days, key);
    if (!Object.hasOwn(counted, id)) return { ...state, later };
    const rest = { ...counted };
    delete rest[id];
    const days = { ...state.days };
    // A day with nothing left counted is dropped, so it is not mistaken
    // later for a day on which something was saved.
    if (Object.keys(rest).length === 0) {
      delete days[key];
    } else {
      days[key] = dayRecord(rest);
    }
    return { ...state, later, days };
  }

  // Opening a parked video counts as watching it (F9), so it follows the
  // same rule as removing it: off the Later list, and on the day it was
  // parked its length comes back off that day's total. On a later day the
  // totals are left alone. One rule for both, so they can never differ.
  function open(state, id, now) {
    return unpark(state, id, now);
  }

  // The Later list as rows for the Later tab, newest first (F5).
  function laterList(later) {
    const entries = Object.values(isRecord(later) ? later : {}).filter(
      (entry) => isRecord(entry) && typeof entry.id === 'string'
    );
    const parkedAt = (entry) => (Number.isFinite(entry.parkedAt) ? entry.parkedAt : 0);
    return entries.sort((a, b) => parkedAt(b) - parkedAt(a));
  }

  // 754 -> "12:34" and 3723 -> "1:02:03": a stored length, shown the way
  // YouTube shows one.
  function formatLength(seconds) {
    const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const rest = String(total % 60).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // The date a video was parked, on the computer's own clock: "18 Dec 2026".
  function formatDate(moment) {
    const date = new Date(moment);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  }

  // The details shown under a Later row's title (F5): channel, length and
  // the date it was parked. The age and views are left out because they
  // were true only on the day the video was parked.
  function laterDetails(entry) {
    const date = formatDate(entry.parkedAt);
    return [entry.channel, formatLength(entry.seconds), date === '' ? '' : `Parked ${date}`].filter(
      (part) => typeof part === 'string' && part.trim() !== ''
    );
  }

  // Where the Open link of a Later row points.
  function watchPath(id) {
    return `/watch?v=${encodeURIComponent(id)}`;
  }

  // Everything saved over all time, in seconds (F8). Always added up from
  // the days themselves, so it can never drift from them.
  function totalSeconds(days) {
    if (!isRecord(days)) return 0;
    let total = 0;
    for (const key of Object.keys(days)) total += dayRecord(videosCounted(days, key)).seconds;
    return total;
  }

  function hasSave(days, key) {
    return Object.keys(videosCounted(days, key)).length > 0;
  }

  // A date key back into a local date. Noon is used so that an hour lost
  // or gained when the clocks change can never move it to another day.
  function dateFromKey(key) {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }

  // The key of the day `steps` days before the day of `key`.
  function keyBefore(key, steps) {
    const date = dateFromKey(key);
    date.setDate(date.getDate() - steps);
    return dateKey(date.getTime());
  }

  const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
  const DAY_MS = 24 * 60 * 60 * 1000;

  // The average saved per calendar day since the first save, in seconds
  // (F7). Days with nothing saved count as days. 0 before the first save.
  function averageSeconds(days, now) {
    if (!isRecord(days)) return 0;
    const saved = Object.keys(days).filter((key) => DATE_KEY.test(key) && hasSave(days, key)).sort();
    if (saved.length === 0) return 0;
    const today = dateKey(now);
    // Rounding absorbs the 23 and 25 hour days of a clock change.
    const span = Math.round((dateFromKey(today) - dateFromKey(saved[0])) / DAY_MS) + 1;
    // A first save "after today" means the computer's date was moved back.
    return Math.floor(totalSeconds(days) / Math.max(1, span));
  }

  // Days in a row with at least one save, ending today, or ending
  // yesterday when nothing has been saved yet today (F7).
  function streakDays(days, now) {
    let key = dateKey(now);
    if (!hasSave(days, key)) key = keyBefore(key, 1);
    let streak = 0;
    while (hasSave(days, key)) {
      streak += 1;
      key = keyBefore(key, 1);
    }
    return streak;
  }

  // The line under the counter: "Average 34m a day · 5-day streak".
  // Empty before the first save, so the panel shows no line at all.
  function statsLine(days, now) {
    const any = isRecord(days) && Object.keys(days).some((key) => DATE_KEY.test(key) && hasSave(days, key));
    if (!any) return '';
    return `Average ${formatSaved(averageSeconds(days, now))} a day \u00B7 ${streakDays(days, now)}-day streak`;
  }

  const BADGE_DAY_HOURS = 8;

  // The text on the toolbar icon (F8): "45m" under an hour, "7h" under
  // eight hours, then days of eight hours each ("12d"). Always rounds
  // down. Nothing saved gives '', which hides the badge.
  function badgeText(seconds) {
    const total = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    const minutes = Math.floor(total / 60);
    if (minutes === 0) return '';
    const hours = Math.floor(minutes / 60);
    if (hours === 0) return `${minutes}m`;
    if (hours < BADGE_DAY_HOURS) return `${hours}h`;
    return `${Math.floor(hours / BADGE_DAY_HOURS)}d`;
  }

  const api = {
    LIST_SIZE,
    pageKind,
    totalSeconds,
    badgeText,
    averageSeconds,
    streakDays,
    statsLine,
    open,
    laterList,
    formatLength,
    formatDate,
    laterDetails,
    watchPath,
    rowDetails,
    normalizeState,
    isParked,
    dateKey,
    savedSeconds,
    formatSaved,
    formatAdded,
    park,
    unpark,
    isHomePath,
    parseLength,
    linkKind,
    videoIdFromLink,
    skipReason,
    pickList,
  };

  // Works both ways: the browser reads it from FomoBank, Node from module.exports.
  globalThis.FomoBank = Object.assign(globalThis.FomoBank || {}, { logic: api });
  if (typeof module !== 'undefined') module.exports = api;
})();
