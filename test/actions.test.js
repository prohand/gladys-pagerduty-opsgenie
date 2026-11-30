import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Monitor } from '../src/monitor.js';
import { ACTIONS, ACTION_KEYS } from '../src/actions.js';
import { normalizeConfig } from '../src/config.js';
import { config, installFakeApis } from './fakeApis.js';

function setup(t, overrides) {
  const apis = installFakeApis(t);
  const gladys = createFakeGladys();
  const monitor = new Monitor(gladys);
  monitor.setConfig(normalizeConfig(config(overrides)));
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(monitor, fields));
  }
  return { apis, gladys, monitor };
}

test('test_connection reports every configured account in four languages', async (t) => {
  const { gladys, monitor } = setup(t);
  const ack = await gladys.fake.action(ACTION_KEYS.TEST_CONNECTION, {});
  assert.equal(ack.success, true);
  const { message } = ack.data;
  assert.equal(message.en, 'PagerDuty: connected · Opsgenie: connected to the account acme');
  for (const lang of ['fr', 'de', 'es']) {
    assert.match(message[lang], /PagerDuty.*Opsgenie.*acme/, lang);
  }
  await monitor.inFlight;
});

test('test_connection names the failing account', async (t) => {
  const { apis, monitor } = setup(t);
  apis.opsgenie.status = 401;
  const message = await ACTIONS[ACTION_KEYS.TEST_CONNECTION](monitor, {});
  assert.match(message.en, /Opsgenie: failed \(opsgenie HTTP 401/);
  await monitor.inFlight;
});

test('test_connection with only the routing key says it can only send', async (t) => {
  const { monitor } = setup(t, { pagerduty_api_key: '', opsgenie_api_key: '' });
  const message = await ACTIONS[ACTION_KEYS.TEST_CONNECTION](monitor, {});
  assert.match(message.en, /integration key set \(sending only\)/);
});

test('test_connection without any key asks for one', async (t) => {
  const { monitor } = setup(t, {
    pagerduty_api_key: '',
    pagerduty_routing_key: '',
    opsgenie_api_key: '',
  });
  const message = await ACTIONS[ACTION_KEYS.TEST_CONNECTION](monitor, {});
  assert.match(message.en, /Enter a PagerDuty or Opsgenie API key first/);
});
