# ledgiq-web

Ledgiq's landing page and app. Angular 21 (standalone components, signals) with PrimeNG 21 in the Company Portal look
(violet preset, portal.scss, brand palettes per company).

```sh
npm install
npm start          # http://localhost:4300, talks to ledgiq-backend on http://localhost:8090
npx ng build       # production build into dist/
```

Set `PRODUCTION_API` in `src/app/portal/portal.config.ts` and `DEMO_EMAIL` in `src/app/pages/landing/landing.ts`
before going live.

- `src/app/pages/landing`: the public page (no PrimeNG).
- `src/app/portal`: sign-in, the frame (`shell/`), and the pages: `dashboard`, `masters`, `vouchers`, `reports`, `admin`.
- Menus, the Ctrl+K command bar and every shortcut key come from `/api/auth/access`, so a new menu in the backend's
  `Menus.java` appears everywhere at once (`shortcuts.service.ts`, `shell/command-bar.ts`).
- The active company goes with every call as `X-Brand-Id` (`company.service.ts`, `auth.interceptor.ts`); switching it
  re-opens the page with that company's data and colours.
