import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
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
  { to: "/", label: "Artworks", end: true },
  { to: "/upload", label: "Upload" },
  { to: "/audit", label: "Audit log" },
  { to: "/notifications", label: "Notifications" },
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
    <div className="min-h-screen">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-6">
          <span className="text-sm font-semibold">Pack Artwork Checker</span>
          <nav className="flex items-center gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm ${isActive ? "bg-zinc-100 font-medium text-zinc-900" : "text-zinc-500 hover:text-zinc-900"}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <label className="ml-auto flex items-center gap-2 text-sm text-zinc-500">
            Signed in as
            <select
              className="rounded-md border border-zinc-200 bg-white py-1.5 pl-2 pr-7 text-sm text-zinc-900"
              value={user.id}
              onChange={(e) => choose(users.find((u) => u.id === Number(e.target.value)) ?? null)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({ROLE_LABELS[u.role]})
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Routes>
          <Route path="/" element={<Dashboard user={user} />} />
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
