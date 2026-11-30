# PagerDuty / Opsgenie

On-call schedules and incidents from PagerDuty and Opsgenie in Gladys: who is on call, the open incidents on the dashboard, scene triggers on new, acknowledged and resolved incidents, and scene actions to page someone from Gladys.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Cloud integration: it needs a PagerDuty REST API key, an Opsgenie API key, or both.

## Install

From Gladys: **Integrations** → external integrations store → **PagerDuty / Opsgenie** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-pagerduty-opsgenie · Open in a codespace: https://codespaces.new/prohand/gladys-pagerduty-opsgenie

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-pagerduty-opsgenie:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
