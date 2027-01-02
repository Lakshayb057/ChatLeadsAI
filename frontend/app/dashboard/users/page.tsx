'use client';

import React, { useState, useEffect } from 'react';
import { TopBarActions } from '../HeaderContext';
import { getCachedData, setCachedData } from '../../hooks/useDashboardCache';
import {
  Briefcase, Plus, Trash2, Mail, Lock, ShieldAlert,
  Loader2, CheckCircle2, AlertCircle, Smartphone, User, Globe, Edit2
} from 'lucide-react';

interface CompanyUser {
  id: number;
  email: string;
  display_name: string;
  role: string;
  company_name: string;
  max_sessions: number;
  is_active: boolean;
  allow_bulk: boolean;
  allow_name: boolean;
  allow_mobile: boolean;
  allow_email: boolean;
  allow_arn: boolean;
  allow_pan: boolean;
  allow_dob: boolean;
  allow_city: boolean;
  allow_company: boolean;
  allow_designation: boolean;
  alert_email?: string | null;
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

export default function CompaniesPage() {
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState<CompanyUser | null>(null);

  // Form Fields
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [maxSessions, setMaxSessions] = useState(3);
  const [allowBulk, setAllowBulk] = useState(false);
  const [allowName, setAllowName] = useState(true);
  const [allowMobile, setAllowMobile] = useState(true);
  const [allowEmail, setAllowEmail] = useState(true);
  const [allowArn, setAllowArn] = useState(true);
  const [allowPan, setAllowPan] = useState(true);
  const [allowDob, setAllowDob] = useState(true);
  const [allowCity, setAllowCity] = useState(true);
  const [allowCompany, setAllowCompany] = useState(true);
  const [allowDesignation, setAllowDesignation] = useState(true);
  const [alertEmail, setAlertEmail] = useState('');
  const [formError, setFormError] = useState('');

  // Fetch registered companies
  const fetchCompanies = async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/users/`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to retrieve corporate client list.');
      }

      const data = await response.json();
      setUsers(data);
      setCachedData('companies_users', data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Connection lost. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = getCachedData<CompanyUser[]>('companies_users');
    if (cached) {
      setUsers(cached);
      setLoading(false);
      fetchCompanies(true);
    } else {
      fetchCompanies(false);
    }
  }, []);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');

    try {
      const token = localStorage.getItem('token');
      const isEditing = !!editingUser;
      const url = isEditing ? `${API_URL}/users/${editingUser.id}` : `${API_URL}/users/create`;
      const method = isEditing ? 'PUT' : 'POST';

      const body: any = {
        display_name: displayName.trim(),
        email: email.trim(),
        company_name: companyName.trim(),
        max_sessions: Number(maxSessions),
        allow_bulk: allowBulk,
        allow_name: allowName,
        allow_mobile: allowMobile,
        allow_email: allowEmail,
        allow_arn: allowArn,
        allow_pan: allowPan,
        allow_dob: allowDob,
        allow_city: allowCity,
        allow_company: allowCompany,
        allow_designation: allowDesignation,
        alert_email: alertEmail.trim() || null,
      };

      if (!isEditing || password.trim()) {
        body.password = password;
      }

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Could not ${isEditing ? 'update' : 'register'} client company.`);
      }

      // Success
      setModalOpen(false);
      setEditingUser(null);
      // Reset form
      setDisplayName('');
      setEmail('');
      setPassword('');
      setCompanyName('');
      setMaxSessions(3);
      setAllowBulk(false);
      setAllowName(true);
      setAllowMobile(true);
      setAllowEmail(true);
      setAllowArn(true);
      setAllowPan(true);
      setAllowDob(true);
      setAllowCity(true);
      setAllowCompany(true);
      setAllowDesignation(true);
      setAlertEmail('');
      
      // Refresh list
      fetchCompanies();
    } catch (err: any) {
      setFormError(err.message || 'Fail-safe error saving company user.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (user: CompanyUser) => {
    setEditingUser(user);
    setDisplayName(user.display_name);
    setEmail(user.email);
    setCompanyName(user.company_name);
    setMaxSessions(user.max_sessions);
    setAllowBulk(user.allow_bulk || false);
    setAllowName(user.allow_name !== false);
    setAllowMobile(user.allow_mobile !== false);
    setAllowEmail(user.allow_email !== false);
    setAllowArn(user.allow_arn !== false);
    setAllowPan(user.allow_pan !== false);
    setAllowDob(user.allow_dob !== false);
    setAllowCity(user.allow_city !== false);
    setAllowCompany(user.allow_company !== false);
    setAllowDesignation(user.allow_designation !== false);
    setAlertEmail(user.alert_email || '');
    setPassword(''); // leave blank for no change
    setModalOpen(true);
  };

  const handleAddClick = () => {
    setEditingUser(null);
    setDisplayName('');
    setEmail('');
    setCompanyName('');
    setMaxSessions(3);
    setAllowBulk(false);
    setAllowName(true);
    setAllowMobile(true);
    setAllowEmail(true);
    setAllowArn(true);
    setAllowPan(true);
    setAllowDob(true);
    setAllowCity(true);
    setAllowCompany(true);
    setAllowDesignation(true);
    setAlertEmail('');
    setPassword('');
    setModalOpen(true);
  };

  const handleDeleteCompany = async (id: number) => {
    if (!confirm('Are you absolutely sure you want to delete this company? All associated devices and data will be permanently removed.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/users/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete company user.');
      }

      setUsers(prev => prev.filter(u => u.id !== id));
    } catch (err: any) {
      alert(err.message || 'Error occurred during deletion.');
    }
  };

  const totalSessionsAllotted = users.reduce((acc, user) => acc + user.max_sessions, 0);

  return (
    <div className="space-y-8 animate-fade-in pb-20">
      <TopBarActions>
        <button onClick={handleAddClick}
          className="btn-primary px-4 md:px-5 py-2.5 rounded-xl font-black text-xs md:text-sm flex items-center gap-2 group">
          <Plus size={16} />
          Add Company Client
        </button>
      </TopBarActions>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Metric 1 */}
        <div className="glass-card rounded-3xl p-6 flex items-center justify-between" style={{ border: '1px solid var(--border-subtle)', boxShadow: 'var(--glow-soft)' }}>
          <div>
            <p className="text-2xl font-black text-[var(--text-primary)]">{users.length}</p>
            <p className="text-[10px] font-black uppercase tracking-wider mt-1 text-[var(--text-muted)]">Active Companies</p>
          </div>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-violet-50 text-[var(--purple-mid)] border border-violet-100">
            <Globe size={20} />
          </div>
        </div>
        {/* Metric 2 */}
        <div className="glass-card rounded-3xl p-6 flex items-center justify-between" style={{ border: '1px solid var(--border-subtle)', boxShadow: 'var(--glow-soft)' }}>
          <div>
            <p className="text-2xl font-black text-[var(--text-primary)]">{totalSessionsAllotted}</p>
            <p className="text-[10px] font-black uppercase tracking-wider mt-1 text-[var(--text-muted)]">Allotted WhatsApp Sessions</p>
          </div>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600 border border-emerald-100">
            <Smartphone size={20} />
          </div>
        </div>
        {/* Metric 3 */}
        <div className="glass-card rounded-3xl p-6 flex items-center justify-between" style={{ border: '1px solid var(--border-subtle)', boxShadow: 'var(--glow-soft)' }}>
          <div>
            <p className="text-2xl font-black text-emerald-600">100%</p>
            <p className="text-[10px] font-black uppercase tracking-wider mt-1 text-[var(--text-muted)]">System Cloud Health</p>
          </div>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600 border border-emerald-100">
            <CheckCircle2 size={20} />
          </div>
        </div>
      </div>

      {/* Main Database Table Card */}
      <div className="glass-card rounded-3xl overflow-hidden" style={{ border: '1px solid var(--border-subtle)', boxShadow: 'var(--glow-purple)' }}>
        
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 className="animate-spin text-[var(--purple-mid)]" size={32} />
            <p className="text-sm font-bold text-[var(--text-secondary)]">Retrieving client database...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <AlertCircle className="text-red-500" size={32} />
            <p className="text-sm font-bold text-red-600">{error}</p>
            <button onClick={() => fetchCompanies(false)} className="mt-3 px-5 py-2.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-bright)] text-xs font-black text-[var(--purple-mid)]">
              Retry Sync
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <div className="w-16 h-16 rounded-3xl flex items-center justify-center bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
              <Briefcase size={28} className="text-[var(--text-ghost)]" />
            </div>
            <div>
              <p className="text-base font-black text-[var(--text-primary)]">No Companies Registered</p>
              <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">Get started by provisioning your first corporate client account.</p>
            </div>
            <button onClick={handleAddClick}
              className="btn-primary px-6 py-3 rounded-xl font-black text-sm flex items-center gap-2 mt-2">
              <Plus size={16} /> Provision Client Account
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b bg-[var(--bg-hover)]" style={{ borderColor: 'var(--border-subtle)' }}>
                  <th className="py-5 px-8 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">Company Name</th>
                  <th className="py-5 px-6 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">Primary Admin</th>
                  <th className="py-5 px-6 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">WhatsApp Quota</th>
                  <th className="py-5 px-6 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">Bulk Data</th>
                  <th className="py-5 px-6 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">Status</th>
                  <th className="py-5 px-8 text-right text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-[var(--bg-hover)] transition-colors duration-200">
                    <td className="py-6 px-8">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-violet-50 text-[var(--purple-mid)] border border-violet-100 font-black text-sm capitalize">
                          {user.company_name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-black text-[var(--text-primary)]">{user.company_name}</p>
                          <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mt-0.5">Corporate Seat</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-6 px-6">
                      <p className="text-sm font-black text-[var(--text-primary)]">{user.display_name}</p>
                      <p className="text-xs font-bold text-[var(--text-secondary)] mt-0.5">{user.email}</p>
                      <p className="text-[10px] font-bold mt-1 flex items-center gap-1" style={{ color: user.alert_email ? '#2563eb' : 'var(--text-ghost)' }}>
                        <Mail size={10} /> {user.alert_email ? `Alerts: ${user.alert_email}` : 'Alerts: Not configured'}
                      </p>
                    </td>
                    <td className="py-6 px-6">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black"
                        style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glow)', color: 'var(--purple-mid)' }}>
                        <Smartphone size={12} /> {user.max_sessions} Devices Max
                      </div>
                    </td>
                    <td className="py-6 px-6">
                      <div className="flex flex-col gap-1.5">
                        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest w-fit ${
                          user.allow_bulk 
                            ? 'bg-purple-50 border border-purple-100 text-[var(--purple-mid)]' 
                            : 'bg-gray-100/10 border border-[var(--border-subtle)] text-[var(--text-ghost)]'
                        }`}>
                          {user.allow_bulk ? 'Bulk Enabled' : 'Bulk Disabled'}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {user.allow_name !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-blue-500/10 text-blue-500 px-1.5 py-0.5 rounded">Name</span>}
                          {user.allow_mobile !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-500 px-1.5 py-0.5 rounded">Mob No</span>}
                          {user.allow_email !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded">Email</span>}
                          {user.allow_arn !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-indigo-500/10 text-indigo-500 px-1.5 py-0.5 rounded">App No</span>}
                          {user.allow_pan !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-violet-500/10 text-violet-500 px-1.5 py-0.5 rounded">Pan No</span>}
                          {user.allow_dob !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-cyan-500/10 text-cyan-500 px-1.5 py-0.5 rounded">DOB</span>}
                          {user.allow_city !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-rose-500/10 text-rose-500 px-1.5 py-0.5 rounded">City</span>}
                          {user.allow_company !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-teal-500/10 text-teal-600 px-1.5 py-0.5 rounded">Company</span>}
                          {user.allow_designation !== false && <span className="text-[8px] font-black uppercase tracking-widest bg-fuchsia-500/10 text-fuchsia-600 px-1.5 py-0.5 rounded">Designation</span>}
                          {user.allow_name === false && user.allow_mobile === false && user.allow_email === false && user.allow_arn === false && user.allow_pan === false && user.allow_dob === false && user.allow_city === false && user.allow_company === false && user.allow_designation === false && (
                            <span className="text-[8px] font-black uppercase tracking-widest bg-red-500/10 text-red-500 px-1.5 py-0.5 rounded">None Allowed</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-6 px-6">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-50 border border-emerald-100 text-emerald-700">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Active
                      </div>
                    </td>
                    <td className="py-6 px-8 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => handleEditClick(user)}
                          className="p-2.5 rounded-xl text-blue-500 hover:bg-blue-50 transition-colors"
                          title="Edit Client Account">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDeleteCompany(user.id)}
                          className="p-2.5 rounded-xl text-red-500 hover:bg-red-50 transition-colors"
                          title="Delete Client Account">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right Side Drawer */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex justify-end p-0">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          
          <div className="w-full sm:max-w-lg h-full p-6 md:p-8 relative z-10 overflow-y-auto custom-scrollbar shadow-2xl space-y-6"
            style={{ background: 'var(--bg-deep)', borderLeft: '1px solid var(--border-bright)' }}>
            
            {/* Modal Header */}
            <div>
              <div className="flex items-center gap-2 mb-2 text-[var(--purple-mid)]">
                <Briefcase size={20} />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">{editingUser ? 'Workspace Editor' : 'Workspace Provisioner'}</p>
              </div>
              <h3 className="text-2xl font-black text-[var(--text-primary)]">{editingUser ? 'Edit Corporate Client' : 'Add Corporate Client'}</h3>
              <p className="text-xs font-medium text-[var(--text-secondary)] mt-0.5">{editingUser ? 'Update database configurations and allowed WhatsApp device seats.' : 'Seed database configurations and assign allowed WhatsApp device seats.'}</p>
            </div>

            <form onSubmit={handleSaveCompany} className="space-y-4">
              
              <div className="grid grid-cols-2 gap-4">
                {/* Company Name */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Company Name</label>
                  <input type="text" required placeholder="e.g. Acme CRM"
                    className="input-dark w-full px-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={companyName} onChange={e => setCompanyName(e.target.value)} />
                </div>
                {/* Admin Name */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Admin Name</label>
                  <div className="relative group">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-ghost)]" size={14} />
                    <input type="text" required placeholder="e.g. John Doe"
                      className="input-dark w-full pl-9 pr-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                      value={displayName} onChange={e => setDisplayName(e.target.value)} />
                  </div>
                </div>
              </div>

              {/* Email Address */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Corporate Email</label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-ghost)]" size={14} />
                  <input type="email" required placeholder="admin@company.com"
                    className="input-dark w-full pl-9 pr-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={email} onChange={e => setEmail(e.target.value)} />
                </div>
              </div>

              {/* Alert Receiving Email */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Fleet Alert Receiving Email</label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-500" size={14} />
                  <input type="email" placeholder="alerts@company.com (receives disconnect/mismatch alerts)"
                    className="input-dark w-full pl-9 pr-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={alertEmail} onChange={e => setAlertEmail(e.target.value)} />
                </div>
              </div>

              {/* Access Password */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Corporate Password</label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-ghost)]" size={14} />
                  <input type="password" required={!editingUser} placeholder={editingUser ? "Leave blank to keep unchanged" : "Assign robust login key"}
                    className="input-dark w-full pl-9 pr-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={password} onChange={e => setPassword(e.target.value)} />
                </div>
              </div>

              {/* Session quota limits */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">WhatsApp Device Quota</label>
                <div className="relative group">
                  <Smartphone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-ghost)]" size={14} />
                  <input type="number" required min={1} max={100}
                    className="input-dark w-full pl-9 pr-4 py-3 rounded-xl text-sm font-bold text-[var(--text-primary)]"
                    value={maxSessions} onChange={e => setMaxSessions(Number(e.target.value))} />
                </div>
                <p className="text-[10px] font-medium text-[var(--text-secondary)]">Maximum concurrent connected devices this company is allowed to link.</p>
              </div>

              {/* Bulk Data Access Checkbox */}
              <div className="flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                onClick={() => setAllowBulk(v => !v)}>
                <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                  checked={allowBulk}
                  onChange={(e) => e.stopPropagation()} // let the div onClick handle it
                />
                <div className="flex-1 min-w-0">
                  <p className="font-black text-[var(--text-primary)] text-xs">Bulk Data Access</p>
                  <p className="text-[10px] font-medium text-[var(--text-secondary)] mt-0.5">Allow this company to parse and approve bulk leads from Excel screenshots.</p>
                </div>
              </div>

              {/* Stacked 2x2 Grid of Permitted Fields */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-[0.15em] text-[var(--text-secondary)]">Lead Fields Permissions</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Name Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowName(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowName}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract Names</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify lead names</p>
                    </div>
                  </div>

                  {/* Mobile Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowMobile(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowMobile}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract Mobile</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify phone numbers</p>
                    </div>
                  </div>

                  {/* Email Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowEmail(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowEmail}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract Emails</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify email addresses</p>
                    </div>
                  </div>

                  {/* ARN Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowArn(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowArn}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract ARN Ref</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify application IDs</p>
                    </div>
                  </div>

                  {/* PAN Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowPan(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowPan}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract PAN</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify PAN numbers</p>
                    </div>
                  </div>

                  {/* DOB Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowDob(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowDob}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract DOB</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify birth dates</p>
                    </div>
                  </div>

                  {/* City Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowCity(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowCity}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract City</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify lead city</p>
                    </div>
                  </div>

                  {/* Company Name Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowCompany(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowCompany}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract Company Name</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify employer company</p>
                    </div>
                  </div>

                  {/* Designation Checkbox */}
                  <div className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:bg-opacity-80 transition-all sm:col-span-2"
                    style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}
                    onClick={() => setAllowDesignation(v => !v)}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)] cursor-pointer"
                      checked={allowDesignation}
                      onChange={(e) => e.stopPropagation()}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs">Extract Designation</p>
                      <p className="text-[9px] font-medium text-[var(--text-secondary)] mt-0.5">Identify lead designation</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form errors */}
              {formError && (
                <div className="p-4 rounded-xl flex items-start gap-3 bg-red-50 border border-red-200">
                  <ShieldAlert className="text-red-500 shrink-0 mt-0.5" size={16} />
                  <p className="text-xs font-bold text-red-700 leading-normal">{formError}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button type="button" onClick={() => setModalOpen(false)}
                  className="px-5 py-3 rounded-xl text-xs font-black transition-all"
                  style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  className="btn-primary px-6 py-3 rounded-xl text-xs font-black flex items-center gap-2 disabled:opacity-60">
                  {saving ? (
                    <>
                      <Loader2 className="animate-spin" size={14} />
                      Saving...
                    </>
                  ) : (
                    editingUser ? 'Save Changes' : 'Provision Account'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
