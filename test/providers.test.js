import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPagerDutySnapshot } from '../src/providers/pagerduty.js';
import { fetchOpsgenieSnapshot } from '../src/providers/opsgenie.js';
import {
  INCIDENT_COMMANDS,
  ProviderError,
  checkConnections,
  runIncidentCommand,
} from '../src/providers/index.js';
import {
  OPSGENIE_KEY,
  PAGERDUTY_KEY,
  config,
  installFakeApis,
  ogAlert,
  pdIncident,
} from './fakeApis.js';

test('PagerDuty: the snapshot normalizes services, incidents and on-call', async (t) => {
  const apis = installFakeApis(t);
  apis.pagerduty.incidents = [
    pdIncident('Q1'),
    pdIncident('Q2', { status: 'acknowledged', urgency: 'low' }),
  ];
  const snapshot = await fetchPagerDutySnapshot(config());
  assert.equal(snapshot.provider, 'pagerduty');
  assert.deepEqual(snapshot.services, [
    { id: 'PSVC1', name: 'Home server', url: 'https://acme.pagerduty.com/s/1' },
  ]);
  assert.deepEqual(snapshot.schedules[0].onCall, ['Alice']);
  assert.equal(snapshot.complete, true);
  assert.deepEqual(snapshot.incidents[1], {
    id: 'Q2',
    key: 'key-Q2',
    number: 2,
    title: 'Incident Q2',
    status: 'acknowledged',
    urgency: 'low',
    serviceId: 'PSVC1',
    serviceName: 'Home server',
    url: 'https://acme.pagerduty.com/incidents/Q2',
    createdAt: '2026-11-30T08:00:00Z',
  });
});

test('PagerDuty: the REST API is called with the key and only for open incidents', async (t) => {
  const apis = installFakeApis(t);
  await fetchPagerDutySnapshot(config());
  const incidents = apis.requests.find((r) => r.url.pathname === '/incidents');
  assert.equal(incidents.headers.Authorization, `Token token=${PAGERDUTY_KEY}`);
  assert.deepEqual(incidents.url.searchParams.getAll('statuses[]'), ['triggered', 'acknowledged']);
  assert.equal(incidents.url.hostname, 'api.pagerduty.com');
});

test('PagerDuty: the EU region uses the EU endpoints', async (t) => {
  const apis = installFakeApis(t);
  await fetchPagerDutySnapshot(config({ pagerduty_region: 'eu' }));
  assert.ok(apis.requests.every((r) => r.url.hostname === 'api.eu.pagerduty.com'));
  await runIncidentCommand(config({ pagerduty_region: 'eu' }), {
    provider: 'pagerduty',
    command: INCIDENT_COMMANDS.TRIGGER,
    title: 'Water leak',
  });
  assert.equal(apis.requests.at(-1).url.hostname, 'events.eu.pagerduty.com');
});

test('PagerDuty: the pages are followed, and a cut list is reported incomplete', async (t) => {
  const apis = installFakeApis(t);
  apis.pagerduty.incidents = Array.from({ length: 150 }, (_, i) => pdIncident(`Q${i + 1}`));
  const snapshot = await fetchPagerDutySnapshot(config());
  assert.equal(snapshot.incidents.length, 150);
  assert.equal(snapshot.complete, true);

  apis.pagerduty.incidents = Array.from({ length: 501 }, (_, i) => pdIncident(`Q${i + 1}`));
  const cut = await fetchPagerDutySnapshot(config());
  assert.equal(cut.incidents.length, 500);
  assert.equal(cut.complete, false);
});

test('PagerDuty: a refused key is an auth error that does not leak the key', async (t) => {
  const apis = installFakeApis(t);
  apis.pagerduty.status = 401;
  await assert.rejects(fetchPagerDutySnapshot(config()), (err) => {
    assert.ok(err instanceof ProviderError);
    assert.equal(err.isAuthError, true);
    assert.match(err.message, /HTTP 401: Access Denied/);
    assert.ok(!err.message.includes(PAGERDUTY_KEY));
    return true;
  });
});

test('a network failure is a provider error with status 0', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('fetch failed');
  });
  await assert.rejects(fetchOpsgenieSnapshot(config()), (err) => {
    assert.equal(err.status, 0);
    assert.equal(err.isAuthError, false);
    return true;
  });
});

test('Opsgenie: the snapshot maps the account, the alerts and the on-call', async (t) => {
  const apis = installFakeApis(t);
  apis.opsgenie.alerts = [ogAlert('a1'), ogAlert('a2', { acknowledged: true, priority: 'P4' })];
  const snapshot = await fetchOpsgenieSnapshot(config());
  assert.deepEqual(snapshot.services, [
    { id: 'acme', name: 'Opsgenie acme', url: 'https://acme.app.opsgenie.com' },
  ]);
  assert.deepEqual(snapshot.schedules[0].onCall, ['bob@acme.test']);
  const [first, second] = snapshot.incidents;
  assert.equal(first.status, 'triggered');
  assert.equal(first.urgency, 'high', 'P1 is high urgency');
  assert.equal(first.key, 'alias-a1');
  assert.equal(first.number, 12);
  assert.equal(first.serviceId, 'acme');
  assert.equal(first.url, 'https://acme.app.opsgenie.com/alert/detail/a1/details');
  assert.equal(second.status, 'acknowledged');
  assert.equal(second.urgency, 'low', 'P4 is low urgency');
  const alerts = apis.requests.find((r) => r.url.pathname === '/v2/alerts');
  assert.equal(alerts.headers.Authorization, `GenieKey ${OPSGENIE_KEY}`);
  assert.equal(alerts.url.searchParams.get('query'), 'status:open');
});

test('Opsgenie: the EU region uses the EU endpoints and web app', async (t) => {
  const apis = installFakeApis(t);
  apis.opsgenie.alerts = [ogAlert('a1')];
  const snapshot = await fetchOpsgenieSnapshot(config({ opsgenie_region: 'eu' }));
  assert.ok(apis.requests.every((r) => r.url.hostname === 'api.eu.opsgenie.com'));
  assert.match(snapshot.incidents[0].url, /^https:\/\/acme\.app\.eu\.opsgenie\.com\//);
});

test('Opsgenie: disabled schedules are skipped', async (t) => {
  const apis = installFakeApis(t);
  apis.opsgenie.schedules.push({ id: 'old', name: 'Old', enabled: false });
  const snapshot = await fetchOpsgenieSnapshot(config());
  assert.deepEqual(
    snapshot.schedules.map((s) => s.id),
    ['og-sched-1'],
  );
});

test('trigger: PagerDuty receives an Events API v2 trigger with the dedup key', async (t) => {
  const apis = installFakeApis(t);
  const key = await runIncidentCommand(config(), {
    provider: 'pagerduty',
    command: INCIDENT_COMMANDS.TRIGGER,
    title: 'Freezer too warm',
    details: '-12 °C',
    severity: 'critical',
    key: 'freezer',
  });
  assert.equal(key, 'freezer');
  const { url, method, body } = apis.requests.at(-1);
  assert.equal(url.href, 'https://events.pagerduty.com/v2/enqueue');
  assert.equal(method, 'POST');
  assert.equal(body.event_action, 'trigger');
  assert.equal(body.dedup_key, 'freezer');
  assert.equal(body.payload.summary, 'Freezer too warm');
  assert.equal(body.payload.severity, 'critical');
  assert.deepEqual(body.payload.custom_details, { details: '-12 °C' });
});

test('trigger: without a key, PagerDuty generates the dedup key', async (t) => {
  installFakeApis(t);
  const key = await runIncidentCommand(config(), {
    provider: 'pagerduty',
    command: INCIDENT_COMMANDS.TRIGGER,
    title: 'Water leak',
  });
  assert.equal(key, 'generated-dedup');
});

test('resolve and acknowledge: PagerDuty events carry no payload', async (t) => {
  const apis = installFakeApis(t);
  for (const command of [INCIDENT_COMMANDS.ACKNOWLEDGE, INCIDENT_COMMANDS.RESOLVE]) {
    await runIncidentCommand(config(), { provider: 'pagerduty', command, key: 'freezer' });
    const { body } = apis.requests.at(-1);
    assert.equal(body.event_action, command);
    assert.equal(body.dedup_key, 'freezer');
    assert.equal(body.payload, undefined);
  }
});

test('trigger, acknowledge, close: Opsgenie alerts by alias', async (t) => {
  const apis = installFakeApis(t);
  const alias = await runIncidentCommand(config(), {
    provider: 'opsgenie',
    command: INCIDENT_COMMANDS.TRIGGER,
    title: 'Freezer too warm',
    severity: 'warning',
    key: 'freezer',
  });
  assert.equal(alias, 'freezer');
  const created = apis.requests.at(-1);
  assert.equal(created.url.pathname, '/v2/alerts');
  assert.equal(created.body.priority, 'P3');
  assert.equal(created.body.alias, 'freezer');

  await runIncidentCommand(config(), {
    provider: 'opsgenie',
    command: INCIDENT_COMMANDS.ACKNOWLEDGE,
    key: 'freezer',
  });
  assert.equal(apis.requests.at(-1).url.pathname, '/v2/alerts/freezer/acknowledge');
  await runIncidentCommand(config(), {
    provider: 'opsgenie',
    command: INCIDENT_COMMANDS.RESOLVE,
    key: 'freezer',
  });
  const closed = apis.requests.at(-1);
  assert.equal(closed.url.pathname, '/v2/alerts/freezer/close');
  assert.equal(closed.url.searchParams.get('identifierType'), 'alias');
});

test('Opsgenie: an alert sent without a key gets a generated alias', async (t) => {
  installFakeApis(t);
  const alias = await runIncidentCommand(config(), {
    provider: 'opsgenie',
    command: INCIDENT_COMMANDS.TRIGGER,
    title: 'Door open',
  });
  assert.match(alias, /^gladys-\d+$/);
});

test('incident commands refuse what the provider cannot do', async (t) => {
  installFakeApis(t);
  await assert.rejects(
    runIncidentCommand(config({ pagerduty_routing_key: '' }), {
      provider: 'pagerduty',
      command: INCIDENT_COMMANDS.TRIGGER,
      title: 'x',
    }),
    /integration key/,
  );
  await assert.rejects(
    runIncidentCommand(config({ opsgenie_api_key: '' }), {
      provider: 'opsgenie',
      command: INCIDENT_COMMANDS.TRIGGER,
      title: 'x',
    }),
    /API key/,
  );
  await assert.rejects(
    runIncidentCommand(config(), { provider: 'opsgenie', command: INCIDENT_COMMANDS.RESOLVE }),
    /incident key is required/,
  );
  await assert.rejects(
    runIncidentCommand(config(), { provider: 'pagerduty', command: INCIDENT_COMMANDS.TRIGGER }),
    /title is required/,
  );
  await assert.rejects(
    runIncidentCommand(config(), { provider: 'nagios', command: INCIDENT_COMMANDS.TRIGGER }),
  );
});

test('checkConnections reports one line per configured provider', async (t) => {
  const apis = installFakeApis(t);
  apis.pagerduty.status = 401;
  const checks = await checkConnections(config());
  assert.deepEqual(
    checks.map(({ provider, ok }) => ({ provider, ok })),
    [
      { provider: 'pagerduty', ok: false },
      { provider: 'opsgenie', ok: true },
    ],
  );
  assert.equal(checks[1].detail, 'acme');
  assert.deepEqual(
    await checkConnections(config({ pagerduty_api_key: '', opsgenie_api_key: '' })),
    [],
  );
});
