# sms_front

React, TypeScript and Vite frontend for SMS. The source directory in this workspace is `sms_font`.

## Run locally

Use Node 24. Start Django in the sibling `sms_back` directory with `python manage.py runserver 127.0.0.1:8000`. Then, in this directory:

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and use an existing Django username/password. Vite proxies `/api` to Django. Copy `.env.example` to `.env.local` only if overrides are required. Use the same browser hostname consistently for session cookies and CSRF.

## Authentication

Before rendering the app, the frontend calls `GET /api/auth/me/` with session cookies. A JSON 401 displays the login page. A valid user restores the session and opens the dashboard. Network failures and unexpected HTML responses display an error with Retry instead of opening the dashboard. A valid existing Django session (including a session created through the Django management pages) intentionally skips login.

- `GET /api/auth/csrf/`: returns `{ "csrfToken": "..." }` and initializes the CSRF cookie.
- `POST /api/auth/login/`: JSON `{ "username": "...", "password": "..." }`, with `X-CSRFToken`; returns `{ "user": ... }` and sets the HttpOnly session cookie.
- `GET /api/auth/me/`: returns `{ "user": ... }`, or JSON 401 when signed out.
- `POST /api/auth/logout/`: uses a fresh CSRF token; invalidates the session and returns empty 204.

Every request includes cookies. The profile and current identity come from the backend. Passwords and session tokens are never stored in browser storage. The former demo account switcher is removed; cached demo accounts cannot sign in. All authenticated roles may open frontend pages for now; branch context is assigned by Django.

## Check and deploy

```sh
npm ci
npm run lint
npm test
npm run build
```

Serve the CONTENTS of `dist/` at https://sms.startupghar.com/ using the active Nginx web root (`/var/www/sms-front` in the supplied backend template). Keep `/api/` proxied to Django. Uploading source files without rebuilding does not update the browser app. If using a Git-connected host, configure the build command `npm run build` and output directory `dist`.

`VITE_API_BASE_URL` defaults to `/api`, resolving to https://sms.startupghar.com/api when served on that domain. A separate frontend origin requires explicit credentialed CORS, CSRF trusted origins and compatible cookies on the backend; the recommended setup is same-origin.

Deploy the backend JSON auth routes from `sms_back` as well. The HTML `/api/login/` route is not a substitute. In a private browser window, `/api/auth/me/` should return JSON 401, the homepage should show login, correct credentials should open the dashboard, refresh should retain the session, and Sign out should return to login. If a normal browser already has a valid Django session, opening the dashboard is expected.

The regression tests cover initial loading, cached demo identities, successful login/profile/logout, restored owner sessions, invalid credentials, failed logout, network errors and HTML fallbacks.

## Operational data

Only authentication/profile are integrated with Django. Other existing customer, sales, SMS and operational forms still use browser-local data and simulated SMS. Browser-local workspaces are separated by organization, branch and user ID, and start without seeded records. Use Django management pages for real branch/user creation until those APIs are implemented.
