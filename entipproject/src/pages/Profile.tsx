import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { PageHeader, Spinner } from '@/components/ui';
import { User, Mail, Shield, Save } from 'lucide-react';

export default function Profile() {
  const { profile, role, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!profile) return <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: fullName, avatar_url: avatarUrl || null }).eq('id', profile.id);
    setSaving(false);
    if (!error) {
      setSaved(true);
      await refreshProfile();
      setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <div>
      <PageHeader title="Profile" subtitle="Manage your account information" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-6 text-center">
          <div className="w-20 h-20 rounded-full bg-primary-100 dark:bg-primary-900 flex items-center justify-center mx-auto mb-4">
            <User className="w-10 h-10 text-primary-600 dark:text-primary-400" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{profile.full_name ?? 'Unnamed'}</h3>
          <p className="text-sm text-slate-500">{profile.email}</p>
          <div className="mt-3 flex flex-col items-center gap-2">
            {role && <span className="badge bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300 capitalize">{role.name}</span>}
            <span className="badge bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300 capitalize">{profile.status}</span>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-1">
            <div>Member since: {new Date(profile.created_at).toLocaleDateString()}</div>
            {profile.last_login_at && <div>Last login: {new Date(profile.last_login_at).toLocaleString()}</div>}
          </div>
        </div>

        <div className="card p-6 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Edit Profile</h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email (read-only)</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input className="input pl-10 opacity-60 cursor-not-allowed" value={profile.email} readOnly />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Avatar URL</label>
              <input className="input" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Role</label>
              <div className="relative">
                <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input className="input pl-10 opacity-60 cursor-not-allowed capitalize" value={role?.name ?? '—'} readOnly />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? <Spinner /> : <Save className="w-4 h-4" />} Save Changes
              </button>
              {saved && <span className="text-sm text-success-600">Saved!</span>}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
