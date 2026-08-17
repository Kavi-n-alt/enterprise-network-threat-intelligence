import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { PageHeader } from '@/components/ui';
import { Moon, Sun, Shield, Bell, Activity } from 'lucide-react';

export default function Settings() {
  const { profile, role } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div>
      <PageHeader title="Settings" subtitle="Platform preferences and configuration" />

      <div className="space-y-4 max-w-2xl">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {theme === 'dark' ? <Moon className="w-5 h-5 text-primary-400" /> : <Sun className="w-5 h-5 text-warning-500" />}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">Theme</div>
                <div className="text-xs text-slate-500">Currently using {theme} mode</div>
              </div>
            </div>
            <button onClick={toggleTheme} className="btn-secondary">Toggle to {theme === 'dark' ? 'light' : 'dark'}</button>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-primary-50 dark:bg-primary-950 flex items-center justify-center">
              <Shield className="w-5 h-5 text-primary-500" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Access Control</div>
              <div className="text-xs text-slate-500">Your role and permissions</div>
            </div>
          </div>
          <div className="pl-13 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Role</span>
              <span className="font-medium text-slate-900 dark:text-white capitalize">{role?.name ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Status</span>
              <span className="font-medium text-slate-900 dark:text-white capitalize">{profile?.status ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Permissions</span>
              <span className="font-medium text-slate-900 dark:text-white">{role?.permissions?.length ?? 0} policies</span>
            </div>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-accent-50 dark:bg-accent-950 flex items-center justify-center">
              <Bell className="w-5 h-5 text-accent-500" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</div>
              <div className="text-xs text-slate-500">Alert and activity notifications</div>
            </div>
          </div>
          <div className="space-y-3">
            {[
              { label: 'Critical threat alerts', enabled: true },
              { label: 'Model drift warnings', enabled: true },
              { label: 'New prediction results', enabled: false },
              { label: 'Audit log summaries', enabled: false },
            ].map((n) => (
              <div key={n.label} className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-400">{n.label}</span>
                <span className={`badge ${n.enabled ? 'bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                  {n.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-warning-50 dark:bg-warning-950 flex items-center justify-center">
              <Activity className="w-5 h-5 text-warning-500" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Platform Info</div>
              <div className="text-xs text-slate-500">ENTIP system details</div>
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Version</span><span className="font-mono text-slate-900 dark:text-white">1.0.0</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Environment</span><span className="font-mono text-slate-900 dark:text-white">production</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Database</span><span className="font-mono text-slate-900 dark:text-white">PostgreSQL (Supabase)</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
