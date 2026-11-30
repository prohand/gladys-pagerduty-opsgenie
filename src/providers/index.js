// -----------------------------------------------------------------------------
// Provider registry: which accounts the configuration enables, and the
// provider-independent commands (send, acknowledge, resolve an incident).
// -----------------------------------------------------------------------------

import { hasOpsgenie, hasPagerDutyApi, hasPagerDutyEvents } from '../config.js';
import { PROVIDERS, PROVIDER_LABELS, SEVERITIES } from '../model.js';
import {
  EVENT_ACTIONS,
  checkPagerDutyApi,
  fetchPagerDutySnapshot,
  sendPagerDutyEvent,
} from './pagerduty.js';
import {
  ALERT_ACTIONS,
  checkOpsgenieApi,
  createOpsgenieAlert,
  fetchOpsgenieSnapshot,
  updateOpsgenieAlert,
} from './opsgenie.js';

export { ProviderError } from './http.js';

// The accounts read by the monitor, in display order.
const READERS = [
  { provider: PROVIDERS.PAGERDUTY, enabled: hasPagerDutyApi, fetch: fetchPagerDutySnapshot },
  { provider: PROVIDERS.OPSGENIE, enabled: hasOpsgenie, fetch: fetchOpsgenieSnapshot },
];

/** The readers the configuration enables. */
export function enabledReaders(config) {
  return READERS.filter((reader) => reader.enabled(config));
}

/** Providers that can receive an incident sent from Gladys. */
export function canSend(config, provider) {
  if (provider === PROVIDERS.PAGERDUTY) {
    return hasPagerDutyEvents(config);
  }
  if (provider === PROVIDERS.OPSGENIE) {
    return hasOpsgenie(config);
  }
  return false;
}

export const INCIDENT_COMMANDS = {
  TRIGGER: 'trigger',
  ACKNOWLEDGE: 'acknowledge',
  RESOLVE: 'resolve',
};

function notConfigured(provider) {
  const label = PROVIDER_LABELS[provider] ?? provider;
  return new Error(
    provider === PROVIDERS.PAGERDUTY
      ? `${label}: set the Events API v2 integration key in the configuration first`
      : `${label}: set the API key in the configuration first`,
  );
}

/**
 * Trigger, acknowledge or resolve an incident on one provider.
 * @param {object} config
 * @param {{ provider: string, command: string, key?: string, title?: string,
 *           details?: string, severity?: string }} request
 * @returns {Promise<string>} the incident key (dedup key or alias)
 */
export async function runIncidentCommand(config, request) {
  const { provider, command } = request;
  if (!canSend(config, provider)) {
    throw notConfigured(provider);
  }
  const key = typeof request.key === 'string' ? request.key.trim() : '';
  if (command !== INCIDENT_COMMANDS.TRIGGER && !key) {
    throw new Error('an incident key is required to acknowledge or resolve an incident');
  }
  const title = typeof request.title === 'string' ? request.title.trim() : '';
  if (command === INCIDENT_COMMANDS.TRIGGER && !title) {
    throw new Error('an incident title is required');
  }
  const severity = Object.values(SEVERITIES).includes(request.severity)
    ? request.severity
    : SEVERITIES.ERROR;
  const details = typeof request.details === 'string' ? request.details.trim() : '';

  if (provider === PROVIDERS.PAGERDUTY) {
    const action = {
      [INCIDENT_COMMANDS.TRIGGER]: EVENT_ACTIONS.TRIGGER,
      [INCIDENT_COMMANDS.ACKNOWLEDGE]: EVENT_ACTIONS.ACKNOWLEDGE,
      [INCIDENT_COMMANDS.RESOLVE]: EVENT_ACTIONS.RESOLVE,
    }[command];
    return sendPagerDutyEvent(config, { action, key, title, details, severity });
  }
  if (command === INCIDENT_COMMANDS.TRIGGER) {
    return createOpsgenieAlert(config, { key, title, details, severity });
  }
  return updateOpsgenieAlert(config, {
    action:
      command === INCIDENT_COMMANDS.ACKNOWLEDGE ? ALERT_ACTIONS.ACKNOWLEDGE : ALERT_ACTIONS.CLOSE,
    key,
  });
}

/**
 * Check every configured access; one line per provider.
 * @returns {Promise<Array<{ provider: string, ok: boolean, detail: string }>>}
 */
export async function checkConnections(config) {
  const checks = [];
  if (hasPagerDutyApi(config)) {
    checks.push(
      checkPagerDutyApi(config).then(
        () => ({ provider: PROVIDERS.PAGERDUTY, ok: true, detail: 'REST API' }),
        (err) => ({ provider: PROVIDERS.PAGERDUTY, ok: false, detail: err.message }),
      ),
    );
  }
  if (hasOpsgenie(config)) {
    checks.push(
      checkOpsgenieApi(config).then(
        ({ account }) => ({ provider: PROVIDERS.OPSGENIE, ok: true, detail: account }),
        (err) => ({ provider: PROVIDERS.OPSGENIE, ok: false, detail: err.message }),
      ),
    );
  }
  return Promise.all(checks);
}
