// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`), computed by comparing two
// snapshots of the same account.
//
// PagerDuty and Opsgenie can push webhooks, but a home Gladys is rarely
// reachable from the Internet: the monitor polls, and an event is a
// TRANSITION seen between two polls — a new incident, an acknowledgement, an
// incident gone from the open list, a new on-call person. Never one event per
// poll: the core admits 300 events a minute per integration.
// -----------------------------------------------------------------------------

import { INCIDENT_STATUSES, formatOnCall } from './model.js';
import { scheduleIds, serviceIds } from './devices/index.js';

// Keys declared in the manifest `scene_triggers`: stored in scenes, never rename.
export const SCENE_TRIGGERS = {
  INCIDENT_TRIGGERED: 'incident_triggered',
  INCIDENT_ACKNOWLEDGED: 'incident_acknowledged',
  INCIDENT_RESOLVED: 'incident_resolved',
  ON_CALL_CHANGED: 'on_call_changed',
};

// Past this many transitions in one refresh (a mass resolve, a first sync
// after hours offline), the rest is dropped rather than flooding the scenes.
export const MAX_EVENTS_PER_REFRESH = 30;

// Event data is flat, one primitive per key, strings ≤ 1000 characters.
const short = (value) =>
  value === null || value === undefined ? null : String(value).slice(0, 500);

function incidentData(gladys, provider, incident) {
  return {
    device: incident.serviceId ? serviceIds(gladys, provider, incident.serviceId).device : null,
    provider,
    urgency: incident.urgency,
    title: short(incident.title),
    service: short(incident.serviceName),
    incident_key: short(incident.key),
    incident_number: incident.number,
    url: short(incident.url),
  };
}

/**
 * The scene events between two snapshots of one account.
 * @param {object} gladys
 * @param {object|undefined} previous last snapshot, undefined on the first
 *   refresh: the first one is a baseline and fires nothing
 * @param {object} current
 * @returns {Array<{ key: string, data: object }>}
 */
export function diffSnapshots(gladys, previous, current) {
  if (!previous) {
    return [];
  }
  const { provider } = current;
  const events = [];
  const before = new Map(previous.incidents.map((incident) => [incident.id, incident]));
  const now = new Map(current.incidents.map((incident) => [incident.id, incident]));

  for (const incident of current.incidents) {
    const old = before.get(incident.id);
    if (!old) {
      events.push({
        key: SCENE_TRIGGERS.INCIDENT_TRIGGERED,
        data: incidentData(gladys, provider, incident),
      });
    }
    if (
      incident.status === INCIDENT_STATUSES.ACKNOWLEDGED &&
      old?.status !== INCIDENT_STATUSES.ACKNOWLEDGED
    ) {
      events.push({
        key: SCENE_TRIGGERS.INCIDENT_ACKNOWLEDGED,
        data: incidentData(gladys, provider, incident),
      });
    }
  }

  // An incident missing from a CUT list may still be open: only a complete
  // list proves it was resolved.
  if (current.complete) {
    for (const incident of previous.incidents) {
      if (!now.has(incident.id)) {
        events.push({
          key: SCENE_TRIGGERS.INCIDENT_RESOLVED,
          data: incidentData(gladys, provider, incident),
        });
      }
    }
  }

  const schedulesBefore = new Map(previous.schedules.map((schedule) => [schedule.id, schedule]));
  for (const schedule of current.schedules) {
    const old = schedulesBefore.get(schedule.id);
    // A schedule created since the last refresh is a baseline too.
    if (!old) {
      continue;
    }
    const was = formatOnCall(old.onCall);
    const is = formatOnCall(schedule.onCall);
    if (was !== is) {
      events.push({
        key: SCENE_TRIGGERS.ON_CALL_CHANGED,
        data: {
          device: scheduleIds(gladys, provider, schedule.id).device,
          provider,
          schedule: short(schedule.name),
          on_call: short(is),
          previous_on_call: short(was),
        },
      });
    }
  }

  return events;
}
