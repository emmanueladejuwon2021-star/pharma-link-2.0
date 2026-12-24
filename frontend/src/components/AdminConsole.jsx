import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  CheckCircle,
  XCircle,
  FileText,
  AlertTriangle,
  Loader2,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  Search,
  ExternalLink,
  Download,
  History,
  Megaphone,
  HelpCircle,
  GraduationCap,
  X,
  Send
} from 'lucide-react';
import {
  fetchAdminMetrics,
  fetchVerificationQueue,
  approveVerification,
  rejectVerification,
  bulkVerifications,
  fetchPlatformUsers,
  updateUserRole,
  toggleUserSuspension,
  fetchAuditLogs,
  sendAdminBroadcast
} from '../api/admin';
import { fetchReportsQueue, resolveReport, bulkResolveReports } from '../api/reports';
import { fetchSupportTickets as fetchTickets, updateSupportTicket as updateTicket } from '../api/support';
import {
  getAcademicSessions as fetchAcademicSessions,
  createAcademicSession,
  setCurrentAcademicSession,
  getCourses as fetchCourses,
  createCourse,
  deleteCourse
} from '../api/academic';
import AnalyticsPanel from './AnalyticsPanel';
import { exportToCsv } from '../utils/exportCsv';
import {
  FALLBACK_ADMIN_METRICS,
  FALLBACK_VERIFICATIONS,
  FALLBACK_USERS,
  FALLBACK_REPORTS
} from '../data/mockFallbackData';

const LEVELS = ['200L', '300L', '400L', '500L'];
const DEPARTMENTS = ['CPH', 'PCH', 'PCT', 'PCG', 'PCL'];

function isSafePreviewUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function AdminConsole({ token, currentUser }) {
  const isStaff = currentUser && (currentUser.role === 'admin' || currentUser.role === 'moderator');
  const isAdmin = currentUser?.role === 'admin';

  const [activeTab, setActiveTab] = useState('verifications');
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Verifications State + Bulk + Inline Doc Preview + Rejection Reason Modal
  const [verifications, setVerifications] = useState([]);
  const [processingId, setProcessingId] = useState(null);
  const [selectedVerifications, setSelectedVerifications] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null); // { url, name, docType }
  const [rejectModal, setRejectModal] = useState(null); // { mode: 'single'|'bulk', id?, reason }

  // Users State + Filters + Pagination
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userLevel, setUserLevel] = useState('all');
  const [userDept, setUserDept] = useState('all');
  const [userRole, setUserRole] = useState('all');
  const [userVerif, setUserVerif] = useState('all');
  const [userSuspended, setUserSuspended] = useState('all');
  const [userPage, setUserPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);

  // Reports State + Bulk
  const [reports, setReports] = useState([]);
  const [selectedReports, setSelectedReports] = useState([]);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);

  // Support Tickets State
  const [tickets, setTickets] = useState([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all');
  const [ticketReplies, setTicketReplies] = useState({});

  // Academic Session & Courses State
  const [sessions, setSessions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionSemester, setNewSessionSemester] = useState('First Semester');
  const [newCourse, setNewCourse] = useState({ code: '', title: '', department: 'CPH', level: '300L', semester: 'First Semester', units: 2 });

  // Broadcast State
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastLevel, setBroadcastLevel] = useState('All Levels');
  const [broadcastDept, setBroadcastDept] = useState('all');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  useEffect(() => {
    if (!successMsg) return;
    const t = setTimeout(() => setSuccessMsg(''), 4000);
    return () => clearTimeout(t);
  }, [successMsg]);

  useEffect(() => {
    if (!previewDoc && !rejectModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (rejectModal) setRejectModal(null);
        else if (previewDoc) setPreviewDoc(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewDoc, rejectModal]);

  useEffect(() => {
    if (!isStaff) return;
    loadMetrics();
    if (activeTab === 'verifications') loadVerifications();
    if (activeTab === 'users') loadUsers(1);
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'audit') loadAuditLogs(1);
    if (activeTab === 'support') loadTickets();
    if (activeTab === 'academic') loadAcademic();
  }, [activeTab, isStaff]);

  useEffect(() => {
    if (isStaff && activeTab === 'users') loadUsers(1);
  }, [userLevel, userDept, userRole, userVerif, userSuspended]);

  useEffect(() => {
    if (isStaff && activeTab === 'audit') loadAuditLogs(1);
  }, [auditActionFilter]);

  if (!isStaff) {
    return (
      <div className="card" data-testid="admin-access-denied">
        <div className="alert-box error" style={{ margin: 0 }}>
          <ShieldAlert size={18} />
          <span>
            Access Denied: The BD-Pharm Administration Console requires Faculty Administrator or Moderator privileges.
          </span>
        </div>
      </div>
    );
  }

  async function loadMetrics() {
    try {
      if (token?.startsWith('demo-') || !token) {
        setMetrics(FALLBACK_ADMIN_METRICS);
        return;
      }
      const data = await fetchAdminMetrics({ token });
      setMetrics(data.metrics);
    } catch {
      setMetrics(FALLBACK_ADMIN_METRICS);
    }
  }

  async function loadVerifications() {
    try {
      setLoading(true);
      setError('');
      setSelectedVerifications([]);
      if (token?.startsWith('demo-') || !token) {
        setVerifications(FALLBACK_VERIFICATIONS);
        return;
      }
      const data = await fetchVerificationQueue({ status: 'pending', token });
      setVerifications(data.requests || []);
    } catch {
      setVerifications(FALLBACK_VERIFICATIONS);
    } finally {
      setLoading(false);
    }
  }

  async function loadUsers(targetPage = userPage) {
    try {
      setLoading(true);
      setError('');
      if (token?.startsWith('demo-') || !token) {
        let list = [...FALLBACK_USERS];
        if (userSearch.trim()) {
          const q = userSearch.toLowerCase();
          list = list.filter(
            (u) =>
              u.fullName?.toLowerCase().includes(q) ||
              u.matricNumber?.toLowerCase().includes(q) ||
              u.email?.toLowerCase().includes(q)
          );
        }
        setUsers(list);
        setUserPage(1);
        setUserTotalPages(1);
        return;
      }
      const data = await fetchPlatformUsers({
        search: userSearch.trim() || undefined,
        level: userLevel,
        department: userDept,
        role: userRole,
        verificationStatus: userVerif,
        isSuspended: userSuspended,
        page: targetPage,
        limit: 20,
        token
      });
      setUsers(data.users || []);
      setUserPage(data.pagination?.page || targetPage);
      setUserTotalPages(data.pagination?.totalPages || 1);
    } catch {
      setUsers(FALLBACK_USERS);
    } finally {
      setLoading(false);
    }
  }

  async function loadReports() {
    try {
      setLoading(true);
      setError('');
      setSelectedReports([]);
      if (token?.startsWith('demo-') || !token) {
        setReports(FALLBACK_REPORTS);
        return;
      }
      const data = await fetchReportsQueue({ status: 'pending', token });
      setReports(data.reports || []);
    } catch {
      setReports(FALLBACK_REPORTS);
    } finally {
      setLoading(false);
    }
  }

  async function loadAuditLogs(targetPage = auditPage) {
    try {
      setLoading(true);
      setError('');
      if (token?.startsWith('demo-') || !token) {
        setAuditLogs([]);
        setAuditPage(1);
        setAuditTotalPages(1);
        return;
      }
      const data = await fetchAuditLogs({ action: auditActionFilter, page: targetPage, limit: 25, token });
      setAuditLogs(data.logs || []);
      setAuditPage(data.pagination?.page || targetPage);
      setAuditTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(err.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }

  async function loadTickets() {
    try {
      setLoading(true);
      setError('');
      if (token?.startsWith('demo-') || !token) {
        setTickets([]);
        return;
      }
      const data = await fetchTickets({ token });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message || 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAcademic() {
    try {
      setLoading(true);
      setError('');
      if (token?.startsWith('demo-') || !token) {
        setSessions([]);
        setCourses([]);
        return;
      }
      const [sessRes, courseRes] = await Promise.all([
        fetchAcademicSessions(token),
        fetchCourses(token)
      ]);
      setSessions(sessRes.sessions || []);
      setCourses(courseRes.courses || []);
    } catch (err) {
      setError(err.message || 'Failed to load academic data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleApproveVerification(id) {
    try {
      setProcessingId(id);
      setError('');
      setSuccessMsg('');
      if (token?.startsWith('demo-') || !token) {
        setVerifications((prev) => prev.filter((v) => v._id !== id));
        setSuccessMsg('Student verification approved.');
        return;
      }
      await approveVerification(id, { token });
      setVerifications((prev) => prev.filter((v) => v._id !== id));
      setSelectedVerifications((prev) => prev.filter((x) => x !== id));
      setSuccessMsg('Student verification approved.');
      loadMetrics();
    } catch (err) {
      setError(err.message || 'Failed to approve verification');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleConfirmReject() {
    if (!rejectModal) return;
    const reason = (rejectModal.reason || '').trim() || 'Document unclear or does not match UNILAG matriculation.';
    try {
      if (rejectModal.mode === 'bulk') {
        setBulkProcessing(true);
        setError('');
        if (!(token?.startsWith('demo-') || !token)) {
          await bulkVerifications(selectedVerifications, 'reject', reason, { token });
        }
        setVerifications((prev) => prev.filter((v) => !selectedVerifications.includes(v._id)));
        setSelectedVerifications([]);
        setSuccessMsg('Selected verifications rejected.');
        loadMetrics();
      } else {
        setProcessingId(rejectModal.id);
        setError('');
        if (!(token?.startsWith('demo-') || !token)) {
          await rejectVerification(rejectModal.id, reason, { token });
        }
        setVerifications((prev) => prev.filter((v) => v._id !== rejectModal.id));
        setSelectedVerifications((prev) => prev.filter((x) => x !== rejectModal.id));
        setSuccessMsg('Verification request rejected.');
        loadMetrics();
      }
      setRejectModal(null);
    } catch (err) {
      setError(err.message || 'Failed to reject verification');
    } finally {
      setProcessingId(null);
      setBulkProcessing(false);
    }
  }

  async function handleBulkApproveVerifications() {
    if (selectedVerifications.length === 0 || bulkProcessing) return;
    try {
      setBulkProcessing(true);
      setError('');
      if (!(token?.startsWith('demo-') || !token)) {
        const res = await bulkVerifications(selectedVerifications, 'approve', '', { token });
        setSuccessMsg(res.message || 'Selected verifications approved.');
      } else {
        setSuccessMsg(`${selectedVerifications.length} verification(s) approved.`);
      }
      setVerifications((prev) => prev.filter((v) => !selectedVerifications.includes(v._id)));
      setSelectedVerifications([]);
      loadMetrics();
    } catch (err) {
      setError(err.message || 'Bulk approval failed.');
    } finally {
      setBulkProcessing(false);
    }
  }

  async function handleRoleChange(userId, newRole) {
    try {
      setProcessingId(userId);
      setError('');
      setSuccessMsg('');
      if (token?.startsWith('demo-') || !token) {
        setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, role: newRole } : u)));
        setSuccessMsg(`User role updated to ${newRole}.`);
        return;
      }
      await updateUserRole(userId, newRole, { token });
      setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, role: newRole } : u)));
      setSuccessMsg(`User role updated to ${newRole}.`);
    } catch (err) {
      setError(err.message || 'Failed to update role');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleToggleSuspend(userId) {
    try {
      setProcessingId(userId);
      setError('');
      setSuccessMsg('');
      if (token?.startsWith('demo-') || !token) {
        setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, isSuspended: !u.isSuspended } : u)));
        setSuccessMsg('User suspension status toggled.');
        return;
      }
      const res = await toggleUserSuspension(userId, { token });
      setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, isSuspended: res.isSuspended } : u)));
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message || 'Failed to toggle suspension');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleResolveReport(reportId, resolutionAction) {
    try {
      setProcessingId(reportId);
      setError('');
      setSuccessMsg('');
      const status = resolutionAction === 'none' ? 'dismissed' : 'resolved';
      if (token?.startsWith('demo-') || !token) {
        setReports((prev) => prev.filter((r) => r._id !== reportId));
        setSuccessMsg(`Report marked as ${status}.`);
        return;
      }
      await resolveReport(reportId, { status, resolutionAction }, { token });
      setReports((prev) => prev.filter((r) => r._id !== reportId));
      setSelectedReports((prev) => prev.filter((x) => x !== reportId));
      setSuccessMsg(`Report marked as ${status}.`);
      loadMetrics();
    } catch (err) {
      setError(err.message || 'Failed to resolve report');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleBulkReports(resolutionAction) {
    if (selectedReports.length === 0 || bulkProcessing) return;
    const status = resolutionAction === 'none' ? 'dismissed' : 'resolved';
    try {
      setBulkProcessing(true);
      setError('');
      if (!(token?.startsWith('demo-') || !token)) {
        const res = await bulkResolveReports(selectedReports, { status, resolutionAction, token });
        setSuccessMsg(res.message || 'Reports updated.');
      } else {
        setSuccessMsg(`${selectedReports.length} report(s) updated.`);
      }
      setReports((prev) => prev.filter((r) => !selectedReports.includes(r._id)));
      setSelectedReports([]);
      loadMetrics();
    } catch (err) {
      setError(err.message || 'Bulk report action failed.');
    } finally {
      setBulkProcessing(false);
    }
  }

  async function handleUpdateTicket(ticketId, status) {
    try {
      setProcessingId(ticketId);
      setError('');
      const adminResponse = (ticketReplies[ticketId] || '').trim();
      const res = await updateTicket(ticketId, { status, adminResponse: adminResponse || undefined }, { token });
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? (res.ticket || { ...t, status, adminResponse }) : t)));
      setSuccessMsg(`Ticket marked as ${status}.`);
    } catch (err) {
      setError(err.message || 'Failed to update ticket.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleCreateSession(e) {
    e.preventDefault();
    if (!/^\d{4}\/\d{4}$/.test(newSessionName.trim())) {
      setError('Session must be in YYYY/YYYY format (e.g. 2025/2026).');
      return;
    }
    try {
      setError('');
      await createAcademicSession(token, { name: newSessionName.trim(), currentSemester: newSessionSemester });
      setNewSessionName('');
      setSuccessMsg('Academic session created.');
      loadAcademic();
    } catch (err) {
      setError(err.message || 'Failed to create session.');
    }
  }

  async function handleSetCurrentSession(id) {
    try {
      setError('');
      await setCurrentAcademicSession(token, id);
      setSuccessMsg('Active academic session updated.');
      loadAcademic();
    } catch (err) {
      setError(err.message || 'Failed to set active session.');
    }
  }

  async function handleCreateCourse(e) {
    e.preventDefault();
    const code = newCourse.code.trim().toUpperCase().replace(/^([A-Z]{3})\s*(\d{3})$/, '$1 $2');
    if (!/^[A-Z]{3}\s\d{3}$/.test(code)) {
      setError('Course code must look like PCH 301.');
      return;
    }
    try {
      setError('');
      await createCourse(token, { ...newCourse, code, units: Number(newCourse.units) || 2 });
      setNewCourse({ code: '', title: '', department: 'CPH', level: '300L', semester: 'First Semester', units: 2 });
      setSuccessMsg('Course added to catalog.');
      loadAcademic();
    } catch (err) {
      setError(err.message || 'Failed to create course.');
    }
  }

  async function handleDeleteCourse(id) {
    try {
      setError('');
      await deleteCourse(token, id);
      setCourses((prev) => prev.filter((c) => c._id !== id));
      setSuccessMsg('Course removed.');
    } catch (err) {
      setError(err.message || 'Failed to delete course.');
    }
  }

  async function handleSendBroadcast(e) {
    e.preventDefault();
    const msg = broadcastMsg.trim();
    if (msg.length < 3 || msg.length > 500) {
      setError('Broadcast message must be between 3 and 500 characters.');
      return;
    }
    try {
      setSendingBroadcast(true);
      setError('');
      if (token?.startsWith('demo-') || !token) {
        setSuccessMsg('Demo broadcast queued.');
        setBroadcastMsg('');
        return;
      }
      const res = await sendAdminBroadcast({ message: msg, level: broadcastLevel, department: broadcastDept, token });
      setSuccessMsg(res.message || 'Broadcast sent.');
      setBroadcastMsg('');
    } catch (err) {
      setError(err.message || 'Failed to send broadcast.');
    } finally {
      setSendingBroadcast(false);
    }
  }

  const filteredTickets = ticketStatusFilter === 'all' ? tickets : tickets.filter((t) => t.status === ticketStatusFilter);

  return (
    <div className="card" data-testid="admin-console">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={20} color="var(--primary)" />
            BD-Pharm Administration Console
          </h2>
          <p className="card-subtitle" style={{ margin: 0 }}>
            Faculty verification governance, user directory controls, content moderation, and operations.
          </p>
        </div>

        {metrics && (
          <div style={{ display: 'flex', gap: '16px', fontSize: '12px', flexWrap: 'wrap' }} data-testid="admin-metrics-banner">
            <div style={{ background: 'var(--bg-subtle)', padding: '6px 12px', borderRadius: '6px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Students: </span>
              <strong>{metrics.totalStudents}</strong> ({metrics.verifiedStudents} Verified)
            </div>
            <div style={{ background: 'var(--warn-bg)', color: 'var(--warn-text)', padding: '6px 12px', borderRadius: '6px' }}>
              <span>Pending Docs: </span>
              <strong>{metrics.pendingVerifications}</strong>
            </div>
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '6px 12px', borderRadius: '6px' }}>
              <span>Open Reports: </span>
              <strong>{metrics.pendingReports}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', marginBottom: '16px', overflowX: 'auto' }}>
        <button
          onClick={() => setActiveTab('verifications')}
          className={`admin-nav-tab ${activeTab === 'verifications' ? 'active' : ''}`}
          data-testid="admin-tab-verifications"
        >
          <CheckCircle2 size={14} /> Verifications ({verifications.length})
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`admin-nav-tab ${activeTab === 'users' ? 'active' : ''}`}
          data-testid="admin-tab-users"
        >
          <Users size={14} /> Users
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`admin-nav-tab ${activeTab === 'reports' ? 'active' : ''}`}
          data-testid="admin-tab-reports"
        >
          <AlertTriangle size={14} /> Reports ({reports.length})
        </button>
        <button
          onClick={() => setActiveTab('support')}
          className={`admin-nav-tab ${activeTab === 'support' ? 'active' : ''}`}
          data-testid="admin-tab-support"
        >
          <HelpCircle size={14} /> Support
        </button>
        {isAdmin && (
          <button
            onClick={() => setActiveTab('academic')}
            className={`admin-nav-tab ${activeTab === 'academic' ? 'active' : ''}`}
            data-testid="admin-tab-academic"
          >
            <GraduationCap size={14} /> Courses & Session
          </button>
        )}
        {isAdmin && (
          <button
            onClick={() => setActiveTab('broadcast')}
            className={`admin-nav-tab ${activeTab === 'broadcast' ? 'active' : ''}`}
            data-testid="admin-tab-broadcast"
          >
            <Megaphone size={14} /> Broadcast
          </button>
        )}
        <button
          onClick={() => setActiveTab('audit')}
          className={`admin-nav-tab ${activeTab === 'audit' ? 'active' : ''}`}
          data-testid="admin-tab-audit"
        >
          <History size={14} /> Audit Log
        </button>
        {isAdmin && (
          <button
            onClick={() => setActiveTab('analytics')}
            className={`admin-nav-tab ${activeTab === 'analytics' ? 'active' : ''}`}
            data-testid="admin-tab-analytics"
          >
            Analytics
          </button>
        )}
      </div>

      {successMsg && (
        <div className="alert-box success" style={{ marginBottom: '12px' }} data-testid="admin-success">
          <CheckCircle size={15} />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="alert-box error" style={{ marginBottom: '12px' }} data-testid="admin-error">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }} data-testid="admin-loading">
          <Loader2 size={24} className="animate-spin" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 8px auto', display: 'block' }} />
          Loading administrative data...
        </div>
      )}

      {/* TAB 1: VERIFICATION QUEUE */}
      {!loading && activeTab === 'verifications' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {verifications.length > 0 && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedVerifications.length === verifications.length && verifications.length > 0}
                    onChange={(e) => setSelectedVerifications(e.target.checked ? verifications.map((v) => v._id) : [])}
                    data-testid="select-all-verifications"
                  />
                  Select All
                </label>
              )}
              {selectedVerifications.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={handleBulkApproveVerifications}
                    className="btn-primary"
                    style={{ padding: '4px 10px', fontSize: '11.5px' }}
                    data-testid="bulk-approve-verifications-btn"
                  >
                    Approve Selected ({selectedVerifications.length})
                  </button>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={() => setRejectModal({ mode: 'bulk', reason: '' })}
                    className="btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '11.5px', color: 'var(--danger)' }}
                    data-testid="bulk-reject-verifications-btn"
                  >
                    Reject Selected ({selectedVerifications.length})
                  </button>
                </>
              )}
            </div>
            {verifications.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportToCsv(
                    'pending_verifications.csv',
                    [
                      { label: 'Name', get: (r) => r.user?.fullName },
                      { label: 'Matric', get: (r) => r.user?.matricNumber },
                      { label: 'Level', get: (r) => r.user?.level },
                      { label: 'Document Type', key: 'documentType' },
                      { label: 'Status', key: 'status' }
                    ],
                    verifications
                  )
                }
                className="btn-secondary"
                style={{ padding: '4px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                data-testid="export-verifications-csv"
              >
                <Download size={12} /> Export CSV
              </button>
            )}
          </div>

          {verifications.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="verifications-empty">
              No pending verification requests at this time.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {verifications.map((req) => (
                <div key={req._id} className="admin-list-item" data-testid={`verification-item-${req._id}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={selectedVerifications.includes(req._id)}
                      onChange={(e) =>
                        setSelectedVerifications((prev) =>
                          e.target.checked ? [...prev, req._id] : prev.filter((id) => id !== req._id)
                        )
                      }
                      style={{ marginTop: '4px' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px' }}>{req.user?.fullName || 'Unknown Student'}</strong>
                        <span style={{ fontSize: '11px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                          {req.user?.level} &bull; {req.user?.matricNumber}
                        </span>
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 6px 0' }}>
                        Document: <strong>{req.documentType}</strong> ({req.fileName || 'uploaded_doc'})
                      </p>
                      {req.documentUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ url: req.documentUrl, name: req.fileName || req.documentType, docType: req.documentType })}
                          style={{ background: 'none', border: 'none', padding: 0, fontSize: '11px', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, cursor: 'pointer' }}
                          data-testid={`view-doc-btn-${req._id}`}
                        >
                          <FileText size={12} /> Preview Uploaded Document
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    <button
                      onClick={() => setRejectModal({ mode: 'single', id: req._id, reason: '' })}
                      disabled={processingId === req._id}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '12px', color: 'var(--danger)' }}
                      data-testid={`reject-verification-btn-${req._id}`}
                    >
                      <XCircle size={13} /> Reject
                    </button>
                    <button
                      onClick={() => handleApproveVerification(req._id)}
                      disabled={processingId === req._id}
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '12px' }}
                      data-testid={`approve-verification-btn-${req._id}`}
                    >
                      <CheckCircle size={13} /> Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USERS DIRECTORY & CONTROLS */}
      {!loading && activeTab === 'users' && (
        <div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadUsers(1);
            }}
            style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}
          >
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search students by name, matric, or email..."
              className="search-input-field"
              style={{ border: '1px solid var(--border)', padding: '6px 12px', borderRadius: '6px', flex: '1 1 200px' }}
              data-testid="user-search-input"
            />
            <button type="submit" className="btn-primary" style={{ padding: '6px 14px', fontSize: '12px' }} data-testid="user-search-btn">
              <Search size={13} /> Search
            </button>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'pharmalink_users.csv',
                  [
                    { label: 'Full Name', key: 'fullName' },
                    { label: 'Matric Number', key: 'matricNumber' },
                    { label: 'Email', key: 'email' },
                    { label: 'Level', key: 'level' },
                    { label: 'Department', key: 'department' },
                    { label: 'Role', key: 'role' },
                    { label: 'Verification', key: 'verificationStatus' },
                    { label: 'Suspended', get: (u) => (u.isSuspended ? 'Yes' : 'No') }
                  ],
                  users
                )
              }
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              data-testid="export-users-csv"
            >
              <Download size={13} /> Export CSV
            </button>
          </form>

          {/* User Filters */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
            <select value={userLevel} onChange={(e) => setUserLevel(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="user-filter-level">
              <option value="all">All Levels</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select value={userDept} onChange={(e) => setUserDept(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="user-filter-dept">
              <option value="all">All Depts</option>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={userRole} onChange={(e) => setUserRole(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="user-filter-role">
              <option value="all">All Roles</option>
              <option value="student">Student</option>
              <option value="pans_exec">PANS Exec</option>
              <option value="moderator">Moderator</option>
              <option value="admin">Admin</option>
            </select>
            <select value={userVerif} onChange={(e) => setUserVerif(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="user-filter-verif">
              <option value="all">All Verification</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
              <option value="unverified">Unverified</option>
              <option value="rejected">Rejected</option>
            </select>
            <select value={userSuspended} onChange={(e) => setUserSuspended(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="user-filter-suspended">
              <option value="all">All Status</option>
              <option value="false">Active</option>
              <option value="true">Suspended</option>
            </select>
          </div>

          {users.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="users-empty">
              No users found matching criteria.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {users.map((u) => (
                <div key={u._id} className="admin-list-item" data-testid={`user-item-${u._id}`}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '13px' }}>{u.fullName}</strong>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{u.matricNumber}</span>
                      {u.isSuspended && (
                        <span style={{ fontSize: '10px', background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          SUSPENDED
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                      {u.level} {u.department ? `• ${u.department}` : ''} &bull; {u.verificationStatus} &bull; {u.email}
                    </p>
                  </div>

                  {isAdmin && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        disabled={processingId === u._id || u._id === currentUser._id}
                        style={{ padding: '4px 8px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                        data-testid={`role-select-${u._id}`}
                      >
                        <option value="student">Student</option>
                        <option value="pans_exec">PANS Exec</option>
                        <option value="moderator">Moderator</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        onClick={() => handleToggleSuspend(u._id)}
                        disabled={processingId === u._id || u._id === currentUser._id}
                        className="btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '11px', color: u.isSuspended ? 'var(--primary)' : 'var(--danger)' }}
                        data-testid={`suspend-user-btn-${u._id}`}
                      >
                        {u.isSuspended ? <><Unlock size={12} /> Restore</> : <><Lock size={12} /> Suspend</>}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {userTotalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '8px', fontSize: '12px' }}>
                  <button type="button" disabled={userPage <= 1} onClick={() => loadUsers(userPage - 1)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11.5px' }}>Previous</button>
                  <span>Page {userPage} of {userTotalPages}</span>
                  <button type="button" disabled={userPage >= userTotalPages} onClick={() => loadUsers(userPage + 1)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11.5px' }}>Next</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REPORTS MODERATION QUEUE */}
      {!loading && activeTab === 'reports' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {reports.length > 0 && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedReports.length === reports.length && reports.length > 0}
                    onChange={(e) => setSelectedReports(e.target.checked ? reports.map((r) => r._id) : [])}
                    data-testid="select-all-reports"
                  />
                  Select All
                </label>
              )}
              {selectedReports.length > 0 && (
                <>
                  <button type="button" disabled={bulkProcessing} onClick={() => handleBulkReports('none')} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11.5px' }} data-testid="bulk-dismiss-reports-btn">
                    Dismiss Selected ({selectedReports.length})
                  </button>
                  <button type="button" disabled={bulkProcessing} onClick={() => handleBulkReports('content_removed')} className="btn-primary" style={{ padding: '4px 10px', fontSize: '11.5px', background: 'var(--danger)' }} data-testid="bulk-remove-reports-btn">
                    Remove Selected ({selectedReports.length})
                  </button>
                </>
              )}
            </div>
            {reports.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportToCsv(
                    'moderation_reports.csv',
                    [
                      { label: 'Content Type', key: 'contentType' },
                      { label: 'Reason', key: 'reason' },
                      { label: 'Preview', key: 'targetPreview' },
                      { label: 'Reporter', get: (r) => r.reporter?.fullName },
                      { label: 'Status', key: 'status' }
                    ],
                    reports
                  )
                }
                className="btn-secondary"
                style={{ padding: '4px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                data-testid="export-reports-csv"
              >
                <Download size={12} /> Export CSV
              </button>
            )}
          </div>

          {reports.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="reports-empty">
              Clean queue! No pending moderation reports.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {reports.map((rep) => (
                <div key={rep._id} className="admin-list-item" data-testid={`report-item-${rep._id}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                    <input
                      type="checkbox"
                      checked={selectedReports.includes(rep._id)}
                      onChange={(e) =>
                        setSelectedReports((prev) =>
                          e.target.checked ? [...prev, rep._id] : prev.filter((id) => id !== rep._id)
                        )
                      }
                      style={{ marginTop: '4px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10px', background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '2px 6px', borderRadius: '4px', fontWeight: 700, textTransform: 'uppercase' }}>
                          {rep.contentType}
                        </span>
                        <strong style={{ fontSize: '13px' }}>{rep.reason?.replace('_', ' ')}</strong>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          by {rep.reporter?.fullName || 'Student'}
                        </span>
                      </div>
                      {rep.targetPreview && (
                        <div style={{ fontSize: '12px', background: 'var(--surface-muted)', border: '1px solid var(--border)', padding: '6px 8px', borderRadius: '6px', marginBottom: '4px', color: 'var(--text-main)' }} data-testid={`report-preview-${rep._id}`}>
                          {rep.targetPreview}
                        </div>
                      )}
                      {rep.description && (
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
                          "{rep.description}"
                        </p>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    <button
                      onClick={() => handleResolveReport(rep._id, 'none')}
                      disabled={processingId === rep._id}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '12px' }}
                      data-testid={`dismiss-report-btn-${rep._id}`}
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={() => handleResolveReport(rep._id, 'content_removed')}
                      disabled={processingId === rep._id}
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '12px', background: 'var(--danger)' }}
                      data-testid={`remove-content-btn-${rep._id}`}
                    >
                      <Trash2 size={13} /> Remove Content
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SUPPORT TICKETS */}
      {!loading && activeTab === 'support' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <strong style={{ fontSize: '13.5px' }}>Student Support Tickets</strong>
            <select value={ticketStatusFilter} onChange={(e) => setTicketStatusFilter(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="support-status-filter">
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          {filteredTickets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="support-tickets-empty">
              No support tickets found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredTickets.map((t) => (
                <div key={t._id} className="admin-list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }} data-testid={`ticket-item-${t._id}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: '13.5px' }}>{t.subject}</strong>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                        {t.user?.fullName || 'Student'} &bull; {t.category}
                      </span>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: t.status === 'resolved' ? 'var(--success)' : 'var(--accent)' }}>
                      {t.status}
                    </span>
                  </div>
                  <p style={{ fontSize: '12.5px', margin: 0, color: 'var(--text-main)' }}>{t.message}</p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="Write staff response..."
                      value={ticketReplies[t._id] ?? t.adminResponse ?? ''}
                      onChange={(e) => setTicketReplies((prev) => ({ ...prev, [t._id]: e.target.value }))}
                      style={{ flex: 1, minWidth: '180px', padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                    />
                    <button type="button" disabled={processingId === t._id} onClick={() => handleUpdateTicket(t._id, 'in_progress')} className="btn-secondary" style={{ padding: '5px 10px', fontSize: '11.5px' }}>
                      In Progress
                    </button>
                    <button type="button" disabled={processingId === t._id} onClick={() => handleUpdateTicket(t._id, 'resolved')} className="btn-primary" style={{ padding: '5px 10px', fontSize: '11.5px' }}>
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ACADEMIC SESSIONS & COURSES */}
      {!loading && activeTab === 'academic' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ background: 'var(--surface-muted)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <h4 style={{ fontSize: '13.5px', margin: '0 0 8px 0' }}>Academic Sessions</h4>
            <form onSubmit={handleCreateSession} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <input type="text" placeholder="e.g. 2025/2026" value={newSessionName} onChange={(e) => setNewSessionName(e.target.value)} style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} required />
              <select value={newSessionSemester} onChange={(e) => setNewSessionSemester(e.target.value)} style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}>
                <option value="First Semester">First Semester</option>
                <option value="Second Semester">Second Semester</option>
              </select>
              <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }}>Add Session</button>
            </form>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {sessions.map((s) => (
                <div key={s._id} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong>{s.name}</strong> ({s.currentSemester})
                  {s.isCurrent ? (
                    <span style={{ color: 'var(--success)', fontWeight: 700, fontSize: '11px' }}>Active</span>
                  ) : (
                    <button type="button" onClick={() => handleSetCurrentSession(s._id)} className="btn-secondary" style={{ padding: '2px 8px', fontSize: '11px' }}>Set Active</button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: 'var(--surface-muted)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <h4 style={{ fontSize: '13.5px', margin: '0 0 8px 0' }}>Course Catalog ({courses.length})</h4>
            <form onSubmit={handleCreateCourse} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <input type="text" placeholder="Code e.g. PCH 301" value={newCourse.code} onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })} style={{ width: '120px', padding: '6px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} required />
              <input type="text" placeholder="Course Title" value={newCourse.title} onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })} style={{ flex: 1, minWidth: '160px', padding: '6px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} required />
              <select value={newCourse.department} onChange={(e) => setNewCourse({ ...newCourse, department: e.target.value })} style={{ padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={newCourse.level} onChange={(e) => setNewCourse({ ...newCourse, level: e.target.value })} style={{ padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}>
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <input type="number" min={1} max={6} value={newCourse.units} onChange={(e) => setNewCourse({ ...newCourse, units: e.target.value })} style={{ width: '60px', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} />
              <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }}>Add Course</button>
            </form>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
              {courses.map((c) => (
                <div key={c._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: '6px', background: 'var(--surface)', border: '1px solid var(--border)', fontSize: '12px' }}>
                  <span><strong>{c.code}</strong> — {c.title} ({c.department} &bull; {c.level} &bull; {c.units}u)</span>
                  <button type="button" onClick={() => handleDeleteCourse(c._id)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '2px' }} title="Delete course">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: TARGETED BROADCAST */}
      {!loading && activeTab === 'broadcast' && isAdmin && (
        <form onSubmit={handleSendBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '560px' }} data-testid="broadcast-form">
          <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
            Send an instant in-app notification to students by level or department.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <select value={broadcastLevel} onChange={(e) => setBroadcastLevel(e.target.value)} style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="broadcast-level-select">
              <option value="All Levels">All Levels</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select value={broadcastDept} onChange={(e) => setBroadcastDept(e.target.value)} style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }} data-testid="broadcast-dept-select">
              <option value="all">All Departments</option>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <textarea
            rows={3}
            maxLength={500}
            placeholder="Write your announcement or urgent alert (3–500 chars)..."
            value={broadcastMsg}
            onChange={(e) => setBroadcastMsg(e.target.value)}
            style={{ width: '100%', padding: '8px', fontSize: '13px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
            data-testid="broadcast-message-input"
            required
          />
          <div>
            <button type="submit" disabled={sendingBroadcast || broadcastMsg.trim().length < 3} className="btn-primary" style={{ padding: '7px 14px', fontSize: '12.5px' }} data-testid="send-broadcast-btn">
              <Send size={13} /> {sendingBroadcast ? 'Sending...' : 'Send Broadcast'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 7: AUDIT LOGS */}
      {!loading && activeTab === 'audit' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <strong style={{ fontSize: '13.5px' }}>Staff Activity Log</strong>
            <select value={auditActionFilter} onChange={(e) => setAuditActionFilter(e.target.value)} style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}>
              <option value="all">All Actions</option>
              <option value="user_role_updated">Role Updated</option>
              <option value="user_suspended">User Suspended</option>
              <option value="verifications_bulk_approved">Bulk Approvals</option>
              <option value="report_resolved">Report Resolved</option>
              <option value="broadcast_sent">Broadcast Sent</option>
            </select>
          </div>
          {auditLogs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="audit-logs-empty">
              No audit log entries yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {auditLogs.map((log) => (
                <div key={log._id} className="admin-list-item" style={{ fontSize: '12px' }}>
                  <div>
                    <strong>{log.actorName}</strong> ({log.actorRole}) &mdash; {log.summary || log.action}
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
              {auditTotalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '8px', fontSize: '12px' }}>
                  <button type="button" disabled={auditPage <= 1} onClick={() => loadAuditLogs(auditPage - 1)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11.5px' }}>Previous</button>
                  <span>Page {auditPage} of {auditTotalPages}</span>
                  <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => loadAuditLogs(auditPage + 1)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11.5px' }}>Next</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 8: ANALYTICS */}
      {activeTab === 'analytics' && isAdmin && (
        <AnalyticsPanel token={token} currentUser={currentUser} />
      )}

      {/* INLINE DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
          data-testid="doc-preview-modal"
        >
          <div className="modal-container" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div className="modal-title">
                <FileText size={16} color="var(--primary)" />
                <span>{previewDoc.name}</span>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="btn-icon-close" aria-label="Close document preview">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              {isSafePreviewUrl(previewDoc.url) ? (
                /\.(png|jpe?g|webp|gif)$/i.test(previewDoc.url) ? (
                  <img src={previewDoc.url} alt={previewDoc.name} style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: '8px' }} />
                ) : (
                  <iframe src={previewDoc.url} title={previewDoc.name} style={{ width: '100%', height: '65vh', border: '1px solid var(--border)', borderRadius: '8px' }} />
                )
              ) : (
                <p style={{ fontSize: '12.5px', color: 'var(--danger)' }}>Document URL is invalid or unsafe to preview.</p>
              )}
              {isSafePreviewUrl(previewDoc.url) && (
                <div style={{ marginTop: '10px' }}>
                  <a href={previewDoc.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '12px', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <ExternalLink size={12} /> Open in new tab
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REJECTION REASON MODAL */}
      {rejectModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRejectModal(null);
          }}
          data-testid="reject-reason-modal"
        >
          <div className="modal-container" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <div className="modal-title" style={{ color: 'var(--danger)' }}>
                <XCircle size={16} />
                <span>{rejectModal.mode === 'bulk' ? `Reject ${selectedVerifications.length} Verification(s)` : 'Reject Verification'}</span>
              </div>
              <button type="button" onClick={() => setRejectModal(null)} className="btn-icon-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                Reason for rejection (sent to student)
              </label>
              <textarea
                rows={3}
                maxLength={300}
                placeholder="e.g. ID card photo is blurry or matric number does not match..."
                value={rejectModal.reason}
                onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                style={{ width: '100%', padding: '8px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="reject-reason-input"
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button type="button" onClick={() => setRejectModal(null)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
                  Cancel
                </button>
                <button type="button" onClick={handleConfirmReject} disabled={bulkProcessing || Boolean(processingId)} className="btn-primary" style={{ padding: '6px 14px', fontSize: '12px', background: 'var(--danger)' }} data-testid="confirm-reject-btn">
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
