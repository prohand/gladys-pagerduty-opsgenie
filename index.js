// -----------------------------------------------------------------------------
// Entry point of the PagerDuty / Opsgenie integration.
//
// SDK wiring only: every handler is registered BEFORE connect(), and the work
// lives in src/ (monitor.js reads the accounts, scenes.js and widgets.js serve
// the scene editor and the dashboard).
//
// The Gladys supervisor provides GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR: `new GladysIntegration()` reads them.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { Monitor } from './src/monitor.js';
import { ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const monitor = new Monitor(gladys, { onChange: () => refreshWidgets(gladys) });

// --- Discovery: read the accounts now, then publish their devices ------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> refreshing the accounts');
  await monitor.refresh();
  await monitor.publishDevices();
});

// --- Configuration screen buttons (manifest `actions`) ------------------------
for (const [key, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(key, (fields) => handler(monitor, fields));
}

// --- Scene actions (manifest `scene_actions`) ---------------------------------
// The scene TRIGGERS need no handler: the monitor fires them with
// publishSceneEvent when it sees a change between two refreshes.
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler(monitor, fields));
}

// --- Dashboard widgets (manifest `widgets`) -----------------------------------
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(monitor, request));
  gladys.onWidgetAction(key, (actionKey, params, extra) =>
    widget.action(monitor, { actionKey, params, ...extra }),
  );
}

// --- Configuration updated by the user ----------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  monitor.setConfig(normalizeConfig(newConfig));
  // Restart the loop: the keys or the interval may have changed.
  await monitor.start();
  refreshWidgets(gladys);
});

// --- Connection lifecycle -----------------------------------------------------
gladys.on('connected', async () => {
  try {
    monitor.setConfig(normalizeConfig(await gladys.getConfig()));
    // The first refresh publishes the devices, the states and the status.
    await monitor.start();
    // Nudges sent while the socket was down were dropped.
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
        es: 'La inicialización ha fallado, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.on('disconnected', () => {
  monitor.stop();
});

// --- Graceful shutdown --------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  monitor.stop();
});

// --- Startup ------------------------------------------------------------------
logger.info('Starting the PagerDuty / Opsgenie integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
