import {
  inspectCertificate,
  requestUrl,
  resolveDomain
} from "./network.js";

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

export function normalizeTarget(input) {
  const value = input.trim();
  if (!value) {
    throw new Error("A domain or URL is required.");
  }

  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value)
    ? value
    : `https://${value}`;
  const url = new URL(candidate);

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS targets are supported.");
  }

  if (!url.hostname.includes(".") && url.hostname !== "localhost") {
    throw new Error("Enter a valid domain such as example.com.");
  }

  url.hash = "";
  return url;
}

export async function followRedirects(
  startingUrl,
  request = requestUrl,
  maxRedirects = 5
) {
  const redirects = [];
  let currentUrl = startingUrl;

  for (let attempt = 0; attempt <= maxRedirects; attempt += 1) {
    const response = await request(currentUrl);
    const location = response.headers.location;

    if (!REDIRECT_CODES.has(response.statusCode) || !location) {
      return { finalUrl: currentUrl, redirects, response };
    }

    if (attempt === maxRedirects) {
      throw new Error(`More than ${maxRedirects} redirects detected.`);
    }

    const nextUrl = new URL(location, currentUrl).toString();
    redirects.push({
      statusCode: response.statusCode,
      from: currentUrl,
      to: nextUrl
    });
    currentUrl = nextUrl;
  }

  throw new Error("Redirect processing failed.");
}

function messageForStatus(statusCode) {
  if (statusCode >= 200 && statusCode < 300) return "Website is reachable.";
  if (statusCode >= 300 && statusCode < 400) return "Website returned a redirect.";
  if (statusCode >= 400 && statusCode < 500) return "Website returned a client error.";
  if (statusCode >= 500) return "Website returned a server error.";
  return "Website returned an unexpected status.";
}

export async function checkWebsite(input, adapters = {}) {
  const resolve = adapters.resolveDomain ?? resolveDomain;
  const request = adapters.requestUrl ?? requestUrl;
  const inspect = adapters.inspectCertificate ?? inspectCertificate;
  const checkedAt = new Date().toISOString();

  let target;
  try {
    target = normalizeTarget(input);
  } catch (error) {
    return {
      ok: false,
      checkedAt,
      target: input,
      error: { stage: "input", message: error.message }
    };
  }

  const report = {
    ok: false,
    checkedAt,
    target: target.toString(),
    hostname: target.hostname
  };

  try {
    report.dns = { ok: true, records: await resolve(target.hostname) };
  } catch (error) {
    report.dns = { ok: false, error: error.message };
    report.error = { stage: "dns", message: error.message };
    return report;
  }

  try {
    const result = await followRedirects(target.toString(), request);
    report.http = {
      ok: result.response.statusCode < 400,
      statusCode: result.response.statusCode,
      responseTimeMs: result.response.responseTimeMs,
      finalUrl: result.finalUrl,
      redirects: result.redirects,
      message: messageForStatus(result.response.statusCode)
    };
  } catch (error) {
    report.http = { ok: false, error: error.message };
    report.error = { stage: "http", message: error.message };
  }

  try {
    report.tls = { ok: true, ...(await inspect(target.hostname)) };
  } catch (error) {
    report.tls = { ok: false, error: error.message };
    report.error ??= { stage: "tls", message: error.message };
  }

  report.ok = Boolean(report.dns?.ok && report.http?.ok && report.tls?.ok);
  return report;
}
