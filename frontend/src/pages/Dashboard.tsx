import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "@/api";
import { duration, summariseProblems } from "@/format";
import { UploadPanel } from "@/components/UploadPanel";
import type { Artwork, User } from "@/types";

type Filter = "all" | "in_review" | "rejected" | "ready";

interface FilterOption { key: Filter; label: string }

const FILTERS: FilterOption[] = [
  { key: "all", label: "All" },
  { key: "in_review", label: "In review" },
  { key: "rejected", label: "Rejected" },
  { key: "ready", label: "Ready to print" },
];

interface DashboardProps { user: User; users: User[]; onSwitch: (u: User) => void }

const Dashboard = ({ user, users, onSwitch }: DashboardProps) => {
  const nav = useNavigate();
  const [artworks, setArtworks] = useState<Artwork[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    api<Artwork[]>("/api/artworks").then(setArtworks).catch((e) => setError(e.message));
  }, []);

  const list = artworks ?? [];
  const isDesigner = user.role === "designer";
  const myTurn = isDesigner
    ? list.filter((a) => a.latest?.status === "rejected")
    : list.filter((a) => a.latest?.waiting_on === user.role);

  const rows = list.filter((a) => {
    if (filter === "ready") return !!a.ready_version;
    if (filter === "all") return true;
    return a.latest?.status === filter;
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Artworks</h1>
          <p className="page-sub">{artworks ? `${list.length} artworks · ${myTurn.length} ${isDesigner ? "sent back to you" : "waiting on you"}` : "Loading…"}</p>
        </div>
      </div>
      <div className="page-body">

      {error && <p className="text-sm text-red-700">{error}</p>}

      {!artworks && !error && <p className="text-[13px] text-zinc-500">Loading artworks…</p>}
      {artworks && (
      <>
      <UploadPanel user={user} users={users} codes={list.map((a) => a.code)} onSwitch={onSwitch} />

      <section>
        <h2 className="mb-2 text-sm font-semibold">
          {isDesigner ? "Sent back to you" : "Your turn to review"}{" "}
          <span className="font-normal text-zinc-500">({myTurn.length})</span>
        </h2>
        {myTurn.length === 0 ? (
          <p className="card px-4 py-3 text-sm text-zinc-500">Nothing waiting on you.</p>
        ) : (
          <div className="card divide-y divide-zinc-100">
            {myTurn.map((a) => (
              <Link key={a.id} to={`/artworks/${a.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-zinc-50">
                <span className="w-14 font-semibold">{a.code}</span>
                <span className="flex-1 text-sm text-zinc-700">{a.product_name ?? "Unknown product"}</span>
                <Problems types={a.latest?.problems ?? []} short />
                <span className="text-sm font-medium text-zinc-900">Open →</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3 py-1 text-sm ${filter === f.key ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-left text-xs text-zinc-500">
                <th className="px-4 py-2.5 font-medium">Artwork</th>
                <th className="px-4 py-2.5 font-medium">Problems found</th>
                <th className="px-4 py-2.5 font-medium">Where it is now</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => nav(`/artworks/${a.id}`)}
                  className="cursor-pointer border-b border-zinc-100 align-top last:border-0 hover:bg-zinc-50"
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold">
                      {a.code} <span className="font-normal text-zinc-400">v{a.latest?.number}</span>
                    </div>
                    <div className="text-zinc-500">{a.product_name ?? "Unknown product"}</div>
                  </td>
                  <td className="px-4 py-3"><Problems types={a.latest?.problems ?? []} /></td>
                  <td className="px-4 py-3"><Where art={a} user={user} /></td>
                </tr>
              ))}
              {artworks && rows.length === 0 && (
                <tr><td colSpan={3} className="px-4 py-10 text-center text-zinc-500">Nothing here.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      </>
      )}
      </div>
    </div>
  );
};

interface ProblemsProps { types: string[]; short?: boolean }

const Problems = ({ types, short = false }: ProblemsProps) => {
  if (types.length === 0) return <span className="text-sm text-emerald-700">No problems</span>;
  const items = summariseProblems(types);
  if (short) return <span className="text-sm text-red-700">{items.length === 1 ? items[0] : `${types.length} problems`}</span>;
  return (
    <ul className="space-y-0.5 text-red-700">
      {items.map((p) => <li key={p}>{p}</li>)}
    </ul>
  );
};

interface WhereProps { art: Artwork; user: User }

const Where = ({ art, user }: WhereProps) => {
  const v = art.latest!;
  if (v.status === "ready_to_print") return <span className="font-medium text-emerald-700">Ready to print</span>;
  if (v.status === "rejected") return <span className="text-red-700">Rejected, back with design</span>;
  const mine = v.waiting_on === user.role;
  return (
    <span className={mine ? "font-medium text-zinc-900" : "text-zinc-700"}>
      Waiting on {mine ? "you" : v.waiting_on_label}
      <span className="font-normal text-zinc-400"> · {duration(v.in_step_seconds)}</span>
      {art.ready_version && <div className="text-xs text-emerald-700">v{art.ready_version} is ready to print</div>}
    </span>
  );
};

export default Dashboard;
