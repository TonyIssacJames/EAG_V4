const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../src/logic.js');

const ID_A = 'aaaaaaaaaaa';
const ID_B = 'bbbbbbbbbbb';
const ID_C = 'ccccccccccc';

function tile(id, overrides) {
  return Object.assign(
    {
      href: `/watch?v=${id}`,
      title: `Title ${id}`,
      channel: 'Channel',
      lengthText: '12:34',
      viewsText: '1.2M views',
      ageText: '3 days ago',
    },
    overrides
  );
}

test('isHomePath is true only for the home page', () => {
  assert.equal(logic.isHomePath('/'), true);
  assert.equal(logic.isHomePath('/watch'), false);
  assert.equal(logic.isHomePath('/feed/subscriptions'), false);
});

test('parseLength reads minutes and seconds', () => {
  assert.equal(logic.parseLength('12:34'), 754);
  assert.equal(logic.parseLength('0:45'), 45);
  assert.equal(logic.parseLength('10:40'), 640);
});

test('parseLength reads hours, minutes and seconds', () => {
  assert.equal(logic.parseLength('1:02:03'), 3723);
  assert.equal(logic.parseLength('11:00:00'), 39600);
});

test('parseLength ignores spaces around the text', () => {
  assert.equal(logic.parseLength('  12:34\n'), 754);
});

test('parseLength gives null when there is no length', () => {
  assert.equal(logic.parseLength('LIVE'), null);
  assert.equal(logic.parseLength('SHORTS'), null);
  assert.equal(logic.parseLength(''), null);
  assert.equal(logic.parseLength(undefined), null);
  assert.equal(logic.parseLength('12:75'), null);
  assert.equal(logic.parseLength('1:75:00'), null);
});

test('videoIdFromLink takes the id from the v= part', () => {
  assert.equal(logic.videoIdFromLink(`/watch?v=${ID_A}`), ID_A);
  assert.equal(logic.videoIdFromLink(`https://www.youtube.com/watch?v=${ID_A}&pp=abc`), ID_A);
  assert.equal(logic.videoIdFromLink(`/watch?v=${ID_A}&t=30s`), ID_A);
});

test('videoIdFromLink gives null for anything that is not a watch link', () => {
  assert.equal(logic.videoIdFromLink(`/shorts/${ID_A}`), null);
  assert.equal(logic.videoIdFromLink('/watch?v=short'), null);
  assert.equal(logic.videoIdFromLink('/watch'), null);
  assert.equal(logic.videoIdFromLink(''), null);
  assert.equal(logic.videoIdFromLink(null), null);
});

test('linkKind sorts links by their shape', () => {
  assert.equal(logic.linkKind(`/watch?v=${ID_A}`), 'video');
  assert.equal(logic.linkKind(`/shorts/${ID_A}`), 'short');
  assert.equal(logic.linkKind(`/watch?v=${ID_A}&list=RD${ID_A}`), 'list');
  assert.equal(logic.linkKind('/playlist?list=PL123'), 'list');
  assert.equal(logic.linkKind('https://www.googleadservices.com/pagead/aclk?x=1'), 'other');
  assert.equal(logic.linkKind(''), 'other');
  assert.equal(logic.linkKind(undefined), 'other');
});

test('skipReason says why a tile is left out', () => {
  assert.equal(logic.skipReason(tile(ID_A)), null);
  assert.equal(logic.skipReason(tile(ID_A, { href: `/shorts/${ID_A}` })), 'short');
  assert.equal(logic.skipReason(tile(ID_A, { href: `/watch?v=${ID_A}&list=RD1` })), 'list');
  assert.equal(logic.skipReason(tile(ID_A, { href: '' })), 'other');
  assert.equal(logic.skipReason(tile(ID_A, { lengthText: 'LIVE' })), 'no-length');
  assert.equal(logic.skipReason(tile(ID_A, { lengthText: undefined })), 'no-length');
});

test('pickList keeps page order and stops at the list size', () => {
  const ids = Array.from({ length: 14 }, (_, i) => `video${String(i).padStart(6, '0')}`);
  const picked = logic.pickList(ids.map((id) => tile(id)), {});
  assert.equal(picked.length, 10);
  assert.deepEqual(picked.map((video) => video.id), ids.slice(0, 10));
});

test('pickList skips Shorts, mixes, ads and videos with no length', () => {
  const tiles = [
    tile(ID_A, { href: `/shorts/${ID_A}` }),
    tile(ID_A, { href: `/watch?v=${ID_A}&list=RD1` }),
    tile(ID_A, { href: 'https://example.com/ad' }),
    tile(ID_A, { lengthText: 'LIVE' }),
    tile(ID_B),
  ];
  assert.deepEqual(logic.pickList(tiles, {}).map((video) => video.id), [ID_B]);
});

test('pickList leaves out videos already in the Later list', () => {
  const picked = logic.pickList([tile(ID_A), tile(ID_B), tile(ID_C)], { [ID_B]: { id: ID_B } });
  assert.deepEqual(picked.map((video) => video.id), [ID_A, ID_C]);
});

test('pickList shows a repeated video once', () => {
  const picked = logic.pickList([tile(ID_A), tile(ID_A), tile(ID_B)], {});
  assert.deepEqual(picked.map((video) => video.id), [ID_A, ID_B]);
});

test('pickList returns fewer than ten, or none, when that is all there is', () => {
  assert.equal(logic.pickList([tile(ID_A), tile(ID_B)], {}).length, 2);
  assert.deepEqual(logic.pickList([], {}), []);
});

test('rowDetails lists channel, length, views and age in order', () => {
  const [video] = logic.pickList([tile(ID_A)], {});
  assert.deepEqual(logic.rowDetails(video), ['Channel', '12:34', '1.2M views', '3 days ago']);
});

test('rowDetails leaves out details YouTube did not show', () => {
  const [video] = logic.pickList([tile(ID_A, { viewsText: '', ageText: undefined })], {});
  assert.deepEqual(logic.rowDetails(video), ['Channel', '12:34']);
});

const NOW = new Date(2026, 11, 18, 10, 30).getTime();

function emptyState() {
  return { later: {}, days: {} };
}

function video(id, lengthText) {
  return logic.pickList([tile(id, { lengthText: lengthText || '12:34' })], {})[0];
}

test('normalizeState fills in anything missing or damaged', () => {
  assert.deepEqual(logic.normalizeState(undefined), { later: {}, days: {} });
  assert.deepEqual(logic.normalizeState({}), { later: {}, days: {} });
  assert.deepEqual(logic.normalizeState({ later: 'oops', days: [] }), { later: {}, days: {} });
  const later = { [ID_A]: { id: ID_A } };
  assert.deepEqual(logic.normalizeState({ later, version: 1 }), { later, days: {} });
});

test('park adds the video to the Later list with the stored fields', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.deepEqual(state.later[ID_A], {
    id: ID_A,
    title: `Title ${ID_A}`,
    channel: 'Channel',
    seconds: 754,
    viewsText: '1.2M views',
    ageText: '3 days ago',
    parkedAt: NOW,
  });
});

test('park does not change the state it was given', () => {
  const before = emptyState();
  logic.park(before, video(ID_A), NOW);
  assert.deepEqual(before, emptyState());
});

test('parking the same video twice changes nothing the second time', () => {
  const once = logic.park(emptyState(), video(ID_A), NOW);
  const twice = logic.park(once, video(ID_A), NOW + 5000);
  assert.equal(twice, once);
  assert.equal(twice.later[ID_A].parkedAt, NOW);
});

test('isParked looks videos up by id', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.equal(logic.isParked(state.later, ID_A), true);
  assert.equal(logic.isParked(state.later, ID_B), false);
  assert.equal(logic.isParked(state.later, null), false);
  assert.equal(logic.isParked(state.later, 'toString'), false);
});

test('unpark takes the video off the Later list and leaves the others', () => {
  let state = logic.park(emptyState(), video(ID_A), NOW);
  state = logic.park(state, video(ID_B), NOW);
  const after = logic.unpark(state, ID_A, NOW);
  assert.deepEqual(Object.keys(after.later), [ID_B]);
  assert.deepEqual(Object.keys(state.later), [ID_A, ID_B]);
});

test('unpark changes nothing when the video is not in the list', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.equal(logic.unpark(state, ID_B, NOW), state);
});

const TODAY = '2026-12-18';
const LATE_TONIGHT = new Date(2026, 11, 18, 23, 59, 59).getTime();
const JUST_AFTER_MIDNIGHT = new Date(2026, 11, 19, 0, 0, 1).getTime();
const TOMORROW = new Date(2026, 11, 19, 9, 0).getTime();

test('dateKey gives the local date, with month and day padded', () => {
  assert.equal(logic.dateKey(NOW), TODAY);
  assert.equal(logic.dateKey(new Date(2026, 0, 5, 12, 0).getTime()), '2026-01-05');
  assert.equal(logic.dateKey(new Date(2026, 11, 18, 0, 0, 0)), TODAY);
});

test('dateKey changes at midnight on the computer clock', () => {
  assert.equal(logic.dateKey(LATE_TONIGHT), TODAY);
  assert.equal(logic.dateKey(JUST_AFTER_MIDNIGHT), '2026-12-19');
});

test('formatSaved rounds down to whole minutes', () => {
  assert.equal(logic.formatSaved(0), '0m');
  assert.equal(logic.formatSaved(59), '0m');
  assert.equal(logic.formatSaved(60), '1m');
  assert.equal(logic.formatSaved(754 + 640), '23m');
  assert.equal(logic.formatSaved(3600), '1h 0m');
  assert.equal(logic.formatSaved(5040 + 59), '1h 24m');
});

test('formatSaved shows 0m for anything that is not a real total', () => {
  assert.equal(logic.formatSaved(-30), '0m');
  assert.equal(logic.formatSaved(undefined), '0m');
  assert.equal(logic.formatSaved(NaN), '0m');
});

test('formatAdded shows what one parked video added', () => {
  assert.equal(logic.formatAdded(754), '+12 min');
  assert.equal(logic.formatAdded(60), '+1 min');
  assert.equal(logic.formatAdded(45), '+45 sec');
  assert.equal(logic.formatAdded(3723), '+62 min');
});

test('savedSeconds is 0 when nothing has been parked', () => {
  assert.equal(logic.savedSeconds({}, NOW), 0);
  assert.equal(logic.savedSeconds(undefined, NOW), 0);
});

test('parking a video adds its length to today', () => {
  const state = logic.park(emptyState(), video(ID_A, '12:34'), NOW);
  assert.equal(logic.savedSeconds(state.days, NOW), 754);
  assert.deepEqual(state.days[TODAY], { seconds: 754, count: 1, videos: { [ID_A]: 754 } });
});

test('two parked videos add up in seconds', () => {
  let state = logic.park(emptyState(), video(ID_A, '12:34'), NOW);
  state = logic.park(state, video(ID_B, '10:40'), NOW);
  assert.equal(logic.savedSeconds(state.days, NOW), 1394);
  assert.equal(logic.formatSaved(logic.savedSeconds(state.days, NOW)), '23m');
  assert.equal(state.days[TODAY].count, 2);
});

test('parking does not change the state it was given', () => {
  const before = logic.park(emptyState(), video(ID_A), NOW);
  const copy = structuredClone(before);
  logic.park(before, video(ID_B), NOW);
  assert.deepEqual(before, copy);
});

test('parking the same video twice counts it once', () => {
  const once = logic.park(emptyState(), video(ID_A), NOW);
  const twice = logic.park(once, video(ID_A), NOW + 5000);
  assert.equal(logic.savedSeconds(twice.days, NOW), 754);
  assert.equal(twice.days[TODAY].count, 1);
});

test('a video parked again the same day after being opened is not counted again', () => {
  const parked = logic.park(emptyState(), video(ID_A), NOW);
  // Opening a video takes it off the Later list and leaves the day alone.
  const opened = { later: {}, days: parked.days };
  const again = logic.park(opened, video(ID_A), NOW + 60000);
  assert.equal(logic.isParked(again.later, ID_A), true);
  assert.equal(logic.savedSeconds(again.days, NOW), 754);
  assert.equal(again.days[TODAY].count, 1);
});

test('saved today starts again at midnight', () => {
  const state = logic.park(emptyState(), video(ID_A), LATE_TONIGHT);
  assert.equal(logic.savedSeconds(state.days, LATE_TONIGHT), 754);
  assert.equal(logic.savedSeconds(state.days, JUST_AFTER_MIDNIGHT), 0);
  assert.equal(logic.isParked(state.later, ID_A), true);
});

test('parking on a new day starts a new day and keeps the old one', () => {
  let state = logic.park(emptyState(), video(ID_A, '12:34'), NOW);
  state = logic.park(state, video(ID_B, '10:40'), TOMORROW);
  assert.equal(logic.savedSeconds(state.days, NOW), 754);
  assert.equal(logic.savedSeconds(state.days, TOMORROW), 640);
  assert.deepEqual(Object.keys(state.days), [TODAY, '2026-12-19']);
});

test('undo on the same day takes the length back off', () => {
  let state = logic.park(emptyState(), video(ID_A, '12:34'), NOW);
  state = logic.park(state, video(ID_B, '10:40'), NOW);
  const after = logic.unpark(state, ID_A, NOW + 60000);
  assert.equal(logic.savedSeconds(after.days, NOW), 640);
  assert.deepEqual(after.days[TODAY], { seconds: 640, count: 1, videos: { [ID_B]: 640 } });
});

test('undoing the only video of the day leaves nothing counted for that day', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  const after = logic.unpark(state, ID_A, NOW);
  assert.equal(logic.savedSeconds(after.days, NOW), 0);
  assert.deepEqual(after.days, {});
});

test('removing a video on a later day leaves the earlier day as it was', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  const after = logic.unpark(state, ID_A, TOMORROW);
  assert.equal(logic.isParked(after.later, ID_A), false);
  assert.deepEqual(after.days, state.days);
  assert.equal(logic.savedSeconds(after.days, NOW), 754);
});

test('a video counted on one day can be counted again on another day', () => {
  let state = logic.park(emptyState(), video(ID_A), NOW);
  state = logic.unpark(state, ID_A, TOMORROW);
  state = logic.park(state, video(ID_A), TOMORROW);
  assert.equal(logic.savedSeconds(state.days, NOW), 754);
  assert.equal(logic.savedSeconds(state.days, TOMORROW), 754);
});

test('totals never go below zero, even with damaged saved data', () => {
  const damaged = { [TODAY]: { seconds: -500, count: -2, videos: { [ID_A]: -30, [ID_B]: 'oops' } } };
  assert.equal(logic.savedSeconds(damaged, NOW), 0);
  assert.equal(logic.savedSeconds({ [TODAY]: { seconds: -500 } }, NOW), 0);
  assert.equal(logic.savedSeconds({ [TODAY]: 'oops' }, NOW), 0);
});

test('undo for a video parked before the counter existed changes no totals', () => {
  // Saved by an earlier build: in the Later list, but in no day's table.
  const state = { later: { [ID_A]: { id: ID_A, seconds: 754, parkedAt: NOW } }, days: {} };
  const after = logic.unpark(state, ID_A, NOW);
  assert.deepEqual(after, { later: {}, days: {} });
});

test('a parked video is left out of the next list', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  const picked = logic.pickList([tile(ID_A), tile(ID_B)], state.later);
  assert.deepEqual(picked.map((item) => item.id), [ID_B]);
});

test('opening a video the day it was parked takes its length off the counter', () => {
  let state = logic.park(emptyState(), video(ID_A), NOW);
  state = logic.park(state, video(ID_B, '10:00'), NOW + 1000);
  const after = logic.open(state, ID_A, NOW + 5000);
  assert.equal(logic.isParked(after.later, ID_A), false);
  assert.equal(logic.isParked(after.later, ID_B), true);
  assert.equal(logic.savedSeconds(after.days, NOW), 600);
  assert.equal(logic.totalSeconds(after.days), 600);
  assert.equal(after.days[TODAY].count, 1);
});

test('opening a video on a later day leaves every total alone', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  const tomorrow = NOW + 24 * 60 * 60 * 1000;
  const after = logic.open(state, ID_A, tomorrow);
  assert.equal(logic.isParked(after.later, ID_A), false);
  assert.equal(after.days, state.days);
  assert.equal(logic.savedSeconds(after.days, NOW), 754);
  assert.equal(logic.savedSeconds(after.days, tomorrow), 0);
});

test('open and remove do exactly the same thing', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.deepEqual(logic.open(state, ID_A, NOW), logic.unpark(state, ID_A, NOW));
});

test('opening a video that is not in the list changes nothing', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.equal(logic.open(state, ID_B, NOW), state);
});

test('parking an opened video again the same day puts its length back once', () => {
  let state = logic.park(emptyState(), video(ID_A), NOW);
  state = logic.open(state, ID_A, NOW + 1000);
  assert.equal(logic.savedSeconds(state.days, NOW), 0);
  state = logic.park(state, video(ID_A), NOW + 60000);
  assert.equal(logic.isParked(state.later, ID_A), true);
  assert.equal(logic.savedSeconds(state.days, NOW), 754);
  assert.equal(state.days[TODAY].count, 1);
});

test('laterList puts the newest parked video first', () => {
  let state = logic.park(emptyState(), video(ID_A), NOW);
  state = logic.park(state, video(ID_B), NOW + 2000);
  state = logic.park(state, video(ID_C), NOW + 1000);
  assert.deepEqual(logic.laterList(state.later).map((entry) => entry.id), [ID_B, ID_C, ID_A]);
});

test('laterList is empty for an empty or damaged list', () => {
  assert.deepEqual(logic.laterList({}), []);
  assert.deepEqual(logic.laterList(undefined), []);
  assert.deepEqual(logic.laterList({ x: 'oops', y: { title: 'no id' } }), []);
});

test('formatLength shows stored seconds the way YouTube shows a length', () => {
  assert.equal(logic.formatLength(754), '12:34');
  assert.equal(logic.formatLength(45), '0:45');
  assert.equal(logic.formatLength(3723), '1:02:03');
  assert.equal(logic.formatLength(0), '0:00');
  assert.equal(logic.formatLength(undefined), '0:00');
});

test('formatLength and parseLength agree with each other', () => {
  for (const text of ['0:07', '9:59', '12:34', '1:00:00', '10:02:03']) {
    assert.equal(logic.formatLength(logic.parseLength(text)), text);
  }
});

test('formatDate gives the local date parked', () => {
  assert.equal(logic.formatDate(NOW), '18 Dec 2026');
  assert.equal(logic.formatDate(new Date(2026, 0, 5, 23, 59).getTime()), '5 Jan 2026');
  assert.equal(logic.formatDate(undefined), '');
});

test('laterDetails lists channel, length and date parked', () => {
  const state = logic.park(emptyState(), video(ID_A), NOW);
  assert.deepEqual(logic.laterDetails(state.later[ID_A]), ['Channel', '12:34', 'Parked 18 Dec 2026']);
});

test('watchPath points at the video and gives its id back', () => {
  assert.equal(logic.watchPath(ID_A), `/watch?v=${ID_A}`);
  assert.equal(logic.videoIdFromLink(logic.watchPath('a-b_c123XYZ')), 'a-b_c123XYZ');
});

test('pickList carries the fields a row needs', () => {
  const [video] = logic.pickList([tile(ID_A, { lengthText: ' 1:02:03 ' })], {});
  assert.deepEqual(video, {
    id: ID_A,
    title: `Title ${ID_A}`,
    channel: 'Channel',
    seconds: 3723,
    lengthText: '1:02:03',
    viewsText: '1.2M views',
    ageText: '3 days ago',
  });
});

test('badgeText is empty when nothing or under a minute is saved', () => {
  assert.equal(logic.badgeText(0), '');
  assert.equal(logic.badgeText(59), '');
  assert.equal(logic.badgeText(undefined), '');
  assert.equal(logic.badgeText(-5), '');
});

test('badgeText shows minutes under an hour', () => {
  assert.equal(logic.badgeText(60), '1m');
  assert.equal(logic.badgeText(45 * 60), '45m');
  assert.equal(logic.badgeText(3599), '59m');
});

test('badgeText shows whole hours from 1 hour up to 8 hours', () => {
  assert.equal(logic.badgeText(3600), '1h');
  assert.equal(logic.badgeText(2 * 3600 + 3599), '2h');
  assert.equal(logic.badgeText(8 * 3600 - 1), '7h');
});

test('badgeText shows days of 8 hours each and rounds down', () => {
  assert.equal(logic.badgeText(8 * 3600), '1d');
  assert.equal(logic.badgeText(16 * 3600 - 1), '1d');
  assert.equal(logic.badgeText(16 * 3600), '2d');
  assert.equal(logic.badgeText(24 * 3600), '3d');
});

test('badgeText never switches to months', () => {
  assert.equal(logic.badgeText(20 * 8 * 3600), '20d');
  assert.equal(logic.badgeText(45 * 8 * 3600 + 100), '45d');
  assert.equal(logic.badgeText(120 * 8 * 3600), '120d');
});

test('totalSeconds adds up every day', () => {
  const days = {
    '2026-12-17': { seconds: 600, count: 1, videos: { aaaaaaaaaaa: 600 } },
    '2026-12-18': { seconds: 900, count: 2, videos: { bbbbbbbbbbb: 400, ccccccccccc: 500 } },
  };
  assert.equal(logic.totalSeconds(days), 1500);
});

test('totalSeconds is 0 for empty or damaged data', () => {
  assert.equal(logic.totalSeconds({}), 0);
  assert.equal(logic.totalSeconds(undefined), 0);
  assert.equal(logic.totalSeconds({ '2026-12-18': 'oops', '2026-12-19': { videos: { x: -4 } } }), 0);
});

test('the total goes up on parking and back down on a same-day undo', () => {
  let state = logic.park(logic.normalizeState({}), { id: 'aaaaaaaaaaa', title: 'A', channel: 'C', seconds: 754 }, Date.now());
  assert.equal(logic.totalSeconds(state.days), 754);
  state = logic.unpark(state, 'aaaaaaaaaaa', Date.now());
  assert.equal(logic.totalSeconds(state.days), 0);
});

// F7: average per calendar day and the streak.
const at = (y, m, d) => new Date(y, m - 1, d, 15).getTime();
const day = (seconds) => ({ seconds, count: 1, videos: { aaaaaaaaaaa: seconds } });

test('average on the first day is that day\'s total', () => {
  assert.equal(logic.averageSeconds({ '2026-12-19': day(1200) }, at(2026, 12, 19)), 1200);
});

test('average counts empty days since the first save', () => {
  const days = { '2026-12-10': day(3000), '2026-12-19': day(3000) };
  // 10 calendar days, 10 to 19 December inclusive.
  assert.equal(logic.averageSeconds(days, at(2026, 12, 19)), 600);
  // Two more days with nothing saved lower it.
  assert.equal(logic.averageSeconds(days, at(2026, 12, 21)), 500);
});

test('average counts days across a month and year boundary', () => {
  const days = { '2026-12-30': day(4000) };
  // 30, 31 December, 1, 2 January.
  assert.equal(logic.averageSeconds(days, at(2027, 1, 2)), 1000);
});

test('average is 0 before the first save and ignores emptied days', () => {
  assert.equal(logic.averageSeconds({}, at(2026, 12, 19)), 0);
  assert.equal(logic.averageSeconds(undefined, at(2026, 12, 19)), 0);
  const days = { '2026-12-01': { seconds: 0, count: 0, videos: {} }, '2026-12-19': day(600) };
  assert.equal(logic.averageSeconds(days, at(2026, 12, 19)), 600);
});

test('average never divides by zero when the date was moved back', () => {
  assert.equal(logic.averageSeconds({ '2026-12-25': day(900) }, at(2026, 12, 19)), 900);
});

test('streak counts days in a row ending today', () => {
  const days = { '2026-12-17': day(60), '2026-12-18': day(60), '2026-12-19': day(60) };
  assert.equal(logic.streakDays(days, at(2026, 12, 19)), 3);
});

test('streak that ran through yesterday still shows today', () => {
  const days = { '2026-12-17': day(60), '2026-12-18': day(60) };
  assert.equal(logic.streakDays(days, at(2026, 12, 19)), 2);
});

test('streak is broken by an empty day', () => {
  const days = { '2026-12-15': day(60), '2026-12-16': day(60), '2026-12-18': day(60), '2026-12-19': day(60) };
  assert.equal(logic.streakDays(days, at(2026, 12, 19)), 2);
  assert.equal(logic.streakDays({ '2026-12-17': day(60) }, at(2026, 12, 19)), 0);
  assert.equal(logic.streakDays({}, at(2026, 12, 19)), 0);
});

test('streak crosses a month boundary', () => {
  const days = { '2026-11-29': day(60), '2026-11-30': day(60), '2026-12-01': day(60) };
  assert.equal(logic.streakDays(days, at(2026, 12, 1)), 3);
});

test('statsLine reads as one line and is empty before the first save', () => {
  assert.equal(logic.statsLine({}, at(2026, 12, 19)), '');
  const days = { '2026-12-18': day(2400), '2026-12-19': day(1680) };
  assert.equal(logic.statsLine(days, at(2026, 12, 19)), 'Average 34m a day \u00B7 2-day streak');
  assert.equal(logic.statsLine({ '2026-12-10': day(6000) }, at(2026, 12, 19)), 'Average 10m a day \u00B7 0-day streak');
});

test('pageKind tells the home page and a video page from everything else', () => {
  assert.equal(logic.pageKind('/'), 'home');
  assert.equal(logic.pageKind('/watch'), 'watch');
  assert.equal(logic.pageKind('/feed/subscriptions'), null);
  assert.equal(logic.pageKind('/results'), null);
  assert.equal(logic.pageKind('/shorts/abc'), null);
  assert.equal(logic.pageKind('/watch/extra'), null);
});
