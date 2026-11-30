import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  hasOpsgenie,
  hasPagerDutyApi,
  hasPagerDutyEvents,
  normalizeConfig,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the keys pasted with spaces', () => {
  const config = normalizeConfig({ pagerduty_api_key: '  abc \n', opsgenie_api_key: ' def ' });
  assert.equal(config.pagerduty_api_key, 'abc');
  assert.equal(config.opsgenie_api_key, 'def');
});

test('normalizeConfig coerces and bounds the refresh interval', () => {
  assert.equal(normalizeConfig({ poll_frequency: '600' }).poll_frequency, 600);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60, 'one minute minimum');
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
});

test('normalizeConfig only knows the us and eu regions', () => {
  assert.equal(normalizeConfig({ pagerduty_region: 'eu' }).pagerduty_region, 'eu');
  assert.equal(normalizeConfig({ opsgenie_region: 'mars' }).opsgenie_region, 'us');
});

test('the providers are enabled by their keys', () => {
  const none = normalizeConfig();
  assert.equal(hasPagerDutyApi(none), false);
  assert.equal(hasPagerDutyEvents(none), false);
  assert.equal(hasOpsgenie(none), false);
  const all = normalizeConfig({
    pagerduty_api_key: 'a',
    pagerduty_routing_key: 'b',
    opsgenie_api_key: 'c',
  });
  assert.equal(hasPagerDutyApi(all), true);
  assert.equal(hasPagerDutyEvents(all), true);
  assert.equal(hasOpsgenie(all), true);
});
