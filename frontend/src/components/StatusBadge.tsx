import type { Version } from "@/types";

const DOTS: Record<Version["status"], string> = {
  in_review: "bg-amber-500",
  rejected: "bg-rose-500",
  ready_to_print: "bg-emerald-500",
  superseded: "bg-zinc-400",
};

const LABELS: Record<Version["status"], string> = {
  in_review: "In review",
  rejected: "Rejected",
  ready_to_print: "Ready to print",
  superseded: "Superseded",
};

interface StatusBadgeProps { status: Version["status"] }

export const StatusBadge = ({ status }: StatusBadgeProps) => {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-zinc-700 ring-1 ring-inset ring-zinc-200">
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[status]}`} />
      {LABELS[status]}
    </span>
  );
};
