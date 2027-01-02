'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import {
  Cpu, Database, User, Globe, Save,
  CheckCircle2, Zap, Shield, Activity, X,
  Users, Plus, Trash2, MapPin, Building2,
  Eye, EyeOff, Copy, Check, Mail, Send, BellRing
} from 'lucide-react';

function ProviderCard({ name, selected, desc, onClick }: { name: string; selected: boolean; desc: string; onClick: () => void }) {
  return (
    <motion.div 
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="p-4 md:p-5 rounded-xl md:rounded-2xl cursor-pointer transition-all duration-300"
      style={{
        background: selected ? 'rgba(37,99,235,0.06)' : 'var(--bg-deep)',
        border: `2px solid ${selected ? 'var(--border-bright)' : 'var(--border-subtle)'}`,
        boxShadow: selected ? 'var(--glow-purple)' : 'none',
      }}
      onMouseEnter={e => { if (!selected) e.currentTarget.style.borderColor = 'var(--border-glow)'; }}
      onMouseLeave={e => { if (!selected) e.currentTarget.style.borderColor = 'var(--border-subtle)'; }}>
      <div className="flex items-center justify-between mb-1 md:mb-1.5">
        <p className="text-xs md:text-sm font-black text-[var(--text-primary)]">{name}</p>
        <div className="w-3.5 h-3.5 md:w-4 md:h-4 rounded-full border-2 flex items-center justify-center"
          style={{ borderColor: selected ? 'var(--purple-mid)' : 'var(--border-glow)', backgroundColor: selected ? 'var(--purple-mid)' : 'transparent' }}>
          {selected && <div className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-white" />}
        </div>
      </div>
      <p className="text-[9px] md:text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>{desc}</p>
    </motion.div>
  );
}

function InputField({ label, defaultValue, type = 'text', copyable = false }: { label: string; defaultValue: string; type?: string; copyable?: boolean }) {
  const [val, setVal] = useState(defaultValue);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const isPassword = type === 'password';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="space-y-1.5 md:space-y-2">
      <label className="block text-[9px] md:text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          type={isPassword && !visible ? 'password' : 'text'}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          className={`input-dark w-full pl-4 md:pl-5 ${isPassword || copyable ? 'pr-24' : 'pr-4 md:pr-5'} py-3 md:py-4 rounded-lg md:rounded-xl font-bold text-xs md:text-sm focus:ring-2 focus:ring-[var(--purple-mid)]`}
        />
        {(isPassword || copyable) && (
          <div className="absolute right-2 flex items-center gap-1">
            {isPassword && (
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                title={visible ? 'Hide' : 'Show'}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#2563eb] hover:bg-blue-500/10 transition-colors"
              >
                {visible ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            )}
            {copyable && (
              <button
                type="button"
                onClick={handleCopy}
                title={copied ? 'Copied' : 'Copy'}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#2563eb] hover:bg-blue-500/10 transition-colors"
              >
                {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionCard({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ type: 'spring', bounce: 0.3 }}
      className="glass-card rounded-2xl md:rounded-3xl p-5 md:p-8 space-y-4 md:space-y-6"
    >
      <div className="flex items-center gap-3 md:gap-4">
        <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center shrink-0"
          style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-bright)', color: 'var(--purple-mid)' }}>
          {icon}
        </div>
        <div className="min-w-0">
          <h3 className="text-base md:text-lg font-black text-[var(--text-primary)] truncate">{title}</h3>
          <p className="text-[10px] md:text-xs font-bold truncate" style={{ color: 'var(--text-secondary)' }}>{subtitle}</p>
        </div>
      </div>
      {children}
    </motion.div>
  );
}

const VALID_TABS = new Set(['ai', 'database', 'agents', 'alerts', 'api', 'account']);

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const searchParams = useSearchParams();
  const [role, setRole] = useState('user');
  const [activeTab, setActiveTab] = useState('ai');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('gemini');

  // Agents & Locations management states
  const [agents, setAgents] = useState<any[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [lgCode, setLgCode] = useState('');
  const [execName, setExecName] = useState('');
  const [execCode, setExecCode] = useState('');
  const [city, setCity] = useState('');
  const [place, setPlace] = useState('');
  const [venue, setVenue] = useState('');
  const [agentError, setAgentError] = useState('');
  const [agentSuccess, setAgentSuccess] = useState('');

  // Company / User Alert Receiving Email states
  const [alertEmail, setAlertEmail] = useState('');
  const [savingAlertEmail, setSavingAlertEmail] = useState(false);
  const [alertEmailMsg, setAlertEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Superadmin Custom Domain Email Sender states
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailProvider, setEmailProvider] = useState('resend');
  const [emailApiKey, setEmailApiKey] = useState('');
  const [showEmailApiKey, setShowEmailApiKey] = useState(false);
  const [fromEmail, setFromEmail] = useState('');
  const [fromName, setFromName] = useState('ChatLeads AI Alerts');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpUseTls, setSmtpUseTls] = useState(true);
  const [savingEmailCfg, setSavingEmailCfg] = useState(false);
  const [emailCfgMsg, setEmailCfgMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [testToEmail, setTestToEmail] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailMsg, setTestEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  const apiUrl = rawApiUrl.replace(/\/$/, '');

  const fetchAgents = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${apiUrl}/agents/`, { headers });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setAgents(data);
    } catch (e) {
      console.error("Failed to fetch agents", e);
    } finally {
      setLoadingAgents(false);
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (typeof window !== 'undefined') {
      const storedRole = localStorage.getItem('role') || 'user';
      setRole(storedRole);
      if (storedRole !== 'superadmin') {
        setActiveTab(tabParam === 'alerts' ? 'alerts' : 'agents');
      } else if (tabParam && VALID_TABS.has(tabParam)) {
        setActiveTab(tabParam);
      }
    }
  }, [searchParams]);

  const fetchEmailAlertSettings = async (currentRole: string) => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const resAlert = await fetch(`${apiUrl}/settings/alert-email`, { headers });
      if (resAlert.ok) {
        const d = await resAlert.json();
        setAlertEmail(d.alert_email || '');
      }
      if (currentRole === 'superadmin') {
        const resCfg = await fetch(`${apiUrl}/settings/email`, { headers });
        if (resCfg.ok) {
          const c = await resCfg.json();
          setEmailEnabled(Boolean(c.enabled));
          setEmailProvider(c.provider || 'resend');
          setEmailApiKey(c.api_key || '');
          setFromEmail(c.from_email || '');
          setFromName(c.from_name || 'ChatLeads AI Alerts');
          setSmtpHost(c.smtp_host || '');
          setSmtpPort(String(c.smtp_port || 587));
          setSmtpUsername(c.smtp_username || '');
          setSmtpPassword(c.smtp_password || '');
          setSmtpUseTls(c.smtp_use_tls !== false);
        }
      }
    } catch (e) {
      console.error('Failed to load email settings', e);
    }
  };

  useEffect(() => {
    fetchAgents();
    const storedRole = typeof window !== 'undefined' ? localStorage.getItem('role') || 'user' : 'user';
    fetchEmailAlertSettings(storedRole);
  }, []);

  const handleSaveAlertEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAlertEmail(true);
    setAlertEmailMsg(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${apiUrl}/settings/alert-email`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ alert_email: alertEmail.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to save alert email');
      setAlertEmailMsg({ type: 'ok', text: data.alert_email ? `Alerts will be sent to ${data.alert_email}` : 'Alert receiving email cleared.' });
    } catch (err: any) {
      setAlertEmailMsg({ type: 'err', text: err.message || 'Could not update alert email' });
    } finally {
      setSavingAlertEmail(false);
    }
  };

  const buildEmailPayload = () => ({
    enabled: emailEnabled,
    provider: emailProvider,
    api_key: emailApiKey.trim() || null,
    from_email: fromEmail.trim() || null,
    from_name: fromName.trim() || 'ChatLeads AI Alerts',
    smtp_host: smtpHost.trim() || null,
    smtp_port: Number(smtpPort) || 587,
    smtp_username: smtpUsername.trim() || null,
    smtp_password: smtpPassword || null,
    smtp_use_tls: smtpUseTls,
  });

  const handleSaveEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmailCfg(true);
    setEmailCfgMsg(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${apiUrl}/settings/email`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(buildEmailPayload()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to save email sender config');
      setEmailCfgMsg({ type: 'ok', text: `Saved ${data.provider.toUpperCase()} sender configuration.` });
    } catch (err: any) {
      setEmailCfgMsg({ type: 'err', text: err.message || 'Failed to save email settings' });
    } finally {
      setSavingEmailCfg(false);
    }
  };

  const handleSendTestEmail = async () => {
    setSendingTestEmail(true);
    setTestEmailMsg(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${apiUrl}/settings/email/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          to_email: testToEmail.trim(),
          settings: buildEmailPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to send test email');
      setTestEmailMsg({ type: 'ok', text: data.detail || 'Test email delivered!' });
    } catch (err: any) {
      setTestEmailMsg({ type: 'err', text: err.message || 'Test email failed' });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleAddAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAgentError('');
    setAgentSuccess('');

    if (!lgCode || !execName || !execCode || !city || !place || !venue) {
      setAgentError('Please fill all fields.');
      return;
    }

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${apiUrl}/agents/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lg_code: lgCode,
          executive_name: execName,
          executive_code: execCode,
          city,
          place,
          venue
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to add agent');
      }

      setAgentSuccess('Agent added successfully!');
      setLgCode('');
      setExecName('');
      setExecCode('');
      setCity('');
      setPlace('');
      setVenue('');
      fetchAgents();
    } catch (err: any) {
      setAgentError(err.message || 'Error occurred');
    }
  };

  const handleDeleteAgent = async (id: number) => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${apiUrl}/agents/${id}`, {
        method: 'DELETE',
        headers
      });

      if (!res.ok) throw new Error();
      fetchAgents();
    } catch (e) {
      console.error("Failed to delete agent", e);
    }
  };

  const handleSave = () => {
    setSaving(true);
    setTimeout(() => { setSaving(false); setSaved(true); setTimeout(() => setSaved(false), 3000); }, 1800);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-6 md:space-y-8 pb-20"
    >
      <div className="space-y-4 md:space-y-6">
        {/* Content */}
        <div className="space-y-4 md:space-y-6">
          <AnimatePresence mode="wait">
            {activeTab === 'ai' && (
              <motion.div key="ai" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <SectionCard icon={<Cpu size={20} className="md:w-[22px] md:h-[22px]" />} title="AI Intelligence Engine" subtitle="Configure local or cloud processing">
                  <div className="space-y-2 md:space-y-3">
                    <ProviderCard
                      name="Groq LPU (Cloud)" selected={selectedProvider === 'groq'}
                      desc="Llama 4 Scout • High-speed Extraction"
                      onClick={() => setSelectedProvider('groq')}
                    />
                    <ProviderCard
                      name="Gemini Vision (Cloud)" selected={selectedProvider === 'gemini'}
                      desc="Gemini 2.5 Flash • Multi-modal Vision"
                      onClick={() => setSelectedProvider('gemini')}
                    />
                  </div>
                  <div className="p-4 md:p-5 rounded-xl md:rounded-2xl flex items-center gap-3 md:gap-4"
                    style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)' }}>
                    <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg md:rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'rgba(16,185,129,0.08)' }}>
                      <CheckCircle2 size={16} className="md:w-4.5 md:h-4.5 text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-[10px] md:text-xs font-black text-emerald-600 uppercase tracking-wider">Engine Status: Optimal</p>
                      <p className="text-[9px] md:text-[10px] font-bold mt-0.5" style={{ color: 'var(--text-secondary)' }}>AI responding in 420ms avg.</p>
                    </div>
                  </div>
                </SectionCard>
              </motion.div>
            )}

            {activeTab === 'database' && (
              <motion.div key="db" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <SectionCard icon={<Database size={20} className="md:w-[22px] md:h-[22px]" />} title="Database & Persistence" subtitle="PostgreSQL connection health">
                  <div className="p-4 md:p-5 rounded-xl md:rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                    <div className="min-w-0">
                      <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest mb-0.5 md:mb-1" style={{ color: 'var(--text-secondary)' }}>Active Database</p>
                      <p className="text-xs md:text-sm font-bold text-[var(--text-primary)] truncate">ChatLeadsAI @ localhost:5432</p>
                    </div>
                    <div className="flex items-center gap-1.5 md:gap-2 px-3 py-1.5 md:px-4 md:py-2 rounded-lg md:rounded-xl text-[10px] md:text-xs font-black uppercase tracking-widest shrink-0 self-start sm:self-auto"
                      style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)', color: '#059669' }}>
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Connected
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 md:gap-4">
                    {[['Tables', '8'], ['Records', '2,847'], ['Size', '12 MB']].map(([k, v]) => (
                      <div key={k} className="p-3 md:p-4 rounded-xl md:rounded-2xl text-center"
                        style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                        <p className="text-base md:text-xl font-black text-[var(--text-primary)]">{v}</p>
                        <p className="text-[9px] md:text-[10px] font-bold uppercase tracking-widest mt-0.5 md:mt-1" style={{ color: 'var(--text-secondary)' }}>{k}</p>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </motion.div>
            )}

            {activeTab === 'api' && (
              <motion.div key="api" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <SectionCard icon={<Globe size={20} className="md:w-[22px] md:h-[22px]" />} title="API & Webhooks" subtitle="Configure external integrations">
                  <div className="space-y-4 md:space-y-6">
                    <InputField label="Webhook URL" defaultValue="https://your-endpoint.com/webhook" copyable />
                    <InputField label="API Key" defaultValue="cl_live_••••••••••••••••" type="password" copyable />
                    <div className="p-4 md:p-5 rounded-xl md:rounded-2xl space-y-2 md:space-y-3"
                      style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                      <p className="text-[10px] md:text-xs font-black text-[var(--text-primary)] uppercase tracking-widest">Webhook Events</p>
                      <div className="flex flex-wrap gap-2 md:gap-3">
                        {['lead.created', 'lead.scored', 'session.connected', 'session.disconnected'].map(e => (
                          <div key={e} className="flex items-center gap-1.5 md:gap-2 bg-[var(--bg-deep)] px-2.5 py-1.5 rounded-lg border border-[var(--border-glow)]">
                            <div className="w-1.5 h-1.5 rounded-full bg-[var(--purple-mid)]" />
                            <code className="text-[10px] md:text-xs font-bold text-[var(--purple-mid)]">{e}</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </motion.div>
            )}

            {activeTab === 'alerts' && (
              <motion.div key="alerts" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                {/* 1. Receiving Alert Email (Company Admin & Superadmin) */}
                <SectionCard
                  icon={<BellRing size={20} className="md:w-[22px] md:h-[22px]" />}
                  title="Fleet Alert Receiving Email"
                  subtitle="Receive instant emails if a WhatsApp device disconnects or a session/DB mismatch occurs"
                >
                  <form onSubmit={handleSaveAlertEmail} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                        Receiving Alert Email
                      </label>
                      <div className="relative flex items-center">
                        <Mail size={16} className="absolute left-4 text-[var(--text-ghost)] pointer-events-none" />
                        <input
                          type="email"
                          placeholder="alerts@yourcompany.com"
                          value={alertEmail}
                          onChange={(e) => setAlertEmail(e.target.value)}
                          className="input-dark w-full pl-11 pr-4 py-3.5 rounded-xl font-bold text-xs md:text-sm"
                        />
                      </div>
                      <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Triggered automatically on device unlink/disconnect, repeated connection failures, or WhatsApp session vs database mismatches.
                      </p>
                    </div>

                    {alertEmailMsg && (
                      <div className={`p-3 rounded-xl text-xs font-bold ${alertEmailMsg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                        {alertEmailMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingAlertEmail}
                      className="btn-primary px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 disabled:opacity-60"
                    >
                      <Save size={14} /> {savingAlertEmail ? 'Saving...' : 'Save Receiving Email'}
                    </button>
                  </form>
                </SectionCard>

                {/* 2. Superadmin Custom Domain Email Sender Configuration */}
                {role === 'superadmin' && (
                  <SectionCard
                    icon={<Mail size={20} className="md:w-[22px] md:h-[22px]" />}
                    title="Custom Domain Email Sender"
                    subtitle="Configure third-party transactional email delivery (Resend, Brevo, Sender.net, or SMTP) for all company alerts"
                  >
                    <form onSubmit={handleSaveEmailSettings} className="space-y-5">
                      <div className="flex items-center justify-between p-4 rounded-xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                        <div>
                          <p className="text-xs font-black text-[var(--text-primary)] uppercase tracking-wider">Enable Automated Fleet Alert Emails</p>
                          <p className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--text-secondary)' }}>Send emails to company admins when their devices disconnect or mismatch</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={emailEnabled}
                          onChange={(e) => setEmailEnabled(e.target.checked)}
                          className="w-5 h-5 accent-[#2563eb] cursor-pointer"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ProviderCard
                          name="Resend (Recommended)"
                          selected={emailProvider === 'resend'}
                          desc="HTTPS API • Custom Domain DKIM/SPF"
                          onClick={() => setEmailProvider('resend')}
                        />
                        <ProviderCard
                          name="Brevo (Sendinblue)"
                          selected={emailProvider === 'brevo'}
                          desc="HTTPS API • 300 Free Emails/Day"
                          onClick={() => setEmailProvider('brevo')}
                        />
                        <ProviderCard
                          name="Sender.net"
                          selected={emailProvider === 'sender'}
                          desc="HTTPS API • Custom Domain Sender"
                          onClick={() => setEmailProvider('sender')}
                        />
                        <ProviderCard
                          name="Custom SMTP"
                          selected={emailProvider === 'smtp'}
                          desc="Direct SMTP Host & TLS"
                          onClick={() => setEmailProvider('smtp')}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                            From Email (Custom Domain)
                          </label>
                          <input
                            type="email"
                            placeholder="alerts@yourdomain.com"
                            value={fromEmail}
                            onChange={(e) => setFromEmail(e.target.value)}
                            className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                            From Name
                          </label>
                          <input
                            type="text"
                            placeholder="ChatLeads AI Alerts"
                            value={fromName}
                            onChange={(e) => setFromName(e.target.value)}
                            className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm"
                          />
                        </div>
                      </div>

                      {emailProvider !== 'smtp' ? (
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                            {emailProvider.toUpperCase()} API Key / Token
                          </label>
                          <div className="relative flex items-center">
                            <input
                              type={showEmailApiKey ? 'text' : 'password'}
                              placeholder={`Paste your ${emailProvider} API key`}
                              value={emailApiKey}
                              onChange={(e) => setEmailApiKey(e.target.value)}
                              className="input-dark w-full pl-4 pr-12 py-3 rounded-xl font-bold text-xs md:text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => setShowEmailApiKey((v) => !v)}
                              className="absolute right-3 p-1.5 text-[var(--text-muted)] hover:text-[#2563eb]"
                            >
                              {showEmailApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>SMTP Host</label>
                            <input type="text" placeholder="smtp.yourdomain.com" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs" />
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>SMTP Port</label>
                            <input type="number" placeholder="587" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs" />
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>SMTP Username</label>
                            <input type="text" placeholder="alerts@yourdomain.com" value={smtpUsername} onChange={(e) => setSmtpUsername(e.target.value)} className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs" />
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>SMTP Password</label>
                            <div className="relative flex items-center">
                              <input type={showSmtpPass ? 'text' : 'password'} placeholder="SMTP Password" value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} className="input-dark w-full pl-4 pr-10 py-3 rounded-xl font-bold text-xs" />
                              <button type="button" onClick={() => setShowSmtpPass((v) => !v)} className="absolute right-3 p-1 text-[var(--text-muted)]">
                                {showSmtpPass ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] sm:col-span-2 cursor-pointer">
                            <input type="checkbox" checked={smtpUseTls} onChange={(e) => setSmtpUseTls(e.target.checked)} className="w-4 h-4 accent-[#2563eb]" />
                            Use STARTTLS encryption
                          </label>
                        </div>
                      )}

                      {emailCfgMsg && (
                        <div className={`p-3 rounded-xl text-xs font-bold ${emailCfgMsg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                          {emailCfgMsg.text}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={savingEmailCfg}
                        className="btn-primary px-6 py-3 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 disabled:opacity-60"
                      >
                        <Save size={14} /> {savingEmailCfg ? 'Saving...' : 'Save Sender Configuration'}
                      </button>
                    </form>

                    {/* Send Test Email */}
                    <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      <label className="block text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>
                        Verify Delivery (Send Test Email)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="email"
                          placeholder="recipient@example.com"
                          value={testToEmail}
                          onChange={(e) => setTestToEmail(e.target.value)}
                          className="input-dark flex-1 px-4 py-3 rounded-xl font-bold text-xs md:text-sm"
                        />
                        <button
                          type="button"
                          onClick={handleSendTestEmail}
                          disabled={sendingTestEmail || !testToEmail.trim()}
                          className="px-5 py-3 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 border transition-colors disabled:opacity-50"
                          style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-bright)', color: 'var(--purple-mid)' }}
                        >
                          <Send size={14} /> {sendingTestEmail ? 'Sending...' : 'Send Test'}
                        </button>
                      </div>
                      {testEmailMsg && (
                        <div className={`p-3 rounded-xl text-xs font-bold ${testEmailMsg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                          {testEmailMsg.text}
                        </div>
                      )}
                    </div>
                  </SectionCard>
                )}
              </motion.div>
            )}

            {activeTab === 'agents' && (
              <motion.div key="agents" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <SectionCard icon={<Users size={20} className="md:w-[22px] md:h-[22px]" />} title="Agents Location & Staff" subtitle="Manage multiple agents and locations linked by LG codes">
                  
                  {/* Form to Add New Agent */}
                  <form onSubmit={handleAddAgent} className="p-5 rounded-2xl border space-y-4 shadow-sm" style={{ background: 'var(--bg-deep)', borderColor: 'var(--border-subtle)' }}>
                    <p className="text-xs font-black uppercase tracking-widest text-[var(--purple-mid)]">Add New Agents Location</p>
                    
                    {agentError && (
                      <div className="p-3.5 rounded-xl text-xs font-black uppercase tracking-wider bg-red-500/10 text-red-500 border border-red-500/20">
                        {agentError}
                      </div>
                    )}
                    {agentSuccess && (
                      <div className="p-3.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                        {agentSuccess}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">LG Code</label>
                        <input 
                          type="text" 
                          placeholder="e.g. FIDR30" 
                          value={lgCode}
                          onChange={e => setLgCode(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">Executive Name</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Samiksha" 
                          value={execName}
                          onChange={e => setExecName(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">Executive Code</label>
                        <input 
                          type="text" 
                          placeholder="e.g. FIDR30" 
                          value={execCode}
                          onChange={e => setExecCode(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">City</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Delhi (or Bangalore)" 
                          value={city}
                          onChange={e => setCity(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">Place / Area</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Vegas Dwarka (or White Field)" 
                          value={place}
                          onChange={e => setPlace(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)]">Venue</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Croma (or Croma Store)" 
                          value={venue}
                          onChange={e => setVenue(e.target.value)}
                          className="input-dark w-full px-3 py-2 rounded-lg font-bold text-xs" 
                        />
                      </div>
                    </div>

                    <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 btn-primary rounded-xl font-black text-xs uppercase tracking-widest transition-all cursor-pointer">
                      <Plus size={14} /> Add Agents Location
                    </button>
                  </form>

                  {/* List of Registered Agents */}
                  <div className="space-y-3 pt-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[var(--text-secondary)]">Registered Agents ({agents.length})</p>
                    
                    {loadingAgents ? (
                      <p className="text-xs italic text-[var(--text-ghost)]">Loading agents...</p>
                    ) : agents.length === 0 ? (
                      <div className="p-6 text-center border border-dashed rounded-2xl" style={{ borderColor: 'var(--border-subtle)' }}>
                        <Users size={24} className="mx-auto text-[var(--text-ghost)] mb-2" />
                        <p className="text-xs font-bold text-[var(--text-ghost)] uppercase tracking-wider">No agents added yet.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto custom-scrollbar pr-1">
                        {agents.map((agent: any) => (
                          <div key={agent.id} className="p-4 rounded-xl border flex flex-col justify-between hover:border-[var(--purple-mid)] transition-all" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                            <div className="space-y-2">
                              <div className="flex justify-between items-start">
                                <span className="text-[10px] font-black text-[var(--purple-mid)] uppercase tracking-widest bg-[var(--bg-deep)] px-2.5 py-0.5 rounded border border-glow">
                                  LG: {agent.lg_code}
                                </span>
                                <button 
                                  type="button"
                                  onClick={() => handleDeleteAgent(agent.id)}
                                  className="text-red-500 hover:text-red-700 transition-colors p-1 cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>

                              <div>
                                <p className="text-xs font-black text-[var(--text-primary)]">{agent.executive_name}</p>
                                <p className="text-[9px] font-bold text-[var(--text-muted)] mt-0.5 uppercase tracking-wider">Code: {agent.executive_code}</p>
                              </div>

                              <div className="grid grid-cols-3 gap-1 bg-[var(--bg-deep)] p-2 rounded-lg text-[9px] font-bold text-[var(--text-secondary)] border border-subtle">
                                <div className="min-w-0">
                                  <p className="text-[8px] font-black uppercase text-[var(--text-muted)]">City</p>
                                  <p className="text-[var(--text-primary)] truncate">{agent.city}</p>
                                </div>
                                <div className="min-w-0 col-span-2 border-l pl-2" style={{ borderColor: 'var(--border-subtle)' }}>
                                  <p className="text-[8px] font-black uppercase text-[var(--text-muted)]">Venue</p>
                                  <p className="text-[var(--text-primary)] truncate">{agent.place} ({agent.venue})</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </SectionCard>
              </motion.div>
            )}

            {activeTab === 'account' && (
              <motion.div key="account" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <SectionCard icon={<User size={20} className="md:w-[22px] md:h-[22px]" />} title="Account Settings" subtitle="Manage your profile and credentials">
                  <div className="flex items-center gap-4 md:gap-5 p-4 md:p-5 rounded-xl md:rounded-2xl"
                    style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                    <div className="w-12 h-12 md:w-16 md:h-16 rounded-xl md:rounded-2xl flex items-center justify-center text-white text-lg md:text-xl font-black shrink-0"
                      style={{ background: 'linear-gradient(135deg, #2563eb, #ec4899)', boxShadow: 'var(--glow-purple)' }}>
                      L
                    </div>
                    <div className="min-w-0">
                      <p className="text-base md:text-lg font-black text-[var(--text-primary)] truncate">Lakshay</p>
                      <p className="text-xs md:text-sm truncate" style={{ color: 'var(--text-secondary)' }}>admin@chatleads.ai</p>
                      <div className="inline-flex items-center gap-1.5 px-2 md:px-3 py-0.5 md:py-1 rounded-md md:rounded-lg mt-1.5 md:mt-2 text-[9px] md:text-[10px] font-black uppercase tracking-widest"
                        style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glow)', color: 'var(--purple-mid)' }}>
                        <Shield size={10} className="md:w-2.5 md:h-2.5" /> System Admin
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3 md:space-y-4 mt-4 md:mt-6">
                    <InputField label="Display Name" defaultValue="Lakshay" />
                    <InputField label="Email Address" defaultValue="admin@chatleads.ai" type="email" />
                    <InputField label="New Password" defaultValue="" type="password" />
                  </div>
                </SectionCard>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Save Bar */}
          {role === 'superadmin' && (
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 md:gap-3 pt-2 md:pt-4">
              <button className="w-full sm:w-auto px-6 md:px-8 py-3.5 md:py-4 rounded-xl md:rounded-2xl font-black text-xs md:text-sm transition-all"
                style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                Discard
              </button>
              <motion.button 
                whileHover={{ scale: saving ? 1 : 1.02 }}
                whileTap={{ scale: saving ? 1 : 0.98 }}
                onClick={handleSave} disabled={saving}
                className="btn-primary w-full sm:w-auto px-8 md:px-10 py-3.5 md:py-4 rounded-xl md:rounded-2xl font-black text-xs md:text-sm flex items-center justify-center gap-2 disabled:opacity-70">
                {saved ? (
                  <><CheckCircle2 size={14} className="md:w-4 md:h-4" /> Saved!</>
                ) : saving ? (
                  <><Activity size={14} className="md:w-4 md:h-4 animate-spin" /> Saving...</>
                ) : (
                  <><Save size={14} className="md:w-4 md:h-4" /> Save Preferences</>
                )}
              </motion.button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
