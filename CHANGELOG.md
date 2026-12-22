# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the PagerDuty / Opsgenie integration, created from the Gladys JavaScript template.
- PagerDuty (REST API v2, US and EU regions) and Opsgenie (Alert and Schedule APIs, US and EU
  regions) accounts, read at a configurable interval (one minute minimum).
- Devices: one per PagerDuty service and one for the Opsgenie account (triggered and acknowledged
  incident counters, latest open incident), one per on-call schedule (who is on call).
- Scene triggers: new incident, incident acknowledged, incident resolved, on-call changed.
- Scene actions: trigger, acknowledge and resolve an incident (PagerDuty Events API v2, Opsgenie
  alerts), refresh the incidents.
- Dashboard widget "On-call board": open incidents, who is on call, refresh button.
- "Test the connection" button in the configuration.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template examples: demo devices, Open-Meteo weather driver, demo scene trigger, scene action
  and widget.

[Unreleased]: https://github.com/prohand/gladys-pagerduty-opsgenie/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-pagerduty-opsgenie/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-pagerduty-opsgenie/releases/tag/v1.1.0
