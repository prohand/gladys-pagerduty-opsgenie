// -----------------------------------------------------------------------------
// Device catalog, built from the provider snapshots (see src/model.js).
//
// The devices follow the accounts: a new PagerDuty service or schedule shows
// up in the Discovery tab at the next refresh. Their external ids are built
// from the ids PagerDuty and Opsgenie give them, never from a label: renaming
// a service in PagerDuty keeps the Gladys device and its history.
//
// No device is polled by Gladys: one refresh reads a whole account, so the
// monitor (src/monitor.js) drives it with its own timer.
// -----------------------------------------------------------------------------

import { buildServiceDevice, buildServiceStates } from './service.js';
import { buildScheduleDevice, buildScheduleStates } from './schedule.js';

export { serviceIds, SERVICE_FEATURES } from './service.js';
export { scheduleIds, SCHEDULE_FEATURES } from './schedule.js';

/** The discovery payload of every snapshot. */
export function buildDiscoveredDevices(gladys, snapshots) {
  return snapshots.flatMap((snapshot) => [
    ...snapshot.services.map((service) => buildServiceDevice(gladys, snapshot.provider, service)),
    ...snapshot.schedules.map((schedule) =>
      buildScheduleDevice(gladys, snapshot.provider, schedule),
    ),
  ]);
}

/** The current states of every device of one snapshot. */
export function buildStates(gladys, snapshot) {
  return [
    ...snapshot.services.flatMap((service) =>
      buildServiceStates(gladys, snapshot.provider, service, snapshot.incidents),
    ),
    ...snapshot.schedules.flatMap((schedule) =>
      buildScheduleStates(gladys, snapshot.provider, schedule),
    ),
  ];
}
