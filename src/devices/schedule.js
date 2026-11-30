// -----------------------------------------------------------------------------
// Device type: ON-CALL SCHEDULE
// One device per PagerDuty or Opsgenie schedule: who is on call right now.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { PROVIDERS, PROVIDER_LABELS, formatOnCall } from '../model.js';

// External id types: part of the external ids, never rename.
const DEVICE_TYPES = {
  [PROVIDERS.PAGERDUTY]: 'pagerduty-schedule',
  [PROVIDERS.OPSGENIE]: 'opsgenie-schedule',
};

// Feature key: part of the external ids, never rename.
export const SCHEDULE_FEATURES = { ON_CALL: 'on-call' };

export function scheduleIds(gladys, provider, scheduleId) {
  return gladys.externalIds(DEVICE_TYPES[provider], scheduleId);
}

export function buildScheduleDevice(gladys, provider, schedule) {
  const ids = scheduleIds(gladys, provider, schedule.id);
  return {
    name: `${PROVIDER_LABELS[provider]} ${schedule.name}`,
    external_id: ids.device,
    features: [
      {
        name: 'On call',
        external_id: ids.feature(SCHEDULE_FEATURES.ON_CALL),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

export function buildScheduleStates(gladys, provider, schedule) {
  const ids = scheduleIds(gladys, provider, schedule.id);
  return [
    {
      device_feature_external_id: ids.feature(SCHEDULE_FEATURES.ON_CALL),
      text: formatOnCall(schedule.onCall).slice(0, 250),
    },
  ];
}
