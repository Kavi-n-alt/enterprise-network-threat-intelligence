import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  LayoutDashboard, ShieldAlert, Bell, Brain, Database, TrendingDown,
  ScrollText, Activity, User, Settings, LogOut, Moon, Sun, Shield, Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Notification } from '@/types';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/threats', label: 'Threat Events', icon: ShieldAlert },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/predictions', label: 'Predictions', icon: Brain },
  { to: '/models', label: 'Model Registry', icon: Database },
  { to: '/drift', label: 'Drift Detection', icon: TrendingDown },
  { to: '/audit', label: 'Audit Logs', icon: ScrollText },
  { to: '/monitoring', label: 'Monitoring', icon: Activity },
  { to: '/ingest', label: 'Data Ingestion', icon: Zap },
];

export default function AppLayout() {
  const { profile, role, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!profile) return;
    const loadUnread = async () => {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('read', false);
      setUnread(count ?? 0);
    };
    loadUnread();
    const channel = supabase
      .channel('notifications-unread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, loadUnread)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
        <div className="h-16 flex items-center gap-2 px-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary-600 text-white">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-white leading-tight">ENTIP</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider">Threat Intelligence</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-3 py-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <NavLink to="/settings" className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            <Settings className="w-4 h-4" /> Settings
          </NavLink>
          <button onClick={handleSignOut} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-error-600 hover:bg-error-50 dark:hover:bg-error-950">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">Welcome back,</span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{profile?.full_name ?? profile?.email}</span>
            {role && (
              <span className="badge bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300 capitalize">{role.name}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={toggleTheme} className="btn-ghost !p-2" aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <NavLink to="/notifications" className="btn-ghost !p-2 relative" aria-label="Notifications">
              <Bell className="w-4 h-4" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-error-500 text-white text-[10px] flex items-center justify-center">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </NavLink>
            <NavLink to="/profile" className="btn-ghost !p-2" aria-label="Profile">
              <User className="w-4 h-4" />
            </NavLink>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6">
          <div className="animate-fade-in max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

import { Outlet } from 'react-router-dom';
