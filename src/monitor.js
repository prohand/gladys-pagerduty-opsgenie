// -----------------------------------------------------------------------------
// The monitor: reads the configured accounts at the configured interval and
// turns each read into what Gladys shows.
//
// One refresh = one snapshot per account (src/providers/), then:
//   1. the discovered devices, re-published when the set of services or
//      schedules changed;
//   2. the device states, deduplicated by publishChangedStates (only a value
//      that changed reaches Gladys, plus a heartbeat);
//   3. the scene triggers, from the difference with the previous snapshot;
//   4. the connection status of the Configuration screen;
//   5. a nudge to the dashboard widget when what it shows changed.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { buildDiscoveredDevices, buildStates } from './devices/index.js';
import { MAX_EVENTS_PER_REFRESH, diffSnapshots } from './events.js';
import { INCIDENT_STATUSES, PROVIDER_LABELS, sortIncidents } from './model.js';
import { enabledReaders } from './providers/index.js';

const logger = createLogger({ name: 'monitor' });

// An unchanged counter is re-sent every 30 minutes, so it stays recently
// dated in Gladys.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

// The config keys that point a provider to ANOTHER account: changing one
// restarts its event baseline, or the switch would read as a flood of
// "new" and "resolved" incidents.
const ACCOUNT_KEYS = {
  pagerduty: ['pagerduty_api_key', 'pagerduty_region'],
  opsgenie: ['opsgenie_api_key', 'opsgenie_region'],
};

const NOT_CONFIGURED = {
  en: 'Enter a PagerDuty or Opsgenie API key in the configuration.',
  fr: "Saisissez une clé d'API PagerDuty ou Opsgenie dans la configuration.",
  de: 'Geben Sie in der Konfiguration einen PagerDuty- oder Opsgenie-API-Schlüssel ein.',
  es: 'Introduzca una clave de API de PagerDuty u Opsgenie en la configuración.',
};

function failureMessage(failures) {
  const labels = failures.map(({ provider }) => PROVIDER_LABELS[provider]).join(', ');
  if (failures.every(({ error }) => error.isAuthError)) {
    return {
      en: `${labels}: API key refused, check it in the configuration.`,
      fr: `${labels} : clé d'API refusée, vérifiez-la dans la configuration.`,
      de: `${labels}: API-Schlüssel abgelehnt, prüfen Sie ihn in der Konfiguration.`,
      es: `${labels}: clave de API rechazada, revísela en la configuración.`,
    };
  }
  return {
    en: `${labels}: service unreachable, retrying at the next refresh.`,
    fr: `${labels} : service injoignable, nouvel essai au prochain rafraîchissement.`,
    de: `${labels}: Dienst nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.`,
    es: `${labels}: servicio inaccesible, nuevo intento en la próxima actualización.`,
  };
}

export class Monitor {
  /**
   * @param {object} gladys the SDK client (or the fake one of the tests)
   * @param {{ onChange?: () => void }} options `onChange` runs when what the
   *   dashboard shows changed (index.js nudges the widgets)
   */
  constructor(gladys, { onChange = () => {} } = {}) {
    this.gladys = gladys;
    this.onChange = onChange;
    this.config = normalizeConfig();
    this.snapshots = new Map();
    this.errors = new Map();
    this.lastRefreshAt = null;
    this.devicesSignature = null;
    this.statusSignature = null;
    this.viewSignature = null;
    this.timer = null;
    this.inFlight = null;
    // Bumped by every start()/stop(): a loop of an older generation stops.
    this.generation = 0;
  }

  setConfig(config) {
    for (const [provider, keys] of Object.entries(ACCOUNT_KEYS)) {
      if (keys.some((key) => this.config[key] !== config[key])) {
        this.snapshots.delete(provider);
        this.errors.delete(provider);
      }
    }
    this.config = config;
    // The device list may follow the account: publish it again.
    this.devicesSignature = null;
  }

  /** The snapshots of the enabled accounts, in display order. */
  snapshotList() {
    return enabledReaders(this.config)
      .map((reader) => this.snapshots.get(reader.provider))
      .filter(Boolean);
  }

  /** Every open incident of every account, triggered first. */
  openIncidents() {
    return sortIncidents(
      this.snapshotList().flatMap((snapshot) =>
        snapshot.incidents.map((incident) => ({ ...incident, provider: snapshot.provider })),
      ),
    );
  }

  /** Every schedule of every account, with its provider. */
  schedules() {
    return this.snapshotList().flatMap((snapshot) =>
      snapshot.schedules.map((schedule) => ({ ...schedule, provider: snapshot.provider })),
    );
  }

  /** The providers whose last refresh failed, with the error. */
  failures() {
    return [...this.errors.entries()].map(([provider, error]) => ({ provider, error }));
  }

  /** True when at least one account is configured. */
  isConfigured() {
    return enabledReaders(this.config).length > 0;
  }

  /** Counters of the open incidents, the outputs of the `refresh` scene action. */
  summary() {
    const incidents = this.openIncidents();
    const triggered = incidents.filter((i) => i.status === INCIDENT_STATUSES.TRIGGERED).length;
    return {
      open_incidents: incidents.length,
      triggered_incidents: triggered,
      acknowledged_incidents: incidents.length - triggered,
    };
  }

  /** Read every account now; concurrent calls share the same read. */
  refresh() {
    if (!this.inFlight) {
      this.inFlight = this.runRefresh().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  async runRefresh() {
    const config = this.config;
    const readers = enabledReaders(config);
    for (const provider of this.snapshots.keys()) {
      if (!readers.some((reader) => reader.provider === provider)) {
        this.snapshots.delete(provider);
      }
    }
    for (const provider of this.errors.keys()) {
      if (!readers.some((reader) => reader.provider === provider)) {
        this.errors.delete(provider);
      }
    }

    const results = await Promise.allSettled(readers.map((reader) => reader.fetch(config)));
    // The config changed during the read: its result belongs to the old
    // accounts, the next refresh reads the new ones.
    if (config !== this.config) {
      return this.summary();
    }

    const events = [];
    results.forEach((result, index) => {
      const { provider } = readers[index];
      if (result.status === 'fulfilled') {
        events.push(...diffSnapshots(this.gladys, this.snapshots.get(provider), result.value));
        this.snapshots.set(provider, result.value);
        this.errors.delete(provider);
      } else {
        // The error carries the HTTP status and a short provider message,
        // never the key.
        logger.warn(`${PROVIDER_LABELS[provider]} refresh failed: ${result.reason?.message}`);
        this.errors.set(provider, result.reason ?? new Error('unknown error'));
      }
    });
    this.lastRefreshAt = new Date().toISOString();

    await this.publishDevices({ onlyIfChanged: true });
    await this.publishStates();
    await this.publishEvents(events);
    await this.publishConnectionStatus();
    this.notifyViewChange();
    return this.summary();
  }

  async publishDevices({ onlyIfChanged = false } = {}) {
    const devices = buildDiscoveredDevices(this.gladys, this.snapshotList());
    const signature = JSON.stringify(devices);
    if (onlyIfChanged && signature === this.devicesSignature) {
      return;
    }
    await this.gladys.publishDiscoveredDevices(devices);
    this.devicesSignature = signature;
  }

  async publishStates() {
    const states = this.snapshotList().flatMap((snapshot) => buildStates(this.gladys, snapshot));
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: STATE_HEARTBEAT_MS });
    }
  }

  async publishEvents(events) {
    if (events.length > MAX_EVENTS_PER_REFRESH) {
      logger.warn(
        `${events.length} incident changes at once, only the first ${MAX_EVENTS_PER_REFRESH} fire scenes`,
      );
    }
    for (const { key, data } of events.slice(0, MAX_EVENTS_PER_REFRESH)) {
      try {
        await this.gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.error(`Scene event ${key} refused`, err);
      }
    }
  }

  async publishConnectionStatus() {
    let status;
    if (!this.isConfigured()) {
      status = [false, NOT_CONFIGURED];
    } else if (this.errors.size > 0) {
      status = [false, failureMessage(this.failures())];
    } else {
      status = [true];
    }
    const signature = JSON.stringify(status);
    if (signature === this.statusSignature) {
      return;
    }
    await this.gladys.setConnectionStatus(...status);
    this.statusSignature = signature;
  }

  notifyViewChange() {
    const signature = JSON.stringify({
      incidents: this.openIncidents().map((i) => [i.id, i.status, i.title]),
      schedules: this.schedules().map((s) => [s.id, s.onCall]),
      errors: [...this.errors.keys()],
    });
    if (signature !== this.viewSignature) {
      this.viewSignature = signature;
      this.onChange();
    }
  }

  /** Refresh now, then every `poll_frequency` seconds. */
  start() {
    this.stop();
    // A reconnection may follow a Gladys restart: say everything again.
    this.statusSignature = null;
    this.devicesSignature = null;
    const generation = this.generation;
    const loop = async () => {
      try {
        await this.refresh();
      } catch (err) {
        logger.error('Refresh failed', err);
      }
      if (generation === this.generation) {
        this.timer = setTimeout(loop, this.config.poll_frequency * 1000);
      }
    };
    return loop();
  }

  stop() {
    this.generation += 1;
    clearTimeout(this.timer);
    this.timer = null;
  }
}
