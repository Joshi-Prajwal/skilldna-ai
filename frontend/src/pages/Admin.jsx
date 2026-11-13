import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../context/useAuth";
import AppHeader from "../layout/AppHeader";
import PageHeader from "../ui/PageHeader";
import Panel from "../ui/Panel";
import Card from "../ui/Card";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import Skeleton, { SkeletonLines } from "../ui/Skeleton";
import { useToast } from "../ui/useToast";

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
const STATUS_TONE = { processed: "teal", failed: "coral", name_mismatch: "coral", name_unverified: "violet" };
const INPUT = "rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink placeholder:text-ink-soft focus-visible:outline-helix-teal";
const CELL = "px-3 py-2.5 align-top";

function when(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function fileSize(bytes) {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

function Table({ label, columns, children }) {
  return (
    <table aria-label={label} className="w-full min-w-[640px] border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-line font-mono text-[11px] uppercase tracking-widest text-ink-soft">
          {columns.map((column) => <th key={column} scope="col" className="px-3 py-2 font-normal">{column}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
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

  return (
    <Panel title="Users" description="Search, disable or enable accounts, change roles, or delete a user and their data.">
      <form className="mb-4 flex flex-wrap items-center gap-3" role="search"
            onSubmit={(e) => { e.preventDefault(); setParams((p) => ({ ...p, search: draft.trim(), page: 1 })); }}>
        <input aria-label="Search users" type="search" value={draft} placeholder="Name or email"
               onChange={(e) => setDraft(e.target.value)} className={`${INPUT} min-w-[14rem] flex-1`} />
        <Button type="submit" size="sm">Search</Button>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <span>Sort by</span>
          <select aria-label="Sort users" className={INPUT} value={`${params.sort}:${params.order}`}
                  onChange={(e) => {
                    const [sort, order] = e.target.value.split(":");
                    setParams((p) => ({ ...p, sort, order, page: 1 }));
                  }}>
            <option value="created_at:desc">Newest first</option>
            <option value="created_at:asc">Oldest first</option>
            <option value="name:asc">Name A to Z</option>
            <option value="email:asc">Email A to Z</option>
            <option value="role:asc">Role</option>
            <option value="is_active:asc">Disabled first</option>
          </select>
        </label>
      </form>

      <ListBody list={list} onPage={(page) => setParams((p) => ({ ...p, page }))}
                empty={{ title: "No users found", body: params.search ? "Try a different name or email." : "Nobody has signed up yet." }}>
        {(items) => (
          <Table label="Users" columns={["User", "Role", "Status", "Joined", "Last sign-in", "Documents", "Actions"]}>
            {items.map((user) => {
              const self = user.id === currentUserId;
              const disabled = self || busy === user.id;
              return (
                <tr key={user.id}>
                  <td className={CELL}>
                    <p className="font-medium text-ink">{user.name}{self && <span className="text-ink-soft"> (you)</span>}</p>
                    <p className="font-mono text-xs text-ink-soft">{user.email} · #{user.id}</p>
                  </td>
                  <td className={CELL}><Badge tone={user.role === "admin" ? "violet" : "neutral"}>{user.role}</Badge></td>
                  <td className={CELL}><Badge tone={user.is_active ? "teal" : "coral"}>{user.is_active ? "active" : "disabled"}</Badge></td>
                  <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{when(user.created_at)}</td>
                  <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{when(user.last_login_at)}</td>
                  <td className={`${CELL} font-mono text-xs`}>{user.submissions}</td>
                  <td className={CELL}>
                    {confirming === user.id ? (
                      <div className="space-y-2" role="group" aria-label={`Confirm deleting ${user.name}`}>
                        <p className="text-xs text-signal-coral">Delete this user, their data and their uploaded files? This cannot be undone.</p>
                        <div className="flex gap-2">
                          <Button variant="danger" size="sm" disabled={disabled}
                                  onClick={() => act(user, () => api.adminDeleteUser(user.id), `${user.name} was deleted.`)}>
                            Delete permanently
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="ghost" size="sm" disabled={disabled} aria-label={`${user.is_active ? "Disable" : "Enable"} ${user.name}`}
                                onClick={() => act(user, () => api.adminUpdateUser(user.id, { is_active: !user.is_active }),
                                                   `${user.name} was ${user.is_active ? "disabled" : "enabled"}.`)}>
                          {user.is_active ? "Disable" : "Enable"}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={disabled}
                                aria-label={`${user.role === "admin" ? "Remove admin from" : "Make admin"} ${user.name}`}
                                onClick={() => act(user, () => api.adminUpdateUser(user.id, { role: user.role === "admin" ? "user" : "admin" }),
                                                   `${user.name} is now ${user.role === "admin" ? "a regular user" : "an admin"}.`)}>
                          {user.role === "admin" ? "Remove admin" : "Make admin"}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={disabled} aria-label={`Delete ${user.name}`}
                                onClick={() => setConfirming(user.id)}>
                          Delete
                        </Button>
                      </div>
                    )}
                    {self && <p className="mt-1 text-xs text-ink-soft">You cannot change your own account here.</p>}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </ListBody>
    </Panel>
  );
}

/* ── Submissions ─────────────────────────────────────────────────── */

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
        {(items) => (
          <Table label="Submissions" columns={["Uploaded", "User", "Source", "File", "Size", "Status", "Problem"]}>
            {items.map((item) => (
              <tr key={item.id}>
                <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{when(item.created_at)}</td>
                <td className={CELL}>
                  <p className="text-ink">{item.user.name}</p>
                  <p className="font-mono text-xs text-ink-soft">{item.user.email} · #{item.user.id}</p>
                </td>
                <td className={CELL}>{item.source_type}</td>
                <td className={`${CELL} max-w-[14rem] break-words`}>{item.original_filename || "—"}</td>
                <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{fileSize(item.size_bytes)}</td>
                <td className={CELL}><Badge tone={STATUS_TONE[item.status] || "neutral"}>{item.status}</Badge></td>
                <td className={`${CELL} max-w-[20rem] text-xs text-ink-soft`}>{item.error_message || "—"}</td>
              </tr>
            ))}
          </Table>
        )}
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
        {(items) => (
          <Table label="Activity" columns={["When", "Who", "Action", "Details", "IP"]}>
            {items.map((item) => (
              <tr key={item.id}>
                <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{when(item.created_at)}</td>
                <td className={CELL}>
                  {item.user ? (
                    <>
                      <p className="text-ink">{item.user.name}</p>
                      <p className="font-mono text-xs text-ink-soft">{item.user.email} · #{item.user.id}</p>
                    </>
                  ) : <span className="text-ink-soft">Not signed in</span>}
                </td>
                <td className={CELL}><Badge tone={item.action === "delete" || item.action === "login_failure" ? "coral" : "neutral"}>{item.action}</Badge></td>
                <td className={`${CELL} max-w-[24rem] break-words font-mono text-xs text-ink-soft`}>{describe(item.details)}</td>
                <td className={`${CELL} whitespace-nowrap font-mono text-xs`}>{item.ip || "—"}</td>
              </tr>
            ))}
          </Table>
        )}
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
            note={`${stats.users.active} active · ${stats.users.disabled} disabled · ${stats.users.admins} admins`} />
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
