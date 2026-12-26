import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  BookOpen,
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
  Send,
  ChevronDown,
  SlidersHorizontal,
  Plus,
  BarChart3,
  Edit3,
  Menu,
  ArrowLeft,
  Award,
  FolderOpen,
  MessageSquare,
  Settings,
  Archive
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
import { downloadAuditLogsCsv } from '../api/adminSystems';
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
import AdminInvitesPanel from './AdminInvitesPanel';
import AdminPasswordResetsPanel from './AdminPasswordResetsPanel';
import AdminQuizzesPanel from './AdminQuizzesPanel';
import AnnouncementsSection from './AnnouncementsSection';
import { AdminContentPanel, AdminVaultPanel, AdminTrashPanel } from './admin/AdminModerationPanels';
import { AdminUserActionsModal, AdminBulkPromoteCard } from './admin/AdminUserToolsPanel';
import {
  AdminSettingsPanel,
  AdminPointsPanel,
  AdminFaqFeedbackPanel,
  AdminReportContextModal
} from './admin/AdminGovernancePanels';
import { exportToCsv } from '../utils/exportCsv';

const LEVELS = ['200L', '300L', '400L', '500L'];
const DEPARTMENTS = ['CPH', 'PCH', 'PCT', 'PCG', 'PCL'];

const SECONDARY_TOOL_LABELS = {
  support: 'Support',
  invites: 'Admin Invites',
  academic: 'Courses & Sessions',
  broadcast: 'Broadcast',
  audit: 'Audit Log'
};

const AUDIT_ACTION_LABELS = {
  user_role_updated: 'Role updated',
  user_suspended: 'User suspended',
  user_unsuspended: 'User restored',
  verifications_bulk_approved: 'Bulk approved',
  verifications_bulk_rejected: 'Bulk rejected',
  verification_approved: 'Approved',
  verification_rejected: 'Rejected',
  report_resolved: 'Report resolved',
  report_dismissed: 'Report dismissed',
  broadcast_sent: 'Broadcast sent'
};

const REJECT_PRESETS = [
  'Blurry or unreadable ID',
  'Photo does not match ID',
  'Matric number mismatch',
  'Missing signature or stamp',
  'Not a Pharmacy document'
];

function isSafePreviewUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/')) return true;
  if (/^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isImagePreviewUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) return true;
  return /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(trimmed);
}

function isDataUrl(url) {
  return typeof url === 'string' && /^data:/i.test(url.trim());
}

function formatShortAge(value) {
  if (!value) return '';
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return '';
  const mins = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
}

function getVerifBadgeClass(status) {
  if (status === 'verified') return 'admin-pill success';
  if (status === 'pending') return 'admin-pill warn';
  if (status === 'rejected') return 'admin-pill danger';
  return 'admin-pill';
}

function getTicketBadgeClass(status) {
  if (status === 'resolved') return 'admin-pill success upper';
  if (status === 'in_progress') return 'admin-pill info upper';
  return 'admin-pill warn upper';
}

function formatRoleLabel(role) {
  if (role === 'pans_exec') return 'PANS Exec';
  if (role === 'moderator') return 'Moderator';
  if (role === 'admin') return 'Admin';
  return 'Student';
}

export default function AdminConsole({
  token,
  currentUser,
  previewMode = false,
  onRequestAdminLogin,
  onExitPreview,
  onExitAdmin
}) {
  const isStaff = currentUser && (currentUser.role === 'admin' || currentUser.role === 'moderator');
  const isAdmin = currentUser?.role === 'admin';
  const isPreview = Boolean(previewMode && !isStaff);
  const canViewConsole = isStaff || isPreview;

  const [activeTab, setActiveTab] = useState('verifications');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [managingUser, setManagingUser] = useState(null);
  const [contextReportId, setContextReportId] = useState(null);
  const toolsMenuRef = useRef(null);

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handlePanelFeedback = (type, message) => {
    if (type === 'error') {
      setError(message || 'Action failed.');
      setSuccessMsg('');
    } else {
      setSuccessMsg(message || 'Done.');
      setError('');
    }
  };

  // Verifications State + Bulk + Inline Doc Preview + Rejection Reason Modal
  const [verifications, setVerifications] = useState([]);
  const [processingId, setProcessingId] = useState(null);
  const [selectedVerifications, setSelectedVerifications] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null); // { url, name, docType }
  const [reviewItem, setReviewItem] = useState(null); // verification object for side-by-side compare modal
  const [verifSearch, setVerifSearch] = useState('');
  const [verifLevelFilter, setVerifLevelFilter] = useState('all');
  const [rejectModal, setRejectModal] = useState(null); // { mode: 'single'|'bulk', id?, reason }

  // Users State + Filters + Pagination
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userLevel, setUserLevel] = useState('all');
  const [userDept, setUserDept] = useState('all');
  const [userRole, setUserRole] = useState('all');
  const [userVerif, setUserVerif] = useState('all');
  const [userSuspended, setUserSuspended] = useState('all');
  const [showUserFilters, setShowUserFilters] = useState(false);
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
  const [editingTicketIds, setEditingTicketIds] = useState([]);
  const [resetLinks, setResetLinks] = useState({});
  const [copiedResetId, setCopiedResetId] = useState(null);

  // Academic Session & Courses State
  const [sessions, setSessions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicSubTab, setAcademicSubTab] = useState('courses');
  const [showAddSessionForm, setShowAddSessionForm] = useState(false);
  const [showAddCourseForm, setShowAddCourseForm] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionSemester, setNewSessionSemester] = useState('First Semester');
  const [newCourse, setNewCourse] = useState({ code: '', title: '', department: 'CPH', level: '300L', semester: 'First Semester', units: 2 });

  // Broadcast State
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastLevel, setBroadcastLevel] = useState('All Levels');
  const [broadcastDept, setBroadcastDept] = useState('all');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const selectTab = (tab) => {
    setActiveTab(tab);
    setToolsMenuOpen(false);
    setError('');
    setSelectedVerifications([]);
    setSelectedReports([]);
  };

  useEffect(() => {
    if (!successMsg) return;
    const t = setTimeout(() => setSuccessMsg(''), 4000);
    return () => clearTimeout(t);
  }, [successMsg]);

  useEffect(() => {
    if (!previewDoc && !reviewItem && !rejectModal && !toolsMenuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (rejectModal) setRejectModal(null);
        else if (previewDoc) setPreviewDoc(null);
        else if (reviewItem) setReviewItem(null);
        else if (toolsMenuOpen) setToolsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewDoc, reviewItem, rejectModal, toolsMenuOpen]);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const onPointerDown = (e) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target)) {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [toolsMenuOpen]);

  useEffect(() => {
    if (!isStaff || !token) return;
    loadMetrics();
    if (activeTab === 'verifications') loadVerifications();
    if (activeTab === 'users') loadUsers(1);
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'audit') loadAuditLogs(1);
    if (activeTab === 'support') loadTickets();
    if (activeTab === 'academic') loadAcademic();
  }, [activeTab, isStaff, token]);

  useEffect(() => {
    if (isStaff && token && activeTab === 'users') loadUsers(1);
  }, [userLevel, userDept, userRole, userVerif, userSuspended]);

  useEffect(() => {
    if (isStaff && token && activeTab === 'audit') loadAuditLogs(1);
  }, [auditActionFilter]);

  if (!canViewConsole) {
    return (
      <div className="card" data-testid="admin-access-denied">
        <div className="alert-box error admin-alert">
          <ShieldAlert size={18} />
          <span>
            Access Denied: The BD-Pharm Administration Console requires Faculty Administrator or Moderator privileges.
          </span>
        </div>
      </div>
    );
  }

  async function loadMetrics() {
    if (!token) return;
    try {
      const data = await fetchAdminMetrics({ token });
      setMetrics(data.metrics);
    } catch (err) {
      setError(err.message || 'Failed to load admin metrics.');
    }
  }

  async function loadVerifications() {
    if (!token) return;
    try {
      setLoading(true);
      setError('');
      setSelectedVerifications([]);
      const data = await fetchVerificationQueue({ status: 'pending', token });
      setVerifications(data.requests || []);
    } catch (err) {
      setVerifications([]);
      setError(err.message || 'Failed to load verification requests.');
    } finally {
      setLoading(false);
    }
  }

  async function loadUsers(targetPage = userPage, searchOverride) {
    if (!token) return;
    const queryText = searchOverride !== undefined ? searchOverride : userSearch;
    try {
      setLoading(true);
      setError('');
      const data = await fetchPlatformUsers({
        search: queryText.trim() || undefined,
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
    } catch (err) {
      setUsers([]);
      setError(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }

  async function loadReports() {
    if (!token) return;
    try {
      setLoading(true);
      setError('');
      setSelectedReports([]);
      const data = await fetchReportsQueue({ status: 'pending', token });
      setReports(data.reports || []);
    } catch (err) {
      setReports([]);
      setError(err.message || 'Failed to load moderation reports.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAuditLogs(targetPage = auditPage) {
    if (!token) return;
    try {
      setLoading(true);
      setError('');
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
    if (!token) return;
    try {
      setLoading(true);
      setError('');
      const data = await fetchTickets({ token });
      setTickets(data.tickets || []);
    } catch (err) {
      setError(err.message || 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAcademic() {
    if (!token) return;
    try {
      setLoading(true);
      setError('');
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
      await approveVerification(id, { token });
      setVerifications((prev) => prev.filter((v) => v._id !== id));
      setSelectedVerifications((prev) => prev.filter((x) => x !== id));
      setReviewItem((prev) => (prev?._id === id ? null : prev));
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
    const rawReason = (rejectModal.reason || '').trim();
    const reason = rawReason || 'Document unclear or does not match UNILAG matriculation.';
    if (reason.length < 5) {
      setError('Please enter a rejection reason of at least 5 characters.');
      return;
    }
    try {
      if (rejectModal.mode === 'bulk') {
        setBulkProcessing(true);
        setError('');
        await bulkVerifications(selectedVerifications, 'reject', reason, { token });
        setVerifications((prev) => prev.filter((v) => !selectedVerifications.includes(v._id)));
        setSelectedVerifications([]);
        setReviewItem(null);
        setSuccessMsg('Selected verifications rejected.');
        loadMetrics();
      } else {
        setProcessingId(rejectModal.id);
        setError('');
        await rejectVerification(rejectModal.id, reason, { token });
        setVerifications((prev) => prev.filter((v) => v._id !== rejectModal.id));
        setSelectedVerifications((prev) => prev.filter((x) => x !== rejectModal.id));
        setReviewItem((prev) => (prev?._id === rejectModal.id ? null : prev));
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
      const res = await bulkVerifications(selectedVerifications, 'approve', '', { token });
      setSuccessMsg(res.message || 'Selected verifications approved.');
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
      const res = await bulkResolveReports(selectedReports, { status, resolutionAction, token });
      setSuccessMsg(res.message || 'Reports updated.');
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
      if (status === 'resolved') {
        setEditingTicketIds((prev) => prev.filter((id) => id !== ticketId));
      }
      setSuccessMsg(`Ticket marked as ${status.replace('_', ' ')}.`);
    } catch (err) {
      setError(err.message || 'Failed to update ticket.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleGenerateResetLink(ticket) {
    const userId = ticket?.user?._id || ticket?.user;
    if (!userId) {
      setError('This ticket is not linked to a student account.');
      return;
    }
    try {
      setProcessingId(ticket._id);
      setError('');
      const res = await fetch('/api/admin/password-resets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ userId, ticketId: ticket._id })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to generate reset link.');
      }
      setResetLinks((prev) => ({
        ...prev,
        [ticket._id]: {
          resetUrl: data.resetUrl,
          expiresAt: data.expiresAt,
          whatsappMessage: data.whatsappMessage
        }
      }));
      setSuccessMsg('One-time password reset link generated (expires in 1 hour).');
    } catch (err) {
      setError(err.message || 'Could not generate reset link.');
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
      setShowAddSessionForm(false);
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
      setShowAddCourseForm(false);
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
      const res = await sendAdminBroadcast({ message: msg, level: broadcastLevel, department: broadcastDept, token });
      setSuccessMsg(res.message || 'Broadcast sent.');
      setBroadcastMsg('');
    } catch (err) {
      setError(err.message || 'Failed to send broadcast.');
    } finally {
      setSendingBroadcast(false);
    }
  }

  const resetUserFilters = () => {
    setUserLevel('all');
    setUserDept('all');
    setUserRole('all');
    setUserVerif('all');
    setUserSuspended('all');
  };

  const activeUserFilters = [
    userLevel !== 'all' && { key: 'level', label: `Level: ${userLevel}`, clear: () => setUserLevel('all') },
    userDept !== 'all' && { key: 'dept', label: `Dept: ${userDept}`, clear: () => setUserDept('all') },
    userRole !== 'all' && { key: 'role', label: `Role: ${formatRoleLabel(userRole)}`, clear: () => setUserRole('all') },
    userVerif !== 'all' && { key: 'verif', label: `Verification: ${userVerif}`, clear: () => setUserVerif('all') },
    userSuspended !== 'all' && {
      key: 'suspended',
      label: `Status: ${userSuspended === 'true' ? 'Suspended' : 'Active'}`,
      clear: () => setUserSuspended('all')
    }
  ].filter(Boolean);

  const totalStudents = metrics?.totalStudents ?? metrics?.totalUsers ?? 0;
  const verifiedStudents = metrics?.verifiedStudents ?? 0;
  const verificationRate =
    metrics?.verificationRate ?? (totalStudents > 0 ? Math.round((verifiedStudents / totalStudents) * 100) : 0);
  const pendingVerificationsCount = metrics?.pendingVerifications ?? 0;
  const pendingReportsCount = metrics?.pendingReports ?? metrics?.openReports ?? 0;

  const isSecondaryTabActive = Boolean(SECONDARY_TOOL_LABELS[activeTab]);
  const filteredTickets = ticketStatusFilter === 'all' ? tickets : tickets.filter((t) => t.status === ticketStatusFilter);
  const filteredCourses = courseSearch.trim()
    ? courses.filter((c) => {
        const q = courseSearch.toLowerCase();
        return (
          c.code?.toLowerCase().includes(q) ||
          c.title?.toLowerCase().includes(q) ||
          c.department?.toLowerCase().includes(q) ||
          c.level?.toLowerCase().includes(q)
        );
      })
    : courses;

  const audienceLabel = `${broadcastLevel} · ${broadcastDept === 'all' ? 'All Departments' : broadcastDept}`;

  return (
    <div className="admin-shell" data-testid="admin-console">
      {isPreview && (
        <div
          className="alert-box info"
          data-testid="admin-preview-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '12px',
            background: 'rgba(234, 179, 8, 0.12)',
            border: '1px solid rgba(234, 179, 8, 0.35)',
            color: 'var(--text-main)'
          }}
        >
          <span style={{ fontSize: '0.85rem', lineHeight: 1.4 }}>
            <strong>Preview Mode:</strong> You can explore the Admin Console layout here. Private student data and approve/reject actions require signing in as an admin.
          </span>
          <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
            {onRequestAdminLogin && (
              <button type="button" className="btn-primary btn-sm" onClick={onRequestAdminLogin}>
                Sign In as Admin
              </button>
            )}
            {onExitPreview && (
              <button type="button" className="btn-secondary btn-sm" onClick={onExitPreview}>
                Exit Preview
              </button>
            )}
          </div>
        </div>
      )}
      {/* Dedicated Admin & Super-Admin Sidebar Shell */}
      <div className="admin-shell">
        {sidebarOpen && (
          <div className="admin-drawer-backdrop" onClick={() => setSidebarOpen(false)} />
        )}
        <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Admin navigation">
          <div className="admin-sidebar-brand">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 700, fontSize: '13.5px' }}>
              <ShieldAlert size={16} color="var(--primary)" />
              {currentUser?.isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin Console' : 'Mod Console'}
            </span>
            <button type="button" className="btn-icon-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar" style={{ display: sidebarOpen ? 'flex' : 'none' }}>
              <X size={15} />
            </button>
          </div>

          <div className="admin-sidebar-group">
            <span className="admin-sidebar-label">Moderation</span>
            <button type="button" role="tab" aria-selected={activeTab === 'verifications'} onClick={() => { selectTab('verifications'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'verifications' ? 'active' : ''}`} data-testid="admin-tab-verifications">
              <span className="admin-nav-item-left"><CheckCircle2 size={14} /><span>Verifications</span></span>
              {verifications.length > 0 && <span className="admin-tab-count warn">{verifications.length}</span>}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'reports'} onClick={() => { selectTab('reports'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'reports' ? 'active' : ''}`} data-testid="admin-tab-reports">
              <span className="admin-nav-item-left"><AlertTriangle size={14} /><span>Reports</span></span>
              {reports.length > 0 && <span className="admin-tab-count danger">{reports.length}</span>}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'content'} onClick={() => { selectTab('content'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'content' ? 'active' : ''}`} data-testid="admin-tab-content">
              <span className="admin-nav-item-left"><MessageSquare size={14} /><span>Posts &amp; Comments</span></span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'vaultmod'} onClick={() => { selectTab('vaultmod'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'vaultmod' ? 'active' : ''}`} data-testid="admin-tab-vaultmod">
              <span className="admin-nav-item-left"><FolderOpen size={14} /><span>Vault Queue</span></span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'trash'} onClick={() => { selectTab('trash'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'trash' ? 'active' : ''}`} data-testid="admin-tab-trash">
              <span className="admin-nav-item-left"><Archive size={14} /><span>Trash / Restore</span></span>
            </button>
          </div>

          <div className="admin-sidebar-group">
            <span className="admin-sidebar-label">Community</span>
            <button type="button" role="tab" aria-selected={activeTab === 'users'} onClick={() => { selectTab('users'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'users' ? 'active' : ''}`} data-testid="admin-tab-users">
              <span className="admin-nav-item-left"><Users size={14} /><span>Users</span></span>
            </button>
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'announcements'} onClick={() => { selectTab('announcements'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'announcements' ? 'active' : ''}`} data-testid="admin-tab-announcements">
                <span className="admin-nav-item-left"><Megaphone size={14} /><span>Announcements</span></span>
              </button>
            )}
            <button type="button" role="tab" aria-selected={activeTab === 'support'} onClick={() => { selectTab('support'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'support' ? 'active' : ''}`} data-testid="admin-tab-support">
              <span className="admin-nav-item-left"><HelpCircle size={14} /><span>Support Tickets</span></span>
            </button>
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'faqfeedback'} onClick={() => { selectTab('faqfeedback'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'faqfeedback' ? 'active' : ''}`} data-testid="admin-tab-faqfeedback">
                <span className="admin-nav-item-left"><FileText size={14} /><span>FAQ &amp; Feedback</span></span>
              </button>
            )}
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'points'} onClick={() => { selectTab('points'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'points' ? 'active' : ''}`} data-testid="admin-tab-points">
                <span className="admin-nav-item-left"><Award size={14} /><span>Points &amp; Badges</span></span>
              </button>
            )}
          </div>

          <div className="admin-sidebar-group">
            <span className="admin-sidebar-label">System</span>
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'analytics'} onClick={() => { selectTab('analytics'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'analytics' ? 'active' : ''}`} data-testid="admin-tab-analytics">
                <span className="admin-nav-item-left"><BarChart3 size={14} /><span>Analytics</span></span>
              </button>
            )}
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'academic'} onClick={() => { selectTab('academic'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'academic' ? 'active' : ''}`} data-testid="admin-tab-academic">
                <span className="admin-nav-item-left"><GraduationCap size={14} /><span>Courses &amp; Sessions</span></span>
              </button>
            )}
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'broadcast'} onClick={() => { selectTab('broadcast'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'broadcast' ? 'active' : ''}`} data-testid="admin-tab-broadcast">
                <span className="admin-nav-item-left"><Send size={14} /><span>Broadcast Alert</span></span>
              </button>
            )}
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'quizzes'} onClick={() => { selectTab('quizzes'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'quizzes' ? 'active' : ''}`} data-testid="admin-tab-quizzes">
                <span className="admin-nav-item-left"><BookOpen size={14} /><span>Quizzes &amp; Quests</span></span>
              </button>
            )}
            {(isAdmin || isPreview) && (
              <button type="button" role="tab" aria-selected={activeTab === 'invites'} onClick={() => { selectTab('invites'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'invites' ? 'active' : ''}`} data-testid="admin-tab-invites">
                <span className="admin-nav-item-left"><Users size={14} /><span>Admin Invites</span></span>
              </button>
            )}
            {isAdmin && (
              <button type="button" role="tab" aria-selected={activeTab === 'settings'} onClick={() => { selectTab('settings'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'settings' ? 'active' : ''}`} data-testid="admin-tab-settings">
                <span className="admin-nav-item-left"><Settings size={14} /><span>Controls &amp; Auto-Mod</span></span>
              </button>
            )}
            <button type="button" role="tab" aria-selected={activeTab === 'audit'} onClick={() => { selectTab('audit'); setSidebarOpen(false); }} className={`admin-nav-item ${activeTab === 'audit' ? 'active' : ''}`} data-testid="admin-tab-audit">
              <span className="admin-nav-item-left"><History size={14} /><span>Audit Log</span></span>
            </button>
          </div>

          {onExitAdmin && (
            <div className="admin-sidebar-footer">
              <button type="button" className="admin-nav-item" onClick={onExitAdmin} data-testid="exit-admin-btn">
                <span className="admin-nav-item-left"><ArrowLeft size={14} /><span>Back to Student App</span></span>
              </button>
            </div>
          )}
        </aside>

        <div className="admin-main-area">
          <div className="admin-mobile-bar">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setSidebarOpen(true)} aria-label="Open admin menu">
              <Menu size={15} /> Menu
            </button>
            <strong style={{ fontSize: '13px', textTransform: 'capitalize' }}>{activeTab}</strong>
            {onExitAdmin && (
              <button type="button" className="btn-secondary btn-sm" onClick={onExitAdmin}>
                Exit
              </button>
            )}
          </div>

          <div className="admin-top-card" style={{ borderRadius: 0, borderLeft: 'none', borderRight: 'none', borderTop: 'none' }}>
            <div className="admin-header">
              <div className="admin-header-info">
                <h2 className="admin-title">
                  <ShieldAlert size={19} color="var(--primary)" />
                  Administration Console
                </h2>
                <p className="admin-subtitle">
                  Verify students, moderate content &amp; Vault, manage controls, and run faculty operations.
                </p>
              </div>
              <span className="admin-role-pill">
                {currentUser?.isSuperAdmin ? 'Super Admin' : isAdmin ? 'Administrator' : 'Moderator'}
              </span>
            </div>

            {metrics && (
              <div className="admin-kpi-grid" data-testid="admin-metrics-banner">
                <div className="admin-kpi-cell">
                  <span className="admin-kpi-label">Total Students</span>
                  <span className="admin-kpi-value">{totalStudents}</span>
                  <span className="admin-kpi-meta">
                    {verifiedStudents} verified ({verificationRate}%)
                  </span>
                </div>

                <button type="button" className="admin-kpi-cell" onClick={() => selectTab('verifications')}>
                  <span className="admin-kpi-label">
                    {pendingVerificationsCount > 0 && <span className="admin-kpi-dot warn" />}
                    Pending Verifications
                  </span>
                  <span className="admin-kpi-value">{pendingVerificationsCount}</span>
                  <span className="admin-kpi-meta">Awaiting review</span>
                </button>

                <button type="button" className="admin-kpi-cell" onClick={() => selectTab('reports')}>
                  <span className="admin-kpi-label">
                    {pendingReportsCount > 0 && <span className="admin-kpi-dot danger" />}
                    Open Reports
                  </span>
                  <span className="admin-kpi-value">{pendingReportsCount}</span>
                  <span className="admin-kpi-meta">Needs moderation</span>
                </button>
              </div>
            )}
          </div>

          {successMsg && (
            <div className="alert-box success admin-alert" data-testid="admin-success" style={{ margin: '10px 14px 0' }}>
              <CheckCircle size={15} />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="alert-box error admin-alert" data-testid="admin-error" style={{ margin: '10px 14px 0' }}>
              <AlertTriangle size={15} />
              <span>{error}</span>
            </div>
          )}

      {/* Main Workspace Surface */}
      <div className="admin-workspace">
        {loading && activeTab !== 'analytics' && activeTab !== 'users' && (
          <div className="admin-loading" data-testid="admin-loading">
            <Loader2 size={22} className="admin-spin" />
            <span>Loading administrative data...</span>
          </div>
        )}

        {/* TAB 1: VERIFICATION QUEUE */}
        {!loading && activeTab === 'verifications' && (() => {
          const query = verifSearch.trim().toLowerCase();
          const filteredVerifications = verifications.filter((req) => {
            const level = req.user?.level || req.level || '';
            if (verifLevelFilter !== 'all' && level !== verifLevelFilter) return false;
            if (!query) return true;
            const name = (req.user?.fullName || req.fullName || '').toLowerCase();
            const email = (req.user?.email || req.email || '').toLowerCase();
            const matric = (req.user?.matricNumber || req.matricNumber || '').toLowerCase();
            const dept = (req.department || req.user?.department || '').toLowerCase();
            return name.includes(query) || email.includes(query) || matric.includes(query) || dept.includes(query);
          });
          const allFilteredSelected =
            filteredVerifications.length > 0 &&
            filteredVerifications.every((v) => selectedVerifications.includes(v._id));

          return (
            <div>
              <div className="admin-section-head admin-verif-head">
                <div className="admin-section-title-group">
                  <h3 className="admin-section-title">Verification Queue</h3>
                  <span className="admin-section-meta">
                    {filteredVerifications.length} of {verifications.length} pending
                  </span>
                </div>

                {verifications.length > 0 && (
                  <div className="admin-verif-toolbar">
                    <div className="admin-verif-search">
                      <Search size={13} />
                      <input
                        type="search"
                        value={verifSearch}
                        onChange={(e) => setVerifSearch(e.target.value)}
                        placeholder="Search name, matric, dept..."
                        aria-label="Search pending verifications"
                        data-testid="verif-search-input"
                      />
                    </div>
                    <select
                      className="admin-select admin-verif-select"
                      value={verifLevelFilter}
                      onChange={(e) => setVerifLevelFilter(e.target.value)}
                      aria-label="Filter verifications by level"
                      data-testid="verif-level-filter"
                    >
                      <option value="all">All Levels</option>
                      <option value="200L">200L</option>
                      <option value="300L">300L</option>
                      <option value="400L">400L</option>
                      <option value="500L">500L</option>
                    </select>
                    <label className="admin-select-all">
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={allFilteredSelected}
                        onChange={(e) =>
                          setSelectedVerifications(
                            e.target.checked ? filteredVerifications.map((v) => v._id) : []
                          )
                        }
                        data-testid="select-all-verifications"
                      />
                      All
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        exportToCsv(
                          'pending_verifications.csv',
                          [
                            { label: 'Name', get: (r) => r.user?.fullName || r.fullName },
                            { label: 'Email', get: (r) => r.user?.email || r.email },
                            { label: 'Matric', get: (r) => r.user?.matricNumber || r.matricNumber },
                            { label: 'Level', get: (r) => r.user?.level || r.level },
                            { label: 'Department', get: (r) => r.department || r.user?.department },
                            { label: 'Document Type', key: 'documentType' },
                            { label: 'Status', key: 'status' }
                          ],
                          filteredVerifications
                        )
                      }
                      className="btn-secondary btn-sm"
                      data-testid="export-verifications-csv"
                    >
                      <Download size={13} /> CSV
                    </button>
                  </div>
                )}
              </div>

              {selectedVerifications.length > 0 && (
                <div className="admin-bulk-bar">
                  <strong>{selectedVerifications.length} selected</strong>
                  <div className="admin-bulk-actions">
                    <button
                      type="button"
                      disabled={bulkProcessing}
                      onClick={handleBulkApproveVerifications}
                      className="btn-primary btn-sm"
                      data-testid="bulk-approve-verifications-btn"
                    >
                      Approve Selected ({selectedVerifications.length})
                    </button>
                    <button
                      type="button"
                      disabled={bulkProcessing}
                      onClick={() => setRejectModal({ mode: 'bulk', reason: '' })}
                      className="btn-secondary btn-sm btn-danger-outline"
                      data-testid="bulk-reject-verifications-btn"
                    >
                      Reject Selected ({selectedVerifications.length})
                    </button>
                    <button
                      type="button"
                      className="admin-clear-link"
                      onClick={() => setSelectedVerifications([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {verifications.length === 0 ? (
                <div className="admin-empty" data-testid="verifications-empty">
                  No pending verification requests at this time.
                </div>
              ) : filteredVerifications.length === 0 ? (
                <div className="admin-empty" data-testid="verifications-filter-empty">
                  No pending requests match your filter.{' '}
                  <button
                    type="button"
                    className="admin-clear-link"
                    onClick={() => {
                      setVerifSearch('');
                      setVerifLevelFilter('all');
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="admin-verif-list">
                  {filteredVerifications.map((req) => {
                    const displayName = req.user?.fullName || req.fullName || 'Unknown Student';
                    const displayLevel = req.user?.level || req.level;
                    const displayDept = req.department || req.user?.department;
                    const displayMatric = req.user?.matricNumber || req.matricNumber;
                    const displayEmail = req.user?.email || req.email;
                    const submittedAge = formatShortAge(req.submittedAt || req.createdAt);
                    const hasPhoto = Boolean(req.studentPhotoUrl && isSafePreviewUrl(req.studentPhotoUrl));
                    const hasDoc = Boolean(req.documentUrl && isSafePreviewUrl(req.documentUrl));
                    const initials = displayName
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p.charAt(0).toUpperCase())
                      .join('') || 'S';

                    return (
                      <div key={req._id} className="admin-verif-card" data-testid={`verification-item-${req._id}`}>
                        <div className="admin-verif-card-left">
                          <input
                            type="checkbox"
                            className="admin-checkbox"
                            checked={selectedVerifications.includes(req._id)}
                            onChange={(e) =>
                              setSelectedVerifications((prev) =>
                                e.target.checked ? [...prev, req._id] : prev.filter((id) => id !== req._id)
                              )
                            }
                            aria-label={`Select ${displayName}`}
                          />

                          <button
                            type="button"
                            className="admin-verif-avatar-btn"
                            onClick={() => setReviewItem(req)}
                            title="Review photo and proof side by side"
                            data-testid={`view-photo-btn-${req._id}`}
                          >
                            {hasPhoto ? (
                              <img src={req.studentPhotoUrl} alt={displayName} className="admin-verif-avatar-img" />
                            ) : (
                              <span className="admin-verif-avatar-fallback">{initials}</span>
                            )}
                          </button>

                          <div className="admin-verif-info">
                            <div className="admin-row-title-line">
                              <span className="admin-row-title">{displayName}</span>
                              {displayLevel && <span className="admin-pill info">{displayLevel}</span>}
                              {displayDept && <span className="admin-pill">{displayDept}</span>}
                              {displayMatric && <span className="admin-pill">{displayMatric}</span>}
                              {req.isResubmission && <span className="admin-pill warn">Resubmitted</span>}
                            </div>
                            <p className="admin-verif-meta">
                              {displayEmail && <span className="admin-verif-email">{displayEmail}</span>}
                              {displayEmail && ' · '}
                              <span>{req.documentType}</span>
                              {submittedAge && <> &middot; <span>{submittedAge}</span></>}
                              {!hasPhoto && <span className="admin-verif-missing"> &middot; No photo</span>}
                              {!hasDoc && <span className="admin-verif-missing"> &middot; No doc</span>}
                            </p>
                          </div>
                        </div>

                        <div className="admin-verif-actions">
                          <button
                            type="button"
                            onClick={() => setReviewItem(req)}
                            className="btn-secondary btn-sm"
                            data-testid={`view-doc-btn-${req._id}`}
                          >
                            <FileText size={13} /> Review
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectModal({ mode: 'single', id: req._id, reason: '' })}
                            disabled={processingId === req._id}
                            className="btn-secondary btn-sm btn-danger-outline"
                            data-testid={`reject-verification-btn-${req._id}`}
                          >
                            <XCircle size={13} /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveVerification(req._id)}
                            disabled={processingId === req._id}
                            className="btn-primary btn-sm"
                            data-testid={`approve-verification-btn-${req._id}`}
                          >
                            <CheckCircle size={13} /> Approve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 2: USERS DIRECTORY & CONTROLS */}
        {activeTab === 'users' && (
          <div>
            <div className="admin-section-head">
              <div className="admin-section-title-group">
                <h3 className="admin-section-title">Student Directory</h3>
                <span className="admin-section-meta">{users.length} shown</span>
              </div>
              <div className="admin-section-actions">
                <button
                  type="button"
                  onClick={() =>
                    exportToCsv(
                      'bdpharm_users.csv',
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
                  className="btn-secondary btn-sm"
                  data-testid="export-users-csv"
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadUsers(1);
              }}
              className="admin-toolbar"
            >
              <div className="admin-search-wrap">
                <Search size={14} className="admin-search-icon" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, matric, or email..."
                  className="admin-input admin-search-input"
                  data-testid="user-search-input"
                />
                {userSearch && (
                  <button
                    type="button"
                    className="admin-search-clear"
                    onClick={() => {
                      setUserSearch('');
                      loadUsers(1, '');
                    }}
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button type="submit" className="btn-primary btn-sm" data-testid="user-search-btn">
                Search
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                aria-expanded={showUserFilters}
                onClick={() => setShowUserFilters((prev) => !prev)}
                data-testid="user-filters-toggle"
              >
                <SlidersHorizontal size={13} />
                <span>Filters</span>
                {activeUserFilters.length > 0 && (
                  <span className="admin-filter-count">{activeUserFilters.length}</span>
                )}
              </button>
            </form>

            {showUserFilters && (
              <div className="admin-filter-drawer" data-testid="user-filters-drawer">
                <label className="admin-field">
                  <span className="admin-field-label">Level</span>
                  <select value={userLevel} onChange={(e) => setUserLevel(e.target.value)} className="admin-select" data-testid="user-filter-level">
                    <option value="all">All Levels</option>
                    {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>

                <label className="admin-field">
                  <span className="admin-field-label">Department</span>
                  <select value={userDept} onChange={(e) => setUserDept(e.target.value)} className="admin-select" data-testid="user-filter-dept">
                    <option value="all">All Depts</option>
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>

                <label className="admin-field">
                  <span className="admin-field-label">Role</span>
                  <select value={userRole} onChange={(e) => setUserRole(e.target.value)} className="admin-select" data-testid="user-filter-role">
                    <option value="all">All Roles</option>
                    <option value="student">Student</option>
                    <option value="pans_exec">PANS Exec</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>

                <label className="admin-field">
                  <span className="admin-field-label">Verification</span>
                  <select value={userVerif} onChange={(e) => setUserVerif(e.target.value)} className="admin-select" data-testid="user-filter-verif">
                    <option value="all">All Verification</option>
                    <option value="verified">Verified</option>
                    <option value="pending">Pending</option>
                    <option value="unverified">Unverified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </label>

                <label className="admin-field">
                  <span className="admin-field-label">Account Status</span>
                  <select value={userSuspended} onChange={(e) => setUserSuspended(e.target.value)} className="admin-select" data-testid="user-filter-suspended">
                    <option value="all">All Status</option>
                    <option value="false">Active</option>
                    <option value="true">Suspended</option>
                  </select>
                </label>

                <div className="admin-filter-drawer-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={resetUserFilters}
                    disabled={activeUserFilters.length === 0}
                    data-testid="reset-user-filters-btn"
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            )}

            {!showUserFilters && activeUserFilters.length > 0 && (
              <div className="admin-active-chips" data-testid="user-active-filter-chips">
                {activeUserFilters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className="admin-filter-chip"
                    onClick={f.clear}
                    aria-label={`Remove ${f.label} filter`}
                  >
                    <span>{f.label}</span>
                    <X size={12} />
                  </button>
                ))}
                <button type="button" className="admin-clear-link" onClick={resetUserFilters}>
                  Clear all
                </button>
              </div>
            )}

            {isAdmin && (
              <AdminBulkPromoteCard
                token={token}
                onFeedback={handlePanelFeedback}
                onPromoted={() => loadUsers(1)}
              />
            )}

            {loading ? (
              <div className="admin-loading" data-testid="admin-loading">
                <Loader2 size={22} className="admin-spin" />
                <span>Loading students...</span>
              </div>
            ) : users.length === 0 ? (
              <div className="admin-empty" data-testid="users-empty">
                No users found matching criteria.
              </div>
            ) : (
              <div className="admin-list">
                {users.map((u) => (
                  <div key={u._id} className="admin-row" data-testid={`user-item-${u._id}`}>
                    <div className="admin-row-content">
                      <div className="admin-row-title-line">
                        <span className="admin-row-title">{u.fullName}</span>
                        {u.verificationStatus && (
                          <span className={getVerifBadgeClass(u.verificationStatus)}>
                            {u.verificationStatus}
                          </span>
                        )}
                        {u.isSuspended && (
                          <span className="admin-pill danger upper">Suspended</span>
                        )}
                        {u.mutedUntil && new Date(u.mutedUntil).getTime() > Date.now() && (
                          <span className="admin-pill warn upper">Muted</span>
                        )}
                      </div>
                      <p className="admin-row-meta">
                        {[u.matricNumber, u.level, u.department, u.email].filter(Boolean).join(' · ')}
                      </p>
                    </div>

                    <div className="admin-row-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => setManagingUser(u)}
                        data-testid={`manage-user-btn-${u._id}`}
                      >
                        <SlidersHorizontal size={12} /> Manage
                      </button>

                      {isAdmin && (
                        <>
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u._id, e.target.value)}
                            disabled={processingId === u._id || u._id === currentUser._id}
                            className="admin-select"
                            aria-label={`Role for ${u.fullName}`}
                            data-testid={`role-select-${u._id}`}
                          >
                            <option value="student">Student</option>
                            <option value="pans_exec">PANS Exec</option>
                            <option value="moderator">Moderator</option>
                            <option value="admin">Admin</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(u._id)}
                            disabled={processingId === u._id || u._id === currentUser._id}
                            className={`btn-secondary btn-sm ${u.isSuspended ? 'btn-success-outline' : 'btn-danger-outline'}`}
                            data-testid={`suspend-user-btn-${u._id}`}
                          >
                            {u.isSuspended ? <><Unlock size={13} /> Restore</> : <><Lock size={13} /> Suspend</>}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}

                {userTotalPages > 1 && (
                  <div className="admin-pagination">
                    <button type="button" disabled={userPage <= 1} onClick={() => loadUsers(userPage - 1)} className="btn-secondary btn-sm">
                      Previous
                    </button>
                    <span>Page {userPage} of {userTotalPages}</span>
                    <button type="button" disabled={userPage >= userTotalPages} onClick={() => loadUsers(userPage + 1)} className="btn-secondary btn-sm">
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REPORTS MODERATION QUEUE */}
        {!loading && activeTab === 'reports' && (
          <div>
            <div className="admin-section-head">
              <div className="admin-section-title-group">
                <h3 className="admin-section-title">Moderation Reports</h3>
                <span className="admin-section-meta">{reports.length} open</span>
                {reports.length > 0 && (
                  <label className="admin-select-all">
                    <input
                      type="checkbox"
                      className="admin-checkbox"
                      checked={selectedReports.length === reports.length && reports.length > 0}
                      onChange={(e) => setSelectedReports(e.target.checked ? reports.map((r) => r._id) : [])}
                      data-testid="select-all-reports"
                    />
                    Select all
                  </label>
                )}
              </div>

              {reports.length > 0 && (
                <div className="admin-section-actions">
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
                    className="btn-secondary btn-sm"
                    data-testid="export-reports-csv"
                  >
                    <Download size={13} /> Export CSV
                  </button>
                </div>
              )}
            </div>

            {selectedReports.length > 0 && (
              <div className="admin-bulk-bar">
                <strong>{selectedReports.length} selected</strong>
                <div className="admin-bulk-actions">
                  <button type="button" disabled={bulkProcessing} onClick={() => handleBulkReports('none')} className="btn-secondary btn-sm" data-testid="bulk-dismiss-reports-btn">
                    Dismiss Selected ({selectedReports.length})
                  </button>
                  <button type="button" disabled={bulkProcessing} onClick={() => handleBulkReports('content_removed')} className="btn-primary btn-sm btn-danger" data-testid="bulk-remove-reports-btn">
                    Remove Selected ({selectedReports.length})
                  </button>
                  <button type="button" className="admin-clear-link" onClick={() => setSelectedReports([])}>
                    Clear
                  </button>
                </div>
              </div>
            )}

            {reports.length === 0 ? (
              <div className="admin-empty" data-testid="reports-empty">
                Clean queue! No pending moderation reports.
              </div>
            ) : (
              <div className="admin-list">
                {reports.map((rep) => (
                  <div key={rep._id} className="admin-row" data-testid={`report-item-${rep._id}`}>
                    <div className="admin-row-main">
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={selectedReports.includes(rep._id)}
                        onChange={(e) =>
                          setSelectedReports((prev) =>
                            e.target.checked ? [...prev, rep._id] : prev.filter((id) => id !== rep._id)
                          )
                        }
                        aria-label={`Select report ${rep._id}`}
                      />
                      <div className="admin-row-content">
                        <div className="admin-row-title-line">
                          <span className="admin-pill danger upper">{rep.contentType}</span>
                          <span className="admin-row-title">{rep.reason?.replace(/_/g, ' ')}</span>
                          <span className="admin-row-meta" style={{ marginTop: 0 }}>
                            reported by {rep.reporter?.fullName || 'Student'}
                          </span>
                        </div>
                        {rep.targetPreview && (
                          <div className="admin-quote-box" data-testid={`report-preview-${rep._id}`}>
                            {rep.targetPreview}
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          style={{ marginTop: '6px' }}
                          onClick={() => setContextReportId(rep._id)}
                          data-testid={`report-context-btn-${rep._id}`}
                        >
                          <ExternalLink size={12} /> View Context
                        </button>
                        {rep.description && (
                          <p className="admin-row-meta">
                            &ldquo;{rep.description}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="admin-row-actions">
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rep._id, 'none')}
                        disabled={processingId === rep._id}
                        className="btn-secondary btn-sm"
                        data-testid={`dismiss-report-btn-${rep._id}`}
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rep._id, 'content_removed')}
                        disabled={processingId === rep._id}
                        className="btn-primary btn-sm btn-danger"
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
            <div className="admin-section-head">
              <div className="admin-section-title-group">
                <h3 className="admin-section-title">Support Tickets</h3>
                <span className="admin-section-meta">{filteredTickets.length} shown</span>
              </div>
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value)}
                className="admin-select"
                aria-label="Filter tickets by status"
                data-testid="support-status-filter"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="admin-empty" data-testid="support-tickets-empty">
                No support tickets found.
              </div>
            ) : (
              <div className="admin-list">
                {filteredTickets.map((t) => {
                  const isEditing = editingTicketIds.includes(t._id);
                  const showComposer = t.status !== 'resolved' || isEditing;
                  return (
                    <div key={t._id} className="admin-row admin-row-stacked" data-testid={`ticket-item-${t._id}`}>
                      <div className="admin-ticket-header">
                        <div className="admin-row-content">
                          <div className="admin-row-title-line">
                            <span className="admin-row-title">{t.subject}</span>
                            <span className={getTicketBadgeClass(t.status)}>{t.status?.replace('_', ' ')}</span>
                          </div>
                          <p className="admin-row-meta">
                            {t.user?.fullName || 'Student'} &middot; {t.category}
                          </p>
                        </div>
                      </div>

                      <p className="admin-row-body">{t.message}</p>

                      {isAdmin &&
                        (t.category === 'account' || /password\s*reset/i.test(t.subject || '')) &&
                        (t.user?._id || t.user) && (
                          <div style={{ margin: '8px 0 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                disabled={processingId === t._id}
                                onClick={() => handleGenerateResetLink(t)}
                                data-testid={`generate-reset-link-${t._id}`}
                              >
                                {resetLinks[t._id] ? 'Regenerate Reset Link' : 'Generate 1-Time Reset Link'}
                              </button>
                              {resetLinks[t._id] && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-secondary btn-sm"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(resetLinks[t._id].resetUrl).catch(() => {});
                                      setCopiedResetId(t._id);
                                      setTimeout(() => setCopiedResetId((id) => (id === t._id ? null : id)), 2000);
                                    }}
                                  >
                                    {copiedResetId === t._id ? 'Copied!' : 'Copy Link'}
                                  </button>
                                  <a
                                    href={`https://wa.me/?text=${encodeURIComponent(resetLinks[t._id].whatsappMessage)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-primary btn-sm"
                                    style={{ textDecoration: 'none' }}
                                  >
                                    Send on WhatsApp
                                  </a>
                                </>
                              )}
                            </div>
                            {resetLinks[t._id] && (
                              <small style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                                Single-use link expires at{' '}
                                {new Date(resetLinks[t._id].expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
                                Confirm the student&apos;s identity before sending.
                              </small>
                            )}
                          </div>
                        )}

                      {!showComposer ? (
                        <div className="admin-ticket-reply-box">
                          <span>
                            <strong>Staff reply:</strong> {t.adminResponse || 'Marked resolved with no reply note.'}
                          </span>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => setEditingTicketIds((prev) => [...prev, t._id])}
                          >
                            <Edit3 size={12} /> Edit reply
                          </button>
                        </div>
                      ) : (
                        <div className="admin-ticket-form">
                          <input
                            type="text"
                            placeholder="Write staff response..."
                            value={ticketReplies[t._id] ?? t.adminResponse ?? ''}
                            onChange={(e) => setTicketReplies((prev) => ({ ...prev, [t._id]: e.target.value }))}
                            className="admin-input"
                          />
                          {t.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={processingId === t._id}
                              onClick={() => handleUpdateTicket(t._id, 'in_progress')}
                              className="btn-secondary btn-sm"
                            >
                              In Progress
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={processingId === t._id}
                            onClick={() => handleUpdateTicket(t._id, 'resolved')}
                            className="btn-primary btn-sm"
                          >
                            {t.status === 'resolved' ? 'Save Reply' : 'Resolve'}
                          </button>
                          {t.status === 'resolved' && (
                            <button
                              type="button"
                              className="admin-clear-link"
                              onClick={() => setEditingTicketIds((prev) => prev.filter((id) => id !== t._id))}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {isAdmin && <AdminPasswordResetsPanel token={token} />}
          </div>
        )}

        {/* TAB 5: ACADEMIC SESSIONS & COURSES */}
        {!loading && activeTab === 'academic' && isAdmin && (
          <div>
            <div className="admin-subtabs-row">
              <div className="segmented-tabs" role="tablist" aria-label="Academic catalog views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={academicSubTab === 'courses'}
                  onClick={() => setAcademicSubTab('courses')}
                  className={`segmented-tab-btn ${academicSubTab === 'courses' ? 'active' : ''}`}
                >
                  Courses ({courses.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={academicSubTab === 'sessions'}
                  onClick={() => setAcademicSubTab('sessions')}
                  className={`segmented-tab-btn ${academicSubTab === 'sessions' ? 'active' : ''}`}
                >
                  Sessions ({sessions.length})
                </button>
              </div>

              {academicSubTab === 'courses' ? (
                <button
                  type="button"
                  className={showAddCourseForm ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                  onClick={() => setShowAddCourseForm((prev) => !prev)}
                  data-testid="toggle-add-course-btn"
                >
                  {showAddCourseForm ? <><X size={13} /> Close</> : <><Plus size={13} /> Add Course</>}
                </button>
              ) : (
                <button
                  type="button"
                  className={showAddSessionForm ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                  onClick={() => setShowAddSessionForm((prev) => !prev)}
                  data-testid="toggle-add-session-btn"
                >
                  {showAddSessionForm ? <><X size={13} /> Close</> : <><Plus size={13} /> New Session</>}
                </button>
              )}
            </div>

            {academicSubTab === 'courses' && (
              <div>
                {showAddCourseForm && (
                  <form onSubmit={handleCreateCourse} className="admin-drawer-form">
                    <div className="admin-form-grid">
                      <label className="admin-field">
                        <span className="admin-field-label">Course Code</span>
                        <input
                          type="text"
                          placeholder="e.g. PCH 301"
                          value={newCourse.code}
                          onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                          className="admin-input"
                          required
                        />
                      </label>
                      <label className="admin-field">
                        <span className="admin-field-label">Course Title</span>
                        <input
                          type="text"
                          placeholder="Pharmaceutics I"
                          value={newCourse.title}
                          onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                          className="admin-input"
                          required
                        />
                      </label>
                      <label className="admin-field">
                        <span className="admin-field-label">Department</span>
                        <select value={newCourse.department} onChange={(e) => setNewCourse({ ...newCourse, department: e.target.value })} className="admin-select">
                          {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </label>
                      <label className="admin-field">
                        <span className="admin-field-label">Level</span>
                        <select value={newCourse.level} onChange={(e) => setNewCourse({ ...newCourse, level: e.target.value })} className="admin-select">
                          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                        </select>
                      </label>
                      <label className="admin-field">
                        <span className="admin-field-label">Units</span>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          value={newCourse.units}
                          onChange={(e) => setNewCourse({ ...newCourse, units: e.target.value })}
                          className="admin-input"
                        />
                      </label>
                    </div>
                    <div className="admin-form-footer">
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setShowAddCourseForm(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn-primary btn-sm">
                        Save Course
                      </button>
                    </div>
                  </form>
                )}

                {courses.length > 5 && (
                  <div className="admin-toolbar">
                    <div className="admin-search-wrap">
                      <Search size={14} className="admin-search-icon" />
                      <input
                        type="text"
                        placeholder="Filter courses by code, title, department, or level..."
                        value={courseSearch}
                        onChange={(e) => setCourseSearch(e.target.value)}
                        className="admin-input admin-search-input"
                      />
                      {courseSearch && (
                        <button
                          type="button"
                          className="admin-search-clear"
                          onClick={() => setCourseSearch('')}
                          aria-label="Clear course search"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {filteredCourses.length === 0 ? (
                  <div className="admin-empty">
                    {courses.length === 0 ? 'No courses in catalog yet.' : 'No courses match your search.'}
                  </div>
                ) : (
                  <div className="admin-course-list">
                    {filteredCourses.map((c) => (
                      <div key={c._id} className="admin-row">
                        <div className="admin-row-content">
                          <div className="admin-row-title-line">
                            <span className="admin-row-title">{c.code}</span>
                            <span className="admin-pill info">{c.department}</span>
                            <span className="admin-pill">{c.level}</span>
                            <span className="admin-pill">{c.units}u</span>
                          </div>
                          <p className="admin-row-meta">{c.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c._id)}
                          className="admin-icon-danger"
                          title="Delete course"
                          aria-label={`Delete ${c.code}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {academicSubTab === 'sessions' && (
              <div>
                {showAddSessionForm && (
                  <form onSubmit={handleCreateSession} className="admin-drawer-form">
                    <div className="admin-form-grid">
                      <label className="admin-field">
                        <span className="admin-field-label">Session (YYYY/YYYY)</span>
                        <input
                          type="text"
                          placeholder="e.g. 2025/2026"
                          value={newSessionName}
                          onChange={(e) => setNewSessionName(e.target.value)}
                          className="admin-input"
                          required
                        />
                      </label>
                      <label className="admin-field">
                        <span className="admin-field-label">Semester</span>
                        <select value={newSessionSemester} onChange={(e) => setNewSessionSemester(e.target.value)} className="admin-select">
                          <option value="First Semester">First Semester</option>
                          <option value="Second Semester">Second Semester</option>
                        </select>
                      </label>
                    </div>
                    <div className="admin-form-footer">
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setShowAddSessionForm(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn-primary btn-sm">
                        Save Session
                      </button>
                    </div>
                  </form>
                )}

                {sessions.length === 0 ? (
                  <div className="admin-empty">
                    No academic sessions created yet.
                  </div>
                ) : (
                  <div className="admin-list">
                    {sessions.map((s) => (
                      <div key={s._id} className="admin-row">
                        <div className="admin-row-content">
                          <div className="admin-row-title-line">
                            <span className="admin-row-title">{s.name}</span>
                            {s.isCurrent && <span className="admin-pill success upper">Active</span>}
                          </div>
                          <p className="admin-row-meta">{s.currentSemester}</p>
                        </div>
                        {!s.isCurrent && (
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              onClick={() => handleSetCurrentSession(s._id)}
                              className="btn-secondary btn-sm"
                            >
                              Set Active
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: TARGETED BROADCAST */}
        {!loading && activeTab === 'broadcast' && isAdmin && (
          <div>
            <div className="admin-section-head">
              <div className="admin-section-title-group">
                <h3 className="admin-section-title">Broadcast Alert</h3>
              </div>
            </div>

            <form onSubmit={handleSendBroadcast} className="admin-broadcast-form" data-testid="broadcast-form">
              <p className="admin-row-meta" style={{ marginTop: 0 }}>
                Send an instant in-app notification to students by level or department.
              </p>
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span className="admin-field-label">Target Level</span>
                  <select value={broadcastLevel} onChange={(e) => setBroadcastLevel(e.target.value)} className="admin-select" data-testid="broadcast-level-select">
                    <option value="All Levels">All Levels</option>
                    {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <label className="admin-field">
                  <span className="admin-field-label">Target Department</span>
                  <select value={broadcastDept} onChange={(e) => setBroadcastDept(e.target.value)} className="admin-select" data-testid="broadcast-dept-select">
                    <option value="all">All Departments</option>
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
              </div>
              <label className="admin-field">
                <span className="admin-field-label">Message</span>
                <textarea
                  rows={4}
                  maxLength={500}
                  placeholder="Write your announcement or urgent alert (3–500 characters)..."
                  value={broadcastMsg}
                  onChange={(e) => setBroadcastMsg(e.target.value)}
                  className="admin-textarea"
                  data-testid="broadcast-message-input"
                  required
                />
              </label>
              <div className="admin-broadcast-meta">
                <span>Audience: <strong>{audienceLabel}</strong></span>
                <span>{broadcastMsg.length} / 500</span>
              </div>
              <div>
                <button
                  type="submit"
                  disabled={sendingBroadcast || broadcastMsg.trim().length < 3}
                  className="btn-primary btn-sm"
                  data-testid="send-broadcast-btn"
                >
                  <Send size={13} /> {sendingBroadcast ? 'Sending...' : 'Send Broadcast'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 7: AUDIT LOGS */}
        {!loading && activeTab === 'audit' && (
          <div>
            <div className="admin-section-head">
              <div className="admin-section-title-group">
                <h3 className="admin-section-title">Staff Activity Log</h3>
                <span className="admin-section-meta">{auditLogs.length} entries</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="admin-select"
                  aria-label="Filter audit actions"
                >
                  <option value="all">All Actions</option>
                  <option value="user_role_updated">Role Updated</option>
                  <option value="user_suspended">User Suspended</option>
                  <option value="user_muted">User Muted</option>
                  <option value="user_warned">User Warned</option>
                  <option value="verifications_bulk_approved">Bulk Approvals</option>
                  <option value="report_resolved">Report Resolved</option>
                  <option value="broadcast_sent">Broadcast Sent</option>
                  <option value="system_settings_updated">Settings Updated</option>
                </select>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => downloadAuditLogsCsv(token, auditActionFilter).catch((err) => handlePanelFeedback('error', err.message))}
                  data-testid="export-audit-csv-btn"
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>
            </div>

            {auditLogs.length === 0 ? (
              <div className="admin-empty" data-testid="audit-logs-empty">
                No audit log entries yet.
              </div>
            ) : (
              <div className="admin-list">
                {auditLogs.map((log) => (
                  <div key={log._id} className="admin-row">
                    <div className="admin-row-content">
                      <div className="admin-row-title-line">
                        <span className="admin-pill info">
                          {AUDIT_ACTION_LABELS[log.action] || log.action?.replace(/_/g, ' ')}
                        </span>
                        <span className="admin-row-title">{log.actorName}</span>
                        <span className="admin-row-meta" style={{ marginTop: 0 }}>({formatRoleLabel(log.actorRole)})</span>
                      </div>
                      {log.summary && <p className="admin-row-meta">{log.summary}</p>}
                    </div>
                    <span className="admin-timestamp">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}

                {auditTotalPages > 1 && (
                  <div className="admin-pagination">
                    <button type="button" disabled={auditPage <= 1} onClick={() => loadAuditLogs(auditPage - 1)} className="btn-secondary btn-sm">
                      Previous
                    </button>
                    <span>Page {auditPage} of {auditTotalPages}</span>
                    <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => loadAuditLogs(auditPage + 1)} className="btn-secondary btn-sm">
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB: ONE-TIME ADMIN INVITE LINKS */}
        {activeTab === 'invites' && (isAdmin || isPreview) && (
          <AdminInvitesPanel token={token} isPreview={isPreview} />
        )}

        {activeTab === 'quizzes' && isAdmin && (
          <AdminQuizzesPanel token={token} />
        )}

        {/* TAB 8: ANALYTICS */}
        {activeTab === 'analytics' && isAdmin && (
          <AnalyticsPanel token={token} currentUser={currentUser} embedded />
        )}

        {/* NEW END-TO-END ADMIN SYSTEMS */}
        {activeTab === 'content' && (
          <AdminContentPanel token={token} onFeedback={handlePanelFeedback} />
        )}
        {activeTab === 'vaultmod' && (
          <AdminVaultPanel token={token} onFeedback={handlePanelFeedback} />
        )}
        {activeTab === 'trash' && (
          <AdminTrashPanel token={token} onFeedback={handlePanelFeedback} />
        )}
        {activeTab === 'announcements' && isAdmin && (
          <AnnouncementsSection user={currentUser} token={token} />
        )}
        {activeTab === 'faqfeedback' && isAdmin && (
          <AdminFaqFeedbackPanel token={token} onFeedback={handlePanelFeedback} />
        )}
        {activeTab === 'points' && isAdmin && (
          <AdminPointsPanel token={token} onFeedback={handlePanelFeedback} />
        )}
        {activeTab === 'settings' && isAdmin && (
          <AdminSettingsPanel token={token} onFeedback={handlePanelFeedback} />
        )}
      </div>
      </div>
      </div>

      {/* SIDE-BY-SIDE VERIFICATION REVIEW MODAL */}
      {reviewItem && (() => {
        const displayName = reviewItem.user?.fullName || reviewItem.fullName || 'Unknown Student';
        const displayEmail = reviewItem.user?.email || reviewItem.email || '—';
        const displayMatric = reviewItem.user?.matricNumber || reviewItem.matricNumber || '—';
        const displayLevel = reviewItem.user?.level || reviewItem.level || '—';
        const displayDept = reviewItem.department || reviewItem.user?.department || '—';
        const submittedAt = reviewItem.submittedAt || reviewItem.createdAt;
        const safePhoto = isSafePreviewUrl(reviewItem.studentPhotoUrl);
        const safeDoc = isSafePreviewUrl(reviewItem.documentUrl);
        const docIsImage = isImagePreviewUrl(reviewItem.documentUrl);

        return (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setReviewItem(null);
            }}
            data-testid="verification-review-modal"
          >
            <div className="modal-container admin-review-modal">
              <div className="modal-header">
                <div className="modal-title" id="review-modal-title">
                  <CheckCircle size={16} color="var(--primary)" />
                  <span>{displayName}</span>
                  {reviewItem.isResubmission && <span className="admin-pill warn">Resubmitted</span>}
                </div>
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="btn-icon-close"
                  aria-label="Close review modal"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal-body admin-review-body">
                <div className="admin-review-grid">
                  {/* Left: Student Photo + Compact Facts */}
                  <div className="admin-review-pane">
                    <div className="admin-review-pane-head">
                      <span>Student Photo</span>
                      {safePhoto && (
                        <button
                          type="button"
                          className="admin-inline-link"
                          onClick={() =>
                            setPreviewDoc({
                              url: reviewItem.studentPhotoUrl,
                              name: reviewItem.studentPhotoName || `${displayName} Photo`,
                              docType: 'Student Photo / Selfie'
                            })
                          }
                        >
                          Zoom
                        </button>
                      )}
                    </div>
                    <div className="admin-review-media">
                      {safePhoto ? (
                        <img
                          src={reviewItem.studentPhotoUrl}
                          alt={`${displayName} selfie`}
                          className="admin-review-img"
                          onClick={() =>
                            setPreviewDoc({
                              url: reviewItem.studentPhotoUrl,
                              name: reviewItem.studentPhotoName || `${displayName} Photo`,
                              docType: 'Student Photo / Selfie'
                            })
                          }
                        />
                      ) : (
                        <span className="admin-review-empty">No photo uploaded</span>
                      )}
                    </div>

                    <dl className="admin-review-facts">
                      <div>
                        <dt>Matric No.</dt>
                        <dd>{displayMatric}</dd>
                      </div>
                      <div>
                        <dt>Level</dt>
                        <dd>{displayLevel}</dd>
                      </div>
                      <div>
                        <dt>Dept</dt>
                        <dd>{displayDept}</dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{displayEmail}</dd>
                      </div>
                      <div>
                        <dt>Document</dt>
                        <dd>{reviewItem.documentType || '—'}</dd>
                      </div>
                      <div>
                        <dt>Submitted</dt>
                        <dd>{submittedAt ? new Date(submittedAt).toLocaleString() : '—'}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Right: Proof Document */}
                  <div className="admin-review-pane">
                    <div className="admin-review-pane-head">
                      <span>{reviewItem.documentType || 'Proof Document'}</span>
                      {safeDoc && (
                        <button
                          type="button"
                          className="admin-inline-link"
                          onClick={() =>
                            setPreviewDoc({
                              url: reviewItem.documentUrl,
                              name: reviewItem.fileName || reviewItem.documentType,
                              docType: reviewItem.documentType
                            })
                          }
                        >
                          Zoom
                        </button>
                      )}
                    </div>
                    <div className="admin-review-media admin-review-media-doc">
                      {safeDoc ? (
                        docIsImage ? (
                          <img
                            src={reviewItem.documentUrl}
                            alt={reviewItem.fileName || reviewItem.documentType}
                            className="admin-review-img"
                            onClick={() =>
                              setPreviewDoc({
                                url: reviewItem.documentUrl,
                                name: reviewItem.fileName || reviewItem.documentType,
                                docType: reviewItem.documentType
                              })
                            }
                          />
                        ) : (
                          <iframe
                            src={reviewItem.documentUrl}
                            title={reviewItem.fileName || reviewItem.documentType}
                            className="admin-review-frame"
                          />
                        )
                      ) : (
                        <span className="admin-review-empty">No valid proof document uploaded</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="admin-review-footer">
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="btn-secondary btn-sm"
                >
                  Close
                </button>
                <div className="admin-review-footer-actions">
                  <button
                    type="button"
                    onClick={() => setRejectModal({ mode: 'single', id: reviewItem._id, reason: '' })}
                    disabled={processingId === reviewItem._id}
                    className="btn-secondary btn-sm btn-danger-outline"
                  >
                    <XCircle size={13} /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproveVerification(reviewItem._id)}
                    disabled={processingId === reviewItem._id}
                    className="btn-primary btn-sm"
                  >
                    <CheckCircle size={13} /> Approve Student
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* INLINE DOCUMENT / PHOTO PREVIEW MODAL */}
      {previewDoc && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-preview-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
          data-testid="doc-preview-modal"
        >
          <div className="modal-container admin-modal-wide">
            <div className="modal-header">
              <div className="modal-title" id="doc-preview-title">
                <FileText size={16} color="var(--primary)" />
                <span>{previewDoc.name}</span>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="btn-icon-close" aria-label="Close document preview">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body admin-modal-body-center">
              {isSafePreviewUrl(previewDoc.url) ? (
                isImagePreviewUrl(previewDoc.url) ? (
                  <img src={previewDoc.url} alt={previewDoc.name} className="admin-preview-img" />
                ) : (
                  <iframe src={previewDoc.url} title={previewDoc.name} className="admin-preview-frame" />
                )
              ) : (
                <p className="admin-row-meta" style={{ color: 'var(--danger)' }}>
                  Document URL is invalid or unsafe to preview.
                </p>
              )}
              {isSafePreviewUrl(previewDoc.url) && (
                <div style={{ marginTop: '10px' }}>
                  {isDataUrl(previewDoc.url) ? (
                    <a href={previewDoc.url} download={previewDoc.name || 'verification_file'} className="admin-inline-link">
                      <Download size={12} /> Download file
                    </a>
                  ) : (
                    <a href={previewDoc.url} target="_blank" rel="noopener noreferrer" className="admin-inline-link">
                      <ExternalLink size={12} /> Open in new tab
                    </a>
                  )}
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRejectModal(null);
          }}
          data-testid="reject-reason-modal"
        >
          <div className="modal-container admin-modal-narrow">
            <div className="modal-header">
              <div className="modal-title" id="reject-modal-title" style={{ color: 'var(--danger)' }}>
                <XCircle size={16} />
                <span>{rejectModal.mode === 'bulk' ? `Reject ${selectedVerifications.length} Verification(s)` : 'Reject Verification'}</span>
              </div>
              <button type="button" onClick={() => setRejectModal(null)} className="btn-icon-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="admin-reject-presets" aria-label="Quick rejection reasons">
                {REJECT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`admin-preset-chip ${rejectModal.reason === preset ? 'active' : ''}`}
                    onClick={() => setRejectModal((prev) => ({ ...prev, reason: preset }))}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <label className="admin-field">
                <span className="admin-field-label">Reason for rejection (sent to student)</span>
                <textarea
                  rows={3}
                  maxLength={300}
                  placeholder="e.g. ID card photo is blurry or matric number does not match..."
                  value={rejectModal.reason}
                  onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                  className="admin-textarea"
                  data-testid="reject-reason-input"
                />
              </label>
              <div className="admin-modal-footer-row">
                <button type="button" onClick={() => setRejectModal(null)} className="btn-secondary btn-sm">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={bulkProcessing || Boolean(processingId)}
                  className="btn-primary btn-sm btn-danger"
                  data-testid="confirm-reject-btn"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminUserActionsModal
        user={managingUser}
        token={token}
        isAdmin={isAdmin}
        onClose={() => setManagingUser(null)}
        onUpdated={() => loadUsers(userPage)}
        onFeedback={handlePanelFeedback}
      />

      <AdminReportContextModal
        reportId={contextReportId}
        token={token}
        onClose={() => setContextReportId(null)}
      />
    </div>
  );
}
