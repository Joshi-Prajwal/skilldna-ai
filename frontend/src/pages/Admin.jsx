import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../context/useAuth";
import AppHeader from "../layout/AppHeader";
import PageHeader from "../ui/PageHeader";
import Panel from "../ui/Panel";
import Card from "../ui/Card";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import DataTable from "../ui/DataTable";
import Menu from "../ui/Menu";
import { Modal } from "../ui/Dialog";
import EmptyState from "../ui/EmptyState";
import Skeleton, { SkeletonLines } from "../ui/Skeleton";
import { useToast } from "../ui/useToast";
import { formatDateTime } from "../lib/dates";

// Recharts is only downloaded when an admin opens this page.
const AdminCharts = lazy(() => import("../components/AdminCharts"));

const TABS = [
  { id: "users", label: "Users" },
  { id: "submissions", label: "Submissions" },
  { id: "activity", label: "Activity" },
];
const STATUSES = ["processed", "name_mismatch", "name_unverified", "failed", "duplicate", "superseded", "pending"];
const SOURCES = ["resume", "github", "linkedin", "certificate"];
const ACTIONS = [
  "register", "login_success", "login_failure", "upload", "report_view", "mock_start", "mock_finish",
  "interview_start", "interview_finish", "role_change", "admin_user_update", "delete",
];
const STATUS_TONE = { processed: "github", failed: "gap", name_mismatch: "gap", name_unverified: "gap" };
const INPUT = "rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink placeholder:text-ink-soft";

const when = (value) => formatDateTime(value);

function fileSize(bytes) {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* An address wraps after the @ before it wraps anywhere else. */
function Address({ user }) {
  const [name, domain] = user.email.split("@");
  return (
    <span className="break-words font-mono text-xs text-ink-soft">{name}@<wbr />{domain} · #{user.id}</span>
  );
}

/* A date and time that wraps between the two, never inside either. */
function When({ value }) {
  const [date, time] = when(value).split(", ");
  return (
    <span className="font-mono text-xs">
      <span className="whitespace-nowrap">{date}{time && ","}</span> {time && <span className="whitespace-nowrap">{time}</span>}
    </span>
  );
}

/* One paginated list: loads when its parameters change, and can be reloaded after a change. */
function useList(fetcher, params) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const key = JSON.stringify(params);
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    return fetcher(JSON.parse(key))
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((e) => setState({ data: null, loading: false, error: e.message || "Could not load this list." }));
  }, [fetcher, key]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

function Pager({ data, onPage }) {
  if (!data) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="font-mono text-xs text-ink-soft">
        Page {data.page} of {data.pages} · {data.total} total
      </p>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</Button>
        <Button variant="ghost" size="sm" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</Button>
      </div>
    </nav>
  );
}

/* Loading, error, empty and loaded states for a list, so every tab behaves the same way. */
function ListBody({ list, empty, onPage, children }) {
  if (list.loading && !list.data) return <SkeletonLines lines={6} />;
  if (list.error) {
    return (
      <EmptyState title="Could not load this list" body={list.error}
                  action={<Button variant="ghost" size="sm" onClick={list.reload}>Try again</Button>} />
    );
  }
  if (!list.data || list.data.items.length === 0) return <EmptyState title={empty.title} body={empty.body} />;
  return (
    <>
      <div className={`overflow-x-auto ${list.loading ? "opacity-60" : ""}`}>{children(list.data.items)}</div>
      <Pager data={list.data} onPage={onPage} />
    </>
  );
}

function Select({ label, value, onChange, options, all }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        <option value="">{all}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

function UserIdFilter({ value, onChange }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <span>User ID</span>
      <input aria-label="User ID" type="number" min="1" inputMode="numeric" value={value} placeholder="Any"
             onChange={(e) => onChange(e.target.value)} className={`${INPUT} w-28`} />
    </label>
  );
}

/* ── Users ───────────────────────────────────────────────────────── */

function UsersTab({ currentUserId, onChanged }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [params, setParams] = useState({ search: "", sort: "created_at", order: "desc", page: 1 });
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(null);
  const list = useList(api.adminUsers, params);

  const sortBy = (sort, order) => setParams((p) => ({
    ...p, sort, page: 1,
    order: order || (p.sort === sort ? (p.order === "asc" ? "desc" : "asc") : sort === "created_at" ? "desc" : "asc"),
  }));

  async function act(user, work, done) {
    setBusy(user.id);
    try {
      await work();
      toast.show(done, "success");
      setConfirming(null);
      await list.reload();
      onChanged();
    } catch (e) {
      toast.show(e.message || "That change did not go through.", "error");
    } finally {
      setBusy(null);
    }
  }

  const rowActions = (user) => [
    {
      key: "active", label: user.is_active ? "Disable" : "Enable", name: `${user.is_active ? "Disable" : "Enable"} ${user.name}`,
      onSelect: () => act(user, () => api.adminUpdateUser(user.id, { is_active: !user.is_active }),
                          `${user.name} was ${user.is_active ? "disabled" : "enabled"}.`),
    },
    {
      key: "role", label: user.role === "admin" ? "Remove admin" : "Make admin",
      name: `${user.role === "admin" ? "Remove admin from" : "Make admin"} ${user.name}`,
      onSelect: () => act(user, () => api.adminUpdateUser(user.id, { role: user.role === "admin" ? "user" : "admin" }),
                          `${user.name} is now ${user.role === "admin" ? "a regular user" : "an admin"}.`),
    },
    { key: "delete", label: "Delete", name: `Delete ${user.name}`, danger: true, onSelect: () => setConfirming(user) },
  ];

  const userColumns = [
    {
      key: "name", header: "User", primary: true, sortable: true, sortLabels: { asc: "Name A to Z", desc: "Name Z to A" },
      render: (user) => (
        <p className="break-words font-medium text-ink">{user.name}{user.id === currentUserId && <span className="text-ink-soft"> (you)</span>}</p>
      ),
    },
    {
      key: "email", header: "Email", sortable: true, sortLabels: { asc: "Email A to Z", desc: "Email Z to A" },
      render: (user) => <Address user={user} />,
    },
    {
      key: "role", header: "Role", sortable: true, sortLabels: { asc: "Admins first", desc: "Users first" },
      render: (user) => <Badge icon={user.role === "admin" ? "shield" : undefined}>{user.role}</Badge>,
    },
    {
      key: "is_active", header: "Status", sortable: true, sortLabels: { asc: "Disabled first", desc: "Active first" },
      render: (user) => <Badge tone={user.is_active ? "github" : "gap"}>{user.is_active ? "active" : "disabled"}</Badge>,
    },
    {
      key: "created_at", header: "Joined", sortable: true, sortLabels: { asc: "Oldest first", desc: "Newest first" },
      render: (user) => <When value={user.created_at} />,
    },
    { key: "last_login_at", header: "Last sign-in", render: (user) => <When value={user.last_login_at} /> },
    { key: "submissions", header: "Documents", render: (user) => <span className="font-mono text-xs">{user.submissions}</span> },
    {
      key: "actions", header: "Actions",
      render: (user) => {
        const self = user.id === currentUserId;
        return (
          <div>
            <Menu label={`Actions for ${user.name}`} items={rowActions(user)} disabled={self || busy === user.id} />
            {self && <p className="mt-1 max-w-40 text-xs text-ink-soft">You cannot change your own account here.</p>}
          </div>
        );
      },
    },
  ];

  return (
    <Panel title="Users" description="Search, disable or enable accounts, change roles, or delete a user and their data.">
      <form className="mb-4 flex flex-wrap items-center gap-3" role="search"
            onSubmit={(e) => { e.preventDefault(); setParams((p) => ({ ...p, search: draft.trim(), page: 1 })); }}>
        <input aria-label="Search users" type="search" value={draft} placeholder="Name or email"
               onChange={(e) => setDraft(e.target.value)} className={`${INPUT} min-w-[14rem] flex-1`} />
        <Button type="submit" size="sm">Search</Button>
      </form>

      <ListBody list={list} onPage={(page) => setParams((p) => ({ ...p, page }))}
                empty={{ title: "No users found", body: params.search ? "Try a different name or email." : "Nobody has signed up yet." }}>
        {(items) => (
          <DataTable label="Users" columns={userColumns} rows={items}
                     sort={{ key: params.sort, order: params.order }} onSort={sortBy} />
        )}
      </ListBody>

      <Modal open={confirming !== null} onClose={() => busy === null && setConfirming(null)}
             title={`Delete ${confirming?.name}?`}
             footer={(
               <>
                 <Button variant="ghost" size="sm" data-autofocus disabled={busy !== null} onClick={() => setConfirming(null)}>Cancel</Button>
                 <Button variant="danger" size="sm" disabled={busy !== null}
                         onClick={() => act(confirming, () => api.adminDeleteUser(confirming.id), `${confirming.name} was deleted.`)}>
                   Delete permanently
                 </Button>
               </>
             )}>
        <p className="text-sm">Delete this user, their data and their uploaded files? This cannot be undone.</p>
        <p className="mt-2 break-words font-mono text-xs text-ink-soft">{confirming?.email} · #{confirming?.id}</p>
      </Modal>
    </Panel>
  );
}

/* ── Submissions ─────────────────────────────────────────────────── */

function Person({ user }) {
  return (
    <div className="min-w-0">
      <p className="break-words text-ink">{user.name}</p>
      <p><Address user={user} /></p>
    </div>
  );
}

const SUBMISSION_COLUMNS = [
  { key: "created_at", header: "Uploaded", render: (item) => <span className="whitespace-nowrap font-mono text-xs">{when(item.created_at)}</span> },
  { key: "user", header: "User", render: (item) => <Person user={item.user} /> },
  { key: "source_type", header: "Source" },
  { key: "original_filename", header: "File", render: (item) => <span className="break-words">{item.original_filename || "—"}</span> },
  { key: "size_bytes", header: "Size", render: (item) => <span className="whitespace-nowrap font-mono text-xs">{fileSize(item.size_bytes)}</span> },
  { key: "status", header: "Status", render: (item) => <Badge tone={STATUS_TONE[item.status] || "neutral"}>{item.status}</Badge> },
  { key: "error_message", header: "Problem", render: (item) => <span className="text-xs text-ink-soft">{item.error_message || "—"}</span> },
];

function SubmissionsTab() {
  const [params, setParams] = useState({ status: "", source: "", user_id: "", page: 1 });
  const list = useList(api.adminSubmissions, params);
  const set = (key) => (value) => setParams((p) => ({ ...p, [key]: value, page: 1 }));
  const filtered = params.status || params.source || params.user_id;

  return (
    <Panel title="Submissions" description="Document details only. The text and contents of uploaded files are never shown here.">
      <div className="mb-4 flex flex-wrap items-center gap-3" role="search" aria-label="Filter submissions">
        <Select label="Status" value={params.status} onChange={set("status")} options={STATUSES} all="All statuses" />
        <Select label="Source" value={params.source} onChange={set("source")} options={SOURCES} all="All sources" />
        <UserIdFilter value={params.user_id} onChange={set("user_id")} />
      </div>
      <ListBody list={list} onPage={(page) => setParams((p) => ({ ...p, page }))}
                empty={{ title: "No submissions found", body: filtered ? "Nothing matches these filters." : "Nobody has uploaded anything yet." }}>
        {(items) => <DataTable label="Submissions" columns={SUBMISSION_COLUMNS} rows={items} />}
      </ListBody>
    </Panel>
  );
}

/* ── Activity ────────────────────────────────────────────────────── */

function describe(details) {
  if (!details || Object.keys(details).length === 0) return "—";
  return Object.entries(details)
    .map(([key, value]) => `${key}: ${typeof value === "object" && value !== null ? JSON.stringify(value) : value}`)
    .join(" · ");
}

const ACTIVITY_COLUMNS = [
  { key: "created_at", header: "When", render: (item) => <span className="whitespace-nowrap font-mono text-xs">{when(item.created_at)}</span> },
  { key: "user", header: "Who", render: (item) => (item.user ? <Person user={item.user} /> : <span className="text-ink-soft">Not signed in</span>) },
  { key: "action", header: "Action", render: (item) => <Badge tone={item.action === "delete" || item.action === "login_failure" ? "gap" : "neutral"}>{item.action}</Badge> },
  { key: "details", header: "Details", render: (item) => <span className="font-mono text-xs text-ink-soft [overflow-wrap:anywhere]">{describe(item.details)}</span> },
  { key: "ip", header: "IP", render: (item) => <span className="whitespace-nowrap font-mono text-xs">{item.ip || "—"}</span> },
];

function ActivityTab() {
  const [params, setParams] = useState({ action: "", user_id: "", page: 1 });
  const list = useList(api.adminActivity, params);
  const set = (key) => (value) => setParams((p) => ({ ...p, [key]: value, page: 1 }));
  const filtered = params.action || params.user_id;

  return (
    <Panel title="Activity" description="Sign-ins, uploads, practice sessions and every change an admin makes.">
      <div className="mb-4 flex flex-wrap items-center gap-3" role="search" aria-label="Filter activity">
        <Select label="Action" value={params.action} onChange={set("action")} options={ACTIONS} all="All actions" />
        <UserIdFilter value={params.user_id} onChange={set("user_id")} />
      </div>
      <ListBody list={list} onPage={(page) => setParams((p) => ({ ...p, page }))}
                empty={{ title: "No activity found", body: filtered ? "Nothing matches these filters." : "Nothing has been recorded yet." }}>
        {(items) => <DataTable label="Activity" columns={ACTIVITY_COLUMNS} rows={items} />}
      </ListBody>
    </Panel>
  );
}

/* ── Page ────────────────────────────────────────────────────────── */

function Tile({ label, value, note }) {
  return (
    <Card as="div" className="p-5">
      <p className="font-mono text-[11px] uppercase tracking-widest text-ink-soft">{label}</p>
      <p className="mt-2 font-display text-3xl font-medium text-ink">{value}</p>
      {note && <p className="mt-1 text-xs text-ink-soft">{note}</p>}
    </Card>
  );
}

function Overview({ stats }) {
  const status = stats.submissions.by_status;
  return (
    <section aria-label="Platform numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Tile label="Users" value={stats.users.total}
            note={`${stats.users.active} active · ${stats.users.disabled} disabled · ${stats.users.admins} ${stats.users.admins === 1 ? "admin" : "admins"}`} />
      <Tile label="New in 30 days" value={stats.users.new_last_30_days} />
      <Tile label="Assessments completed" value={stats.assessments_completed} note="Users with a SkillDNA score" />
      <Tile label="Average score" value={stats.average_score} note="Out of 100" />
      <Tile label="Documents" value={stats.submissions.total}
            note={Object.entries(stats.submissions.by_source).map(([source, count]) => `${count} ${source}`).join(" · ")} />
      <Tile label="Counted" value={status.processed} note="Status: processed" />
      <Tile label="Name problems" value={status.name_mismatch + status.name_unverified}
            note={`${status.name_mismatch} mismatch · ${status.name_unverified} unverified`} />
      <Tile label="Failed" value={status.failed}
            note={`${stats.practice.mock_sessions_finished} mock tests · ${stats.practice.interviews_finished} interviews finished`} />
    </section>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState("users");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  const loadStats = useCallback(() => {
    setError(null);
    api.adminStats().then(setStats).catch((e) => setError(e.message || "Could not load the platform numbers."));
  }, []);
  useEffect(() => { loadStats(); }, [loadStats]);

  return (
    <div className="relative min-h-screen bg-paper font-body text-ink">
      <AppHeader width="wide" />
      <main className="mx-auto max-w-6xl space-y-8 px-6 py-10 md:px-10">
        <PageHeader eyebrow="Administration" title="Platform overview"
                    description="Users, documents and activity across SkillDNA. Only admins can open this page." />

        {error ? (
          <EmptyState title="Could not load the platform numbers" body={error}
                      action={<Button variant="ghost" size="sm" onClick={loadStats}>Try again</Button>} />
        ) : !stats ? (
          <div role="status" aria-label="Loading platform numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28" />)}
          </div>
        ) : (
          <>
            <Overview stats={stats} />
            <Suspense fallback={<Skeleton className="h-60" />}>
              <AdminCharts stats={stats} />
            </Suspense>
          </>
        )}

        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2 border-b border-line pb-3">
          {TABS.map((item) => (
            <button key={item.id} type="button" role="tab" id={`admin-tab-${item.id}`} aria-selected={tab === item.id}
                    aria-controls="admin-tabpanel" onClick={() => setTab(item.id)}
                    className={`rounded-full px-4 py-1.5 font-display text-sm font-medium transition-colors duration-200 ${
                      tab === item.id ? "bg-ink text-paper" : "text-ink-soft hover:bg-line/50 hover:text-ink"}`}>
              {item.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="admin-tabpanel" aria-labelledby={`admin-tab-${tab}`}>
          {tab === "users" && <UsersTab currentUserId={user?.id} onChanged={loadStats} />}
          {tab === "submissions" && <SubmissionsTab />}
          {tab === "activity" && <ActivityTab />}
        </div>
      </main>
    </div>
  );
}
