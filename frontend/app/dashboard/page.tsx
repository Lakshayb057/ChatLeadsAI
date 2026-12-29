'use client';

import React, { useEffect, useState } from 'react';
import {
  Zap,
  Users,
  Smartphone,
  TrendingUp,
  ArrowUpRight,
  Clock,
  ChevronRight,
  User,
  Activity,
  Layers,
  BarChart2,
  PieChart as PieIcon,
  Briefcase,
  Wifi
} from 'lucide-react';
import { useSharedWebSocket } from './WebSocketContext';
import { getCachedData, setCachedData } from '../hooks/useDashboardCache';

interface DeviceStat {
  session_id: string;
  name: string;
  status: string;
  leads: number;
}

interface CompanyStat {
  company: string;
  leads: number;
  connected_devices: number;
  total_devices: number;
  devices: DeviceStat[];
}

interface TimelinePoint {
  date: string;
  label: string;
  leads: number;
}

interface FleetItem {
  name: string;
  session_id?: string;
  company?: string;
  status?: string;
  leads: number;
}

interface Stats {
  is_superadmin?: boolean;
  summary: { total_leads: number; active_fleet: number; total_bulk?: number };
  fleet: FleetItem[];
  company_analytics?: CompanyStat[];
  timeline?: TimelinePoint[];
  recent: Array<{ id: number; name: string; time: string; session: string; message?: string }>;
  total_bulk?: number;
}

const CHART_COLORS = ['#5b21b6', '#2563eb', '#00d4ff', '#10b981', '#f59e0b', '#6366f1', '#0891b2'];

/* ─── Stat Card ─────────────────────────────────────────── */
function StatCard({ value, label, icon, gradient, glowColor }: any) {
  return (
    <div
      className="glass-card rounded-3xl p-6 md:p-7 relative overflow-hidden group shadow-lg"
      style={{ boxShadow: `0 4px 20px ${glowColor}10`, border: `1px solid ${glowColor}20` }}
    >
      <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full opacity-10 group-hover:opacity-25 transition-opacity duration-300 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${glowColor}, transparent)` }} />
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center mb-5 relative"
        style={{ background: gradient, boxShadow: `0 8px 24px ${glowColor}40` }}>
        <span className="text-white relative z-10">{icon}</span>
      </div>
      <h4 className="text-4xl md:text-5xl font-black text-[var(--text-primary)] tracking-tighter leading-none mb-2">
        {value}
      </h4>
      <p className="text-[10px] md:text-xs font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>{label}</p>
    </div>
  );
}

/* ─── Grouped Bar Chart (Company Leads + Connected Devices) ─── */
function CompanyBarChart({ data }: { data: CompanyStat[] }) {
  const maxLeads = Math.max(...data.map(d => d.leads), 1);
  const maxDevices = Math.max(...data.map(d => d.connected_devices), 1);

  return (
    <div className="glass-card rounded-3xl p-6 md:p-8 flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h3 className="text-lg font-black text-[var(--text-primary)] flex items-center gap-2">
            <BarChart2 size={18} className="text-[#2563eb]" />
            Company Leads &amp; Connected Devices
          </h3>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Combined comparison across all companies
          </p>
        </div>
        <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-wider">
          <span className="flex items-center gap-1.5 text-[#2563eb]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2563eb]" /> Leads
          </span>
          <span className="flex items-center gap-1.5 text-emerald-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Connected Devices
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <p className="text-xs font-bold py-12 text-center" style={{ color: 'var(--text-muted)' }}>No company data yet.</p>
      ) : (
        <div className="flex items-end gap-4 md:gap-6 h-52 pt-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          {data.map((c, idx) => {
            const leadH = Math.max((c.leads / maxLeads) * 100, c.leads > 0 ? 10 : 4);
            const devH = Math.max((c.connected_devices / maxDevices) * 100, c.connected_devices > 0 ? 14 : 4);
            return (
              <div key={idx} className="flex-1 min-w-[56px] flex flex-col items-center gap-2 h-full justify-end">
                <div className="flex items-end gap-1.5 w-full justify-center h-40">
                  <div className="flex flex-col items-center gap-1 flex-1 max-w-[26px] h-full justify-end">
                    <span className="text-[10px] font-black text-[#2563eb]">{c.leads}</span>
                    <div
                      className="w-full rounded-t-lg"
                      style={{
                        height: `${leadH}%`,
                        background: 'linear-gradient(180deg, #00d4ff 0%, #2563eb 60%, #5b21b6 100%)',
                      }}
                    />
                  </div>
                  <div className="flex flex-col items-center gap-1 flex-1 max-w-[26px] h-full justify-end">
                    <span className="text-[10px] font-black text-emerald-600">{c.connected_devices}</span>
                    <div
                      className="w-full rounded-t-lg bg-emerald-500"
                      style={{ height: `${devH}%` }}
                    />
                  </div>
                </div>
                <p className="text-[10px] font-black truncate w-full text-center pb-2" style={{ color: 'var(--text-primary)' }} title={c.company}>
                  {c.company}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── Pie / Donut Chart (Leads Share by Company) ────────── */
function CompanyPieChart({ data }: { data: CompanyStat[] }) {
  const total = data.reduce((sum, d) => sum + d.leads, 0);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="glass-card rounded-3xl p-6 md:p-8 flex flex-col justify-between">
      <div className="mb-4">
        <h3 className="text-lg font-black text-[var(--text-primary)] flex items-center gap-2">
          <PieIcon size={18} className="text-[#5b21b6]" />
          Leads Distribution (Pie)
        </h3>
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Share of captured leads per company
        </p>
      </div>

      {total === 0 ? (
        <p className="text-xs font-bold py-12 text-center" style={{ color: 'var(--text-muted)' }}>No captured leads to chart yet.</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
          <div className="relative w-40 h-40 shrink-0">
            <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
              <circle cx="80" cy="80" r={radius} fill="transparent" stroke="rgba(37,99,235,0.08)" strokeWidth="22" />
              {data.filter(d => d.leads > 0).map((d, idx) => {
                const frac = d.leads / total;
                const dash = frac * circumference;
                const strokeDashoffset = -offsetAcc;
                offsetAcc += dash;
                return (
                  <circle
                    key={idx}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="transparent"
                    stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                    strokeWidth="22"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={strokeDashoffset}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-black text-[var(--text-primary)]">{total}</span>
              <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Leads</span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5">
            {data.map((d, idx) => {
              const pct = total > 0 ? Math.round((d.leads / total) * 100) : 0;
              return (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                    <span className="font-bold truncate text-[var(--text-primary)]">{d.company}</span>
                  </div>
                  <span className="font-black shrink-0" style={{ color: 'var(--text-secondary)' }}>
                    {d.leads} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Line Graph (14-Day Lead Capture Trend) ────────────── */
function LeadsLineChart({ timeline }: { timeline: TimelinePoint[] }) {
  const maxVal = Math.max(...timeline.map(t => t.leads), 1);
  const w = 640;
  const h = 180;
  const padX = 24;
  const padY = 20;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const points = timeline.map((t, i) => {
    const x = timeline.length > 1 ? padX + (i / (timeline.length - 1)) * innerW : padX + innerW / 2;
    const y = padY + innerH - (t.leads / maxVal) * innerH;
    return { x, y, ...t };
  });

  const polyPoints = points.map(p => `${p.x},${p.y}`).join(' ');
  const areaPoints = points.length
    ? `${points[0].x},${padY + innerH} ${polyPoints} ${points[points.length - 1].x},${padY + innerH}`
    : '';

  return (
    <div className="glass-card rounded-3xl p-6 md:p-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-black text-[var(--text-primary)] flex items-center gap-2">
            <TrendingUp size={18} className="text-[#00d4ff]" />
            Leads Captured Trend (Line Graph — Last 14 Days)
          </h3>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Daily extraction volume over time
          </p>
        </div>
      </div>

      {points.length === 0 ? (
        <p className="text-xs font-bold py-10 text-center" style={{ color: 'var(--text-muted)' }}>No timeline data yet.</p>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${w} ${h + 24}`} className="w-full min-w-[460px] h-52">
            <defs>
              <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#5b21b6" />
                <stop offset="52%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#00d4ff" />
              </linearGradient>
              <linearGradient id="areaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(37,99,235,0.25)" />
                <stop offset="100%" stopColor="rgba(0,212,255,0.01)" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((frac, idx) => {
              const y = padY + innerH * (1 - frac);
              return (
                <line key={idx} x1={padX} y1={y} x2={w - padX} y2={y} stroke="rgba(37,99,235,0.08)" strokeDasharray="4 4" />
              );
            })}

            <polygon points={areaPoints} fill="url(#areaGrad)" />
            <polyline fill="none" stroke="url(#lineGrad)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polyPoints} />

            {points.map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r="4.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
                {p.leads > 0 && (
                  <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="800" fill="#020617">
                    {p.leads}
                  </text>
                )}
                {(i % 2 === 0 || i === points.length - 1) && (
                  <text x={p.x} y={h + 14} textAnchor="middle" fontSize="9" fontWeight="700" fill="#64748b">
                    {p.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

/* ─── Separated Per-Device Bar Chart ────────────────────── */
function DeviceBarChart({ fleet }: { fleet: FleetItem[] }) {
  const maxLeads = Math.max(...fleet.map(f => f.leads), 1);

  return (
    <div className="glass-card rounded-3xl p-6 md:p-8">
      <div className="mb-6">
        <h3 className="text-lg font-black text-[var(--text-primary)] flex items-center gap-2">
          <Smartphone size={18} className="text-[#2563eb]" />
          Leads per Connected Device (Bar Chart)
        </h3>
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Separated performance across individual WhatsApp sessions
        </p>
      </div>

      {fleet.length === 0 ? (
        <p className="text-xs font-bold py-10 text-center" style={{ color: 'var(--text-muted)' }}>No devices registered yet.</p>
      ) : (
        <div className="space-y-4">
          {fleet.map((f, idx) => {
            const pct = Math.max((f.leads / maxLeads) * 100, f.leads > 0 ? 4 : 0);
            const isConnected = f.status === 'connected';
            return (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${isConnected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    <span className="font-black text-[var(--text-primary)] truncate">{f.name}</span>
                    {f.company && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-[#2563eb] truncate">
                        {f.company}
                      </span>
                    )}
                  </div>
                  <span className="font-black text-[var(--text-primary)] shrink-0">{f.leads} leads</span>
                </div>
                <div className="w-full h-3 rounded-full overflow-hidden" style={{ background: 'rgba(37,99,235,0.08)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      background: 'linear-gradient(90deg, #5b21b6 0%, #2563eb 52%, #00d4ff 100%)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── Activity Feed Item ────────────────────────────────── */
function FeedItem({ item }: { item: any }) {
  return (
    <div
      className="flex items-center gap-3 md:gap-5 p-4 md:p-5 rounded-2xl transition-colors duration-200 hover:bg-[var(--bg-hover)] group"
      style={{
        background: 'var(--bg-deep)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center shrink-0" style={{
        background: 'linear-gradient(135deg, rgba(37,99,235,0.12), rgba(37,99,235,0.06))',
        border: '1px solid var(--border-glow)',
      }}>
        <User size={18} className="text-[var(--purple-mid)]" />
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="font-black text-[var(--text-primary)] text-xs md:text-sm truncate">
          {item.name}
        </h4>
        <p className="text-[9px] md:text-[10px] font-bold flex items-center gap-1.5 md:gap-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          <Clock size={10} />
          {item.time ? new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
          <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-ghost)' }} />
          <span className="text-[var(--purple-mid)] uppercase tracking-widest truncate">via {(item.session || 'fleet').replace('_', ' ')}</span>
        </p>
        {item.message && (
          <p className="text-[10px] md:text-[11px] italic mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
            "{item.message}"
          </p>
        )}
      </div>

      <div
        className="w-7 h-7 md:w-8 md:h-8 rounded-lg md:rounded-xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 shrink-0"
        style={{ background: 'var(--bg-hover)', color: 'var(--purple-mid)' }}>
        <ArrowUpRight size={14} className="md:w-4 md:h-4" />
      </div>
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────────── */
export default function DashboardOverview() {
  const cachedStats = getCachedData<Stats>('stats_overview');
  const [stats, setStats] = useState<Stats | null>(cachedStats);
  const [loading, setLoading] = useState(!cachedStats);

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  const apiUrl = rawApiUrl.replace(/\/$/, '');
  const { lastMessage } = useSharedWebSocket();

  const fetchStats = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (!token) {
        window.location.href = '/';
        return;
      }
      const headers: HeadersInit = { Authorization: `Bearer ${token}` };
      const response = await fetch(`${apiUrl}/stats/overview`, { headers });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          localStorage.clear();
          window.location.href = '/';
          return;
        }
        setLoading(false);
        return;
      }

      const data = await response.json();
      setStats(data);
      setCachedData('stats_overview', data);
      setLoading(false);
    } catch {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStats(); }, []);
  useEffect(() => {
    if (lastMessage && (lastMessage.event === 'lead_updated' || lastMessage.event === 'session_updated' || lastMessage.event === 'bulk_lead_updated')) {
      fetchStats();
    }
  }, [lastMessage]);

  if (loading || !stats) {
    return (
      <div className="py-40 flex flex-col items-center justify-center space-y-6">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 rounded-full animate-spin"
            style={{ border: '3px solid rgba(14,165,233,0.15)', borderTopColor: '#2563eb' }} />
          <div className="absolute inset-0 flex items-center justify-center">
            <Zap size={18} className="text-[#2563eb]" />
          </div>
        </div>
        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
          Loading Analytics...
        </p>
      </div>
    );
  }

  const companyAnalytics = stats.company_analytics ?? [];
  const timeline = stats.timeline ?? [];
  const fleet = stats.fleet ?? [];

  return (
    <div className="space-y-6 md:space-y-8 pb-20">
      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6">
        <StatCard
          value={stats.summary.total_leads}
          label="Leads Captured"
          icon={<Users size={24} />}
          gradient="linear-gradient(135deg, #2563eb, #1e3a8a)"
          glowColor="#0ea5e9"
        />
        <StatCard
          value={stats.summary.active_fleet}
          label="Connected Devices"
          icon={<Smartphone size={24} />}
          gradient="linear-gradient(135deg, #059669, #047857)"
          glowColor="#10b981"
        />
        <StatCard
          value={stats.total_bulk ?? 0}
          label="Bulk Leads Staged"
          icon={<Layers size={24} />}
          gradient="linear-gradient(135deg, #6d28d9, #4c1d95)"
          glowColor="#8b5cf6"
        />
      </div>

      {/* ── Superadmin Company & Device Analytics (Bar + Pie) ── */}
      {stats.is_superadmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CompanyBarChart data={companyAnalytics} />
          <CompanyPieChart data={companyAnalytics} />
        </div>
      )}

      {/* ── 14-Day Line Graph ── */}
      <LeadsLineChart timeline={timeline} />

      {/* ── Separated Per-Device Bar Chart + Per-Company Device Cards ── */}
      <div className={`grid grid-cols-1 ${stats.is_superadmin && companyAnalytics.length > 0 ? 'lg:grid-cols-2' : ''} gap-6`}>
        <DeviceBarChart fleet={fleet} />

        {stats.is_superadmin && companyAnalytics.length > 0 && (
          <div className="glass-card rounded-3xl p-6 md:p-8 space-y-4">
            <div>
              <h3 className="text-lg font-black text-[var(--text-primary)] flex items-center gap-2">
                <Briefcase size={18} className="text-[#5b21b6]" />
                Companies &amp; Their Devices (Separated)
              </h3>
              <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Each company&apos;s connected devices and leads
              </p>
            </div>
            <div className="space-y-3 max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
              {companyAnalytics.map((c, idx) => (
                <div key={idx} className="p-4 rounded-2xl border space-y-2.5"
                  style={{ background: 'var(--bg-deep)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-sm text-[var(--text-primary)] truncate">{c.company}</span>
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-[#2563eb]">{c.leads} Leads</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                        {c.connected_devices}/{c.total_devices} Online
                      </span>
                    </div>
                  </div>
                  {c.devices.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {c.devices.map((d, dIdx) => (
                        <div key={dIdx} className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border"
                          style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                          <Wifi size={11} className={d.status === 'connected' ? 'text-emerald-500' : 'text-slate-400'} />
                          <span className="text-[var(--text-primary)]">{d.name}</span>
                          <span className="text-[#2563eb] font-black">({d.leads})</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>No devices linked</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Live Activity Feed ── */}
      <div className="glass-card rounded-3xl p-6 md:p-8">
        <div className="flex items-center justify-between mb-6 md:mb-8">
          <div>
            <h3 className="text-lg md:text-xl font-black text-[var(--text-primary)] mb-1">Live Activity Feed</h3>
            <p className="text-[10px] md:text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              Real-time extractions across your fleet
            </p>
          </div>
          <a
            href="/dashboard/leads"
            className="flex items-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-lg md:rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest transition-colors"
            style={{ background: 'var(--bg-hover)', color: 'var(--purple-mid)', border: '1px solid var(--border-glow)' }}
          >
            View All <ChevronRight size={12} />
          </a>
        </div>

        <div className="space-y-2 md:space-y-3">
          {stats.recent.length > 0 ? (
            stats.recent.map((item, i) => (
              <FeedItem key={i} item={item} />
            ))
          ) : (
            <div className="py-16 md:py-24 text-center">
              <div className="w-12 h-12 md:w-16 md:h-16 rounded-xl md:rounded-2xl flex items-center justify-center mx-auto mb-4 md:mb-5"
                style={{ background: 'var(--bg-hover)', border: '1px dashed var(--border-glow)' }}>
                <Activity size={24} className="md:w-7 md:h-7" style={{ color: 'var(--text-ghost)' }} />
              </div>
              <p className="text-sm md:text-base font-black text-[var(--text-primary)] mb-1 md:mb-2">No Recent Activity</p>
              <p className="text-[10px] md:text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-ghost)' }}>
                Awaiting first lead extraction...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
