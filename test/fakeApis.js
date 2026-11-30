// -----------------------------------------------------------------------------
// In-memory PagerDuty and Opsgenie APIs, installed in place of
// `globalThis.fetch`: the tests never touch the network.
// -----------------------------------------------------------------------------

export const PAGERDUTY_KEY = 'pd-rest-key-123';
export const ROUTING_KEY = 'routing-key-0123456789abcdef0123';
export const OPSGENIE_KEY = 'og-key-456';

export const config = (overrides = {}) => ({
  pagerduty_api_key: PAGERDUTY_KEY,
  pagerduty_routing_key: ROUTING_KEY,
  pagerduty_region: 'us',
  opsgenie_api_key: OPSGENIE_KEY,
  opsgenie_region: 'us',
  poll_frequency: 60,
  ...overrides,
});

export function pdIncident(id, overrides = {}) {
  return {
    id,
    incident_number: Number(id.replace(/\D/g, '')) || 1,
    incident_key: `key-${id}`,
    title: `Incident ${id}`,
    status: 'triggered',
    urgency: 'high',
    service: { id: 'PSVC1', summary: 'Home server' },
    html_url: `https://acme.pagerduty.com/incidents/${id}`,
    created_at: '2026-11-30T08:00:00Z',
    ...overrides,
  };
}

export function ogAlert(id, overrides = {}) {
  return {
    id,
    tinyId: '12',
    alias: `alias-${id}`,
    message: `Alert ${id}`,
    status: 'open',
    acknowledged: false,
    priority: 'P1',
    createdAt: '2026-11-30T09:00:00Z',
    ...overrides,
  };
}

const json = (status, body) =>
  new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Install the fake APIs on `globalThis.fetch` for one test.
 * @param {import('node:test').TestContext} t
 * @returns the mutable state of both accounts, plus the recorded requests
 */
export function installFakeApis(t) {
  const state = {
    pagerduty: {
      services: [{ id: 'PSVC1', name: 'Home server', html_url: 'https://acme.pagerduty.com/s/1' }],
      incidents: [],
      schedules: [{ id: 'PSCH1', name: 'Primary', html_url: 'https://acme.pagerduty.com/sc/1' }],
      oncalls: [{ user: { summary: 'Alice' }, schedule: { id: 'PSCH1' } }],
      status: 200,
    },
    opsgenie: {
      account: 'acme',
      alerts: [],
      schedules: [{ id: 'og-sched-1', name: 'Ops team', enabled: true }],
      onCall: { 'og-sched-1': ['bob@acme.test'] },
      status: 200,
    },
    requests: [],
  };

  const pagerduty = (url) => {
    const pd = state.pagerduty;
    if (pd.status !== 200) {
      return json(pd.status, { error: { message: 'Access Denied' } });
    }
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 100);
    const page = (items, name) =>
      json(200, {
        [name]: items.slice(offset, offset + limit),
        more: offset + limit < items.length,
      });
    switch (url.pathname) {
      case '/services':
        return page(pd.services, 'services');
      case '/incidents':
        return page(pd.incidents, 'incidents');
      case '/schedules':
        return page(pd.schedules, 'schedules');
      case '/oncalls': {
        const ids = url.searchParams.getAll('schedule_ids[]');
        return page(
          pd.oncalls.filter((entry) => ids.includes(entry.schedule?.id)),
          'oncalls',
        );
      }
      default:
        return json(404, { error: { message: 'Not Found' } });
    }
  };

  const opsgenie = (url, init) => {
    const og = state.opsgenie;
    if (og.status !== 200) {
      return json(og.status, { message: 'Could not authenticate' });
    }
    const path = url.pathname;
    if (path === '/v2/account') {
      return json(200, { data: { name: og.account } });
    }
    if (path === '/v2/alerts' && init.method === 'GET') {
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 100);
      return json(200, { data: og.alerts.slice(offset, offset + limit) });
    }
    if (path === '/v2/alerts' && init.method === 'POST') {
      return json(202, { result: 'Request will be processed', requestId: 'r1' });
    }
    if (/^\/v2\/alerts\/[^/]+\/(acknowledge|close)$/.test(path)) {
      return json(202, { result: 'Request will be processed', requestId: 'r2' });
    }
    if (path === '/v2/schedules') {
      return json(200, { data: og.schedules });
    }
    const onCall = path.match(/^\/v2\/schedules\/([^/]+)\/on-calls$/);
    if (onCall) {
      const id = decodeURIComponent(onCall[1]);
      return json(200, { data: { onCallRecipients: og.onCall[id] ?? [] } });
    }
    return json(404, { message: 'Not Found' });
  };

  const fetchMock = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    state.requests.push({ url, method, headers: init.headers ?? {}, body });
    if (url.hostname.startsWith('events.')) {
      return json(202, {
        status: 'success',
        message: 'Event processed',
        dedup_key: body.dedup_key ?? 'generated-dedup',
      });
    }
    if (url.hostname.endsWith('pagerduty.com')) {
      return pagerduty(url);
    }
    if (url.hostname.endsWith('opsgenie.com')) {
      return opsgenie(url, { ...init, method });
    }
    throw new TypeError(`fetch failed: unexpected host ${url.hostname}`);
  };

  t.mock.method(globalThis, 'fetch', fetchMock);
  return state;
}
