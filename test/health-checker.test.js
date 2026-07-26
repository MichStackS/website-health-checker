import assert from "node:assert/strict";
import test from "node:test";
import {
  checkWebsite,
  followRedirects,
  normalizeTarget
} from "../src/health-checker.js";

test("normalizeTarget adds the HTTPS protocol", () => {
  assert.equal(normalizeTarget("example.com").toString(), "https://example.com/");
});

test("normalizeTarget rejects non-HTTPS targets", () => {
  assert.throws(
    () => normalizeTarget("http://example.com"),
    /Only HTTPS targets are supported/
  );
});

test("followRedirects records redirect history", async () => {
  const responses = new Map([
    [
      "https://example.com/",
      {
        statusCode: 301,
        headers: { location: "/home" },
        responseTimeMs: 10
      }
    ],
    [
      "https://example.com/home",
      { statusCode: 200, headers: {}, responseTimeMs: 12 }
    ]
  ]);

  const result = await followRedirects(
    "https://example.com/",
    async (url) => responses.get(url)
  );

  assert.equal(result.finalUrl, "https://example.com/home");
  assert.equal(result.redirects.length, 1);
  assert.equal(result.response.statusCode, 200);
});

test("checkWebsite returns a healthy report", async () => {
  const report = await checkWebsite("example.com", {
    resolveDomain: async () => [{ address: "93.184.216.34", family: 4 }],
    requestUrl: async () => ({
      statusCode: 200,
      headers: {},
      responseTimeMs: 34
    }),
    inspectCertificate: async () => ({
      authorized: true,
      issuer: "Example CA",
      validFrom: "Jan 1 00:00:00 2026 GMT",
      validTo: "Jan 1 00:00:00 2027 GMT",
      daysRemaining: 159
    })
  });

  assert.equal(report.ok, true);
  assert.equal(report.http.statusCode, 200);
  assert.equal(report.tls.issuer, "Example CA");
});

test("checkWebsite stops after DNS failure", async () => {
  const report = await checkWebsite("missing.example", {
    resolveDomain: async () => {
      throw new Error("ENOTFOUND");
    }
  });

  assert.equal(report.ok, false);
  assert.equal(report.error.stage, "dns");
  assert.equal(report.dns.error, "ENOTFOUND");
  assert.equal(report.http, undefined);
});
