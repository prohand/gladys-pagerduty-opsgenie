// -----------------------------------------------------------------------------
// PagerDuty driver.
//
// Two APIs, two keys:
//   - the REST API v2 (`Authorization: Token token=<key>`) READS the services,
//     the open incidents, the schedules and who is on call. A read-only key is
//     enough;
//   - the Events API v2 (an integration "routing key" of one service) SENDS
//     incidents: trigger, acknowledge and resolve by dedup key. It needs no
//     user account, which suits a home automation box.
// PagerDuty hosts EU accounts on separate endpoints: the region picks them.
// -----------------------------------------------------------------------------

import { requestJson } from './http.js';
import { INCIDENT_STATUSES, PROVIDERS, URGENCIES } from '../model.js';
import { REGIONS } from '../config.js';

const REST_URL = {
  [REGIONS.US]: 'https://api.pagerduty.com',
  [REGIONS.EU]: 'https://api.eu.pagerduty.com',
};
const EVENTS_URL = {
  [REGIONS.US]: 'https://events.pagerduty.com/v2/enqueue',
  [REGIONS.EU]: 'https://events.eu.pagerduty.com/v2/enqueue',
};

const PAGE_SIZE = 100;
// 500 open incidents or services is far beyond a household's use: past it the
// list is reported incomplete instead of hammering the API.
const MAX_PAGES = 5;
// /oncalls takes the schedule ids in the query string: keep the URL short.
const SCHEDULES_PER_ONCALL_REQUEST = 25;

export const EVENT_ACTIONS = { TRIGGER: 'trigger', ACKNOWLEDGE: 'acknowledge', RESOLVE: 'resolve' };

function restGet(config, path, query) {
  const url = new URL(path, REST_URL[config.pagerduty_region]);
  for (const [key, value] of query) {
    url.searchParams.append(key, String(value));
  }
  return requestJson(PROVIDERS.PAGERDUTY, url.toString(), {
    headers: {
      Authorization: `Token token=${config.pagerduty_api_key}`,
      Accept: 'application/vnd.pagerduty+json;version=2',
    },
  });
}

// Classic offset pagination (`limit`, `offset`, `more`).
async function listAll(config, path, collection, query = []) {
  const items = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = await restGet(config, path, [
      ...query,
      ['limit', PAGE_SIZE],
      ['offset', page * PAGE_SIZE],
    ]);
    items.push(...(body?.[collection] ?? []));
    if (!body?.more) {
      return { items, complete: true };
    }
  }
  return { items, complete: false };
}

function toIncident(raw) {
  return {
    id: String(raw.id),
    key: raw.incident_key ? String(raw.incident_key) : String(raw.id),
    number: Number.isFinite(raw.incident_number) ? raw.incident_number : null,
    title: String(raw.title ?? raw.summary ?? ''),
    status:
      raw.status === INCIDENT_STATUSES.ACKNOWLEDGED
        ? INCIDENT_STATUSES.ACKNOWLEDGED
        : INCIDENT_STATUSES.TRIGGERED,
    urgency: raw.urgency === URGENCIES.LOW ? URGENCIES.LOW : URGENCIES.HIGH,
    serviceId: raw.service?.id ? String(raw.service.id) : null,
    serviceName: String(raw.service?.summary ?? ''),
    url: typeof raw.html_url === 'string' ? raw.html_url : null,
    createdAt: raw.created_at ?? null,
  };
}

async function fetchOnCalls(config, scheduleIds) {
  const onCall = new Map(scheduleIds.map((id) => [id, []]));
  for (let i = 0; i < scheduleIds.length; i += SCHEDULES_PER_ONCALL_REQUEST) {
    const chunk = scheduleIds.slice(i, i + SCHEDULES_PER_ONCALL_REQUEST);
    const { items } = await listAll(config, '/oncalls', 'oncalls', [
      // earliest=true: one entry per user and level, the current shift.
      ['earliest', 'true'],
      ...chunk.map((id) => ['schedule_ids[]', id]),
    ]);
    for (const entry of items) {
      const names = onCall.get(entry.schedule?.id);
      const name = entry.user?.summary;
      if (names && name && !names.includes(name)) {
        names.push(name);
      }
    }
  }
  return onCall;
}

/**
 * Read one PagerDuty account: services, open incidents, schedules, on-call.
 * @returns {Promise<import('../model.js').Snapshot>}
 */
export async function fetchPagerDutySnapshot(config) {
  const [services, incidents, schedules] = await Promise.all([
    listAll(config, '/services', 'services'),
    listAll(config, '/incidents', 'incidents', [
      ['statuses[]', INCIDENT_STATUSES.TRIGGERED],
      ['statuses[]', INCIDENT_STATUSES.ACKNOWLEDGED],
      ['sort_by', 'created_at:desc'],
    ]),
    listAll(config, '/schedules', 'schedules'),
  ]);
  const onCall = await fetchOnCalls(
    config,
    schedules.items.map((schedule) => String(schedule.id)),
  );
  return {
    provider: PROVIDERS.PAGERDUTY,
    services: services.items.map((service) => ({
      id: String(service.id),
      name: String(service.name ?? service.summary ?? service.id),
      url: typeof service.html_url === 'string' ? service.html_url : null,
    })),
    schedules: schedules.items.map((schedule) => ({
      id: String(schedule.id),
      name: String(schedule.name ?? schedule.summary ?? schedule.id),
      url: typeof schedule.html_url === 'string' ? schedule.html_url : null,
      onCall: onCall.get(String(schedule.id)) ?? [],
    })),
    incidents: incidents.items.map(toIncident),
    complete: incidents.complete,
  };
}

/** Cheap read used by the "Test the connection" button. */
export async function checkPagerDutyApi(config) {
  const body = await restGet(config, '/services', [['limit', 1]]);
  return { ok: true, services: (body?.services ?? []).length };
}

/**
 * Send an event to the Events API v2 (the routing key's service).
 * @param {object} config
 * @param {{ action: string, key?: string, title?: string, details?: string, severity?: string }} event
 * @returns {Promise<string>} the dedup key PagerDuty files the incident under
 */
export async function sendPagerDutyEvent(config, { action, key, title, details, severity }) {
  const body = {
    routing_key: config.pagerduty_routing_key,
    event_action: action,
    client: 'Gladys Assistant',
  };
  if (key) {
    body.dedup_key = key;
  }
  if (action === EVENT_ACTIONS.TRIGGER) {
    body.payload = {
      summary: title.slice(0, 1024),
      source: 'Gladys Assistant',
      severity,
      ...(details ? { custom_details: { details } } : {}),
    };
  }
  const answer = await requestJson(PROVIDERS.PAGERDUTY, EVENTS_URL[config.pagerduty_region], {
    method: 'POST',
    body,
  });
  return String(answer?.dedup_key ?? key ?? '');
}
