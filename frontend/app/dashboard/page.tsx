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
  Wifi,
  WifiOff,
  Sparkles,
  Layers
} from 'lucide-react';
import { useWebSocket } from '../hooks/useWebSocket';

interface Stats {
  summary: { total_leads: number; active_fleet: number; total_bulk?: number };
  fleet: Array<{ name: string; leads: number }>;
  recent: Array<{ id: number; name: string; time: string; session: string; message?: string }>;
  total_bulk?: number;
}

/* ─── Stat Card ─────────────────────────────────────────── */
function StatCard({ value, label, icon, gradient, glowColor, trend }: any) {
  return (
    <div
      className="glass-card rounded-3xl p-6 md:p-8 relative overflow-hidden group cursor-pointer shadow-lg"
      style={{ boxShadow: `0 4px 20px ${glowColor}10`, border: `1px solid ${glowColor}20` }}
    >
      {/* Glow bg */}
      <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full opacity-10 group-hover:opacity-25 transition-opacity duration-300 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${glowColor}, transparent)` }} />

      {/* Icon */}
      <div
        className="w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center mb-6 relative"
        style={{ background: gradient, boxShadow: `0 8px 24px ${glowColor}40` }}>
        <div className="absolute inset-0 rounded-2xl opacity-30"
          style={{ background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.3), transparent)' }} />
        <span className="text-white relative z-10">{icon}</span>
      </div>

      {/* Value */}
      <div className="mb-2 flex items-end gap-3">
        <h4 className="text-4xl md:text-5xl font-black text-[var(--text-primary)] tracking-tighter leading-none drop-shadow-sm">
          {value}
        </h4>
      </div>

      <p className="text-[10px] md:text-xs font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--text-secondary)' }}>{label}</p>
    </div>
  );
}

/* ─── Activity Feed Item ────────────────────────────────── */
function FeedItem({ item }: { item: any }) {
  return (
    <div
      className="flex items-center gap-3 md:gap-5 p-4 md:p-5 rounded-2xl transition-colors duration-200 hover:bg-[var(--bg-hover)] group cursor-pointer"
      style={{
        background: 'var(--bg-deep)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {/* Avatar */}
      <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center shrink-0 relative" style={{
        background: 'linear-gradient(135deg, rgba(37,99,235,0.12), rgba(37,99,235,0.06))',
        border: '1px solid var(--border-glow)',
      }}>
        <User size={18} className="text-[var(--purple-mid)]" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <h4 className="font-black text-[var(--text-primary)] text-xs md:text-sm truncate group-hover:text-[var(--purple-mid)] transition-colors">
          {item.name}
        </h4>
        <p className="text-[9px] md:text-[10px] font-bold flex items-center gap-1.5 md:gap-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          <Clock size={10} />
          {new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-ghost)' }} />
          <span className="text-[var(--purple-mid)] uppercase tracking-widest truncate">via {item.session.replace('_', ' ')}</span>
        </p>
        {item.message && (
          <p className="text-[10px] md:text-[11px] italic mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
            "{item.message}"
          </p>
        )}
      </div>

      {/* Arrow */}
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
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  const apiUrl = rawApiUrl.replace(/\/$/, '');
  const rawWsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000/ws';
  const wsUrl = rawWsUrl.endsWith('/ws') ? rawWsUrl : `${rawWsUrl.replace(/\/$/, '')}/ws`;
  const { isConnected, lastMessage } = useWebSocket(wsUrl);

  const fetchStats = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (!token) {
        window.location.href = '/';
        return;
      }
      const headers: HeadersInit = { 'Authorization': `Bearer ${token}` };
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
      setLoading(false);
    } catch (e) {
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
      <div className="py-40 flex flex-col items-center justify-center space-y-8">
        <div className="relative w-20 h-20">
          <div className="absolute inset-0 rounded-full"
            style={{ border: '3px solid rgba(14,165,233,0.1)', borderTopColor: '#0ea5e9' }} />
          <div className="absolute inset-0 flex items-center justify-center">
            <Zap size={18} className="text-purple-500" />
          </div>
        </div>
        <div className="text-center space-y-2">
          <p className="text-[var(--text-primary)] font-black text-lg">Initializing War Room</p>
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
            Syncing intelligence pipeline...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 pb-20">

      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-[var(--text-primary)]">
            Intelligence <span className="gradient-text">War Room</span>
          </h2>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6">
        <StatCard
          title="Total Intelligence"
          value={stats.summary.total_leads}
          label="Leads Captured"
          icon={<Users size={24} />}
          gradient="linear-gradient(135deg, #2563eb, #1e3a8a)"
          glowColor="#0ea5e9"
        />
        <StatCard
          title="Active Fleet"
          value={stats.summary.active_fleet}
          label="Connected Devices"
          icon={<Smartphone size={24} />}
          gradient="linear-gradient(135deg, #059669, #047857)"
          glowColor="#10b981"
        />
        <StatCard
          title="Bulk Staged Data"
          value={stats.total_bulk ?? 0}
          label="Bulk Leads Staged"
          icon={<Layers size={24} />}
          gradient="linear-gradient(135deg, #6d28d9, #4c1d95)"
          glowColor="#8b5cf6"
        />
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

