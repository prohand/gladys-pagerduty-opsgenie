// -----------------------------------------------------------------------------
// Device type: INCIDENT SOURCE
// One device per PagerDuty service, and one for the whole Opsgenie account
// (Opsgenie has no services). It counts the open incidents by status and
// shows the title of the latest one, so a scene can react to "more than 0
// triggered incidents" with the standard device-state trigger.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { INCIDENT_STATUSES, PROVIDERS, PROVIDER_LABELS, sortIncidents } from '../model.js';

// External id types: part of the external ids, never rename.
const DEVICE_TYPES = {
  [PROVIDERS.PAGERDUTY]: 'pagerduty-service',
  [PROVIDERS.OPSGENIE]: 'opsgenie-account',
};

// Feature keys: part of the external ids, never rename.
export const SERVICE_FEATURES = {
  TRIGGERED: 'triggered',
  ACKNOWLEDGED: 'acknowledged',
  LATEST: 'latest-incident',
};

// A counter has no natural ceiling; Gladys still stores one.
const MAX_COUNT = 10000;

export function serviceIds(gladys, provider, serviceId) {
  return gladys.externalIds(DEVICE_TYPES[provider], serviceId);
}

function counter(name, externalId) {
  return {
    name,
    external_id: externalId,
    // No counter category in Gladys: the generic sensor shows the number.
    category: DEVICE_FEATURE_CATEGORIES.UNKNOWN,
    type: DEVICE_FEATURE_TYPES.UNKNOWN.UNKNOWN,
    min: 0,
    max: MAX_COUNT,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

export function buildServiceDevice(gladys, provider, service) {
  const ids = serviceIds(gladys, provider, service.id);
  const name =
    provider === PROVIDERS.PAGERDUTY
      ? `${PROVIDER_LABELS[provider]} ${service.name}`
      : service.name;
  return {
    name,
    external_id: ids.device,
    features: [
      counter('Triggered incidents', ids.feature(SERVICE_FEATURES.TRIGGERED)),
      counter('Acknowledged incidents', ids.feature(SERVICE_FEATURES.ACKNOWLEDGED)),
      {
        name: 'Latest open incident',
        external_id: ids.feature(SERVICE_FEATURES.LATEST),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
    ],
  };
}

export function buildServiceStates(gladys, provider, service, incidents) {
  const ids = serviceIds(gladys, provider, service.id);
  const own = sortIncidents(incidents.filter((incident) => incident.serviceId === service.id));
  const count = (status) => own.filter((incident) => incident.status === status).length;
  return [
    {
      device_feature_external_id: ids.feature(SERVICE_FEATURES.TRIGGERED),
      state: count(INCIDENT_STATUSES.TRIGGERED),
    },
    {
      device_feature_external_id: ids.feature(SERVICE_FEATURES.ACKNOWLEDGED),
      state: count(INCIDENT_STATUSES.ACKNOWLEDGED),
    },
    {
      device_feature_external_id: ids.feature(SERVICE_FEATURES.LATEST),
      text: own.length > 0 ? own[0].title.slice(0, 250) || '-' : '-',
    },
  ];
}
