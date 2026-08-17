import { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, EmptyState, Spinner } from '@/components/ui';
import type { Notification } from '@/types';

export default function Notifications() {
  const { profile } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false });
    if (error) console.error(error);
    setNotifications(data ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => { load(); }, [load]);

  const markAllRead = async () => {
    if (!profile) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', profile.id).eq('read', false);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const markRead = async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const remove = async (id: string) => {
    await supabase.from('notifications').delete().eq('id', id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div>
      <PageHeader title="Notifications" subtitle={`${unread} unread of ${notifications.length} total`} actions={
        notifications.length > 0 && <button onClick={markAllRead} className="btn-secondary"><CheckCheck className="w-4 h-4" /> Mark all read</button>
      } />

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
      ) : notifications.length === 0 ? (
        <div className="card"><EmptyState icon={Bell} title="No notifications" message="You're all caught up." /></div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div key={n.id} className={`card p-4 flex items-start gap-3 ${!n.read ? 'border-l-4 border-l-primary-500' : ''}`}>
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${n.read ? 'bg-slate-100 dark:bg-slate-800' : 'bg-primary-50 dark:bg-primary-950'}`}>
                <Bell className={`w-4 h-4 ${n.read ? 'text-slate-400' : 'text-primary-500'}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</span>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-primary-500" />}
                </div>
                {n.message && <p className="text-sm text-slate-500 mt-0.5">{n.message}</p>}
                <div className="text-xs text-slate-400 mt-1">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!n.read && <button onClick={() => markRead(n.id)} className="btn-ghost !p-2" title="Mark read"><CheckCheck className="w-4 h-4" /></button>}
                <button onClick={() => remove(n.id)} className="btn-ghost !p-2 text-error-500" title="Delete"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
