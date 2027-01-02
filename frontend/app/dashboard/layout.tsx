'use client';

import React, { useState, useEffect, Suspense } from 'react';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Settings,
  LogOut,
  Zap,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Briefcase,
  BarChart2,
  Database,
  Cpu,
  Globe,
  User,
  Mail
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { HeaderProvider, useHeaderActions } from './HeaderContext';
import { WebSocketProvider } from './WebSocketContext';

function NavItem({
  icon,
  label,
  href,
  active,
  expanded,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  href: string;
  active: boolean;
  expanded: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      prefetch={true}
      onClick={onClick}
      title={!expanded ? label : undefined}
      className={`flex items-center ${expanded ? 'gap-4 px-5' : 'justify-center px-0'} py-4 rounded-2xl transition-all duration-200 group font-bold text-sm relative overflow-hidden ${
        active
          ? 'text-[#020617] shadow-sm'
          : 'text-[#020617] hover:bg-blue-500/5'
      }`}
      style={active ? {
        background: 'linear-gradient(135deg, rgba(91,33,182,0.16) 0%, rgba(37,99,235,0.14) 55%, rgba(0,212,255,0.2) 100%)',
        borderLeft: '3px solid #2563eb',
      } : undefined}
    >
      <span className="shrink-0 transition-colors text-[#020617]">
        {icon}
      </span>
      {expanded && <span className="tracking-tight whitespace-nowrap text-[#020617]">{label}</span>}
      {expanded && active && (
        <span className="ml-auto">
          <ChevronRight size={14} className="text-[#020617] opacity-70" />
        </span>
      )}
    </Link>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <WebSocketProvider>
      <HeaderProvider>
        <Suspense fallback={null}>
          <DashboardShell>{children}</DashboardShell>
        </Suspense>
      </HeaderProvider>
    </WebSocketProvider>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSettingsTab = searchParams.get('tab') || (pathname.startsWith('/dashboard/settings') ? 'ai' : '');
  const { actions, filters } = useHeaderActions();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(pathname.startsWith('/dashboard/settings'));
  
  // Auth state
  const [role, setRole] = useState('user');
  const [displayName, setDisplayName] = useState('User');
  const [companyName, setCompanyName] = useState('');
  const [allowBulk, setAllowBulk] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedRole = localStorage.getItem('role');
      const storedName = localStorage.getItem('display_name');
      const storedCompany = localStorage.getItem('company_name');
      const storedAllowBulk = localStorage.getItem('allow_bulk') === 'true';
      
      if (!storedRole) {
        router.push('/');
        return;
      }
      
      setRole(storedRole);
      setDisplayName(storedName || 'User');
      setCompanyName(storedCompany || 'Client Company');
      setAllowBulk(storedAllowBulk);

      // Strict frontend RBAC route guards
      if (storedRole !== 'superadmin') {
        if (pathname.startsWith('/dashboard/users')) {
          router.replace('/dashboard');
          return;
        }
        if (!storedAllowBulk && pathname.startsWith('/dashboard/bulk-data')) {
          router.replace('/dashboard');
          return;
        }
        const settingsTab = searchParams.get('tab');
        if (pathname.startsWith('/dashboard/settings') && settingsTab !== 'agents' && settingsTab !== 'alerts') {
          router.replace('/dashboard/settings?tab=agents');
          return;
        }
      }
    }
  }, [router, pathname, searchParams]);

  const navItems = [
    { href: '/dashboard', label: 'Overview', icon: <LayoutDashboard size={20} /> },
    { href: '/dashboard/leads', label: 'Leads', icon: <Users size={20} /> },
    { href: '/dashboard/leads-dashboard', label: 'Leads Dashboard', icon: <BarChart2 size={20} /> },
    ...((allowBulk || role === 'superadmin') ? [
      { href: '/dashboard/bulk-data', label: 'Bulk Data', icon: <Database size={20} /> }
    ] : []),
    { href: '/dashboard/whatsapp', label: 'WhatsApp', icon: <MessageSquare size={20} /> },
    ...(role === 'superadmin' ? [
      { href: '/dashboard/users', label: 'Companies', icon: <Briefcase size={20} /> }
    ] : []),
  ];

  const settingsSubItems = [
    ...(role === 'superadmin' ? [
      { id: 'ai', label: 'AI Engine', icon: <Cpu size={16} /> },
      { id: 'database', label: 'Database', icon: <Database size={16} /> },
    ] : []),
    { id: 'agents', label: 'Agents Location', icon: <Users size={16} /> },
    { id: 'alerts', label: 'Email & Alerts', icon: <Mail size={16} /> },
    ...(role === 'superadmin' ? [
      { id: 'api', label: 'API & Webhooks', icon: <Globe size={16} /> },
      { id: 'account', label: 'Account', icon: <User size={16} /> },
    ] : []),
  ];

  const handleSignOut = () => {
    const isAdmin = role === 'superadmin';
    localStorage.clear();
    router.push(isAdmin ? '/admin' : '/');
  };

  const SidebarContent = ({ expanded, isMobile = false }: { expanded: boolean; isMobile?: boolean }) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`flex items-center ${expanded ? 'gap-3 px-2' : 'justify-center px-0'} mb-10`}>
        <div className="w-10 h-10 md:w-12 md:h-12 flex items-center justify-center relative overflow-hidden shrink-0">
          <img src="/logo.png" alt="ChatLeadsAI Logo" className="w-full h-full object-contain" />
        </div>
        {expanded && (
          <div>
            <h1 className="text-lg md:text-xl font-black tracking-tight gradient-text whitespace-nowrap">ChatLeads</h1>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1.5">
        {navItems.map((item) => (
          <div key={item.href}>
            <NavItem
              {...item}
              expanded={expanded}
              active={
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href)
              }
              onClick={() => setMobileOpen(false)}
            />
          </div>
        ))}

        {/* Settings Flyout (Desktop) / Accordion (Mobile) */}
        <div
          className="relative"
          onMouseEnter={() => { if (!isMobile) setSettingsOpen(true); }}
          onMouseLeave={() => { if (!isMobile) setSettingsOpen(false); }}
        >
          <button
            type="button"
            title={!expanded ? 'Settings' : undefined}
            onClick={() => setSettingsOpen((v) => !v)}
            className={`w-full flex items-center ${expanded ? 'gap-4 px-5' : 'justify-center px-0'} py-4 rounded-2xl transition-all duration-200 font-bold text-sm text-[#020617] hover:bg-blue-500/5 ${
              pathname.startsWith('/dashboard/settings') ? 'shadow-sm' : ''
            }`}
            style={pathname.startsWith('/dashboard/settings') ? {
              background: 'linear-gradient(135deg, rgba(91,33,182,0.16) 0%, rgba(37,99,235,0.14) 55%, rgba(0,212,255,0.2) 100%)',
              borderLeft: '3px solid #2563eb',
            } : undefined}
          >
            <span className="shrink-0 text-[#020617]">
              <Settings size={20} />
            </span>
            {expanded && (
              <>
                <span className="tracking-tight whitespace-nowrap text-[#020617]">Settings</span>
                <span className="ml-auto text-[#020617] opacity-70">
                  {isMobile ? (settingsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : <ChevronRight size={14} />}
                </span>
              </>
            )}
          </button>

          {/* Desktop: Floating Flyout outside the sidebar */}
          {!isMobile && settingsOpen && (
            <div className="absolute left-full top-0 pl-2 z-50">
              <div
                className="w-56 rounded-2xl p-2 shadow-2xl space-y-1 border"
                style={{
                  background: '#ffffff',
                  borderColor: 'rgba(37,99,235,0.2)',
                  boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14)',
                }}
              >
                {settingsSubItems.map((sub) => {
                  const subActive = pathname.startsWith('/dashboard/settings') &&
                    (currentSettingsTab === sub.id || (!searchParams.get('tab') && sub.id === (role === 'superadmin' ? 'ai' : 'agents')));
                  return (
                    <a
                      key={sub.id}
                      href={`/dashboard/settings?tab=${sub.id}`}
                      onClick={() => setSettingsOpen(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                        subActive
                          ? 'text-[#2563eb]'
                          : 'text-[#020617] hover:bg-blue-500/5'
                      }`}
                      style={subActive ? {
                        background: 'linear-gradient(135deg, rgba(91,33,182,0.12) 0%, rgba(37,99,235,0.1) 55%, rgba(0,212,255,0.14) 100%)',
                      } : undefined}
                    >
                      <span className="shrink-0">{sub.icon}</span>
                      <span className="whitespace-nowrap">{sub.label}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mobile: Inline Accordion */}
          {isMobile && expanded && settingsOpen && (
            <div className="mt-1 ml-4 pl-3 space-y-1 border-l" style={{ borderColor: 'rgba(37,99,235,0.2)' }}>
              {settingsSubItems.map((sub) => {
                const subActive = pathname.startsWith('/dashboard/settings') &&
                  (currentSettingsTab === sub.id || (!searchParams.get('tab') && sub.id === (role === 'superadmin' ? 'ai' : 'agents')));
                return (
                  <a
                    key={sub.id}
                    href={`/dashboard/settings?tab=${sub.id}`}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                      subActive
                        ? 'bg-white/80 text-[#2563eb] shadow-sm'
                        : 'text-[#020617] hover:bg-blue-500/5'
                    }`}
                  >
                    <span className="shrink-0">{sub.icon}</span>
                    <span className="whitespace-nowrap">{sub.label}</span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* Profile + Sign Out */}
      <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          title={!expanded ? `${displayName} (${role === 'superadmin' ? 'System Admin' : companyName})` : undefined}
          className={`flex items-center ${expanded ? 'gap-3 px-3 py-2.5' : 'justify-center px-0 py-2'} rounded-2xl`}
          style={{ background: 'rgba(255,255,255,0.55)', border: '1px solid rgba(37,99,235,0.12)' }}
        >
          <div
            className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-white font-black text-xs uppercase shadow-sm"
            style={{
              background: 'linear-gradient(135deg, #5b21b6 0%, #2563eb 52%, #00d4ff 100%)',
            }}
          >
            {displayName.charAt(0)}
          </div>
          {expanded && (
            <div className="min-w-0">
              <p className="text-xs font-black text-[#020617] capitalize truncate">{displayName}</p>
              <p className="text-[9px] font-bold uppercase tracking-widest truncate" style={{ color: 'var(--text-muted)' }}>
                {role === 'superadmin' ? 'System Admin' : companyName}
              </p>
            </div>
          )}
        </div>

        <button
          onClick={handleSignOut}
          title={!expanded ? 'Sign Out' : undefined}
          className={`flex items-center ${expanded ? 'gap-3 px-5' : 'justify-center px-0'} py-3.5 text-sm font-bold w-full rounded-2xl transition-colors duration-200 hover:bg-red-500/5 hover:text-red-600 text-[#020617] group`}
        >
          <LogOut size={18} className="shrink-0" />
          {expanded && <span className="whitespace-nowrap">Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-void)] font-sans">

      {/* ── Desktop Sidebar (fixed 80px footprint, overlays content on hover) ── */}
      <div className="hidden lg:block w-20 shrink-0 relative z-30">
        <aside
          onMouseEnter={() => setSidebarHovered(true)}
          onMouseLeave={() => setSidebarHovered(false)}
          className={`absolute inset-y-0 left-0 flex flex-col transition-all duration-200 ${
            sidebarHovered ? 'w-72 p-6 shadow-2xl' : 'w-20 p-3'
          }`}
          style={{
            background: 'linear-gradient(180deg, rgba(91,33,182,0.14) 0%, rgba(37,99,235,0.11) 50%, rgba(0,212,255,0.16) 100%), #e9effa',
            borderRight: '1px solid rgba(37,99,235,0.22)',
            backdropFilter: 'blur(20px)',
          }}
        >
          <div className="absolute top-0 left-0 right-0 h-1 pointer-events-none"
            style={{ background: 'linear-gradient(90deg, #5b21b6 0%, #3b49df 100%)' }} />
          <div className="absolute top-0 right-0 w-px h-full pointer-events-none"
            style={{ background: 'linear-gradient(180deg, rgba(91,33,182,0.28), rgba(37,99,235,0.2) 50%, rgba(0,212,255,0.28))' }} />
          <SidebarContent expanded={sidebarHovered} />
        </aside>
      </div>

      {/* ── Mobile Sidebar Overlay ── */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="relative w-[280px] sm:w-72 flex flex-col p-4 sm:p-6 z-10 shadow-2xl"
            style={{
              background: 'linear-gradient(180deg, rgba(91,33,182,0.14) 0%, rgba(37,99,235,0.11) 50%, rgba(0,212,255,0.16) 100%), #e9effa',
              borderRight: '1px solid rgba(37,99,235,0.22)',
            }}
          >
            <button className="absolute top-4 right-4 p-2 rounded-xl text-[var(--purple-mid)] hover:bg-[var(--bg-hover)] transition-colors"
              onClick={() => setMobileOpen(false)}>
              <X size={18} />
            </button>
            <SidebarContent expanded={true} isMobile={true} />
          </aside>
        </div>
      )}

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">

        {/* ── Header ── */}
        <header className="h-16 md:h-20 flex items-center justify-between px-4 md:px-8 z-10 relative shrink-0 shadow-sm"
          style={{
            background: 'linear-gradient(90deg, rgba(91,33,182,0.05) 0%, rgba(37,99,235,0.05) 52%, rgba(0,212,255,0.08) 100%), rgba(255,255,255,0.92)',
            backdropFilter: 'blur(20px)',
          }}>
          <div className="absolute top-0 left-0 right-0 h-1 pointer-events-none"
            style={{ background: 'linear-gradient(90deg, #3b49df 0%, #2563eb 45%, #00d4ff 100%)' }} />
          <div className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
            style={{ background: 'linear-gradient(90deg, rgba(91,33,182,0.2) 0%, rgba(37,99,235,0.22) 52%, rgba(0,212,255,0.3) 100%)' }} />

          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            {/* Mobile menu */}
            <button
              className="lg:hidden p-2 rounded-xl bg-[var(--bg-hover)] text-[var(--text-secondary)] transition-colors shrink-0"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>

            <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)] truncate">
              {pathname === '/dashboard' && (
                <>Intelligence <span className="gradient-text">War Room</span></>
              )}
              {pathname.startsWith('/dashboard/leads-dashboard') && (
                <>Leads <span className="gradient-text">Dashboard</span></>
              )}
              {pathname === '/dashboard/leads' && (
                <>{role === 'superadmin' ? 'All Company' : 'Identity'} <span className="gradient-text">Leads</span></>
              )}
              {pathname.startsWith('/dashboard/bulk-data') && (
                <>Bulk <span className="gradient-text">Data Approval</span></>
              )}
              {pathname.startsWith('/dashboard/whatsapp') && (
                <>Device <span className="gradient-text">Fleet</span></>
              )}
              {pathname.startsWith('/dashboard/users') && (
                <>Client <span className="gradient-text">Companies</span></>
              )}
              {pathname.startsWith('/dashboard/settings') && (
                <>System <span className="gradient-text">Settings</span></>
              )}
            </h1>
          </div>

          {/* Right: Page Action Buttons */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            {actions}
          </div>
        </header>

        {/* ── Pinned Top-Bar Filters ── */}
        {filters && (
          <div
            className="px-4 md:px-8 py-2.5 z-10 relative shrink-0 border-b"
            style={{
              background: 'linear-gradient(90deg, rgba(91,33,182,0.03) 0%, rgba(37,99,235,0.03) 52%, rgba(0,212,255,0.05) 100%), rgba(255,255,255,0.95)',
              borderColor: 'rgba(37,99,235,0.12)',
              backdropFilter: 'blur(16px)',
            }}
          >
            <div className="max-w-[1600px] mx-auto">
              {filters}
            </div>
          </div>
        )}

        {/* ── Content ── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 lg:p-10 custom-scrollbar relative"
          style={{ background: 'var(--bg-void)' }}>
          {/* Content glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-64 pointer-events-none"
            style={{ background: 'radial-gradient(ellipse 60% 100% at 50% 0%, rgba(37,99,235,0.03) 0%, transparent 100%)' }} />
          <div className="relative z-10 w-full h-full max-w-[1600px] mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

