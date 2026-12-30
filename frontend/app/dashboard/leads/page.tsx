'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Download, User, Building2, Calendar,
  Zap, Phone, Mail, ShieldCheck, Trash2, MessageCircle, Server,
  Wifi, ChevronRight, ChevronLeft, Briefcase, Hash, Filter, Edit, Upload,
  Copy, Check, ChevronDown, ChevronUp, FileSpreadsheet, Eye, X, ExternalLink,
  MapPin, CreditCard
} from 'lucide-react';
import { useSharedWebSocket } from '../WebSocketContext';
import { getCachedData, setCachedData, invalidateCachePrefix } from '../../hooks/useDashboardCache';
import { TopBarActions, TopBarFilters } from '../HeaderContext';

interface Lead {
  id: number;
  extracted_name: string;
  mobile: string;
  email: string;
  arn?: string | null;
  pan_number?: string | null;
  dob?: string | null;
  city?: string | null;
  utr_image_url?: string | null;
  payment_status?: string | null;
  application_status?: string | null;
  company: string;
  designation?: string | null;
  payslip_designation?: string | null;
  lead_score: string;
  confidence: number;
  source_message: string;
  source_type: string;
  session_id: string;
  created_at: string;
  // Enriched company fields
  owner_company: string | null;
  owner_name: string | null;
  owner_email: string | null;
  // Excel Matched Fields
  creation_date_time?: string | null;
  customer_type?: string | null;
  state?: string | null;
  pincode?: string | null;
  lg_code?: string | null;
  ipa_status?: string | null;
  dropoff_reason?: string | null;
  idcom_status?: string | null;
  vkyc_status?: string | null;
  vkyc_consent_date?: string | null;
  vkyc_expiry_date?: string | null;
  capture_link?: string | null;
  final_decision?: string | null;
  final_decision_date?: string | null;
  current_stage?: string | null;
  kyc_status?: string | null;
  decline_type?: string | null;
  product_des?: string | null;
  kyc_success_nr?: string | null;
  card_type?: string | null;
  card_active_status?: string | null;
  application_id?: string | null;
  remarks?: string | null;
  excel_updated?: boolean;
  excel_updated_at?: string | null;

  // Location & Agent Details
  executive_name?: string | null;
  executive_code?: string | null;
  agent_city?: string | null;
  agent_place?: string | null;
  agent_venue?: string | null;
}

interface SessionInfo {
  session_id: string;
  lead_count: number;
  owner_company: string | null;
  owner_name: string | null;
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSession, setFilterSession] = useState('');
  const [filterCompany, setFilterCompany] = useState('');
  const [filterExcelSync, setFilterExcelSync] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [viewLead, setViewLead] = useState<Lead | null>(null);
  const [showDeleteAll, setShowDeleteAll] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [availableSessions, setAvailableSessions] = useState<SessionInfo[]>([]);
  const [selectedExportSessions, setSelectedExportSessions] = useState<string[]>([]);
  const [userRole, setUserRole] = useState<string>('user');
  
  // Selective wipe states
  const [wipeSession, setWipeSession] = useState('');
  const [wipeCompany, setWipeCompany] = useState('');

  // Excel Upload States
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [copiedArns, setCopiedArns] = useState<{[key: string]: boolean}>({});

  const handleUploadExcel = async () => {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const formData = new FormData();
      formData.append('file', uploadFile);

      const headers: HeadersInit = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${apiUrl}/contacts/upload-excel`, {
        method: 'POST',
        headers,
        body: formData
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Upload failed');
      }

      const data = await res.json();
      setUploadResult(data);
      fetchLeads(); // Refresh grid
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error uploading file. Please verify columns.');
    } finally {
      setUploading(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedArns(prev => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setCopiedArns(prev => ({ ...prev, [id]: false }));
    }, 2000);
  };

  // Edit states
  const [editLead, setEditLead] = useState<Lead | null>(null);
  const [saving, setSaving] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editPayslipDesignation, setEditPayslipDesignation] = useState('');
  const [editArn, setEditArn] = useState('');
  const [editPanNumber, setEditPanNumber] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState('');
  const [editApplicationStatus, setEditApplicationStatus] = useState('');

  const startEditing = (lead: Lead) => {
    setEditLead(lead);
    setEditName(lead.extracted_name || '');
    setEditMobile(lead.mobile || '');
    setEditEmail(lead.email || '');
    setEditCompany(lead.company || '');
    setEditDesignation(lead.designation || '');
    setEditPayslipDesignation(lead.payslip_designation || '');
    setEditArn(lead.arn || '');
    setEditPanNumber(lead.pan_number || '');
    setEditDob(lead.dob || '');
    setEditCity(lead.city || '');
    setEditPaymentStatus(lead.payment_status || '');
    setEditApplicationStatus(lead.application_status || '');
  };

  const handleSaveEdit = async () => {
    if (!editLead) return;
    setSaving(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      
      const response = await fetch(`${apiUrl}/contacts/${editLead.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          extracted_name: editName,
          mobile: editMobile,
          email: editEmail,
          company: editCompany,
          designation: editDesignation.trim() || null,
          payslip_designation: editPayslipDesignation.trim() || null,
          arn: editArn,
          pan_number: editPanNumber.trim().toUpperCase() || null,
          dob: editDob.trim() || null,
          city: editCity.trim() || null,
          payment_status: editPaymentStatus || null,
          application_status: editApplicationStatus || null
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update lead');
      }

      setEditLead(null);
      fetchLeads();
    } catch (err) {
      console.error(err);
      alert('Error updating lead. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
  const { lastMessage } = useSharedWebSocket();
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setUserRole(localStorage.getItem('role') || 'user');
    }
    const cached = getCachedData<Lead[]>('leads_default');
    if (cached && cached.length > 0) {
      setLeads(cached);
      setLoading(false);
    }
    const cachedSess = getCachedData<any[]>('leads_sessions');
    if (cachedSess) {
      setAvailableSessions(cachedSess);
    }
  }, []);

  const isSuperAdmin = userRole === 'superadmin';

  const fetchLeads = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const params = new URLSearchParams();
      if (debouncedSearch) params.append('query', debouncedSearch);
      if (filterSession) params.append('session_id', filterSession);
      if (filterExcelSync === 'synced') {
        params.append('excel_updated', 'true');
      } else if (filterExcelSync === 'not_synced') {
        params.append('excel_updated', 'false');
      }
      const res = await fetch(`${apiUrl}/contacts/?${params}`, { headers });
      if (!res.ok) throw new Error();
      const data: Lead[] = await res.json();
      // Client-side company filter (superadmin only)
      const filtered = filterCompany
        ? data.filter(l => (l.owner_company || '').toLowerCase().includes(filterCompany.toLowerCase()))
        : data;
      setLeads(filtered);
      if (!debouncedSearch && !filterSession && !filterCompany && !filterExcelSync) {
        setCachedData('leads_default', filtered);
      }
      setError(false); setLoading(false);
    } catch { setError(true); setLoading(false); }
  };

  const fetchSessions = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${apiUrl}/contacts/sessions`, { headers });
      if (res.ok) {
        const sData = await res.json();
        setAvailableSessions(sData);
        setCachedData('leads_sessions', sData);
      }
    } catch {}
  };

  const openExportModal = () => {
    fetchSessions();
    setSelectedExportSessions(filterSession ? [filterSession] : []);
    setShowExportModal(true);
  };

  const handleExport = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const params = new URLSearchParams();
    if (searchTerm) params.append('query', searchTerm);
    selectedExportSessions.forEach(s => params.append('session_ids', s));
    if (token) params.append('token', token);
    window.location.href = `${apiUrl}/contacts/export?${params}`;
    setShowExportModal(false);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    await fetch(`${apiUrl}/contacts/${deleteId}`, { method: 'DELETE', headers });
    setDeleteId(null); fetchLeads();
  };

  const confirmDeleteAll = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    const params = new URLSearchParams();
    if (isSuperAdmin) {
      if (wipeSession) params.append('session_id', wipeSession);
      if (wipeCompany) params.append('company', wipeCompany);
    }
    
    await fetch(`${apiUrl}/contacts/all?${params}`, { method: 'DELETE', headers });
    setShowDeleteAll(false); fetchLeads();
  };

  useEffect(() => {
    setCurrentPage(1);
    fetchLeads();
  }, [debouncedSearch, filterSession, filterCompany, filterExcelSync]);
  useEffect(() => { fetchSessions(); }, []);
  useEffect(() => {
    if (lastMessage?.event === 'lead_updated') {
      invalidateCachePrefix('leads_');
      fetchLeads();
    }
  }, [lastMessage]);

  // Derive unique companies for the company filter dropdown
  const uniqueCompanies = Array.from(new Set(leads.map(l => l.owner_company).filter(Boolean))) as string[];

  // Pagination helper functions
  const indexOfLastLead = currentPage * pageSize;
  const indexOfFirstLead = indexOfLastLead - pageSize;
  const currentLeads = pageSize === -1 ? leads : leads.slice(indexOfFirstLead, indexOfLastLead);
  const totalPages = pageSize === -1 ? 1 : Math.ceil(leads.length / pageSize);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }
    return pages;
  };

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = parseInt(e.target.value);
    setPageSize(val);
    setCurrentPage(1);
  };

  const selectStyle = {
    background: 'var(--bg-deep)', border: '1px solid var(--border-glow)',
    color: 'var(--text-secondary)', borderRadius: '1rem', padding: '0.75rem 1.25rem',
    fontSize: '0.875rem', fontWeight: '700', outline: 'none', appearance: 'none' as const,
    cursor: 'pointer', width: '100%'
  };

  // Stats for superadmin
  const companyCount = new Set(leads.map(l => l.owner_company).filter(Boolean)).size;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 md:space-y-8 pb-20"
    >
      <AnimatePresence>
        {/* ── Edit Modal ── */}
        {editLead && (
          <Modal>
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center mx-auto"
              style={{ background: 'rgba(109,40,217,0.05)', border: '1px solid rgba(109,40,217,0.2)' }}>
              <Edit size={24} className="md:w-7 md:h-7 text-[var(--purple-mid)]" />
            </div>
            <h3 className="text-xl md:text-2xl font-black text-center text-[var(--text-primary)]">Edit Lead</h3>
            <p className="text-center text-xs md:text-sm -mt-2" style={{ color: 'var(--text-secondary)' }}>
              Modify the details of this lead.
            </p>
            
            <div className="space-y-4 pt-2">
              <div>
                <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Name</label>
                <input 
                  type="text" 
                  value={editName} 
                  onChange={e => setEditName(e.target.value)}
                  className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                  placeholder="e.g. John Doe"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Mob No</label>
                  <input 
                    type="text" 
                    value={editMobile} 
                    onChange={e => setEditMobile(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. +919876543210"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Email</label>
                  <input 
                    type="email" 
                    value={editEmail} 
                    onChange={e => setEditEmail(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. john@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Company Name</label>
                  <input 
                    type="text" 
                    value={editCompany} 
                    onChange={e => setEditCompany(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Acme Corp"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Application Number</label>
                  <input 
                    type="text" 
                    value={editArn} 
                    onChange={e => setEditArn(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. 2936213068073"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Designation as per PAY SLIP</label>
                  <input 
                    type="text" 
                    value={editPayslipDesignation} 
                    onChange={e => setEditPayslipDesignation(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Senior Executive"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Designation</label>
                  <input 
                    type="text" 
                    value={editDesignation} 
                    onChange={e => setEditDesignation(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Sales Executive"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Pan No</label>
                  <input 
                    type="text" 
                    value={editPanNumber} 
                    onChange={e => setEditPanNumber(e.target.value.toUpperCase())}
                    maxLength={10}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm uppercase transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. ABCDE1234F"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>DOB</label>
                  <input 
                    type="text" 
                    value={editDob} 
                    onChange={e => setEditDob(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="DD/MM/YYYY"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>City</label>
                  <input 
                    type="text" 
                    value={editCity} 
                    onChange={e => setEditCity(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Hyderabad"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Payment Status</label>
                  <input 
                    type="text" 
                    value={editPaymentStatus} 
                    onChange={e => setEditPaymentStatus(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Paid, Pending, Failed"
                  />
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Application Status</label>
                  <input 
                    type="text" 
                    value={editApplicationStatus} 
                    onChange={e => setEditApplicationStatus(e.target.value)}
                    className="input-dark w-full px-4 py-3 rounded-xl font-bold text-xs md:text-sm transition-all focus:ring-2 focus:ring-[var(--purple-mid)]"
                    placeholder="e.g. Approved, Pending, Rejected"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button 
                onClick={() => setEditLead(null)}
                disabled={saving}
                className="flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-opacity-80 transition-all disabled:opacity-50"
                style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                Cancel
              </button>
              <button 
                onClick={handleSaveEdit}
                disabled={saving}
                className="btn-primary flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                {saving ? (
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="w-4 h-4 rounded-full border-2 border-white border-t-transparent"
                  />
                ) : 'Save Changes'}
              </button>
            </div>
          </Modal>
        )}

        {/* ── Delete Modal ── */}
        {deleteId && (
          <Modal>
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
              style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <Trash2 size={28} className="text-red-600" />
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-center text-[var(--text-primary)]">Purge Lead?</h3>
            <p className="text-center text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
              This action is permanent and cannot be undone.
            </p>
            <div className="flex flex-col md:flex-row gap-3 pt-2">
              <button onClick={() => setDeleteId(null)}
                className="flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all"
                style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                Cancel
              </button>
              <button onClick={confirmDelete}
                className="flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all text-white hover:scale-105 active:scale-95"
                style={{ background: 'linear-gradient(135deg, #dc2626, #991b1b)', boxShadow: '0 4px 20px rgba(220,38,38,0.25)' }}>
                Delete Forever
              </button>
            </div>
          </Modal>
        )}

        {/* ── Delete All Modal ── */}
        {showDeleteAll && (
          <Modal>
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)' }}>
              <ShieldCheck size={28} className="text-red-600" />
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-center text-[var(--text-primary)]">System Wipe?</h3>
            <p className="text-center text-xs md:text-sm -mt-2" style={{ color: 'var(--text-secondary)' }}>
              Choose filters to selectively wipe lead data, or wipe everything.
            </p>

            {isSuperAdmin && (
              <div className="space-y-4 py-2 border-t border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--purple-mid)]">Target Filters</p>
                
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Session</label>
                  <div className="relative">
                    <Wifi size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-ghost)' }} />
                    <select value={wipeSession} onChange={e => setWipeSession(e.target.value)}
                      className="hover:border-[var(--border-bright)] transition-colors text-xs"
                      style={{ ...selectStyle, paddingLeft: '2rem', paddingRight: '1rem', minHeight: '40px' }}>
                      <option value="">All Sessions (Wipe across all)</option>
                      {availableSessions.map(s => (
                        <option key={s.session_id} value={s.session_id}>
                          {s.session_id.replace(/_/g, ' ')}{s.owner_company ? ` — ${s.owner_company}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[9px] md:text-[10px] font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Company</label>
                  <div className="relative">
                    <Briefcase size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-ghost)' }} />
                    <select value={wipeCompany} onChange={e => setWipeCompany(e.target.value)}
                      className="hover:border-[var(--border-bright)] transition-colors text-xs"
                      style={{ ...selectStyle, paddingLeft: '2rem', paddingRight: '1rem', minHeight: '40px' }}>
                      <option value="">All Companies (Wipe across all)</option>
                      {uniqueCompanies.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col md:flex-row gap-3 pt-2">
              <button onClick={() => setShowDeleteAll(false)}
                className="flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all"
                style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                Cancel
              </button>
              <button onClick={confirmDeleteAll}
                className="flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest text-white hover:scale-105 active:scale-95 transition-all"
                style={{ background: 'linear-gradient(135deg, #dc2626, #991b1b)', boxShadow: '0 4px 20px rgba(220,38,38,0.25)' }}>
                {wipeSession || wipeCompany ? 'Wipe Selected' : 'Wipe Everything'}
              </button>
            </div>
          </Modal>
        )}

        {/* ── Export Modal ── */}
        {showExportModal && (
          <div
            className="fixed inset-0 z-[110] flex justify-end p-0"
            style={{ background: 'rgba(17,11,41,0.45)', backdropFilter: 'blur(8px)' }}
            onClick={() => setShowExportModal(false)}>
            <div
              className="w-full sm:max-w-lg h-full p-6 md:p-8 gap-5 overflow-hidden shadow-2xl flex flex-col"
              style={{ background: 'var(--bg-deep)', borderLeft: '1px solid var(--border-bright)' }}
              onClick={e => e.stopPropagation()}>
              <div className="space-y-3 shrink-0">
                <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center mx-auto"
                  style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glow)' }}>
                  <Download size={24} className="md:w-7 md:h-7 text-[var(--purple-mid)]" />
                </div>
                <h3 className="text-xl md:text-2xl font-black text-center text-[var(--text-primary)]">Export Intelligence</h3>
                <p className="text-center text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Select sessions to export. Active filters will be applied to the final spreadsheet.
                </p>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 custom-scrollbar pr-1">
                {availableSessions.length === 0 && (
                  <p className="text-center italic font-bold text-xs md:text-sm" style={{ color: 'var(--text-muted)' }}>No sessions available.</p>
                )}
                {availableSessions.map(s => (
                  <label key={s.session_id} className="flex items-center gap-3 md:gap-4 p-3 md:p-4 rounded-xl md:rounded-2xl cursor-pointer hover:bg-opacity-80 transition-all"
                    style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                    <input type="checkbox" className="w-4 h-4 rounded text-[var(--purple-mid)] focus:ring-[var(--purple-mid)]"
                      checked={selectedExportSessions.includes(s.session_id)}
                      onChange={e => setSelectedExportSessions(
                        e.target.checked ? [...selectedExportSessions, s.session_id]
                          : selectedExportSessions.filter(id => id !== s.session_id)
                      )} />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[var(--text-primary)] text-xs md:text-sm capitalize truncate">{s.session_id.replace(/_/g, ' ')}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {s.owner_company && (
                          <span className="text-[8px] md:text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full whitespace-nowrap"
                            style={{ background: 'var(--bg-deep)', color: 'var(--purple-mid)', border: '1px solid var(--border-glow)' }}>
                            {s.owner_company}
                          </span>
                        )}
                        <p className="text-[9px] md:text-[10px] font-bold uppercase tracking-widest whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>{s.lead_count} Leads</p>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <button onClick={() => setShowExportModal(false)}
                  className="flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-opacity-80 transition-all"
                  style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                  Cancel
                </button>
                <button onClick={handleExport}
                  className="btn-primary flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest transition-all">
                  Download XLSX
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Excel Upload Modal ── */}
        {showUploadModal && (
          <div
            className="fixed inset-0 z-[110] flex justify-end p-0"
            style={{ background: 'rgba(17,11,41,0.45)', backdropFilter: 'blur(8px)' }}
            onClick={() => setShowUploadModal(false)}>
            <div
              className="w-full sm:max-w-xl h-full p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar shadow-2xl"
              style={{ background: 'var(--bg-deep)', borderLeft: '1px solid var(--border-bright)' }}
              onClick={e => e.stopPropagation()}>
              
              <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center mx-auto"
                style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glow)' }}>
                <FileSpreadsheet size={24} className="md:w-7 md:h-7 text-[var(--purple-mid)]" />
              </div>

              {!uploadResult ? (
                <>
                  <div className="text-center">
                    <h3 className="text-xl md:text-2xl font-black text-[var(--text-primary)]">Import Lead Intelligence</h3>
                    <p className="text-xs md:text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                      Upload an Excel or CSV file to match leads by their **ARN** and sync outcome metrics.
                    </p>
                  </div>

                  {/* Drag drop zone */}
                  <label className="flex flex-col items-center justify-center border-2 border-dashed rounded-3xl p-8 cursor-pointer transition-all hover:bg-opacity-50"
                    style={{ borderColor: 'var(--border-bright)', background: 'var(--bg-hover)' }}>
                    <input 
                      type="file" 
                      accept=".xlsx,.xls,.csv" 
                      className="hidden" 
                      onChange={e => setUploadFile(e.target.files?.[0] || null)}
                    />
                    <Upload size={28} className="text-[var(--purple-mid)] mb-3" />
                    {uploadFile ? (
                      <div className="text-center">
                        <p className="text-xs font-black text-[var(--text-primary)]">{uploadFile.name}</p>
                        <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mt-1">
                          {(uploadFile.size / 1024).toFixed(1)} KB • {uploadFile.name.split('.').pop()?.toUpperCase()}
                        </p>
                      </div>
                    ) : (
                      <div className="text-center">
                        <p className="text-xs font-black text-[var(--text-primary)]">Drag & drop or click to browse</p>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-ghost)] mt-1">
                          Supports XLSX, XLS, and CSV
                        </p>
                      </div>
                    )}
                  </label>

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button 
                      onClick={() => setShowUploadModal(false)}
                      disabled={uploading}
                      className="flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-opacity-80 transition-all"
                      style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      Cancel
                    </button>
                    <button 
                      onClick={handleUploadExcel}
                      disabled={!uploadFile || uploading}
                      className="btn-primary flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                      {uploading ? (
                        <motion.div 
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                          className="w-4 h-4 rounded-full border-2 border-white border-t-transparent"
                        />
                      ) : 'Upload & Match'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center space-y-2">
                    <h3 className="text-xl md:text-2xl font-black text-emerald-600 flex items-center justify-center gap-2">
                      <Check size={24} className="stroke-[3]" /> Match Sync Complete
                    </h3>
                    <p className="text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
                      Processed **{uploadResult.total_rows}** spreadsheet rows.
                    </p>
                  </div>

                  {/* Summary counts */}
                  <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl" style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)' }}>
                    <div className="text-center border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                      <p className="text-2xl font-black text-emerald-600">{uploadResult.matched_count}</p>
                      <p className="text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)] mt-1">Matched & Updated</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-black text-amber-500">{uploadResult.unmatched_count}</p>
                      <p className="text-[9px] font-black uppercase tracking-wider text-[var(--text-muted)] mt-1">Unmatched ARNs</p>
                    </div>
                  </div>

                  {/* Unmatched list if any */}
                  {uploadResult.unmatched_arns?.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">
                          Unmatched ARNs List ({uploadResult.unmatched_count})
                        </p>
                        <span className="text-[8px] font-bold text-[var(--text-ghost)] uppercase tracking-wider">
                          Scroll to view all
                        </span>
                      </div>
                      <div className="max-h-48 overflow-y-auto p-3 rounded-xl space-y-2 custom-scrollbar border"
                        style={{ background: 'var(--bg-deep)', borderColor: 'var(--border-subtle)' }}>
                        {uploadResult.unmatched_arns.map((item: any, idx: number) => {
                          const arnStr = typeof item === 'object' && item !== null ? item.arn : String(item);
                          const reasonStr = typeof item === 'object' && item !== null ? item.reason : 'Not found in database';
                          const isAuthRestricted = reasonStr.includes('another company');
                          
                          return (
                            <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold p-2 hover:bg-opacity-50 hover:bg-[var(--bg-hover)] rounded-lg border border-transparent hover:border-glow transition-all gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <span className="font-mono text-[var(--text-primary)] tracking-wide select-all block truncate">{arnStr}</span>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider w-fit block ${
                                  isAuthRestricted 
                                    ? 'bg-red-500/10 text-red-500 border border-red-500/20' 
                                    : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                                }`}>
                                  {reasonStr}
                                </span>
                              </div>
                              <button 
                                onClick={() => copyToClipboard(arnStr, `arn-${idx}`)}
                                className="text-[9px] font-black uppercase tracking-widest text-[var(--purple-mid)] hover:underline flex items-center gap-1 self-end sm:self-center shrink-0">
                                {copiedArns[`arn-${idx}`] ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                                {copiedArns[`arn-${idx}`] ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button 
                      onClick={() => setShowUploadModal(false)}
                      className="flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-opacity-80 transition-all"
                      style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      Done
                    </button>
                    <button 
                      onClick={() => {
                        setShowUploadModal(false);
                        window.location.href = '/dashboard/leads-dashboard';
                      }}
                      className="btn-primary flex-1 py-3 md:py-4 rounded-xl md:rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2">
                      Go to Analytics Dashboard
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Right-Edge Lead Details Drawer ── */}
      {viewLead && (
        <div
          className="fixed inset-0 z-[115] flex justify-end p-0"
          style={{ background: 'rgba(17,11,41,0.45)', backdropFilter: 'blur(8px)' }}
          onClick={() => setViewLead(null)}
        >
          <div
            className="w-full sm:max-w-lg h-full p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar shadow-2xl"
            style={{ background: 'var(--bg-deep)', borderLeft: '1px solid var(--border-bright)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#2563eb]">Lead Full Details</p>
                <h3 className="text-xl md:text-2xl font-black text-[var(--text-primary)] mt-1 truncate">
                  {viewLead.extracted_name || 'Anonymous Lead'}
                </h3>
                {viewLead.company && (
                  <p className="text-xs font-bold mt-0.5" style={{ color: 'var(--text-secondary)' }}>{viewLead.company}</p>
                )}
              </div>
              <button
                onClick={() => setViewLead(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Email</p>
                <p className="font-bold text-[var(--text-primary)] break-all">{viewLead.email || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Mob No</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.mobile || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Application Number</p>
                <p className="font-black text-[#2563eb]">{viewLead.arn || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Pan No</p>
                <p className="font-bold text-[var(--text-primary)] uppercase">{viewLead.pan_number || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>DOB</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.dob || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Company Name</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.company || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Designation as per PAY SLIP</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.payslip_designation || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Designation</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.designation || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>City</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.city || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Status</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.application_status || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Payment Status</p>
                <p className="font-bold text-[var(--text-primary)]">{viewLead.payment_status || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Session</p>
                <p className="font-bold text-[var(--text-primary)] uppercase">{viewLead.session_id?.replace(/_/g, ' ') || '—'}</p>
              </div>
              <div className="p-3.5 rounded-2xl border" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Captured At</p>
                <p className="font-bold text-[var(--text-primary)]">
                  {new Date(viewLead.created_at).toLocaleDateString()} {new Date(viewLead.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl border space-y-3" style={{ background: 'rgba(37,99,235,0.04)', borderColor: 'rgba(37,99,235,0.16)' }}>
              <p className="text-[9px] font-black uppercase tracking-widest text-[#2563eb]">Company &amp; Capture Source</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Company</p>
                  <p className="font-black text-[var(--text-primary)]">{viewLead.owner_company || viewLead.company || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Captured From Device</p>
                  <p className="font-black text-[#2563eb] uppercase">{viewLead.session_id?.replace(/_/g, ' ') || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Account Admin</p>
                  <p className="font-bold text-[var(--text-primary)]">{viewLead.owner_name || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Admin Email</p>
                  <p className="font-bold text-[var(--text-primary)] break-all">{viewLead.owner_email || '—'}</p>
                </div>
              </div>
            </div>

            {viewLead.source_message && (
              <div className="p-4 rounded-2xl border space-y-1.5" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest text-[#2563eb]">Captured Message</p>
                <p className="text-xs font-medium text-[var(--text-primary)] whitespace-pre-wrap break-words">
                  &ldquo;{viewLead.source_message}&rdquo;
                </p>
              </div>
            )}

            {viewLead.utr_image_url && (
              <div className="p-4 rounded-2xl border space-y-3" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between">
                  <p className="text-[9px] font-black uppercase tracking-widest text-[#2563eb]">UTR / Transaction Screenshot</p>
                  <a
                    href={viewLead.utr_image_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#2563eb] hover:underline"
                  >
                    Open Full Image <ExternalLink size={12} />
                  </a>
                </div>
                <img
                  src={viewLead.utr_image_url}
                  alt="UTR Proof"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-contain rounded-xl border bg-white"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
            )}

            {viewLead.remarks && (
              <div className="p-4 rounded-2xl border space-y-1.5" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Remarks</p>
                <p className="text-xs font-bold text-[var(--text-primary)]">{viewLead.remarks}</p>
              </div>
            )}

            {viewLead.excel_updated && (
              <div className="p-4 rounded-2xl border space-y-2 text-xs" style={{ background: 'var(--bg-hover)', borderColor: 'var(--border-subtle)' }}>
                <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600">Excel Matched Details</p>
                <div className="grid grid-cols-2 gap-2">
                  <p className="text-[var(--text-secondary)]">KYC: <strong className="text-[var(--text-primary)]">{viewLead.kyc_status || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">VKYC: <strong className="text-[var(--text-primary)]">{viewLead.vkyc_status || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">Decision: <strong className="text-[var(--text-primary)]">{viewLead.final_decision || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">Stage: <strong className="text-[var(--text-primary)]">{viewLead.current_stage || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">State: <strong className="text-[var(--text-primary)]">{viewLead.state || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">LG Code: <strong className="text-[var(--text-primary)]">{viewLead.lg_code || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">Executive: <strong className="text-[var(--text-primary)]">{viewLead.executive_name || 'N/A'}</strong></p>
                  <p className="text-[var(--text-secondary)]">City: <strong className="text-[var(--text-primary)]">{viewLead.agent_city || 'N/A'}</strong></p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <TopBarActions>
        {isSuperAdmin && (
          <button
            onClick={() => {
              setWipeSession(filterSession);
              setWipeCompany(filterCompany);
              setShowDeleteAll(true);
            }}
            className="px-3 md:px-4 py-2 md:py-2.5 rounded-xl font-black text-[10px] md:text-xs uppercase tracking-widest flex items-center gap-1.5 transition-all"
            style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.14)', color: '#dc2626' }}>
            <Trash2 size={14} /> Wipe All
          </button>
        )}
        <button
          onClick={() => {
            setUploadFile(null);
            setUploadResult(null);
            setShowUploadModal(true);
          }}
          className="px-3 md:px-4 py-2 md:py-2.5 rounded-xl font-black text-[10px] md:text-xs uppercase tracking-widest flex items-center gap-1.5 transition-all"
          style={{ background: 'rgba(37,99,235,0.06)', border: '1px solid rgba(37,99,235,0.18)', color: 'var(--purple-mid)' }}>
          <Upload size={14} /> Import Excel
        </button>
        <button
          onClick={openExportModal}
          className="btn-primary px-4 md:px-5 py-2 md:py-2.5 rounded-xl font-black text-[10px] md:text-xs uppercase tracking-widest flex items-center gap-1.5">
          <Download size={14} /> Export
        </button>
      </TopBarActions>

      {/* ── Superadmin Stats Bar ── */}
      {isSuperAdmin && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-2 gap-3 md:gap-4"
        >
          {[
            { label: 'Total Leads', value: leads.length, color: 'var(--purple-mid)', bg: 'var(--bg-hover)' },
            { label: 'Companies', value: companyCount, color: '#10b981', bg: 'rgba(16,185,129,0.06)' },
          ].map((stat, i) => (
            <motion.div 
              key={stat.label} 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.1 }}
              className="glass-card rounded-xl md:rounded-2xl p-4 md:p-5 flex items-center justify-between hover:shadow-lg transition-shadow"
              style={{ background: stat.bg, border: '1px solid var(--border-subtle)' }}>
              <div>
                <p className="text-xl md:text-2xl font-black" style={{ color: stat.color }}>{stat.value}</p>
                <p className="text-[9px] md:text-[10px] font-black uppercase tracking-wider mt-0.5" style={{ color: 'var(--text-muted)' }}>{stat.label}</p>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}

      <TopBarFilters>
        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
          <div className="relative flex-1 min-w-0 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-[var(--purple-mid)] w-4 h-4"
              style={{ color: 'var(--text-ghost)' }} />
            <input type="text" placeholder="Search by name, email, mobile..."
              value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              className="input-dark w-full pl-10 pr-4 py-2.5 rounded-xl font-bold text-xs md:text-sm" />
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full lg:w-auto">
            <div className="relative flex-1 min-w-0 sm:min-w-[160px]">
              <Wifi size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-ghost)' }} />
              <select value={filterSession} onChange={e => setFilterSession(e.target.value)}
                className="hover:border-[var(--border-bright)] transition-colors text-xs"
                style={{ ...selectStyle, paddingLeft: '2.35rem', paddingRight: '2rem', minHeight: '40px' }}>
                <option value="">All Sessions</option>
                {availableSessions.map(s => (
                  <option key={s.session_id} value={s.session_id}>
                    {s.session_id.replace(/_/g, ' ')}{s.owner_company ? ` — ${s.owner_company}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 min-w-0 sm:min-w-[155px]">
              <FileSpreadsheet size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-ghost)' }} />
              <select value={filterExcelSync} onChange={e => setFilterExcelSync(e.target.value)}
                className="hover:border-[var(--border-bright)] transition-colors text-xs"
                style={{ ...selectStyle, paddingLeft: '2.35rem', paddingRight: '2rem', minHeight: '40px' }}>
                <option value="">All Sync Status</option>
                <option value="synced">Synced Only</option>
                <option value="not_synced">Not Synced Only</option>
              </select>
            </div>

            {isSuperAdmin && (
              <div className="relative flex-1 min-w-0 sm:min-w-[155px]">
                <Briefcase size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-ghost)' }} />
                <select value={filterCompany} onChange={e => setFilterCompany(e.target.value)}
                  className="hover:border-[var(--border-bright)] transition-colors text-xs"
                  style={{ ...selectStyle, paddingLeft: '2.35rem', paddingRight: '2rem', minHeight: '40px' }}>
                  <option value="">All Companies</option>
                  {uniqueCompanies.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </TopBarFilters>

      {/* ── Leads List ── */}
      {loading ? (
        <div className="py-20 md:py-32 flex flex-col items-center justify-center space-y-6">
          <motion.div 
            animate={{ rotate: 360 }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            className="w-12 h-12 md:w-16 md:h-16 rounded-full"
            style={{ border: '3px solid var(--border-glow)', borderTopColor: 'var(--purple-mid)' }} />
          <p className="text-[10px] md:text-xs font-black uppercase tracking-widest animate-pulse" style={{ color: 'var(--text-secondary)' }}>
            Syncing Intelligence Pipeline...
          </p>
        </div>
      ) : error ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="py-16 md:py-24 flex flex-col items-center justify-center space-y-4 md:space-y-5 rounded-2xl md:rounded-3xl"
          style={{ background: 'rgba(220,38,38,0.04)', border: '1px solid rgba(220,38,38,0.12)' }}>
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl flex items-center justify-center animate-pulse"
            style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)' }}>
            <Server size={32} className="md:w-9 md:h-9 text-red-600" />
          </div>
          <h3 className="text-xl md:text-2xl font-black text-[var(--text-primary)]">Intelligence Hub Offline</h3>
          <p className="text-[10px] md:text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
            Attempting to Restore Pipeline...
          </p>
        </motion.div>
      ) : leads.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="py-20 md:py-32 flex flex-col items-center justify-center text-center space-y-4 md:space-y-5">
          <div className="w-20 h-20 md:w-24 md:h-24 rounded-2xl md:rounded-3xl flex items-center justify-center"
            style={{ background: 'var(--bg-hover)', border: '1px dashed var(--border-glow)' }}>
            <User size={32} className="md:w-10 md:h-10" style={{ color: 'var(--text-ghost)' }} />
          </div>
          <h3 className="text-lg md:text-xl font-black text-[var(--text-primary)]">No Intelligence Captured</h3>
          <p className="text-[10px] md:text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-ghost)' }}>
            The neural log is currently empty
          </p>
        </motion.div>
      ) : (
        <>
          <motion.div 
            initial="hidden"
            animate="show"
            variants={{
              hidden: { opacity: 0 },
              show: {
                opacity: 1,
                transition: { staggerChildren: 0.05 }
              }
            }}
            className="space-y-3 md:space-y-4 mb-6"
          >
            {currentLeads.map((lead, i) => (
              <LeadCard
                key={lead.id} lead={lead} index={i}
                isSuperAdmin={isSuperAdmin}
                onView={() => setViewLead(lead)}
                onDelete={() => setDeleteId(lead.id)}
                onEdit={() => startEditing(lead)}
              />
            ))}
          </motion.div>

          {/* ── Pagination Controls ── */}
          {totalPages > 1 && (
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 md:p-6 rounded-2xl md:rounded-3xl mt-4"
                 style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-bright)', backdropFilter: 'blur(12px)' }}>
              <div className="text-xs md:text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                {pageSize === -1 ? (
                  <span>Showing all {leads.length} leads</span>
                ) : (
                  <span>
                    Showing <strong style={{ color: 'var(--text-primary)' }}>{indexOfFirstLead + 1}</strong> to <strong style={{ color: 'var(--text-primary)' }}>{Math.min(indexOfLastLead, leads.length)}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{leads.length}</strong> leads
                  </span>
                )}
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center transition-all disabled:opacity-40 hover:bg-[rgba(255,255,255,0.05)]"
                  style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-bright)', color: 'var(--text-primary)' }}
                >
                  <ChevronLeft size={16} />
                </button>
                
                <div className="flex items-center gap-1">
                  {getPageNumbers().map((pageNum, idx) => (
                    <React.Fragment key={idx}>
                      {pageNum === '...' ? (
                        <span className="px-2 text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>...</span>
                      ) : (
                        <button
                          onClick={() => setCurrentPage(pageNum as number)}
                          className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center font-bold text-xs md:text-sm transition-all"
                          style={{
                            background: currentPage === pageNum ? 'var(--purple-mid)' : 'transparent',
                            border: currentPage === pageNum ? '1px solid var(--purple-mid)' : '1px solid transparent',
                            color: currentPage === pageNum ? '#ffffff' : 'var(--text-secondary)',
                          }}
                        >
                          {pageNum}
                        </button>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                <button
                  onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center transition-all disabled:opacity-40 hover:bg-[rgba(255,255,255,0.05)]"
                  style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-bright)', color: 'var(--text-primary)' }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Per page:</span>
                <select
                  value={pageSize}
                  onChange={handlePageSizeChange}
                  className="rounded-xl px-3 py-1.5 md:py-2 text-xs font-bold outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-deep)',
                    border: '1px solid var(--border-glow)',
                    color: 'var(--text-secondary)',
                    appearance: 'none',
                    paddingRight: '1.5rem',
                    backgroundImage: 'url("data:image/svg+xml;utf8,<svg fill=\'%236d28d9\' height=\'24\' viewBox=\'0 0 24 24\' width=\'24\' xmlns=\'http://www.w3.org/2000/svg\'><path d=\'M7 10l5 5 5-5z\'/><path d=\'M0 0h24v24H0z\' fill=\'none\'/></svg>")',
                    backgroundRepeat: 'no-repeat',
                    backgroundPositionX: 'calc(100% - 0.25rem)',
                    backgroundPositionY: '50%'
                  }}
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={-1}>All</option>
                </select>
              </div>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}

const Modal = ({ children }: { children: React.ReactNode }) => (
  <div
    className="fixed inset-0 z-[100] flex justify-end p-0"
    style={{ background: 'rgba(17,11,41,0.45)', backdropFilter: 'blur(8px)' }}>
    <div
      className="w-full sm:max-w-md h-full p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar shadow-2xl"
      style={{ background: 'var(--bg-deep)', borderLeft: '1px solid var(--border-bright)' }}>
      {children}
    </div>
  </div>
);

function LeadCard({ lead, index, isSuperAdmin, onView, onDelete, onEdit }: {
  lead: Lead; index: number; isSuperAdmin: boolean; onView: () => void; onDelete: () => void; onEdit: () => void;
}) {
  const [showExcelDetails, setShowExcelDetails] = useState(false);

  // Add remarks state & handler
  const [localRemark, setLocalRemark] = useState(lead.remarks || '');
  const [isSaving, setIsSaving] = useState(false);
  const [remarksSaved, setRemarksSaved] = useState(false);

  // Sync state if lead changes
  useEffect(() => {
    setLocalRemark(lead.remarks || '');
  }, [lead.remarks]);

  const handleSaveRemark = async () => {
    setIsSaving(true);
    setRemarksSaved(false);
    try {
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${apiUrl}/contacts/${lead.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          remarks: localRemark
        })
      });

      if (!res.ok) throw new Error();
      
      setRemarksSaved(true);
      setTimeout(() => setRemarksSaved(false), 3000);
    } catch (e) {
      console.error("Failed to save remark", e);
      alert("Failed to save remark. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const accentBg = 'linear-gradient(135deg, rgba(37,99,235,0.1), rgba(37,99,235,0.05))';

  return (
    <div
      className="glass-card rounded-2xl md:rounded-3xl overflow-hidden relative"
      style={{ border: '1px solid var(--border-subtle)' }}
    >
      <div className="p-4 md:p-6 relative">
        <div className="flex flex-col xl:flex-row gap-4 md:gap-5 items-start xl:items-center">

          {/* 1. Name + Company (no profile logo) */}
          <div className="w-full xl:w-48 shrink-0 min-w-0">
            <h3 className="text-lg md:text-xl font-black text-[var(--text-primary)] tracking-tight break-words leading-snug">
              {lead.extracted_name || 'Anonymous Lead'}
            </h3>
            {lead.company && (
              <div className="flex items-center gap-1.5 mt-1">
                <Building2 size={12} style={{ color: 'var(--text-ghost)' }} />
                <p className="text-xs font-bold truncate" style={{ color: 'var(--text-secondary)' }}>{lead.company}</p>
              </div>
            )}
            {lead.excel_updated && (
              <span className="inline-block mt-1.5 text-[9px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-600 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                Excel Synced
              </span>
            )}
          </div>

          {/* 2. Contact Info in 2x2 Grid (balanced spacing) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 w-full xl:w-[440px] shrink-0 xl:border-l xl:pl-5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Mail size={14} />
              </div>
              <span className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }} title={lead.email || ''}>
                {lead.email || 'no-email@detected.ai'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Phone size={14} />
              </div>
              <span className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                <strong className="font-black">Mob No:</strong>{' '}
                {lead.mobile || 'Unknown Frequency'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Hash size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.arn ? 'var(--purple-mid)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Application Number:</strong>{' '}
                <span className="font-bold">{lead.arn || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <ShieldCheck size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.application_status ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Status:</strong>{' '}
                <span className="font-bold">{lead.application_status || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <CreditCard size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.pan_number ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Pan No:</strong>{' '}
                <span className="font-bold uppercase">{lead.pan_number || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Calendar size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.dob ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">DOB:</strong>{' '}
                <span className="font-bold">{lead.dob || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Building2 size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.company ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Company Name:</strong>{' '}
                <span className="font-bold">{lead.company || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Briefcase size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.designation ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Designation:</strong>{' '}
                <span className="font-bold">{lead.designation || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0 sm:col-span-2">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <Briefcase size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.payslip_designation ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">Designation as per PAY SLIP:</strong>{' '}
                <span className="font-bold">{lead.payslip_designation || '—'}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                <MapPin size={14} />
              </div>
              <span className="text-sm truncate" style={{ color: lead.city ? 'var(--text-primary)' : 'var(--text-ghost)' }}>
                <strong className="font-black">City:</strong>{' '}
                <span className="font-bold">{lead.city || '—'}</span>
              </span>
            </div>
            {lead.payment_status && (
              <div className="flex items-center gap-2.5 min-w-0 sm:col-span-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                  <Zap size={14} />
                </div>
                <span className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  <strong className="font-black">Payment:</strong>{' '}
                  <span className="font-bold">{lead.payment_status}</span>
                </span>
              </div>
            )}
          </div>

          {/* 3. Compact Remarks Textarea + Stacked Save & View UTR Image Buttons */}
          <div className="w-full xl:flex-1 min-w-0 xl:border-l xl:pl-5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
            {!lead.excel_updated ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-[var(--purple-mid)]">
                    Lead Remarks
                  </label>
                  {remarksSaved && (
                    <span className="text-[9px] font-bold text-emerald-600 flex items-center gap-1">
                      <Check size={10} /> Saved
                    </span>
                  )}
                </div>
                <div className="flex items-stretch gap-2">
                  <textarea
                    rows={2}
                    value={localRemark}
                    onChange={e => setLocalRemark(e.target.value)}
                    placeholder="Enter remarks..."
                    disabled={isSaving}
                    className="input-dark flex-1 min-w-0 px-3 py-2 rounded-xl font-bold text-xs resize-none disabled:opacity-50"
                  />
                  <div className="flex flex-col justify-center gap-1.5 shrink-0 w-40">
                    <button
                      onClick={handleSaveRemark}
                      disabled={isSaving || localRemark === (lead.remarks || '')}
                      className="btn-primary w-full px-3 py-2 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Check size={12} /> Save
                    </button>
                    {lead.utr_image_url && (
                      <a
                        href={lead.utr_image_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full px-3 py-2 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        style={{ background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.2)', color: '#2563eb' }}
                      >
                        <ExternalLink size={12} /> View UTR Image
                      </a>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                {lead.remarks && (
                  <p className="text-xs font-medium italic text-[var(--text-secondary)] line-clamp-2">
                    &ldquo;{lead.remarks}&rdquo;
                  </p>
                )}
                {lead.utr_image_url && (
                  <a
                    href={lead.utr_image_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-fit px-3.5 py-2 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1.5 shrink-0 transition-colors"
                    style={{ background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.2)', color: '#2563eb' }}
                  >
                    <ExternalLink size={12} /> View UTR Image
                  </a>
                )}
              </div>
            )}
          </div>

          {/* 4. Actions: Eye + Edit + Delete (Confidence removed) */}
          <div className="flex items-center justify-end w-full xl:w-auto gap-2 shrink-0 pt-3 xl:pt-0 border-t xl:border-t-0" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                onClick={onView}
                title="View Full Lead Details"
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 hover:bg-blue-500/10"
                style={{ background: 'rgba(37,99,235,0.06)', border: '1px solid rgba(37,99,235,0.16)', color: '#2563eb' }}
              >
                <Eye size={16} />
              </button>

              {isSuperAdmin && (
                <button
                  onClick={onEdit}
                  title="Edit Lead"
                  className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 hover:bg-blue-500/10"
                  style={{ background: 'rgba(109,40,217,0.04)', border: '1px solid rgba(109,40,217,0.12)', color: 'var(--text-muted)' }}
                >
                  <Edit size={16} />
                </button>
              )}

              <button
                onClick={onDelete}
                title="Delete Lead"
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 hover:bg-red-500/10 hover:text-red-500"
                style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.12)', color: 'var(--text-muted)' }}
              >
                <Trash2 size={16} />
              </button>
          </div>
        </div>
      </div>
    </div>
  );
}
