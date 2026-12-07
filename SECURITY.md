# Security Policy

## Reporting a vulnerability

Please do not publish exploitable security details in a public issue.

Report suspected vulnerabilities privately through GitHub's **Report a vulnerability** feature when it is enabled for this repository. Include affected components, reproduction steps, and potential impact.

## Security expectations

- Keep credentials in local environment variables or a secrets manager.
- Commit only safe placeholder values in `.env.example`.
- Validate and sanitise external API input.
- Apply rate limits and sensible timeouts to data-provider integrations.
- Avoid logging access tokens or sensitive personal information.
- Keep dependencies updated and review security advisories.
