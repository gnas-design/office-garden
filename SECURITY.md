# Security policy

Please report vulnerabilities privately through **GitHub Security Advisories** ("Security" tab, "Report a vulnerability"). Do not open public issues for security problems.

Include what you found, steps to reproduce, and the impact. We will acknowledge as soon as we can and credit you if you wish.

Areas of most interest: login and sessions (`convex/auth*.js`), relay tickets and Worker secrets (`relay/`, `pet-worker/`), admin-only functions, and anything that could drain free-tier quotas.

Never include real credentials or secrets in a report.

## Running your own instance

- Set `INVITE_CODE` on Convex (`npm run setup` does it) and create the admin password right after the first deploy.
- Only approve a password-reset request after confirming directly with that person (in person or by a call).
- The local server (`npm start`) listens on `127.0.0.1` only; set `HOST=0.0.0.0` only on a trusted network.
- Keep `team.config.json`, `.env*` and `wrangler.jsonc` files out of git (they are in `.gitignore`).
