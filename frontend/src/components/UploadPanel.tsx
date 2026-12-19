import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { UploadCloud } from "lucide-react";
import { api } from "@/api";
import type { Artwork, User } from "@/types";

const STEPS = [
  { title: "Upload the flat artwork", text: "Front and back panels, PNG or JPG" },
  { title: "Checked in seconds", text: "Every problem boxed, with the rule it breaks" },
  { title: "Five people approve in order", text: "Design lead, brand, regulatory, quality, print vendor" },
  { title: "Ready to print", text: "Only after all five approve" },
];

const nextCode = (codes: string[]) => {
  const numbers = codes.map((c) => /^A(\d+)$/.exec(c)?.[1]).filter(Boolean).map(Number);
  return `A${String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(2, "0")}`;
};

interface UploadPanelProps { user: User; users: User[]; codes: string[]; onSwitch: (u: User) => void }

export const UploadPanel = ({ user, users, codes, onSwitch }: UploadPanelProps) => {
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const canUpload = user.role === "designer" || user.role === "design_lead";
  const designer = users.find((u) => u.role === "designer");

  const pick = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setError("");
    setCode((c) => c || nextCode(codes));
  };

  const upload = async () => {
    if (!file || !code) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("code", code);
    form.append("file", file);
    try {
      const art = await api<Artwork>("/api/artworks", { method: "POST", body: form });
      nav(`/artworks/${art.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="card grid grid-cols-5 gap-6 p-5">
      <div className="col-span-3">
        <h2 className="text-sm font-semibold">Check an artwork</h2>
        <p className="mt-0.5 text-[13px] text-zinc-500">Upload it and the checker reads every label rule before anyone reviews it.</p>

        {canUpload ? (
          <>
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
              className={`mt-3 flex cursor-pointer items-center gap-4 rounded-lg border-2 border-dashed px-5 py-5 transition-colors ${
                dragging ? "border-accent-500 bg-accent-50" : "border-zinc-300 bg-zinc-50 hover:border-accent-500 hover:bg-accent-50"
              }`}
            >
              <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              {preview ? (
                <img src={preview} alt="" className="h-16 w-28 rounded border border-zinc-200 object-cover" />
              ) : (
                <UploadCloud className="h-8 w-8 shrink-0 text-accent-600" strokeWidth={1.5} />
              )}
              <span>
                <span className="block text-sm font-medium">{file ? file.name : "Drop the artwork here, or click to choose"}</span>
                <span className="block text-xs text-zinc-500">{file ? "Click to choose a different file" : "PNG or JPG of the flat design that goes to print"}</span>
              </span>
            </label>
            {file && (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-[13px] text-zinc-500">Artwork code</span>
                <input className="input w-28" value={code} onChange={(e) => setCode(e.target.value)} />
                <button className="btn-approve ml-auto" disabled={busy || !code} onClick={upload}>
                  {busy ? "Checking…" : "Upload and check"}
                </button>
              </div>
            )}
            {error && <p className="mt-2 text-[13px] text-red-700">{error}</p>}
          </>
        ) : (
          <div className="mt-3 flex items-center gap-4 rounded-lg border-2 border-dashed border-zinc-200 bg-zinc-50 px-5 py-5">
            <UploadCloud className="h-8 w-8 shrink-0 text-zinc-400" strokeWidth={1.5} />
            <span className="flex-1 text-[13px] text-zinc-600">
              Uploading is done by the design team. You are signed in as a reviewer.
            </span>
            {designer && (
              <button className="btn-primary" onClick={() => onSwitch(designer)}>Switch to {designer.name} (Designer)</button>
            )}
          </div>
        )}
      </div>

      <ol className="col-span-2 space-y-3 border-l border-zinc-100 pl-6">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-50 text-xs font-semibold text-accent-700">{i + 1}</span>
            <span>
              <span className="block text-[13px] font-medium">{s.title}</span>
              <span className="block text-xs text-zinc-500">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};
