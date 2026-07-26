#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { checkWebsite } from "./health-checker.js";

function parseArguments(argumentsList) {
  const options = { json: false, output: null, target: null };

  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === "--json") {
      options.json = true;
    } else if (argument === "--output") {
      options.output = argumentsList[index + 1];
      index += 1;
    } else if (!options.target) {
      options.target = argument;
    } else {
      throw new Error(`Unexpected argument: ${argument}`);
    }
  }

  return options;
}

function formatReport(report) {
  const lines = [
    "",
    "Website Health Report",
    "=====================",
    `Target:  ${report.target}`,
    `Checked: ${report.checkedAt}`,
    ""
  ];

  if (report.dns) {
    lines.push(
      report.dns.ok
        ? `DNS:     OK (${report.dns.records.map((record) => record.address).join(", ")})`
        : `DNS:     FAILED (${report.dns.error})`
    );
  }

  if (report.http) {
    lines.push(
      report.http.ok
        ? `HTTPS:   ${report.http.statusCode} in ${report.http.responseTimeMs} ms`
        : `HTTPS:   FAILED (${report.http.error ?? report.http.statusCode})`
    );
    if (report.http.redirects?.length) {
      lines.push(`Redirects: ${report.http.redirects.length}`);
      for (const redirect of report.http.redirects) {
        lines.push(`  ${redirect.statusCode} ${redirect.from} -> ${redirect.to}`);
      }
    }
  }

  if (report.tls) {
    lines.push(
      report.tls.ok
        ? `TLS:     OK (${report.tls.daysRemaining} days remaining, issuer: ${report.tls.issuer})`
        : `TLS:     FAILED (${report.tls.error})`
    );
  }

  lines.push("", report.ok ? "Result: HEALTHY" : "Result: ATTENTION REQUIRED");
  return lines.join("\n");
}

function printUsage() {
  console.log(`Usage:
  node src/cli.js <domain-or-url> [--json] [--output report.json]

Examples:
  node src/cli.js example.com
  node src/cli.js https://example.com --json
  node src/cli.js example.com --output reports/example.json`);
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    printUsage();
    process.exitCode = 2;
    return;
  }

  if (!options.target) {
    printUsage();
    process.exitCode = 2;
    return;
  }

  const report = await checkWebsite(options.target);
  const output = options.json
    ? JSON.stringify(report, null, 2)
    : formatReport(report);

  console.log(output);

  if (options.output) {
    await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nJSON report saved to ${options.output}`);
  }

  process.exitCode = report.ok ? 0 : 1;
}

main().catch((error) => {
  console.error(`Unexpected error: ${error.message}`);
  process.exitCode = 1;
});
