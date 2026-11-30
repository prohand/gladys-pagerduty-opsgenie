import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Monitor } from '../src/monitor.js';
import { SCENE_ACTIONS, SCENE_ACTION_KEYS } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { config, installFakeApis, pdIncident } from './fakeApis.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const declaredOutputs = (key) =>
  keysOf(manifest.scene_actions.find((entry) => entry.key === key).outputs);

function setup(t, overrides) {
  const apis = installFakeApis(t);
  const gladys = createFakeGladys();
  const monitor = new Monitor(gladys);
  monitor.setConfig(normalizeConfig(config(overrides)));
  // Register the handlers like index.js does, and call them like Gladys.
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(monitor, fields));
  }
  return { apis, gladys, monitor };
}

test('trigger_incident pages through PagerDuty and outputs the incident key', async (t) => {
  const { apis, gladys } = setup(t);
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.TRIGGER, {
    provider: 'pagerduty',
    title: 'Freezer too warm',
    severity: 'critical',
    incident_key: 'freezer',
  });
  assert.deepEqual(ack, { success: true, data: { outputs: { incident_key: 'freezer' } } });
  assert.equal(apis.requests.at(-1).body.payload.summary, 'Freezer too warm');
  for (const key of Object.keys(ack.data.outputs)) {
    assert.ok(declaredOutputs(SCENE_ACTION_KEYS.TRIGGER).includes(key), key);
  }
});

test('acknowledge_incident and resolve_incident act on Opsgenie by alias', async (t) => {
  const { apis, gladys } = setup(t);
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.ACKNOWLEDGE, {
    provider: 'opsgenie',
    incident_key: 'freezer',
  });
  assert.deepEqual(ack, { success: true, data: { outputs: { incident_key: 'freezer' } } });
  assert.equal(apis.requests.at(-1).url.pathname, '/v2/alerts/freezer/acknowledge');
  const resolve = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.RESOLVE, {
    provider: 'opsgenie',
    incident_key: 'freezer',
  });
  assert.equal(resolve.success, true);
  assert.equal(apis.requests.at(-1).url.pathname, '/v2/alerts/freezer/close');
});

test('an action the configuration cannot run fails with a clear message', async (t) => {
  const { gladys } = setup(t, { pagerduty_routing_key: '' });
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.TRIGGER, {
    provider: 'pagerduty',
    title: 'Water leak',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error, /integration key/);
});

test('refresh_incidents reads the accounts and outputs the counters', async (t) => {
  const { apis, gladys } = setup(t);
  apis.pagerduty.incidents = [pdIncident('Q1'), pdIncident('Q2', { status: 'acknowledged' })];
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.REFRESH, {});
  assert.deepEqual(ack.data.outputs, {
    open_incidents: 2,
    triggered_incidents: 1,
    acknowledged_incidents: 1,
  });
  for (const key of Object.keys(ack.data.outputs)) {
    assert.ok(declaredOutputs(SCENE_ACTION_KEYS.REFRESH).includes(key), key);
  }
});

test('refresh_incidents fails when nothing could be read', async (t) => {
  const { apis, gladys } = setup(t);
  apis.pagerduty.status = 401;
  apis.opsgenie.status = 401;
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEYS.REFRESH, {});
  assert.equal(ack.success, false);

  const none = setup(t, { pagerduty_api_key: '', opsgenie_api_key: '' });
  const unconfigured = await none.gladys.fake.sceneAction(SCENE_ACTION_KEYS.REFRESH, {});
  assert.equal(unconfigured.success, false);
  assert.match(unconfigured.error, /no PagerDuty or Opsgenie API key/);
});

test('the required action fields are the ones the handlers need', () => {
  for (const key of [SCENE_ACTION_KEYS.ACKNOWLEDGE, SCENE_ACTION_KEYS.RESOLVE]) {
    const fields = manifest.scene_actions.find((entry) => entry.key === key).fields;
    const required = fields.filter((field) => field.required).map((field) => field.key);
    assert.deepEqual(required.sort(), ['incident_key', 'provider']);
  }
});
