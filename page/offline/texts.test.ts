import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { instantText, isOld, sites, sizeText, statusText, streetsDay } from './texts.ts';

const NOW = '2031-02-11T18:00';

test('an instant shows in New Zealand time', () => {
  assert.equal(instantText('2031-02-11T02:05:00.000Z', NOW), 'mar. 11 févr. à 15 h 05');
});

test('the status says what is ready, protected and how old', () => {
  const checkedAt = '2031-02-11T02:00:00.000Z';
  assert.equal(
    statusText({ isReady: true, isProtected: true, checkedAt }, NOW),
    'Prêt hors ligne, stockage protégé, données du mar. 11 févr. à 15 h',
  );
  assert.equal(statusText({ isReady: false, isProtected: null, checkedAt: null }, NOW), 'Pas encore prêt hors ligne');
});

test('data is old when the server has not confirmed it for a day', () => {
  const instant = Date.parse('2031-02-11T02:00:00Z');
  assert.equal(isOld('2031-02-10T03:00:00.000Z', instant), false);
  assert.equal(isOld('2031-02-10T01:00:00.000Z', instant), true);
  assert.equal(isOld(null, instant), true);
});

test('the streets say their size and their day', () => {
  assert.equal(sizeText(316_515_889), '317 Mo');
  assert.equal(streetsDay('20310211-316515889'), '2031-02-11');
});

const item = (site: string, readAt: string, expiresAt: string) => ({ source: { site, readAt, expiresAt } }) as Opportunity;

test('each site has its count, its last reading, and a warning once all of it is out of date', () => {
  const all = [
    item('Marchés', '2031-02-01T00:00:00.000Z', '2031-02-05T00:00:00.000Z'),
    item('Agenda', '2031-02-01T00:00:00.000Z', '2031-02-05T00:00:00Z'),
    item('Agenda', '2031-02-09T00:00:00.000Z', '2031-02-16T00:00:00Z'),
  ];
  assert.deepEqual(sites(all, '2031-02-11T00:00:00.000Z'), [
    { name: 'Marchés', count: 1, readAt: '2031-02-01T00:00:00.000Z', isExpired: true },
    { name: 'Agenda', count: 2, readAt: '2031-02-09T00:00:00.000Z', isExpired: false },
  ]);
});
