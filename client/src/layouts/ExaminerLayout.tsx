import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ClipboardCheck, ClipboardList, LogOut } from 'lucide-react';
import { useAuth } from '../stores/auth';
import ConnectionStatus from '../components/ConnectionStatus';

export default function ExaminerLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-navy-800 text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold"><ClipboardCheck className="w-5 h-5 text-teal-400" /> SIMUK-PPLG <span className="text-slate-300 text-sm font-normal ml-2">Penguji</span></div>
        <div className="flex items-center gap-3 text-sm">
          <ConnectionStatus />
          <span className="text-slate-200 hidden sm:inline">{user?.full_name}</span>
          <button className="btn-ghost text-slate-200 hover:text-white hover:bg-white/10 px-2 py-1" title="Keluar" onClick={async () => { await logout(); navigate('/login'); }}><LogOut className="w-4 h-4" /></button>
        </div>
      </header>
      <div className="bg-white border-b border-slate-200 px-4">
        <div className="max-w-6xl mx-auto flex gap-1">
          <NavLink to="/examiner" end className={({ isActive }) => `px-3 py-2 text-sm flex items-center gap-2 ${isActive ? 'text-teal-700 border-b-2 border-teal-600 font-medium' : 'text-slate-500 hover:text-slate-700'}`}><ClipboardList className="w-4 h-4" /> Penugasan</NavLink>
        </div>
      </div>
      <main className="p-4 max-w-6xl mx-auto"><Outlet /></main>
    </div>
  );
}
