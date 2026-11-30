// -----------------------------------------------------------------------------
// Integration configuration.
//
// The user fills it in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`; the SDK fetches it (`getConfig()`) and
// notifies every change (`onConfigUpdated()`). This module provides the
// defaults and normalizes the received object, so the rest of the code never
// deals with `undefined`, padded keys or numbers typed as strings.
// -----------------------------------------------------------------------------

export const REGIONS = { US: 'us', EU: 'eu' };

// Gladys polls the cloud services no faster than once a minute: both APIs are
// rate-limited per account, and an on-call rotation does not move faster.
export const MIN_POLL_FREQUENCY = 60;
export const MAX_POLL_FREQUENCY = 3600;

// Defaults: they MUST match the `default` values of the manifest config_schema
// (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  pagerduty_api_key: '',
  pagerduty_routing_key: '',
  pagerduty_region: REGIONS.US,
  opsgenie_api_key: '',
  opsgenie_region: REGIONS.US,
  poll_frequency: 60,
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const region = (value) => (value === REGIONS.EU ? REGIONS.EU : REGIONS.US);

function pollFrequency(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) {
    return DEFAULT_CONFIG.poll_frequency;
  }
  return Math.min(MAX_POLL_FREQUENCY, Math.max(MIN_POLL_FREQUENCY, Math.round(seconds)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    pagerduty_api_key: text(raw.pagerduty_api_key),
    pagerduty_routing_key: text(raw.pagerduty_routing_key),
    pagerduty_region: region(raw.pagerduty_region),
    opsgenie_api_key: text(raw.opsgenie_api_key),
    opsgenie_region: region(raw.opsgenie_region),
    poll_frequency: pollFrequency(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency),
  };
}

/** True when the PagerDuty REST API can be read (incidents, on-call). */
export const hasPagerDutyApi = (config) => config.pagerduty_api_key !== '';

/** True when PagerDuty incidents can be sent (Events API v2). */
export const hasPagerDutyEvents = (config) => config.pagerduty_routing_key !== '';

/** True when the Opsgenie API can be used (read and write share one key). */
export const hasOpsgenie = (config) => config.opsgenie_api_key !== '';
