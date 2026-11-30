import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  SCHEDULE_FEATURES,
  SERVICE_FEATURES,
  buildDiscoveredDevices,
  buildStates,
  scheduleIds,
  serviceIds,
} from '../src/devices/index.js';

const pagerduty = {
  provider: 'pagerduty',
  services: [
    { id: 'PSVC1', name: 'Home server', url: null },
    { id: 'PSVC2', name: 'NAS', url: null },
  ],
  schedules: [{ id: 'PSCH1', name: 'Primary', url: null, onCall: ['Alice', 'Carol'] }],
  incidents: [
    {
      id: 'Q1',
      key: 'k1',
      number: 1,
      title: 'Disk full',
      status: 'acknowledged',
      urgency: 'high',
      serviceId: 'PSVC1',
      serviceName: 'Home server',
      url: null,
      createdAt: '2026-11-30T08:00:00Z',
    },
    {
      id: 'Q2',
      key: 'k2',
      number: 2,
      title: 'Backup failed',
      status: 'triggered',
      urgency: 'low',
      serviceId: 'PSVC1',
      serviceName: 'Home server',
      url: null,
      createdAt: '2026-11-30T07:00:00Z',
    },
  ],
  complete: true,
};
const opsgenie = {
  provider: 'opsgenie',
  services: [{ id: 'acme', name: 'Opsgenie acme', url: null }],
  schedules: [{ id: 'og-1', name: 'Ops', url: null, onCall: [] }],
  incidents: [],
  complete: true,
};

test('Gladys accepts the discovery payload', async () => {
  // The fake checks it like the host API: external_id prefix, known
  // category/type, and the NOT NULL columns of every feature.
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, [pagerduty, opsgenie]));
  assert.equal(gladys.fake.discoveredDevices.length, 5);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, [pagerduty, opsgenie])) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('no device is polled by Gladys: the monitor drives the refresh', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, [pagerduty, opsgenie])) {
    assert.equal(device.poll_frequency, undefined, device.name);
  }
});

test('external ids come from the platform ids, never from the names', () => {
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, [pagerduty, opsgenie]);
  assert.deepEqual(
    devices.map((device) => device.external_id),
    [
      'ext:test-integration:pagerduty-service:PSVC1',
      'ext:test-integration:pagerduty-service:PSVC2',
      'ext:test-integration:pagerduty-schedule:PSCH1',
      'ext:test-integration:opsgenie-account:acme',
      'ext:test-integration:opsgenie-schedule:og-1',
    ],
  );
  const renamed = structuredClone(pagerduty);
  renamed.services[0].name = 'Renamed';
  assert.equal(
    buildDiscoveredDevices(gladys, [renamed])[0].external_id,
    devices[0].external_id,
    'renaming a service keeps its device',
  );
});

test('the states count the incidents of each service and name the latest one', async () => {
  const gladys = createFakeGladys();
  await gladys.publishStates(buildStates(gladys, pagerduty));
  const home = serviceIds(gladys, 'pagerduty', 'PSVC1');
  const nas = serviceIds(gladys, 'pagerduty', 'PSVC2');
  assert.equal(gladys.fake.lastState(home.feature(SERVICE_FEATURES.TRIGGERED)), 1);
  assert.equal(gladys.fake.lastState(home.feature(SERVICE_FEATURES.ACKNOWLEDGED)), 1);
  assert.equal(
    gladys.fake.lastState(home.feature(SERVICE_FEATURES.LATEST)),
    'Backup failed',
    'a triggered incident comes first',
  );
  assert.equal(gladys.fake.lastState(nas.feature(SERVICE_FEATURES.TRIGGERED)), 0);
  assert.equal(gladys.fake.lastState(nas.feature(SERVICE_FEATURES.LATEST)), '-');
  const primary = scheduleIds(gladys, 'pagerduty', 'PSCH1');
  assert.equal(gladys.fake.lastState(primary.feature(SCHEDULE_FEATURES.ON_CALL)), 'Alice, Carol');
});

test('a schedule without anyone on call reads "-"', async () => {
  const gladys = createFakeGladys();
  await gladys.publishStates(buildStates(gladys, opsgenie));
  const ops = scheduleIds(gladys, 'opsgenie', 'og-1');
  assert.equal(gladys.fake.lastState(ops.feature(SCHEDULE_FEATURES.ON_CALL)), '-');
});
