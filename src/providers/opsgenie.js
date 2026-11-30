// -----------------------------------------------------------------------------
// Opsgenie driver.
//
// One API key (`Authorization: GenieKey <key>`, an "API integration" key with
// read and create-and-update rights) reads the open alerts, the schedules and
// who is on call, and creates, acknowledges and closes alerts. Opsgenie hosts
// EU accounts on separate endpoints: the region picks them.
//
// Opsgenie has no services: the whole account is ONE incident source, named
// after the account (its unique name, the subdomain of its web app).
// -----------------------------------------------------------------------------

import { requestJson } from './http.js';
import { INCIDENT_STATUSES, PROVIDERS, URGENCIES } from '../model.js';
import { REGIONS } from '../config.js';

const API_URL = {
  [REGIONS.US]: 'https://api.opsgenie.com',
  [REGIONS.EU]: 'https://api.eu.opsgenie.com',
};
const APP_DOMAIN = {
  [REGIONS.US]: 'app.opsgenie.com',
  [REGIONS.EU]: 'app.eu.opsgenie.com',
};

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

// P1 and P2 page like a PagerDuty high-urgency incident.
const HIGH_PRIORITIES = ['P1', 'P2'];

export const ALERT_ACTIONS = { ACKNOWLEDGE: 'acknowledge', CLOSE: 'close' };

// Gladys severities (the PagerDuty vocabulary) to Opsgenie priorities.
const PRIORITY_OF_SEVERITY = { critical: 'P1', error: 'P2', warning: 'P3', info: 'P5' };

function request(config, path, { method = 'GET', query = [], body } = {}) {
  const url = new URL(path, API_URL[config.opsgenie_region]);
  for (const [key, value] of query) {
    url.searchParams.append(key, String(value));
  }
  return requestJson(PROVIDERS.OPSGENIE, url.toString(), {
    method,
    body,
    headers: { Authorization: `GenieKey ${config.opsgenie_api_key}` },
  });
}

async function fetchAccount(config) {
  const body = await request(config, '/v2/account');
  const name = String(body?.data?.name ?? '').trim();
  if (!name) {
    throw new Error('opsgenie account without a name');
  }
  return name;
}

async function fetchOpenAlerts(config) {
  const alerts = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = await request(config, '/v2/alerts', {
      query: [
        ['query', 'status:open'],
        ['limit', PAGE_SIZE],
        ['offset', page * PAGE_SIZE],
        ['sort', 'createdAt'],
        ['order', 'desc'],
      ],
    });
    const data = body?.data ?? [];
    alerts.push(...data);
    if (data.length < PAGE_SIZE) {
      return { alerts, complete: true };
    }
  }
  return { alerts, complete: false };
}

async function fetchSchedules(config) {
  const body = await request(config, '/v2/schedules');
  const schedules = (body?.data ?? []).filter((schedule) => schedule.enabled !== false);
  return Promise.all(
    schedules.map(async (schedule) => {
      const onCall = await request(
        config,
        `/v2/schedules/${encodeURIComponent(schedule.id)}/on-calls`,
        { query: [['flat', 'true']] },
      );
      return {
        id: String(schedule.id),
        name: String(schedule.name ?? schedule.id),
        url: null,
        onCall: [...new Set((onCall?.data?.onCallRecipients ?? []).map(String))],
      };
    }),
  );
}

/**
 * Read one Opsgenie account: open alerts, schedules, on-call.
 * @returns {Promise<import('../model.js').Snapshot>}
 */
export async function fetchOpsgenieSnapshot(config) {
  const account = await fetchAccount(config);
  const [{ alerts, complete }, schedules] = await Promise.all([
    fetchOpenAlerts(config),
    fetchSchedules(config),
  ]);
  const appUrl = `https://${account}.${APP_DOMAIN[config.opsgenie_region]}`;
  const serviceName = `Opsgenie ${account}`;
  return {
    provider: PROVIDERS.OPSGENIE,
    services: [{ id: account, name: serviceName, url: appUrl }],
    schedules: schedules.map((schedule) => ({
      ...schedule,
      url: `${appUrl}/schedule/whoIsOnCall`,
    })),
    incidents: alerts.map((alert) => ({
      id: String(alert.id),
      key: alert.alias ? String(alert.alias) : String(alert.id),
      number: Number.isFinite(Number(alert.tinyId)) ? Number(alert.tinyId) : null,
      title: String(alert.message ?? ''),
      status: alert.acknowledged ? INCIDENT_STATUSES.ACKNOWLEDGED : INCIDENT_STATUSES.TRIGGERED,
      urgency: HIGH_PRIORITIES.includes(alert.priority) ? URGENCIES.HIGH : URGENCIES.LOW,
      serviceId: account,
      serviceName,
      url: `${appUrl}/alert/detail/${encodeURIComponent(alert.id)}/details`,
      createdAt: alert.createdAt ?? null,
    })),
    complete,
  };
}

/** Cheap read used by the "Test the connection" button. */
export async function checkOpsgenieApi(config) {
  return { ok: true, account: await fetchAccount(config) };
}

/**
 * Create an alert. Opsgenie processes it asynchronously: the alias is the
 * handle to acknowledge or close it later.
 * @returns {Promise<string>} the alias
 */
export async function createOpsgenieAlert(config, { key, title, details, severity }) {
  const alias = key || `gladys-${Date.now()}`;
  await request(config, '/v2/alerts', {
    method: 'POST',
    body: {
      message: title.slice(0, 130),
      alias: alias.slice(0, 512),
      priority: PRIORITY_OF_SEVERITY[severity] ?? 'P3',
      source: 'Gladys Assistant',
      ...(details ? { description: details.slice(0, 15000) } : {}),
    },
  });
  return alias;
}

/**
 * Acknowledge or close an alert by alias: the one Gladys gave it, or the one
 * the `incident_key` variable of the scene triggers carries.
 */
export async function updateOpsgenieAlert(config, { action, key }) {
  await request(config, `/v2/alerts/${encodeURIComponent(key)}/${action}`, {
    method: 'POST',
    query: [['identifierType', 'alias']],
    body: { source: 'Gladys Assistant', user: 'Gladys Assistant' },
  });
  return key;
}
