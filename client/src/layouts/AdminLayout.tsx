import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, UserCheck, CalendarDays, ClipboardList, Database, BarChart3, FileText, Wrench, Settings, HardDrive, Shield, LogOut } from 'lucide-react';
import { useAuth } from '../stores/auth';
import ConnectionStatus from '../components/ConnectionStatus';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Siswa', icon: Users },
  { to: '/admin/examiners', label: 'Penguji', icon: UserCheck },
  { to: '/admin/sessions', label: 'Sesi Ujian', icon: CalendarDays },
  { to: '/admin/rubrics', label: 'Rubrik', icon: ClipboardList },
  { to: '/admin/master', label: 'Master Data', icon: Database },
  { to: '/admin/analytics', label: 'Analitik', icon: BarChart3 },
  { to: '/admin/remediation', label: 'Remedial', icon: Wrench },
  { to: '/admin/reports', label: 'Laporan', icon: FileText },
  { to: '/admin/users', label: 'Pengguna', icon: Shield },
  { to: '/admin/backups', label: 'Backup', icon: HardDrive },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-100 flex">
      <aside className="w-64 bg-navy-800 text-white flex flex-col">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-2 font-bold text-lg"><Shield className="w-5 h-5 text-teal-400" /> SIMUK-PPLG</div>
          <div className="text-xs text-slate-300 mt-1">Administrator</div>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 space-y-0.5">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={'end' in n ? (n as any).end : undefined}
              className={({ isActive }) => `flex items-center gap-3 px-5 py-2.5 text-sm transition ${isActive ? 'bg-white/10 text-white border-l-2 border-teal-400' : 'text-slate-300 hover:bg-white/5 hover:text-white border-l-2 border-transparent'}`}>
              <n.icon className="w-4 h-4" />{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-white/10 text-xs text-slate-400">
          <ConnectionStatus />
        </div>
        <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0"><div className="text-sm truncate">{user?.full_name}</div><div className="text-xs text-slate-400">@{user?.username}</div></div>
          <button className="btn-ghost text-slate-200 hover:text-white hover:bg-white/10 p-2" title="Keluar" onClick={async () => { await logout(); navigate('/login'); }}><LogOut className="w-4 h-4" /></button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 lg:p-6"><Outlet /></main>
    </div>
  );
}
