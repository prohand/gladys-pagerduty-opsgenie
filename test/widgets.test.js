import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Monitor } from '../src/monitor.js';
import { ON_CALL_WIDGET, WIDGETS, buildOnCallContent, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { config, installFakeApis, ogAlert, pdIncident } from './fakeApis.js';

const board = WIDGETS[ON_CALL_WIDGET];

function setup(t, overrides) {
  const apis = installFakeApis(t);
  const gladys = createFakeGladys();
  const monitor = new Monitor(gladys);
  monitor.setConfig(normalizeConfig(config(overrides)));
  gladys.onWidgetGet(ON_CALL_WIDGET, (request) => board.get(monitor, request));
  gladys.onWidgetAction(ON_CALL_WIDGET, (actionKey, params, extra) =>
    board.action(monitor, { actionKey, params, ...extra }),
  );
  return { apis, gladys, monitor };
}

const byType = (content, type) => content.components.filter((c) => c.type === type);

test('the board lists the open incidents, triggered first, with their links', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.pagerduty.incidents = [pdIncident('Q1', { status: 'acknowledged' })];
  apis.opsgenie.alerts = [ogAlert('a1')];
  await monitor.refresh();
  const ack = await gladys.fake.widgetGet(ON_CALL_WIDGET, { settings: {}, language: 'en' });
  assert.equal(ack.success, true);
  const { content } = ack.data;
  assert.deepEqual(validateWidgetContent(content), []);

  const [triggered, acknowledged] = byType(content, 'value');
  assert.equal(triggered.value, 1);
  assert.equal(triggered.color, 'danger');
  assert.equal(acknowledged.value, 1);
  const [list] = byType(content, 'card-list');
  assert.deepEqual(
    list.items.map((item) => item.title),
    ['Alert a1', 'Incident Q1'],
  );
  assert.match(list.items[0].links[0].url, /^https:\/\/acme\.app\.opsgenie\.com\//);
  const [status] = byType(content, 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Primary', 'Alice'],
      ['Ops team', 'bob@acme.test'],
    ],
  );
});

test('the board without incidents says so, and is valid', async (t) => {
  const { monitor } = setup(t);
  await monitor.refresh();
  const content = buildOnCallContent(monitor);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(byType(content, 'card-list').length, 0);
  assert.match(byType(content, 'text')[0].text.en, /No open incident/);
});

test('the board shows a failing account and stays within the budget', async (t) => {
  const { apis, monitor } = setup(t);
  apis.pagerduty.status = 401;
  apis.opsgenie.alerts = Array.from({ length: 20 }, (_, i) =>
    ogAlert(`a${i}`, {
      message: `A very long alert message that goes on and on ${'x'.repeat(80)}`,
    }),
  );
  apis.opsgenie.schedules = Array.from({ length: 15 }, (_, i) => ({
    id: `s${i}`,
    name: `Schedule ${i}`,
    enabled: true,
  }));
  await monitor.refresh();
  const content = buildOnCallContent(monitor);
  assert.deepEqual(validateWidgetContent(content), []);
  const [status] = byType(content, 'status');
  assert.equal(status.items[0].label, 'PagerDuty');
  assert.equal(status.items[0].color, 'danger');
  assert.equal(status.items.length, 10);
  assert.equal(byType(content, 'card-list')[0].items.length, 8);
});

test('the board of an unconfigured integration explains what to do', (t) => {
  const { monitor } = setup(t, { pagerduty_api_key: '', opsgenie_api_key: '' });
  const content = buildOnCallContent(monitor);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.length, 1);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(content.components[0].text[lang], lang);
  }
});

test('the Refresh button reads the accounts and answers a short toast', async (t) => {
  const { apis, gladys, monitor } = setup(t);
  apis.pagerduty.incidents = [pdIncident('Q1')];
  const content = buildOnCallContent(monitor);
  const [button] = byType(content, 'button');
  const ack = await gladys.fake.widgetAction(
    ON_CALL_WIDGET,
    button.action.key,
    {},
    { settings: {} },
  );
  assert.equal(ack.success, true);
  const toast = ack.data.message;
  assert.equal(toast.en, 'Open incidents: 1.');
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(toast[lang].length <= 200, lang);
  }
});

test('an unknown widget action fails, so the user sees the error', async (t) => {
  const { monitor } = setup(t);
  await assert.rejects(board.action(monitor, { actionKey: 'unknown' }), /Unknown widget action/);
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
