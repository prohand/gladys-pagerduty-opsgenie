import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Monitor } from '../src/monitor.js';
import { SCENE_TRIGGERS, MAX_EVENTS_PER_REFRESH } from '../src/events.js';
import { normalizeConfig } from '../src/config.js';
import { SERVICE_FEATURES, serviceIds } from '../src/devices/index.js';
import { config, installFakeApis, ogAlert, pdIncident } from './fakeApis.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

function setup(t, overrides) {
  const apis = installFakeApis(t);
  const gladys = createFakeGladys();
  let changes = 0;
  const monitor = new Monitor(gladys, { onChange: () => (changes += 1) });
  monitor.setConfig(normalizeConfig(config(overrides)));
  return { apis, gladys, monitor, changes: () => changes };
}

const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((event) => event.key === key);

test('the first refresh publishes devices, states and status, and fires nothing', async (t) => {
  const { apis, gladys, monitor, changes } = setup(t);
  apis.pagerduty.incidents = [pdIncident('Q1')];
  const summary = await monitor.refresh();
  assert.deepEqual(summary, {
    open_incidents: 1,
    triggered_incidents: 1,
    acknowledged_incidents: 0,
  });
  assert.equal(gladys.fake.discoveredDevices.length, 4);
  const home = serviceIds(gladys, 'pagerduty', 'PSVC1');
  assert.equal(gladys.fake.lastState(home.feature(SERVICE_FEATURES.TRIGGERED)), 1);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first snapshot is a baseline');
  assert.equal(changes(), 1);
});

test('a new incident fires incident_triggered with the declared data only', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  await monitor.refresh();
  apis.pagerduty.incidents = [pdIncident('Q7', { urgency: 'low' })];
  await monitor.refresh();

  const [event] = eventsOf(gladys, SCENE_TRIGGERS.INCIDENT_TRIGGERED);
  assert.deepEqual(event.data, {
    device: serviceIds(gladys, 'pagerduty', 'PSVC1').device,
    provider: 'pagerduty',
    urgency: 'low',
    title: 'Incident Q7',
    service: 'Home server',
    incident_key: 'key-Q7',
    incident_number: 7,
    url: 'https://acme.pagerduty.com/incidents/Q7',
  });
  const trigger = manifest.scene_triggers.find((entry) => entry.key === event.key);
  const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
  for (const [key, value] of Object.entries(event.data)) {
    assert.ok(declared.includes(key), `data.${key} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object', `data.${key} must be a primitive`);
  }
  // The filters only offer values the events carry.
  const urgencies = trigger.fields.find((f) => f.key === 'urgency').options.map((o) => o.value);
  assert.ok(urgencies.includes(event.data.urgency));
  const providers = trigger.fields.find((f) => f.key === 'provider').options.map((o) => o.value);
  assert.ok(providers.includes(event.data.provider));
});

test('an acknowledgement and a resolution fire one event each, then nothing', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.opsgenie.alerts = [ogAlert('a1')];
  await monitor.refresh();
  apis.opsgenie.alerts = [ogAlert('a1', { acknowledged: true })];
  await monitor.refresh();
  await monitor.refresh();
  apis.opsgenie.alerts = [];
  await monitor.refresh();
  await monitor.refresh();

  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    [SCENE_TRIGGERS.INCIDENT_ACKNOWLEDGED, SCENE_TRIGGERS.INCIDENT_RESOLVED],
  );
  const resolved = gladys.fake.sceneEvents[1].data;
  assert.equal(resolved.provider, 'opsgenie');
  assert.equal(resolved.incident_key, 'alias-a1');
  assert.equal(resolved.device, 'ext:test-integration:opsgenie-account:acme');
});

test('an incident opened already acknowledged fires both events', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  await monitor.refresh();
  apis.pagerduty.incidents = [pdIncident('Q1', { status: 'acknowledged' })];
  await monitor.refresh();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    [SCENE_TRIGGERS.INCIDENT_TRIGGERED, SCENE_TRIGGERS.INCIDENT_ACKNOWLEDGED],
  );
});

test('a cut incident list never reports the missing incidents as resolved', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.pagerduty.incidents = Array.from({ length: 501 }, (_, i) => pdIncident(`Q${i + 1}`));
  await monitor.refresh();
  apis.pagerduty.incidents = apis.pagerduty.incidents.slice(1).concat(pdIncident('Q999'));
  await monitor.refresh();
  assert.equal(eventsOf(gladys, SCENE_TRIGGERS.INCIDENT_RESOLVED).length, 0);
});

test('a change of on-call fires on_call_changed', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  await monitor.refresh();
  apis.pagerduty.oncalls = [{ user: { summary: 'Dave' }, schedule: { id: 'PSCH1' } }];
  await monitor.refresh();
  const [event] = eventsOf(gladys, SCENE_TRIGGERS.ON_CALL_CHANGED);
  assert.deepEqual(event.data, {
    device: 'ext:test-integration:pagerduty-schedule:PSCH1',
    provider: 'pagerduty',
    schedule: 'Primary',
    on_call: 'Dave',
    previous_on_call: 'Alice',
  });
  const trigger = manifest.scene_triggers.find((entry) => entry.key === event.key);
  const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
  for (const key of Object.keys(event.data)) {
    assert.ok(declared.includes(key), `data.${key} is not declared`);
  }
});

test('a mass change is capped, so scenes are not flooded', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  await monitor.refresh();
  apis.pagerduty.incidents = Array.from({ length: 80 }, (_, i) => pdIncident(`Q${i + 1}`));
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, MAX_EVENTS_PER_REFRESH);
});

test('a refused key shows in the connection status and keeps the other account', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.opsgenie.alerts = [ogAlert('a1')];
  apis.pagerduty.status = 401;
  const summary = await monitor.refresh();
  assert.equal(summary.open_incidents, 1, 'Opsgenie is still read');
  const status = gladys.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.match(status.message.en, /PagerDuty: API key refused/);
  assert.ok(status.message.fr && status.message.de && status.message.es);

  apis.pagerduty.status = 200;
  await monitor.refresh();
  assert.equal(gladys.fake.connectionStatus.connected, true, 'back to connected');
});

test('an unreachable service reads as a retry, not as a key problem', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.opsgenie.status = 503;
  await monitor.refresh();
  assert.match(gladys.fake.connectionStatus.message.en, /Opsgenie: service unreachable/);
});

test('without any key the status asks for one', async (t) => {
  const { gladys, monitor } = setup(t, { pagerduty_api_key: '', opsgenie_api_key: '' });
  const summary = await monitor.refresh();
  assert.equal(summary.open_incidents, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Enter a PagerDuty or Opsgenie API key/);
});

test('the connection status and the devices are only re-sent when they change', async (t) => {
  const { gladys, monitor } = setup(t);
  await monitor.refresh();
  await monitor.refresh();
  const statusRequests = gladys.fake.requests.filter((r) => r.path.includes('connection'));
  assert.equal(statusRequests.length, 1);
  const discoveries = gladys.fake.requests.filter((r) => r.path.includes('discover'));
  assert.equal(discoveries.length, 1);
});

test('switching to another account restarts the baseline instead of firing', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.opsgenie.alerts = [ogAlert('a1')];
  await monitor.refresh();
  apis.opsgenie.alerts = [ogAlert('b1')];
  monitor.setConfig(normalizeConfig(config({ opsgenie_api_key: 'another-account' })));
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a provider removed from the configuration disappears from the board', async (t) => {
  const { apis, monitor } = setup(t);
  apis.opsgenie.alerts = [ogAlert('a1')];
  await monitor.refresh();
  monitor.setConfig(normalizeConfig(config({ opsgenie_api_key: '' })));
  assert.equal(monitor.openIncidents().length, 0);
  const summary = await monitor.refresh();
  assert.equal(summary.open_incidents, 0);
});

test('concurrent refreshes share one read', async (t) => {
  const { apis, monitor } = setup(t);
  await Promise.all([monitor.refresh(), monitor.refresh()]);
  assert.equal(apis.requests.filter((r) => r.url.pathname === '/v2/account').length, 1);
});

test('start refreshes now, then at the configured interval, until stopped', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { apis, monitor } = setup(t, { poll_frequency: 120 });
  const accountReads = () => apis.requests.filter((r) => r.url.pathname === '/v2/account').length;
  await monitor.start();
  assert.equal(accountReads(), 1);
  t.mock.timers.tick(60_000);
  await monitor.inFlight;
  assert.equal(accountReads(), 1, 'not before the interval');
  t.mock.timers.tick(60_000);
  // Let the timer callback start its refresh, then wait for it.
  await new Promise((resolve) => setImmediate(resolve));
  await monitor.inFlight;
  assert.equal(accountReads(), 2);
  monitor.stop();
  t.mock.timers.tick(600_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(accountReads(), 2, 'stopped');
});

test('the board is only nudged when what it shows changed', async (t) => {
  const { apis, monitor, changes } = setup(t);
  await monitor.refresh();
  await monitor.refresh();
  assert.equal(changes(), 1);
  apis.pagerduty.incidents = [pdIncident('Q1')];
  await monitor.refresh();
  assert.equal(changes(), 2);
});
