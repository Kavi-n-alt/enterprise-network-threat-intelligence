import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Shield, Mail, Lock, User, AlertCircle } from 'lucide-react';

export default function Login() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    if (mode === 'signin') {
      const { error } = await signIn(email, password);
      if (error) setError(error);
      else navigate('/');
    } else {
      const { error } = await signUp(email, password, fullName);
      if (error) setError(error);
      else navigate('/');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100">
      {/* Left panel */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 bg-gradient-to-br from-slate-900 via-primary-950 to-slate-950 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, #3b82f6 0%, transparent 50%), radial-gradient(circle at 80% 70%, #06b6d4 0%, transparent 50%)' }} />
        <div className="relative">
          <div className="flex items-center gap-3 mb-12">
            <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-primary-600 text-white">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xl font-bold">ENTIP</div>
              <div className="text-xs text-slate-400 uppercase tracking-wider">Enterprise Network Threat Intelligence</div>
            </div>
          </div>
          <h1 className="text-4xl font-bold leading-tight mb-4">
            AI-Powered Security<br />Operations Platform
          </h1>
          <p className="text-slate-400 max-w-md">
            Detect intrusions, classify attacks, monitor model drift, and respond to threats — all from one unified SOC dashboard.
          </p>
        </div>
        <div className="relative grid grid-cols-2 gap-4 max-w-md">
          {[
            { label: 'Threat Detection', value: 'Real-time' },
            { label: 'ML Classification', value: 'Attack Types' },
            { label: 'Drift Monitoring', value: 'PSI Tracking' },
            { label: 'RBAC', value: 'Secure Access' },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
              <div className="text-xs text-slate-500">{s.label}</div>
              <div className="text-sm font-semibold text-primary-300">{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel - form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary-600 text-white">
              <Shield className="w-5 h-5" />
            </div>
            <div className="text-lg font-bold">ENTIP</div>
          </div>
          <h2 className="text-2xl font-bold mb-2">{mode === 'signin' ? 'Sign in to your account' : 'Create your account'}</h2>
          <p className="text-slate-400 text-sm mb-8">
            {mode === 'signin' ? 'Enter your credentials to access the SOC dashboard' : 'Join the platform to start monitoring threats'}
          </p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-error-800 bg-error-950/50 p-3 text-sm text-error-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="input !bg-slate-900 !border-slate-700 !text-slate-100 pl-10"
                    placeholder="Jane Analyst"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input !bg-slate-900 !border-slate-700 !text-slate-100 pl-10"
                  placeholder="analyst@entip.io"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input !bg-slate-900 !border-slate-700 !text-slate-100 pl-10"
                  placeholder="••••••••"
                />
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full !py-2.5">
              {loading ? 'Please wait…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
            <button
              onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
              className="text-primary-400 hover:text-primary-300 font-medium"
            >
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
