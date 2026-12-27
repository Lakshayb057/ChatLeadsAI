'use client';

import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, Loader2, ShieldCheck, Eye, EyeOff, Activity } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function LoginView({ mode }: { mode: 'company' | 'admin' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);
  const router = useRouter();

  const isAdmin = mode === 'admin';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
      const response = await fetch(`${apiUrl}/auth/login-json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          source: isAdmin ? 'console' : 'dashboard',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Authentication failed');
      }

      if (isAdmin && data.role !== 'superadmin') {
        throw new Error('Access denied. This login is for Super Admin only.');
      }

      if (!isAdmin && data.role === 'superadmin') {
        throw new Error('Super Admin must sign in at /admin.');
      }

      localStorage.setItem('token', data.access_token);
      localStorage.setItem('role', data.role);
      localStorage.setItem('display_name', data.display_name);
      localStorage.setItem('email', data.email);
      localStorage.setItem('company_name', data.company_name || 'Individual');
      localStorage.setItem('max_sessions', String(data.max_sessions));
      localStorage.setItem('allow_bulk', String(data.allow_bulk || false));

      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Connection error. Please check if the server is running.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-void)] font-sans overflow-hidden relative">
      <div
        className="absolute top-0 left-0 right-0 h-1 z-20 pointer-events-none"
        style={{ background: 'linear-gradient(90deg, #5b21b6 0%, #2563eb 52%, #00d4ff 100%)' }}
      />

      {/* Left Brand Panel */}
      <div
        className="hidden lg:flex lg:w-1/2 relative items-center justify-center overflow-hidden border-r"
        style={{
          background: 'linear-gradient(160deg, rgba(91,33,182,0.06) 0%, rgba(37,99,235,0.04) 52%, rgba(0,212,255,0.08) 100%), #ffffff',
          borderColor: 'rgba(37,99,235,0.12)',
        }}
      >
        <div className="relative z-10 p-12 text-center max-w-lg">
          <div className="w-32 h-32 mx-auto mb-10">
            <img src="/logo.png" alt="ChatLeadsAI Logo" className="w-full h-full object-contain" />
          </div>

          <h2 className="text-4xl font-black tracking-tight text-[var(--text-primary)] mb-6">
            ChatLeads <span className="gradient-text">AI</span>
          </h2>

          <p className="text-lg leading-relaxed text-[var(--text-secondary)] mb-10">
            {isAdmin
              ? 'Super Admin control portal for managing client companies, quotas, and platform operations.'
              : 'Transform your WhatsApp communication into structured, actionable leads securely and instantly.'}
          </p>

          <div className="flex items-center justify-center gap-6">
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-bold text-[#2563eb]">
              <ShieldCheck size={16} /> 256-bit Encrypted
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-bold text-[#2563eb]">
              <Activity size={16} /> Real-Time Sync
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 relative">
        <div className="relative z-10 w-full max-w-[420px]">
          <div className="text-center mb-8">
            <div className="lg:hidden w-16 h-16 flex items-center justify-center mx-auto mb-4">
              <img src="/logo.png" alt="ChatLeadsAI Logo" className="w-full h-full object-contain" />
            </div>

            <h1 className="text-3xl font-black tracking-tight text-[var(--text-primary)]">
              {isAdmin ? 'Super Admin Login' : 'Company Admin Login'}
            </h1>
          </div>

          <div
            className="glass-card rounded-3xl p-6 md:p-8"
            style={{ boxShadow: 'var(--glow-purple)', border: '1px solid var(--border-bright)' }}
          >
            <form onSubmit={handleLogin} className="space-y-6">
              <div className="space-y-2">
                <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="absolute left-4 top-1/2 -translate-y-1/2"
                    size={16}
                    style={{ color: email ? '#2563eb' : 'var(--text-ghost)' }}
                  />
                  <input
                    type="email"
                    required
                    placeholder={isAdmin ? 'admin@chatleads.ai' : 'name@company.com'}
                    className="input-dark w-full pl-12 pr-5 py-3 md:py-4 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="absolute left-4 top-1/2 -translate-y-1/2"
                    size={16}
                    style={{ color: password ? '#2563eb' : 'var(--text-ghost)' }}
                  />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    placeholder="••••••••••"
                    className="input-dark w-full pl-12 pr-12 py-3 md:py-4 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute right-4 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-4 rounded-xl flex items-start gap-3 bg-red-50 border border-red-200">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-1.5" />
                  <p className="text-xs font-bold text-red-700 leading-normal">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full py-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 shadow-xl shadow-blue-500/20"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    Authenticating...
                  </>
                ) : (
                  <>
                    {isAdmin ? 'Sign In as Super Admin' : 'Sign In'}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="flex items-center justify-center gap-2 mt-8">
            <ShieldCheck size={12} style={{ color: 'var(--text-muted)' }} />
            <span className="text-[9px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-muted)' }}>
              Secure Encrypted TLS Connection
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
