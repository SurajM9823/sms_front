import React, { useEffect, useState } from "react";
import { get, mutate, OrganizationAccessResponse, ORGANIZATION_ACCESS_PERMISSIONS } from "../api/workspace";
import { SearchSelect } from "../components/ui/SearchSelect";
import { useAuth } from "../context/AuthContext";
import { OrganizationOptions } from "../components/OrganizationSwitcher";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";
import {
  Notice,
  LiveTable,
  FilterCard,
  ExportActions,
  ServerPagination,
  TextField,
  filterControlClass,
  useDirectory,
} from "../components/WorkspaceUI";

interface Summary {
  id: number;
  name: string;
  group: string;
  branches: number;
  employees: number;
  customers: number;
  inquiries: number;
  projects: number;
  work: number;
  sms: number;
  sales_count: number;
  sales_total: string;
}
interface RecordRow {
  id: number;
  organization_id: number;
  organization: string;
  branch: string;
  name: string;
  contact: string;
  status: string;
  amount: string;
  date: string;
  url: string;
}
interface GroupMember {id: number; user_id: number; username: string; name: string}
const kinds = [
  ["sales", "Sales"],
  ["customers", "Customers"],
  ["inquiries", "Inquiries"],
  ["projects", "Projects"],
  ["work", "Tasks & site visits"],
  ["employees", "Employees"],
  ["sms", "SMS"],
  ["visits", "Customer visits"],
  ["daily", "Daily reports"],
  ["field", "Field reports"],
];

export function OrganizationsPage() {
  const { user, selectOrganization } = useAuth();
  const [options, setOptions] = useState<OrganizationOptions>({
    organizations: [],
    groups: [],
    can_create_group: false,
  });
  const [summary, setSummary] = useState<Summary[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [filters, setFilters] = useState({
    group: "all",
    organization: "all",
    branch: "all",
    kind: "sales",
    search: "",
    status: "all",
    sort: "date_desc",
    from: "",
    to: "",
  });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);
  const directory = useDirectory<RecordRow>("groups/records", {
    ...filters,
    page,
    page_size: size,
  });
  const [mode, setMode] = useState<
    "" | "group" | "organization" | "link" | "access" | "group-members"
  >("");
  const [draft, setDraft] = useState({
    name: "",
    group: "",
    organization: "",
    userId: "",
    action: "permission" as "member" | "branch_member" | "permission",
    permission: "view_organization",
    branch: "",
  });
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [accessUserSearch, setAccessUserSearch] = useState("");
  const [accessUserOptions, setAccessUserOptions] = useState<{id: number; username: string; name: string; email: string}[]>([]);
  const [accessData, setAccessData] = useState<OrganizationAccessResponse>({
    organization_members: [],
    branch_members: [],
    permissions: [],
  });
  const managed = options.groups.filter((g) => g.can_manage);
  const accessOrganization = options.organizations.find((o) => String(o.id) === draft.organization);
  const manageableAccessBranches = accessOrganization?.manageable_access_branches || [];
  const isAccessOwner = accessOrganization?.is_owner === true;
  const allowedAccessPermissions = isAccessOwner
    ? ORGANIZATION_ACCESS_PERMISSIONS
    : ORGANIZATION_ACCESS_PERMISSIONS.filter(([value]) => !!draft.branch && (accessOrganization?.delegable_permissions_by_branch?.[draft.branch] || []).includes(value));
  const organizations = options.organizations.filter(
    (o) => filters.group === "all" || String(o.group_id) === filters.group,
  );
  const branches = organizations
    .filter(
      (o) =>
        filters.organization === "all" || String(o.id) === filters.organization,
    )
    .flatMap((o) =>
      o.branches.map((b) => ({ ...b, name: `${o.name} / ${b.name}` })),
    );
  function filter(key: string, value: string) {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === "group"
        ? { organization: "all", branch: "all" }
        : key === "organization"
          ? { branch: "all" }
          : {}),
    }));
    setPage(1);
  }
  useEffect(() => {
    const controller = new AbortController();
    get<OrganizationOptions>("organizations", {}, controller.signal)
      .then(setOptions)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    get<{ results: Summary[] }>(
      "groups/overview",
      {
        group: filters.group,
        organization: filters.organization,
        branch: filters.branch,
        from: filters.from,
        to: filters.to,
      },
      controller.signal,
    )
      .then((data) => {
        setSummary(data.results);
        setError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setSummary([]);
          setError(e.message);
        }
      });
    return () => controller.abort();
  }, [
    filters.group,
    filters.organization,
    filters.branch,
    filters.from,
    filters.to,
    revision,
  ]);
  useEffect(() => {
    if (mode !== "group-members" || !draft.group) return;
    const controller = new AbortController();
    get<{members: GroupMember[]}>(`groups/${draft.group}/memberships`, {}, controller.signal)
      .then((data) => setGroupMembers(data.members))
      .catch((e) => {if (!controller.signal.aborted) setError(e.message);});
    return () => controller.abort();
  }, [mode, draft.group, revision]);
  useEffect(() => {
    if (mode !== "access" || !draft.organization) return;
    const controller = new AbortController();
    get<OrganizationAccessResponse>(
      `organizations/${draft.organization}/access`,
      {},
      controller.signal,
    )
      .then(setAccessData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [mode, draft.organization, revision]);
  useEffect(() => {
    if (mode !== "access" || !draft.organization || accessUserSearch.trim().length < 2) {
      setAccessUserOptions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      get<{results: typeof accessUserOptions}>(`organizations/${draft.organization}/access/users`, {q: accessUserSearch.trim()}, controller.signal)
        .then((data) => setAccessUserOptions(data.results))
        .catch((e) => {if (!controller.signal.aborted) setError(e.message);});
    }, 250);
    return () => {window.clearTimeout(timer); controller.abort();};
  }, [mode, draft.organization, accessUserSearch]);
  function open(next: typeof mode) {
    setMode(next);
    setError("");
    setAccessUserSearch("");
    setAccessUserOptions([]);
    setDraft({
      name: "",
      group: String(managed[0]?.id || ""),
      organization:
        next === "group" ? String(user?.organization?.id || "") : "",
      userId: "",
      username: "",
      action: "permission",
      permission: "view_organization",
      branch: "",
    });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "group")
        await mutate("groups", {
          name: draft.name,
          organization: Number(draft.organization),
        });
      if (mode === "organization")
        await mutate(`groups/${draft.group}/organizations`, {
          name: draft.name,
        });
      if (mode === "link")
        await mutate(`groups/${draft.group}/organizations`, {
          organization: Number(draft.organization),
        });
      if (mode === "group-members")
        await mutate(`groups/${draft.group}/memberships`, {username: draft.username});
      if (mode === "access")
        await mutate(`organizations/${draft.organization}/access`, {
          action: draft.action,
          user: Number(draft.userId),
          ...(draft.action === "permission" ? { permission: draft.permission } : {}),
          ...(draft.branch ? { branch: Number(draft.branch) } : {}),
        });
      setRevision((v) => v + 1);
      if (mode !== "access") setMode("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke(action: "member" | "branch_member" | "permission", id: number, userId: number, branchId?: number) {
    if (!draft.organization) return;
    setBusy(true);
    setError("");
    try {
      await mutate(`organizations/${draft.organization}/access`, {
        action,
        id,
        user: userId,
        ...(branchId ? { branch: branchId } : {}),
      }, "DELETE");
      setRevision((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revokeGroupMember(row: GroupMember) {
    setBusy(true); setError("");
    try {
      await mutate(`groups/${draft.group}/memberships`, {id: row.id}, "DELETE");
      setRevision((v) => v + 1);
    } catch (e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }
  async function enter(id: number, path = "/dashboard") {
    setBusy(true);
    setError("");
    try {
      await selectOrganization(id, path);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const selected =
    filters.organization !== "all" ? Number(filters.organization) : null;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Company Group"
        actions={
          <>
            {options.can_create_group && (
              <Button size="sm" onClick={() => open("group")}>
                Create group
              </Button>
            )}
            {managed.length > 0 && (
              <>
                <Button size="sm" onClick={() => open("organization")}>
                  Add organization
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => open("link")}
                >
                  Link organization
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => open("group-members")}
                >
                  Manage group membership
                </Button>
              </>
            )}
            {options.organizations.some((o) => o.can_manage_access) && (
              <Button size="sm" variant="secondary" onClick={() => open("access")}>
                Manage access
              </Button>
            )}
          </>
        }
      />
      <Notice error={!mode ? error : ""} />
      <FilterCard
        summary={
          <>
            <span>
              Organizations: <strong>{summary.length}</strong>
            </span>
            <span>
              Branches:{" "}
              <strong>{summary.reduce((n, r) => n + r.branches, 0)}</strong>
            </span>
            <span>
              Employees:{" "}
              <strong>{summary.reduce((n, r) => n + r.employees, 0)}</strong>
            </span>
            <span>
              Sales · NPR:{" "}
              <strong>
                {summary
                  .reduce((n, r) => n + Number(r.sales_total), 0)
                  .toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
              </strong>
            </span>
          </>
        }
      >
        <label>
          Group{" "}
          <select
            aria-label="Group filter"
            className={filterControlClass}
            value={filters.group}
            onChange={(e) => filter("group", e.target.value)}
          >
            <option value="all">All groups</option>
            {options.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Organization{" "}
          <select
            aria-label="Organization filter"
            className={filterControlClass}
            value={filters.organization}
            onChange={(e) => filter("organization", e.target.value)}
          >
            <option value="all">All organizations</option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From{" "}
          <input
            aria-label="From date"
            type="date"
            className={filterControlClass}
            value={filters.from}
            onChange={(e) => filter("from", e.target.value)}
          />
        </label>
        <label>
          To{" "}
          <input
            aria-label="To date"
            type="date"
            className={filterControlClass}
            value={filters.to}
            onChange={(e) => filter("to", e.target.value)}
          />
        </label>
      </FilterCard>
      <LiveTable
        rows={summary}
        loading={false}
        error=""
        columns={[
          {
            label: "Organization",
            cell: (r) => (
              <button
                className="text-blue-800 underline"
                disabled={busy}
                onClick={() => void enter(r.id)}
              >
                {r.name}
              </button>
            ),
          },
          { label: "Group", cell: (r) => r.group || "Independent" },
          {
            label: "Customers",
            cell: (r) => (
              <button
                onClick={() => {
                  filter("organization", String(r.id));
                  filter("kind", "customers");
                }}
              >
                {r.customers}
              </button>
            ),
          },
          {
            label: "Inquiries",
            cell: (r) => (
              <button
                onClick={() => {
                  filter("organization", String(r.id));
                  filter("kind", "inquiries");
                }}
              >
                {r.inquiries}
              </button>
            ),
          },
          {
            label: "Projects",
            cell: (r) => (
              <button
                onClick={() => {
                  filter("organization", String(r.id));
                  filter("kind", "projects");
                }}
              >
                {r.projects}
              </button>
            ),
          },
          {
            label: "Sales · NPR",
            cell: (r) => (
              <button
                onClick={() => {
                  filter("organization", String(r.id));
                  filter("kind", "sales");
                }}
              >
                {Number(r.sales_total).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </button>
            ),
          },
        ]}
      />
      <FilterCard
        summary={
          <span>
            Records: <strong>{directory.data.count}</strong>
          </span>
        }
      >
        <label>
          Records{" "}
          <select
            aria-label="Record type"
            className={filterControlClass}
            value={filters.kind}
            onChange={(e) => {
              filter("kind", e.target.value);
              filter("status", "all");
            }}
          >
            {kinds.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Branch{" "}
          <select
            aria-label="Branch filter"
            className={filterControlClass}
            value={filters.branch}
            onChange={(e) => filter("branch", e.target.value)}
          >
            <option value="all">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Search records"
          placeholder="Search records"
          className={filterControlClass}
          value={filters.search}
          onChange={(e) => filter("search", e.target.value)}
        />
        <input
          aria-label="Status filter"
          placeholder="Status"
          className={filterControlClass}
          value={filters.status === "all" ? "" : filters.status}
          onChange={(e) => filter("status", e.target.value || "all")}
        />
        <label>
          Sort{" "}
          <select
            aria-label="Sort records"
            className={filterControlClass}
            value={filters.sort}
            onChange={(e) => filter("sort", e.target.value)}
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="organization">Organization</option>
            <option value="name">Record name</option>
            <option value="amount_desc">Highest amount</option>
          </select>
        </label>
        <ExportActions
          path="groups/records"
          query={filters}
          disabled={directory.loading}
        />
        {selected && !user?.read_only && (
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              void enter(
                selected,
                filters.kind === "inquiries"
                  ? "/inquiries"
                  : filters.kind === "sms"
                    ? "/sms/campaigns"
                    : filters.kind === "work"
                      ? "/work"
                      : filters.kind === "daily"
                        ? "/employees/daily"
                        : filters.kind === "field"
                          ? "/employees/field"
                          : filters.kind === "visits"
                            ? "/reports/visits"
                            : `/${filters.kind}`,
              )
            }
          >
            Open {kinds.find((k) => k[0] === filters.kind)?.[1]}
          </Button>
        )}
      </FilterCard>
      <LiveTable
        rows={directory.data.results}
        loading={directory.loading}
        error={directory.error}
        columns={[
          { label: "Organization", cell: (r) => r.organization },
          { label: "Branch", cell: (r) => r.branch || "—" },
          {
            label: "Record",
            cell: (r) => (
              <button
                className="text-blue-800 underline text-left"
                disabled={busy}
                onClick={() => void enter(r.organization_id, r.url)}
              >
                {r.name || `#${r.id}`}
              </button>
            ),
          },
          { label: "Customer / contact", cell: (r) => r.contact },
          { label: "Status", cell: (r) => r.status },
          { label: "Amount · NPR", cell: (r) => r.amount },
          { label: "Date", cell: (r) => r.date },
        ]}
      />
      <ServerPagination
        data={directory.data}
        setPage={setPage}
        setSize={(value) => {
          setSize(value);
          setPage(1);
        }}
      />
      <Modal
        open={!!mode}
        onClose={() => !busy && setMode("")}
        title={
          mode === "group"
            ? "Create company group"
            : mode === "organization"
              ? "Add organization"
              : mode === "link"
                ? "Link existing organization"
                : mode === "group-members"
                  ? "Manage group membership"
                  : "Manage organization access"
        }
      >
        <form className="space-y-4" onSubmit={save}>
          <Notice error={error} />
          {mode !== "group" && mode !== "access" && (
            <label className="block">
              Group
              <select
                required
                aria-label="Access group"
                className="block border rounded p-2 w-full"
                value={draft.group}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    group: e.target.value,
                    organization: "",
                    branch: "",
                  })
                }
              >
                <option value="">Choose group</option>
                {managed.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(mode === "group" || mode === "organization") && (
            <TextField
              label="Name"
              value={draft.name}
              onChange={(name) => setDraft({ ...draft, name })}
              required
            />
          )}
          {(mode === "group" || mode === "link" || mode === "access") && (
            <label className="block">
              Organization
              <select
                aria-label="Access organization"
                required={mode !== "access"}
                className="block border rounded p-2 w-full"
                value={draft.organization}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    organization: e.target.value,
                    branch: "",
                  })
                }
              >
                <option value="">
                  Choose organization
                </option>
                {options.organizations
                  .filter((o) =>
                    mode === "access"
                      ? ["admin", "delegated"].includes(o.access_role)
                      : !o.group_id && o.access_role === "admin",
                  )
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {mode === "group-members" && (
            <>
              <TextField label="Existing account username" value={draft.username} onChange={(username) => setDraft({...draft, username})} required />
              <div className="space-y-2 text-sm">
                {groupMembers.map((row) => <div key={row.id} className="flex justify-between gap-2"><span>{row.name} · {row.username}</span><button type="button" disabled={busy} className="text-red-700" onClick={() => void revokeGroupMember(row)}>Remove</button></div>)}
              </div>
            </>
          )}
          {mode === "access" && draft.organization && (
            <>
              <SearchSelect
                label="User"
                value={draft.userId}
                onChange={(userId) => setDraft({ ...draft, userId })}
                onSearchChange={setAccessUserSearch}
                options={accessUserOptions.map((item) => ({id: item.id, name: `${item.name} (@${item.username})`, detail: item.email}))}
                required
              />
              <label className="block">
                Relationship or permission
                <select
                  aria-label="Access action"
                  className="block border rounded p-2 w-full"
                  value={draft.action}
                  onChange={(e) => setDraft({ ...draft, action: e.target.value as typeof draft.action, branch: "" })}
                >
                  <option value="permission">Grant permission</option>
                  {accessOrganization?.can_manage_org_access && <option value="member">Organization membership</option>}
                  <option value="branch_member">Branch membership</option>
                </select>
              </label>
              {draft.action === "permission" && <label className="block">
                Permission
                <select
                  aria-label="Access permission"
                  className="block border rounded p-2 w-full"
                  required
                  value={allowedAccessPermissions.some(([value]) => value === draft.permission) ? draft.permission : ""}
                  onChange={(e) => setDraft({ ...draft, permission: e.target.value })}
                >
                  <option value="" disabled>Choose permission</option>
                  {allowedAccessPermissions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>}
              {draft.action === "permission" && <label className="block">
                Permission scope
                <select
                  aria-label="Permission branch"
                  className="block border rounded p-2 w-full"
                  value={draft.branch}
                  onChange={(e) => setDraft({ ...draft, branch: e.target.value })}
                  required={!isAccessOwner}
                >
                  {isAccessOwner && <option value="">Entire organization</option>}
                  {!isAccessOwner && <option value="" disabled>Choose a branch</option>}
                  {manageableAccessBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>}
              {draft.action === "branch_member" && <label className="block">
                Branch membership
                <select
                  required
                  aria-label="Membership branch"
                  className="block border rounded p-2 w-full"
                  value={draft.branch}
                  onChange={(e) => setDraft({ ...draft, branch: e.target.value })}
                >
                  <option value="">Choose branch</option>
                  {manageableAccessBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>}
              <div className="space-y-2 text-sm">
                <h3 className="font-semibold">Organization members</h3>
                {accessData.organization_members.map((row) => <div key={`om-${row.id}`} className="flex justify-between gap-2"><span>{row.user__username}</span><button type="button" disabled={busy} className="text-red-700" onClick={() => void revoke("member", row.id, row.user_id)}>Remove</button></div>)}
                <h3 className="font-semibold">Branch members</h3>
                {accessData.branch_members.map((row) => <div key={`bm-${row.memberships__id}`} className="flex justify-between gap-2"><span>{row.memberships__user__username} · {row.name}</span><button type="button" disabled={busy} className="text-red-700" onClick={() => void revoke("branch_member", row.memberships__id, row.memberships__user_id, row.id)}>Remove</button></div>)}
                <h3 className="font-semibold">Permission grants</h3>
                {accessData.permissions.map((row) => <div key={`pg-${row.id}`} className="flex justify-between gap-2"><span>{row.user__username} · {row.permission} · {row.branch_id ? (manageableAccessBranches.find((b) => b.id === row.branch_id)?.name || `Branch #${row.branch_id}`) : "Organization"}</span>{(isAccessOwner || row.branch_id !== null) && <button type="button" disabled={busy} className="text-red-700" onClick={() => void revoke("permission", row.id, row.user_id, row.branch_id || undefined)}>Remove</button>}</div>)}
              </div>
            </>
          )}
          <Button type="submit" disabled={busy || (mode === "access" && (!draft.userId || (draft.action === "member" && !accessOrganization?.can_manage_org_access) || (draft.action === "branch_member" && !draft.branch) || (draft.action === "permission" && (!allowedAccessPermissions.some(([value]) => value === draft.permission) || (!isAccessOwner && !draft.branch)))))}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
