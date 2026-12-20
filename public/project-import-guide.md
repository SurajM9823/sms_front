# Project Excel and CSV import guide

Use **Projects → Export / CSV** for an editable export, or **Import → Download Excel template** for a blank workbook. The grouped report is for reading and printing; use the editable export to update records.

Every upload is one transaction. Any invalid row or saving failure rolls back **all** project changes, new customers, employees, designations, project types, phases, contacts, work assignments, custom form answers, and audit entries. The error list identifies the spreadsheet row. Nothing is partially imported.

## Create and update

- `Action`: `create` (default) or `update`.
- Create: enter `Project name` and either an existing `Customer ID` or `Customer mobile`. To create a missing customer, include `Customer name` and a valid Nepal mobile. `+977` prefixes are accepted. Existing customer details are not overwritten.
- Update: use `Action=update` and `Project ID`. Editable exports include `Updated at`; keep it to detect changes since export. Export again if the project changed.
- `Branch` accepts a name or code; `Branch ID` is also supported. For new rows without a branch, the customer's accessible branch or your sole accessible branch is used. Otherwise a branch must be supplied.
- Existing projects are never guessed from similar names. Duplicate rows are rejected.
- Missing columns preserve existing values on update. A blank cell clears an optional field. For a partial update, remove columns you do not wish to change.
- `Organization`, `Created at`, `Created by`, and `Attachments (read only)` are reference information. They do not change ownership, history, or binary files. Organization and all record IDs must belong to your accessible workspace.

## Project fields

`Project type` and `Phase` can contain custom text. Missing names are created automatically; inactive entries cause an error. Examples: `Residence`, `Resort`, `Plaster work on going`.

`Status` must be `Planned`, `Active`, `On Hold`, `Completed`, or `Cancelled` (case insensitive). Common equivalents `ongoing`, `in progress`, and `Talk on going` map to `Active`, with the original text kept in Notes and a warning displayed. Arbitrary progress descriptions belong in **Phase**, not Status.

Other fields: `Site address`, `Estimated value`, `Currency`, `Expected completion` (or `Deadline`), `Notes`, `Inquiry ID`. Dates use `YYYY-MM-DD`; numeric Excel dates are also accepted. Quantities may be free text. Invalid amounts, dates, mobile numbers, and email addresses are rejected.

## Multiple expected items

Option 1 — put a JSON array in **Expected items (JSON)**:

```json
[{"name":"Interior design","quantity":"4","unit":"BHK"},{"name":"Plot","quantity":"1200","unit":"sq ft"}]
```

Option 2 — add columns **Expected name 1**, **Expected quantity 1**, **Expected unit 1**, then repeat with `2`, `3`, etc. Do not supply both a non-empty JSON array and numbered items. Each item needs all three values. Up to 100 items are supported.

Legacy **Expected quantity** and **Quantity unit** columns still work. A combined value such as `4BHK` can supply its own unit. A bare number such as `120` needs a unit column; the importer does not invent one. The item array takes precedence in reports if both legacy and new fields are populated.

## Multiple interested items

**Interested items (JSON)** (also accepts the heading `Interested items`):

```json
["Tiles","Marble","Custom, interiors"]
```

Or separate names with a vertical bar: `Tiles|Marble|Custom interiors`. Use JSON when a category itself contains a comma, vertical bar, or line break. Custom names are saved with the project and appear in category suggestions.

## Employees

Use **Assigned employee ID** for an existing project employee, or **Assigned employee** for a name. Optional identity/details: **Employee code**, **Employee email**, **Employee phone**, **Employee designation**.

Missing named employees are created in the selected branch with the specified designation (default: `Imported employee`). Imported accounts have no usable login password and no management role. Existing employees are not renamed or reassigned to another branch. Ambiguous names/codes/emails require an ID; inactive or inaccessible IDs are rejected. Leave ID empty when creating a new employee.

## Company, consultant, contractor and other contacts

**Contacts (JSON)** supports multiple contacts, even for the same role:

```json
[{"role":"Company","name":"Example Ltd","organization_name":"Example Group","mobile":"9800000001","email":"contact@example.com","address":"Kathmandu","notes":"Billing contact"},{"role":"Consultant","name":"Design consultant"}]
```

Allowed roles: `Company`, `Consultant`, `Contractor`, `Owner`, `Other`. A name is required for each contact. The supplied array replaces the contact list; blank/`[]` clears it. To preserve contacts during a partial update, omit the column.

Alternatively use flat columns such as **Company Name**, **Company Organization**, **Company Address**, **Company Phone**, **Company Email**, **Company Notes**, and the equivalent Consultant/Contractor/Owner/Other columns. Omit Contacts (JSON) when using these. Flat columns update the supplied roles.

## Custom forms

Use **Custom forms (JSON)** for one or more submissions to existing published **project** forms:

```json
[{"form":"Finish survey","values":{"finish":"Matte","rooms":"4"}}]
```

`form_id` can replace `form`. Keys inside `values` must be the form's field keys, not display labels. Option fields use their stored option values; multiselects use arrays; booleans use `true`/`false`. Required fields and every field type are validated using the normal form rules. Custom form definitions and options are not created by spreadsheet import.

Editable exports include submission `id`, `form_id`, `form_version_id`, and `revision`. Keep these to update an existing submission and detect concurrent changes. Removing an entry or using `[]` does not delete an existing submission. File/image answers reference already uploaded files belonging to that form, branch, and submission; spreadsheets cannot upload binary files or attach another record's files.

## Multiple employees on project work

Use **Work assignments (JSON)** for tasks/visits and their teams:

```json
[{"title":"Joint measurement","work_type":"Site visit","priority":"Medium","due_at":"2030-01-15T10:00:00+05:45","assigned_employees":["Site engineer","Architect"],"instructions":"Measure the kitchen"}]
```

The first employee is the lead. Each name may also be an object such as `{"id":12}` or `{"name":"New engineer","designation":"Engineer","code":"ENG-12"}`. Missing named employees are created. Teams must be in the project's branch. Use valid work types from the work form.

Editable exports include work `id` and `version` to update assignments without duplicating them. Keep these fields. Work status, submitted outcomes, and approval history are preserved; workflow approval/completion still happens on the work page. `[]` does not delete tasks. Projects with linked work or forms cannot move to another branch through this import.

## File format and troubleshooting

- Excel `.xlsx` and UTF-8 CSV are supported, up to 10 MB / 5,000 project rows per upload. The first worksheet is imported. Do not upload the grouped report.
- Use the downloaded templates. Headings must be unique. Unknown headings are rejected so data is never silently ignored.
- In CSV, a cell containing commas or JSON must be CSV-quoted; Excel handles this when saving as CSV. Prefer XLSX to edit complex rows.
- Paste formula results as values before uploading. Excel error cells are rejected.
- “Customer mobile was not found”: add **Customer name**, correct the mobile, or use an existing customer ID.
- “Add a unit”: enter **Quantity unit**, or use the three expected item columns with a unit for each row.
- “Changed after export”: download a fresh editable export before updating.
- If any row fails, fix the listed rows and upload the whole file again; the failed upload saved no changes.

Long Excel cells are split into columns marked `(continued 2)`, `(continued 3)`, etc. Keep all parts when re-importing; they are joined automatically without losing text. The reading report uses consecutive project groups if a value exceeds Excel's cell limit.
