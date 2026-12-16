import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatTime, idleTimer, timerReducer } from '../../src/room/timer.ts';

test('uses deadlines across late ticks, pauses and resumes', () => {
  let timer = timerReducer(idleTimer, { type: 'start', minutes: 1, mood: 'rainy', now: 100 });
  timer = timerReducer(timer, { type: 'tick', now: 5619 });
  assert.equal(timer.remaining, 54_481);
  timer = timerReducer(timer, { type: 'pause', now: 10_100 });
  assert.equal(timer.remaining, 50_000);
  assert.equal(timerReducer(timer, { type: 'tick', now: 90_000 }), timer);
  timer = timerReducer(timer, { type: 'resume', now: 91_000 });
  assert.equal(timer.deadline, 141_000);
  timer = timerReducer(timer, { type: 'tick', now: 155_000 });
  assert.equal(timer.phase, 'complete');
  assert.equal(timer.remaining, 0);
  assert.equal(timerReducer(timer, { type: 'close' }), idleTimer);
});

test('formats short and long countdowns without skipping a partial second', () => {
  assert.equal(formatTime(59_010, 60_000), '01:00');
  assert.equal(formatTime(0, 60_000), '00:00');
  assert.equal(formatTime(3_599_900, 7_200_000), '1:00:00');
  assert.equal(formatTime(3_599_000, 7_200_000), '0:59:59');
});

test('ending early stops the clock without treating it as a completed countdown', () => {
  const running = timerReducer(idleTimer, { type: 'start', minutes: 1, mood: 'starlit', now: 0 });
  const ended = timerReducer(running, { type: 'end', now: 10_000 });
  assert.equal(ended.phase, 'ended');
  assert.equal(ended.remaining, 50_000);
  assert.equal(ended.deadline, null);
  assert.equal(timerReducer(ended, { type: 'tick', now: 65_000 }), ended);
  const paused = timerReducer(running, { type: 'pause', now: 10_000 });
  assert.deepEqual(timerReducer(paused, { type: 'end', now: 65_000 }), ended);
  assert.equal(timerReducer(running, { type: 'end', now: 65_000 }).phase, 'complete');
});
