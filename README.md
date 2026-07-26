# Website Health Checker

A small command-line diagnostic tool that checks whether a website can be
resolved and reached securely. It produces a readable health summary or a
machine-readable JSON report.

The project was built to practise the same first-line checks commonly used
when investigating website availability, domain, redirect, and TLS issues.

## What it checks

- DNS resolution and returned IP addresses
- HTTPS status code and response time
- Redirect chain and final URL
- TLS certificate issuer and remaining validity
- Clear failure stage for input, DNS, HTTPS, or TLS errors
- Optional JSON output for saving and sharing reports

## Requirements

- Node.js 20 or newer
- Network access to the target website

No third-party runtime dependencies are required.

## Run locally

```bash
git clone https://github.com/MichStacks/website-health-checker.git
cd website-health-checker
node src/cli.js example.com
```

Expected output:

```text
Website Health Report
=====================
Target:  https://example.com/

DNS:     OK (104.20.23.154, 172.66.147.243)
HTTPS:   200 in 166 ms
TLS:     OK (35 days remaining, issuer: SSL Corporation)

Result: HEALTHY
```

Response times, IP addresses, certificate details, and validity periods change
over time.

## JSON output

Print JSON directly:

```bash
node src/cli.js example.com --json
```

Save a report:

```bash
mkdir -p reports
node src/cli.js example.com --output reports/example.json
```

The `reports/` directory is ignored by Git to avoid committing generated
diagnostic data accidentally.

## Tests

```bash
npm test
npm run lint
```

The automated tests use injected network adapters, so they are deterministic
and do not require internet access. GitHub Actions runs the syntax checks and
test suite on every push and pull request.

## Project structure

```text
website-health-checker/
├── src/
│   ├── cli.js             # Command-line interface and report formatting
│   ├── health-checker.js  # Validation, redirect handling, and report logic
│   └── network.js         # DNS, HTTPS, and TLS operations
├── test/
│   └── health-checker.test.js
└── .github/workflows/ci.yml
```

## Design decisions

- HTTPS-only checks prevent a successful plain-HTTP response from hiding a
  missing or invalid TLS configuration.
- Redirects are capped at five to prevent loops.
- DNS failures stop later checks because the host cannot be contacted.
- HTTPS and TLS results remain separate to make the failing layer easier to
  identify.
- Node's built-in modules keep the tool small and auditable.

## Current limitations

- Checks TCP port 443 only.
- Does not inspect page content or JavaScript execution.
- Uses the resolver configured on the machine running the command.
- Does not yet provide retry logic or historical monitoring.

## Possible improvements

- Configurable timeout and redirect limit
- IPv4/IPv6 selection
- HTTP response headers and security-header checks
- Batch checks from a file
- Historical reports and uptime trends

## License

MIT
