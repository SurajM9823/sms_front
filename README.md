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

## Branches, employees and reports

Branches, employees, birthday directories, daily reports, field reports and missing required daily-report views are backed by Django under `/api/workspace/`. Server permissions control visible management actions. Organization owners manage every branch within their organization. Branch administrators manage employees within their assigned branch only; ordinary branch users have read-only directories and may submit/edit their own work reports. A custom role name never grants organization ownership.

Branch and employee lists use server-side search/filtering and pagination. Excel/CSV exports and Print / Save as PDF include all filtered rows, not just the displayed page, under the same server scope. Every employee is attached to a branch through a required user account. Creating an employee creates that login automatically, or links an existing unlinked account in the same branch. Employee deactivation disables the account; branch deactivation prevents branch-user access. Saved role/designation selectors allow searching and adding custom values.

The frontend requires backend migrations `0003` and `0004` and the new workspace endpoints. Deploy/migrate the backend first, then rebuild this frontend. See the backend `WORKSPACE_API.md` for payloads and filters. Birthday directories do not send SMS; missing daily-report views use calendar dates without organization holiday exceptions.

Customer, sales, SMS and other unconnected pages still use browser-local data and simulated SMS. Earlier browser-local demo records are not automatically imported into the backend.

Employee transfers do not move report history: reports retain the branch recorded at submission. A destination branch cannot read reports from the employee's previous branch.


## SMS settings

Settings opens SMS Gateway by default. Company Profile and User Management have been removed; organization details come from Django. Roles & Permissions and General & Holidays remain unchanged.

Sparrow configuration is stored per organization in Django. Only the organization owner can save/remove its encrypted API token, check credits, send a real test message and view test history. Branch users have read-only configuration visibility. Blank token input preserves the existing secret; removal disables the gateway. Tokens never appear in API responses or browser storage.

Deploy backend migration 0005 and its new cryptography dependency before this frontend. Configure your approved sender ID and token, save, then check credits. Test messages consume Sparrow credits and are reported as Queued rather than Delivered. No real SMS is sent by automated tests. Bulk SMS and automations remain separate demo features. See the backend SMS_SETTINGS.md for endpoint and key-management details.

## Page URLs and refresh

Navigation uses browser history and restores the current page from its URL after refresh or sign-in. Primary routes are `/dashboard`, `/customers`, `/inquiries`, `/follow-ups`, `/sales`, `/projects`, `/project-reports`, `/employees`, `/branches`, `/reports`, `/sms`, `/profile`, and `/settings`. Project details use `/projects/:id`; customer details use `/customers/:id` with optional profile tabs such as `/customers/:id/activities`. Employee, SMS, report and settings tabs also have paths, for example `/employees/daily`, `/sms/history`, `/reports/sales`, and `/settings/roles`. Browser Back/Forward and opening sidebar links in a new tab are supported. Unknown paths show a missing-page message.

The web server must serve `index.html` for frontend paths while keeping `/api/` proxied to Django. The supplied `sms_back/deploy/nginx.conf` already includes this fallback (`try_files $uri $uri/ /index.html`). Vite development/preview also supports these page URLs. Deploy a rebuilt frontend to enable the routes on the hosted app.

## Work/site visits and live SMS workflows

`/work` and `/work/:id` provide linked visits/tasks/project issues, submission/review/correction/reassignment history and protected photo/PDF uploads. `/site-visits` reports actual visits from CRM activities and work submissions, with filtered exports. Customers, inquiries and projects link into work creation.

SMS Management now uses saved backend rules/templates, owner-only manual/scheduled messages, persistent history and quiet-hour settings. Tabs include `/sms/automation`, `/sms/templates`, `/sms/history`, `/sms/schedule` and `/sms/gateway`; `/reports/sms` uses the persistent message history. Configure and enable desired rules after deploying migrations through 0018. The Linux server needs the supplied SMS worker timer for sending while browsers are closed. See [Change 10](../sms_back/docs/requirements/DEPLOYMENT_CHECK_10.md) for installation, access rules, timing definitions and limitations.

## Inquiry and sale selections

Inquiry registration and Record Sale use searchable multi-select employees and products/categories. Inline custom categories persist in one organization catalog shared by both forms. Lists/details show the complete selections. Changing branch clears employee selections; failed saves retain selections and retry references. Deploy backend migrations through 0020 first. See [Change 11](../sms_back/docs/requirements/DEPLOYMENT_CHECK_11.md).

## Bulk campaign sending

The existing `/sms/campaigns` form now supports selected recipients, all customers, all employees or everyone, with an optional branch filter and recipient-count preview. The compact queue panel shows token/gateway readiness, scheduler status, batch progress and pause controls. History supports campaign filtering, bulk cancellation and safe failed-message retries, with five-second refresh. Apply backend migration 0021 and restart the backend sender after deploying. See [Change 12](../sms_back/docs/requirements/DEPLOYMENT_CHECK_12.md).
