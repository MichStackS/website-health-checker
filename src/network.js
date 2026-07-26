import dns from "node:dns/promises";
import https from "node:https";
import tls from "node:tls";
import { performance } from "node:perf_hooks";

const USER_AGENT = "website-health-checker/1.0";

export async function resolveDomain(hostname) {
  const records = await dns.lookup(hostname, { all: true });
  return records.map(({ address, family }) => ({ address, family }));
}

export function requestUrl(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const request = https.get(
      url,
      {
        headers: { "user-agent": USER_AGENT },
        timeout: timeoutMs,
        rejectUnauthorized: true
      },
      (response) => {
        response.resume();
        response.on("end", () => {
          resolve({
            statusCode: response.statusCode,
            headers: response.headers,
            responseTimeMs: Math.round(performance.now() - startedAt)
          });
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error(`Request timed out after ${timeoutMs} ms`));
    });
    request.on("error", reject);
  });
}

export function inspectCertificate(hostname, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: true,
        timeout: timeoutMs
      },
      () => {
        const certificate = socket.getPeerCertificate();
        const validTo = certificate.valid_to
          ? new Date(certificate.valid_to)
          : null;

        resolve({
          authorized: socket.authorized,
          issuer: certificate.issuer?.O ?? certificate.issuer?.CN ?? "Unknown",
          validFrom: certificate.valid_from ?? null,
          validTo: certificate.valid_to ?? null,
          daysRemaining: validTo
            ? Math.ceil((validTo.getTime() - Date.now()) / 86_400_000)
            : null
        });
        socket.end();
      }
    );

    socket.on("timeout", () => {
      socket.destroy(new Error(`TLS connection timed out after ${timeoutMs} ms`));
    });
    socket.on("error", reject);
  });
}
