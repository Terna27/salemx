import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phase, scheduleLabel } from '../src/lib/campaignSchedule.ts';

const flight = { status: 'active', start_date: '2026-10-16T00:00:00Z', end_date: '2026-10-17T00:00:00Z' };
const start = Date.parse(flight.start_date);
const end = Date.parse(flight.end_date);

test('delivery window includes both endpoints', () => {
  assert.equal(phase(flight, start - 1), 'scheduled');
  assert.equal(phase(flight, start), 'running');
  assert.equal(phase(flight, end), 'running');
  assert.equal(phase(flight, end + 1), 'expired');
  assert.equal(phase({ status: 'active' }, end), 'running');
});

test('workflow history stays separate from time limits', () => {
  for (const status of ['completed','archived','draft','rejected','pending_review']) {
    assert.equal(phase({...flight,status}, end + 1), status);
  }
  for (const status of ['paused','approved']) {
    assert.equal(phase({...flight,status}, start), status);
    assert.equal(phase({...flight,status}, end + 1), 'expired');
  }
});

test('countdowns use the correct boundary', () => {
  assert.equal(scheduleLabel(flight, start - 60000), 'scheduled · starts in 1m');
  assert.equal(scheduleLabel(flight, end - 120000), 'running · ends in 2m');
});
