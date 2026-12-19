import { useEffect, useState } from "react";
import { api } from "@/api";
import { ROLE_LABELS, dateTime } from "@/format";
import type { User } from "@/types";

const CHANNEL_LABELS: Record<string, [string, string]> = {
  ntfy: ["Pushed to phone (ntfy)", "Push pending or failed"],
  email: ["Emailed", "Email failed"],
};

interface Message { id: number; at: string; to: User; subject: string; body: string; channel: string; delivered: boolean }

const Notifications = () => {
  const [rows, setRows] = useState<Message[] | null>(null);
  useEffect(() => { api<Message[]>("/api/outbox").then(setRows); }, []);
  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-sub">Each reviewer is told the moment it is their turn. Sent by email when SMTP is configured, otherwise kept here.</p>
        </div>
      </div>
      <div className="page-body">
      <div className="card divide-y divide-zinc-100">
        {(rows ?? []).map((m) => (
          <div key={m.id} className="flex gap-4 px-4 py-3">
            <div className="w-40 shrink-0 text-xs text-zinc-500">{dateTime(m.at)}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{m.subject}</div>
              <div className="mt-0.5 whitespace-pre-line text-sm text-zinc-600">{m.body}</div>
            </div>
            <div className="w-48 shrink-0 text-right text-xs text-zinc-500">
              To {m.to.name} · {ROLE_LABELS[m.to.role]}
              <div className="mt-0.5">{CHANNEL_LABELS[m.channel]?.[m.delivered ? 0 : 1] ?? "In-app"}</div>
            </div>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
};

export default Notifications;
