import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api";
import { ArtworkCanvas } from "@/components/ArtworkCanvas";
import { StatusBadge } from "@/components/StatusBadge";
import { StepTracker } from "@/components/StepTracker";
import { dateTime, duration, problemLabel } from "@/format";
import type { Artwork, User, Version } from "@/types";

interface ArtworkDetailProps { user: User }

const ArtworkDetail = ({ user }: ArtworkDetailProps) => {
  const { id } = useParams();
  const [art, setArt] = useState<Artwork | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<Artwork>(`/api/artworks/${id}`)
      .then((a) => {
        setArt(a);
        setSelected((cur) => cur ?? a.versions?.[0]?.id ?? null);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(load, [load]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!art) return <p className="text-sm text-zinc-500">Loading…</p>;

  const version = art.versions!.find((v) => v.id === selected) ?? art.versions![0];
  const findings = version.check?.findings ?? [];
  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warning");

  return (
    <div>
      <div className="border-b border-zinc-200 px-8 pb-4 pt-6">
        <Link to="/" className="text-[13px] text-zinc-500 hover:text-zinc-900">← All artworks</Link>
        <div className="mt-2 flex items-center justify-between gap-6">
          <h1 className="page-title">
            {art.code} <span className="font-normal text-zinc-500">· {art.product_name ?? "Unknown product"}</span>
          </h1>
          {art.versions!.length > 1 && (
            <div className="flex items-center gap-1 text-sm">
              <span className="mr-1 text-zinc-500">Version</span>
              {art.versions!.map((v) => (
                <button
                  key={v.id}
                  onClick={() => { setSelected(v.id); setActive(null); }}
                  className={`rounded-md px-2.5 py-1 ${v.id === version.id ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"}`}
                >
                  v{v.number}{v.status === "ready_to_print" && " ✓"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="page-body">
      <div className="card space-y-4 p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <StatusBadge status={version.status} />
            <span className="text-sm text-zinc-600">
              Version {version.number}, uploaded by {version.uploaded_by.name} on {dateTime(version.uploaded_at)}
            </span>
          </div>
          {(user.role === "designer" || user.role === "design_lead") && (
            <NewVersion artworkId={art.id} onDone={(a) => { setArt(a); setSelected(a.versions![0].id); }} />
          )}
        </div>
        <StepTracker version={version} steps={art.steps!} />
        <ReviewPanel version={version} user={user} onDone={load} />
      </div>

      <div className="grid grid-cols-12 gap-6">
        <section className="col-span-7">
          <ArtworkCanvas src={`/api/versions/${version.id}/image`} findings={findings} active={active} onSelect={setActive} />
          {findings.some((f) => f.box) && <p className="mt-2 text-xs text-zinc-500">Red boxes mark each problem. Click one to find it in the list.</p>}
        </section>

        <section className="col-span-5">
          <div className="card">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <span className="text-sm font-semibold">
                {errors.length === 0 ? "No problems found" : `${errors.length} ${errors.length === 1 ? "problem" : "problems"} found`}
              </span>
              <a className="text-sm text-zinc-600 underline hover:text-zinc-900" href={`/api/versions/${version.id}/report.csv`}>Download report</a>
            </div>
            <ul className="divide-y divide-zinc-100">
              {findings.map((f, i) => (
                <li key={i}>
                  <button
                    onClick={() => setActive(active === i ? null : i)}
                    className={`w-full px-4 py-3 text-left hover:bg-zinc-50 ${active === i ? "bg-red-50" : ""}`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={`text-sm font-medium ${f.severity === "error" ? "text-red-700" : "text-amber-800"}`}>{problemLabel(f.error_type)}</span>
                      <span className="shrink-0 text-xs text-zinc-500">Rule {f.rule_id}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-zinc-600">{f.detail}</p>
                  </button>
                </li>
              ))}
              {findings.length === 0 && (
                <li className="px-4 py-4 text-sm text-zinc-600">
                  Everything required is on the pack, the details match the product master, and no claims break the rules.
                </li>
              )}
            </ul>
            {warnings.length > 0 && <p className="border-t border-zinc-100 px-4 py-2 text-xs text-amber-800">Amber items were hard to read. Check them by eye; they are not errors.</p>}
          </div>
        </section>
      </div>

      <History art={art} />
      </div>
    </div>
  );
};

interface ReviewPanelProps { version: Version; user: User; onDone: () => void }

const ReviewPanel = ({ version, user, onDone }: ReviewPanelProps) => {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (version.status !== "in_review") {
    const note =
      version.status === "ready_to_print" ? "Approved by every step. This version is final."
        : version.status === "rejected" ? "Rejected and sent back to design. A new version restarts approval from step 1."
          : "A newer version replaced this one.";
    return <p className="rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-600">{note}</p>;
  }

  const myTurn = user.role === version.waiting_on;
  const ownUpload = user.id === version.uploaded_by.id;
  const blocked = !myTurn ? `Waiting on ${version.waiting_on_label} (${duration(version.in_step_seconds)} so far). Use Switch at the bottom left to review as them.`
    : ownUpload ? "You uploaded this version, so you cannot review it." : "";

  const submit = async (decision: "approve" | "reject") => {
    setBusy(true);
    setError("");
    try {
      await api(`/api/versions/${version.id}/decision`, { method: "POST", body: JSON.stringify({ decision, comment }) });
      setComment("");
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (blocked) return <p className="rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-600">{blocked}</p>;

  return (
    <div className="space-y-2 rounded-md bg-zinc-50 p-3">
      <p className="text-sm font-medium">Your turn: review as {version.waiting_on_label}</p>
      <textarea
        className="input min-h-[60px]"
        placeholder={version.check_passed ? "Comment (needed to reject)" : "Problems were found, so a comment is needed to approve or reject."}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn-danger" disabled={busy} onClick={() => submit("reject")}>Reject</button>
        <button className="btn-approve" disabled={busy} onClick={() => submit("approve")}>Approve</button>
      </div>
    </div>
  );
};

interface NewVersionProps { artworkId: number; onDone: (a: Artwork) => void }

const NewVersion = ({ artworkId, onDone }: NewVersionProps) => {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      onDone(await api<Artwork>(`/api/artworks/${artworkId}/versions`, { method: "POST", body: form }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-red-700">{error}</span>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button className="btn-secondary" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Checking…" : "Upload new version"}</button>
    </div>
  );
};

interface HistoryProps { art: Artwork }

const History = ({ art }: HistoryProps) => {
  const items = [...art.versions!].reverse().flatMap((v) => [
    { key: `u${v.id}`, at: v.uploaded_at, title: `Version ${v.number} uploaded`, who: v.uploaded_by.name, note: v.check_passed ? "Automated check passed" : `Automated check: ${v.error_count} ${v.error_count === 1 ? "problem" : "problems"}`, tone: "neutral", waited: null as number | null },
    ...(v.actions ?? []).map((a, i) => ({
      key: `a${v.id}-${i}`, at: a.at, title: `${a.step_label} ${a.decision === "approve" ? "approved" : "rejected"} v${v.number}`, who: a.user.name, note: a.comment, tone: a.decision === "approve" ? "good" : "bad", waited: a.waited_seconds,
    })),
    ...(v.status === "ready_to_print" ? [{ key: `r${v.id}`, at: v.actions?.[v.actions.length - 1]?.at ?? v.uploaded_at, title: `Version ${v.number} ready to print`, who: "", note: "All five approvals recorded", tone: "good", waited: null }] : []),
  ]);
  return (
    <div className="card p-4">
      <div className="mb-4 text-sm font-semibold">History</div>
      <ol className="relative ml-2 border-l border-zinc-200">
        {items.map((it) => (
          <li key={it.key} className="mb-4 ml-5 last:mb-0">
            <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${it.tone === "good" ? "bg-emerald-600" : it.tone === "bad" ? "bg-red-500" : "bg-zinc-400"}`} />
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-sm font-medium">{it.title}{it.who && <span className="font-normal text-zinc-500"> · {it.who}</span>}</span>
              <span className="shrink-0 text-xs tabular-nums text-zinc-400">{dateTime(it.at)}{it.waited != null && ` · took ${duration(it.waited)}`}</span>
            </div>
            {it.note && <p className="mt-0.5 text-sm text-zinc-600">{it.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
};

export default ArtworkDetail;
