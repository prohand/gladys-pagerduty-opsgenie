// -----------------------------------------------------------------------------
// Minimal JSON HTTP client shared by the PagerDuty and Opsgenie drivers.
//
// Node 22 ships `fetch`: no dependency. The tests replace `globalThis.fetch`,
// so nothing here ever reaches the network under `npm test`.
// -----------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 15_000;

/** An error answered by a provider API, with its HTTP status. */
export class ProviderError extends Error {
  constructor(provider, status, message) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
  }

  /** The API key was refused: polling again will not fix it. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }
}

// Provider APIs echo the request in some error bodies; keep only a short,
// key-free message (never log a token, see CLAUDE.md).
function errorMessage(body) {
  if (!body || typeof body !== 'object') {
    return '';
  }
  const message = body.error?.message ?? body.message ?? body.error ?? '';
  return typeof message === 'string' ? message.slice(0, 200) : '';
}

/**
 * Send a JSON request and resolve the parsed body (`null` when empty).
 * @param {string} provider 'pagerduty' | 'opsgenie', for the error messages
 * @param {string} url
 * @param {{ method?: string, headers?: Record<string, string>, body?: unknown }} options
 */
export async function requestJson(provider, url, { method = 'GET', headers = {}, body } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new ProviderError(provider, 0, `${provider} unreachable: ${err.message}`);
  }
  const raw = await response.text();
  let parsed = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const detail = errorMessage(parsed);
    throw new ProviderError(
      provider,
      response.status,
      `${provider} HTTP ${response.status}${detail ? `: ${detail}` : ''}`,
    );
  }
  return parsed;
}
