import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { Bell, LayoutList, ShieldCheck, Upload as UploadIcon } from "lucide-react";
import { api, getUser, setUser } from "@/api";
import { ROLE_LABELS } from "@/format";
import type { User } from "@/types";
import Dashboard from "@/pages/Dashboard";
import ArtworkDetail from "@/pages/ArtworkDetail";
import Upload from "@/pages/Upload";
import AuditLog from "@/pages/AuditLog";
import Notifications from "@/pages/Notifications";
import Login from "@/pages/Login";

const NAV = [
  { to: "/", label: "Artworks", icon: LayoutList, end: true },
  { to: "/upload", label: "Upload", icon: UploadIcon },
  { to: "/audit", label: "Audit log", icon: ShieldCheck },
  { to: "/notifications", label: "Notifications", icon: Bell },
];

const App = () => {
  const [user, setCurrent] = useState<User | null>(getUser());
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    api<User[]>("/api/users").then(setUsers).catch(() => setUsers([]));
  }, []);

  const choose = (u: User | null) => {
    setUser(u);
    setCurrent(u);
  };

  if (!user) return <Login users={users} onLogin={choose} />;

  return (
    <div className="flex h-dvh overflow-hidden bg-white">
      <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50">
        <div className="flex h-12 items-center gap-2 px-4">
          <img src="/favicon.svg" alt="" className="h-5 w-5" />
          <span className="text-[13px] font-semibold tracking-tight">Artwork Checker</span>
        </div>
        <nav className="flex-1 space-y-0.5 px-2 py-2" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                  isActive ? "bg-white font-medium text-zinc-900 shadow-xs ring-1 ring-zinc-200" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`
              }
            >
              <Icon className="h-4 w-4 text-zinc-400" strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-zinc-200 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700">
              {user.name[0]}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium">{user.name}</div>
              <div className="text-[11px] text-zinc-500">{ROLE_LABELS[user.role]}</div>
            </div>
            <button onClick={() => choose(null)} className="rounded px-1.5 py-1 text-[11px] text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-800">
              Switch
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Dashboard user={user} users={users} onSwitch={choose} />} />
          <Route path="/artworks/:id" element={<ArtworkDetail user={user} />} />
          <Route path="/upload" element={<Upload user={user} />} />
          <Route path="/audit" element={<AuditLog />} />
          <Route path="/notifications" element={<Notifications />} />
        </Routes>
      </main>
    </div>
  );
};

export default App;
