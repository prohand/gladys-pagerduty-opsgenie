# PagerDuty / Opsgenie

Bring your on-call schedules and your incidents from [PagerDuty](https://www.pagerduty.com) and [Opsgenie](https://www.atlassian.com/software/opsgenie) into Gladys: see who is on call and which incidents are open on your dashboard, react to a new incident in a scene, and page someone from Gladys when something goes wrong at home (freezer too warm, water leak, server room alarm…).

The integration talks to the PagerDuty and Opsgenie cloud APIs: Gladys needs Internet access. It works with PagerDuty, Opsgenie or both at the same time.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **PagerDuty / Opsgenie** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration, fill in the accounts you use, then save. The **Test the connection** button checks the keys.

### PagerDuty

- **REST API key**: reads the services, the open incidents, the schedules and who is on call. In PagerDuty, **Integrations → API Access Keys → Create New API Key**; a **read-only** key is enough. Accounts hosted in Europe pick the **Europe** region.
- **Integration key (Events API v2)**, optional: lets the scenes trigger, acknowledge and resolve incidents. In PagerDuty, open the service that should receive the incidents from Gladys, **Integrations → Add an integration → Events API V2**, and copy its **Integration Key**.

### Opsgenie

- **API key**: in Opsgenie, **Settings → Integrations → Add integration → API**, with the **Read** and **Create and Update** rights. Accounts hosted in Europe pick the **Europe** region.

### Refresh interval

How often the incidents and the on-call are read, one minute at least (60 s by default). Both services limit the number of API requests per account: keep a few minutes if many tools already use the same account.

## Devices

The **Discovery** tab lists, for each account:

- **one device per PagerDuty service**, and **one device for the Opsgenie account**: number of **triggered incidents**, number of **acknowledged incidents** and title of the **latest open incident**;
- **one device per schedule** (PagerDuty or Opsgenie): **who is on call** right now.

Add the ones you want: they keep their history, and a service renamed in PagerDuty keeps its device. A service or a schedule created later shows up at the next refresh.

## Scenes and dashboards

### Scene triggers

- **New incident**: a PagerDuty incident or an Opsgenie alert was opened.
- **Incident acknowledged**: someone acknowledged an open incident.
- **Incident resolved**: an incident was resolved (an Opsgenie alert closed).
- **On-call changed**: someone else is now on call on a schedule.

The incident triggers can be filtered by service (or Opsgenie account), by provider and by urgency (Opsgenie priorities P1 and P2 count as high urgency). The scene can use the incident title, service, urgency, provider, key, number and link. **On-call changed** gives the schedule, the people now on call and the people before.

The changes are seen at each refresh: the first reading after a start only records the situation, without firing anything.

### Scene actions

- **Trigger an incident**: opens a PagerDuty incident (on the service of the integration key) or an Opsgenie alert, with a title, details and a severity (critical, error, warning, information). Give it an **incident key** such as `freezer-temperature` to update the same incident instead of opening a new one each time. Output: the incident key.
- **Acknowledge an incident** and **Resolve an incident**: by incident key, the output of **Trigger an incident** or the `incident_key` variable of a trigger. On PagerDuty, they act on the incidents of the integration key's service.
- **Refresh the incidents**: reads the accounts right away. Outputs: number of open, triggered and acknowledged incidents.

Example: when the freezer temperature goes above -15 °C, trigger the incident `freezer-temperature`; when it drops back, resolve it.

### Dashboard widget

**On-call board**: the counters of triggered and acknowledged incidents, the open incidents (triggered first, with a link to each one), who is on call per schedule, the account in error if any, and a **Refresh** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-pagerduty-opsgenie/issues).
