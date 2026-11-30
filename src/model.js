// -----------------------------------------------------------------------------
// The common model both drivers normalize to.
//
// A driver resolves a SNAPSHOT of one account:
//   {
//     provider:  'pagerduty' | 'opsgenie',
//     services:  [{ id, name, url }]          one device each (incident counters)
//     schedules: [{ id, name, url, onCall }]   one device each (who is on call)
//     incidents: [{ id, key, number, title, status, urgency, serviceId,
//                   serviceName, url, createdAt }]   the OPEN incidents only
//     complete:  boolean   false when the open list was cut by the page limit
//   }
// PagerDuty "incidents" and Opsgenie "alerts" are both called incidents here.
// `key` is the identifier the scene actions acknowledge and resolve with:
// the PagerDuty dedup key (`incident_key`), the Opsgenie alias.
// -----------------------------------------------------------------------------

// Values stored in scenes (trigger filters, action fields): never rename.
export const PROVIDERS = { PAGERDUTY: 'pagerduty', OPSGENIE: 'opsgenie' };

export const PROVIDER_LABELS = {
  [PROVIDERS.PAGERDUTY]: 'PagerDuty',
  [PROVIDERS.OPSGENIE]: 'Opsgenie',
};

export const INCIDENT_STATUSES = { TRIGGERED: 'triggered', ACKNOWLEDGED: 'acknowledged' };

export const URGENCIES = { HIGH: 'high', LOW: 'low' };

// Severity of an incident sent from Gladys (PagerDuty Events API v2 values).
export const SEVERITIES = {
  CRITICAL: 'critical',
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info',
};

/** Stable order: triggered first, then the most recent. */
export function sortIncidents(incidents) {
  return [...incidents].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === INCIDENT_STATUSES.TRIGGERED ? -1 : 1;
    }
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
}

/** Turn a list of on-call people into one short line. */
export function formatOnCall(names) {
  return names.length > 0 ? names.join(', ') : '-';
}
