// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// The household side of on-call: Gladys can page someone (a freezer too warm,
// a water leak, a server room alarm), then acknowledge or resolve it when the
// problem is gone, and read how many incidents are open.
//
// Each handler receives the RESOLVED fields (scene variables substituted,
// defaults applied, validated by the core) and resolves the declared
// `outputs`. Throwing fails this action only: the scene logs it and continues.
// No action fires a scene trigger itself: the incident it creates shows up at
// the next refresh, like any other.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { INCIDENT_COMMANDS, runIncidentCommand } from './providers/index.js';

const logger = createLogger({ name: 'scenes' });

// Keys declared in the manifest `scene_actions`: stored in scenes, never rename.
export const SCENE_ACTION_KEYS = {
  TRIGGER: 'trigger_incident',
  ACKNOWLEDGE: 'acknowledge_incident',
  RESOLVE: 'resolve_incident',
  REFRESH: 'refresh_incidents',
};

function incidentCommand(command) {
  return async (monitor, fields) => {
    logger.info(`Scene action: ${command} on ${fields.provider}`);
    const incidentKey = await runIncidentCommand(monitor.config, {
      provider: fields.provider,
      command,
      key: fields.incident_key,
      title: fields.title,
      details: fields.details,
      severity: fields.severity,
    });
    return { incident_key: incidentKey };
  };
}

export const SCENE_ACTIONS = {
  [SCENE_ACTION_KEYS.TRIGGER]: incidentCommand(INCIDENT_COMMANDS.TRIGGER),
  [SCENE_ACTION_KEYS.ACKNOWLEDGE]: incidentCommand(INCIDENT_COMMANDS.ACKNOWLEDGE),
  [SCENE_ACTION_KEYS.RESOLVE]: incidentCommand(INCIDENT_COMMANDS.RESOLVE),

  // Read the accounts now, and tell the scene how many incidents are open.
  async [SCENE_ACTION_KEYS.REFRESH](monitor) {
    if (!monitor.isConfigured()) {
      throw new Error('no PagerDuty or Opsgenie API key configured');
    }
    const summary = await monitor.refresh();
    const failures = monitor.failures();
    if (failures.length > 0 && monitor.snapshotList().length === 0) {
      throw failures[0].error;
    }
    return summary;
  },
};
