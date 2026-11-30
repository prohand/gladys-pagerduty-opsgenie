// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). The resolved message is shown under the button.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasPagerDutyApi, hasPagerDutyEvents } from './config.js';
import { PROVIDERS, PROVIDER_LABELS } from './model.js';
import { checkConnections } from './providers/index.js';

const logger = createLogger({ name: 'actions' });

export const ACTION_KEYS = { TEST_CONNECTION: 'test_connection' };

function line(check) {
  const label = PROVIDER_LABELS[check.provider];
  if (!check.ok) {
    return {
      en: `${label}: failed (${check.detail})`,
      fr: `${label} : échec (${check.detail})`,
      de: `${label}: fehlgeschlagen (${check.detail})`,
      es: `${label}: error (${check.detail})`,
    };
  }
  if (check.provider === PROVIDERS.OPSGENIE) {
    return {
      en: `${label}: connected to the account ${check.detail}`,
      fr: `${label} : connecté au compte ${check.detail}`,
      de: `${label}: mit dem Konto ${check.detail} verbunden`,
      es: `${label}: conectado a la cuenta ${check.detail}`,
    };
  }
  return {
    en: `${label}: connected`,
    fr: `${label} : connecté`,
    de: `${label}: verbunden`,
    es: `${label}: conectado`,
  };
}

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const join = (lines) =>
  Object.fromEntries(LANGUAGES.map((lang) => [lang, lines.map((l) => l[lang]).join(' · ')]));

export const ACTIONS = {
  // Check every configured key, without touching the incidents.
  async [ACTION_KEYS.TEST_CONNECTION](monitor) {
    const { config } = monitor;
    const checks = await checkConnections(config);
    const lines = checks.map(line);
    // The routing key can only be checked by sending an event: say whether
    // it is set at least.
    if (hasPagerDutyEvents(config) && !hasPagerDutyApi(config)) {
      lines.push({
        en: 'PagerDuty: integration key set (sending only)',
        fr: "PagerDuty : clé d'intégration saisie (envoi seulement)",
        de: 'PagerDuty: Integrationsschlüssel gesetzt (nur Senden)',
        es: 'PagerDuty: clave de integración definida (solo envío)',
      });
    }
    if (lines.length === 0) {
      return {
        en: 'Enter a PagerDuty or Opsgenie API key first.',
        fr: "Saisissez d'abord une clé d'API PagerDuty ou Opsgenie.",
        de: 'Geben Sie zuerst einen PagerDuty- oder Opsgenie-API-Schlüssel ein.',
        es: 'Introduzca primero una clave de API de PagerDuty u Opsgenie.',
      };
    }
    logger.info(`Connection test: ${checks.map((c) => `${c.provider}=${c.ok}`).join(', ')}`);
    // Something was fixed: refresh now rather than at the next interval.
    if (checks.some((check) => check.ok)) {
      monitor.refresh().catch((err) => logger.error('Refresh after the test failed', err));
    }
    return join(lines);
  },
};
