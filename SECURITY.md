# Security policy

## Supported versions

Only the latest release of the PagerDuty / Opsgenie integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-pagerduty-opsgenie/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## Secrets

The integration stores the PagerDuty and Opsgenie keys in the Gladys configuration and only sends
them to the PagerDuty and Opsgenie APIs, over HTTPS. It never writes them to its logs. A read-only
PagerDuty REST API key is enough to read the incidents and the on-call.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the third-party services and APIs this integration talks to.
