@AGENTS.md

# Frontend (Next.js 16, App Router)

Next.js here is newer than training data: check `node_modules/next/dist/docs/` before using an API. Rules: `.claude/rules/frontend-architecture.md`, `frontend-security.md`.

## Layout
```
src/
  app/[lang]/          routes (root layout sets lang/dir); route files stay thin
  features/<feature>/  components/, server/ (data + actions), schemas.ts: feature code lives here
  components/ui/       shadcn/ui atoms only (npx shadcn@latest add …)
  components/          app composites built from components/ui (form-fields, page-layout, brand)
  i18n/                locales (ar default, RTL; en LTR) + dictionaries (server-only)
  lib/api/server.ts    the only backend client (server-only, zod-validated, no-store)
  lib/server-env.ts    server-only env; NEXT_PUBLIC_* is public
  proxy.ts             nonce CSP + locale redirect (not an auth boundary)
e2e/                   Playwright
```

## Commands
`npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` (Vitest) · `npm run build` · `npm run test:e2e` (needs a build; `PW_CHANNEL=chrome` on macOS 12)
