// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the on-call board.
//
// Counters of the triggered and acknowledged incidents, the open incidents
// (triggered first, a link to each one), who is on call per schedule, and a
// Refresh button. The content is built from the monitor's last snapshots: no
// API call on display, and index.js nudges the widget when they change.
//
// The core renders the declarative content (no HTML, no CSS) and picks the
// language of every multi-language object; test/widgets.test.js checks the
// content with the SDK's validateWidgetContent.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { INCIDENT_STATUSES, PROVIDER_LABELS, URGENCIES, formatOnCall } from './model.js';

const logger = createLogger({ name: 'widgets' });

// Key declared in the manifest `widgets`: stored in dashboards, never rename.
export const ON_CALL_WIDGET = 'on_call_board';

// Keys of the button actions the content declares.
export const ON_CALL_ACTIONS = { REFRESH: 'refresh' };

// Content budget of the core: 8 rows in a list, 10 status rows.
const MAX_INCIDENTS = 8;
const MAX_STATUS_ROWS = 10;

const TEXTS = {
  notConfigured: {
    en: 'Enter a PagerDuty or Opsgenie API key in the integration configuration.',
    fr: "Saisissez une clé d'API PagerDuty ou Opsgenie dans la configuration de l'intégration.",
    de: 'Geben Sie in der Konfiguration der Integration einen PagerDuty- oder Opsgenie-API-Schlüssel ein.',
    es: 'Introduzca una clave de API de PagerDuty u Opsgenie en la configuración de la integración.',
  },
  noIncident: {
    en: 'No open incident.',
    fr: 'Aucun incident ouvert.',
    de: 'Kein offener Vorfall.',
    es: 'Ningún incidente abierto.',
  },
  triggered: { en: 'Triggered', fr: 'Déclenchés', de: 'Ausgelöst', es: 'Activados' },
  acknowledged: { en: 'Acknowledged', fr: 'Acquittés', de: 'Bestätigt', es: 'Reconocidos' },
  badgeTriggered: { en: 'Triggered', fr: 'Déclenché', de: 'Ausgelöst', es: 'Activado' },
  badgeAcknowledged: { en: 'Acknowledged', fr: 'Acquitté', de: 'Bestätigt', es: 'Reconocido' },
  open: { en: 'Open', fr: 'Ouvrir', de: 'Öffnen', es: 'Abrir' },
  error: { en: 'Error', fr: 'Erreur', de: 'Fehler', es: 'Error' },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
};

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function incidentItem(incident) {
  const triggered = incident.status === INCIDENT_STATUSES.TRIGGERED;
  const number = incident.number === null ? '' : `#${incident.number} · `;
  const item = {
    title: truncate(incident.title || incident.key, 60),
    subtitle: truncate(
      `${number}${PROVIDER_LABELS[incident.provider]} · ${incident.serviceName}`,
      80,
    ),
    badge: {
      text: triggered ? TEXTS.badgeTriggered : TEXTS.badgeAcknowledged,
      color:
        triggered && incident.urgency === URGENCIES.HIGH
          ? WIDGET_COLORS.DANGER
          : WIDGET_COLORS.WARNING,
    },
  };
  if (incident.createdAt) {
    item.date = incident.createdAt;
  }
  if (typeof incident.url === 'string' && incident.url.startsWith('https://')) {
    item.links = [{ url: incident.url, label: TEXTS.open }];
  }
  return item;
}

function statusItems(monitor) {
  const failures = monitor.failures().map(({ provider }) => ({
    label: PROVIDER_LABELS[provider],
    value: TEXTS.error,
    icon: 'alert-circle',
    color: WIDGET_COLORS.DANGER,
  }));
  const schedules = monitor.schedules().map((schedule) => ({
    label: truncate(schedule.name, 40),
    value: truncate(formatOnCall(schedule.onCall), 40),
    icon: 'user',
    color: schedule.onCall.length > 0 ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.WARNING,
  }));
  return [...failures, ...schedules].slice(0, MAX_STATUS_ROWS);
}

/** The widget content, from the monitor's last snapshots. */
export function buildOnCallContent(monitor) {
  const refreshButton = {
    type: 'button',
    label: TEXTS.refresh,
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: ON_CALL_ACTIONS.REFRESH },
  };
  if (!monitor.isConfigured()) {
    return {
      ttl_seconds: monitor.config.poll_frequency,
      components: [{ type: 'text', variant: 'body', text: TEXTS.notConfigured }],
    };
  }

  const { triggered_incidents: triggered, acknowledged_incidents: acknowledged } =
    monitor.summary();
  const incidents = monitor.openIncidents();
  const components = [
    {
      type: 'value',
      label: TEXTS.triggered,
      icon: 'alert-triangle',
      value: triggered,
      color: triggered > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
    },
    {
      type: 'value',
      label: TEXTS.acknowledged,
      icon: 'check-circle',
      value: acknowledged,
      color: acknowledged > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (incidents.length > 0) {
    components.push({
      type: 'card-list',
      display: 'list',
      items: incidents.slice(0, MAX_INCIDENTS).map(incidentItem),
    });
  } else {
    components.push({ type: 'text', variant: 'body', text: TEXTS.noIncident });
  }
  const items = statusItems(monitor);
  if (items.length > 0) {
    components.push({ type: 'status', items });
  }
  components.push(refreshButton);
  return {
    // The monitor nudges the widget on every change: the TTL is a safety net.
    ttl_seconds: monitor.config.poll_frequency,
    components,
  };
}

/** Widget handlers, keyed like the manifest `widgets` field. */
export const WIDGETS = {
  [ON_CALL_WIDGET]: {
    async get(monitor) {
      logger.debug(`onWidgetGet <- ${ON_CALL_WIDGET}`);
      return buildOnCallContent(monitor);
    },

    // `params` come from the content, never from the user. The resolved toast
    // is shown, then the core re-pulls the content.
    async action(monitor, { actionKey }) {
      logger.info(`onWidgetAction <- ${ON_CALL_WIDGET}.${actionKey}`);
      if (actionKey !== ON_CALL_ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const { open_incidents: count } = await monitor.refresh();
      return {
        en: `Open incidents: ${count}.`,
        fr: `Incidents ouverts : ${count}.`,
        de: `Offene Vorfälle: ${count}.`,
        es: `Incidentes abiertos: ${count}.`,
      };
    },
  },
};

/** Ask the core to re-pull every widget now (rate-limited core-side). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
