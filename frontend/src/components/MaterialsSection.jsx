import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen,
  Download,
  Upload,
  Trash2,
  Edit2,
  Search,
  CheckCircle2,
  AlertCircle,
  Eye,
  X,
  FileText,
  ShieldCheck,
  Users,
  ExternalLink,
  Flag,
  Bookmark,
  ThumbsUp,
  Share2
} from 'lucide-react';
import ReportModal from './ReportModal';
import {
  fetchMaterials,
  fetchMaterialById,
  uploadMaterial,
  downloadMaterial,
  updateMaterial,
  deleteMaterial,
  toggleBookmarkMaterial,
  toggleHelpfulMaterial
} from '../api/materials';

const DEPARTMENTS = [
  { code: 'CPH', name: 'Clinical Pharmacy and Biopharmacy' },
  { code: 'PCH', name: 'Pharmaceutical Chemistry' },
  { code: 'PCT', name: 'Pharmaceutics and Pharmaceutical Technology' },
  { code: 'PCG', name: 'Pharmacognosy' },
  { code: 'PCL', name: 'Pharmacology, Therapeutics and Toxicology' }
];

const ELIGIBLE_LEVELS = ['200L', '300L', '400L', '500L'];
const LEVEL_FILTERS = ['All Levels', '200L', '300L', '400L', '500L'];

const MATERIAL_TYPES = [
  'Lecture Note',
  'Past Question',
  'Lab Resource',
  'Summary Sheet',
  'Textbook / Reference',
  'Article / Guide'
];

const SEMESTERS = ['First Semester', 'Second Semester'];

const ACCEPTED_FILE_TYPES = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp';

function isSafeOpenUrl(url) {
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

function getEffectiveSourceType(material) {
  if (material?.sourceType === 'official' || material?.sourceType === 'unofficial') {
    return material.sourceType;
  }
  return material?.isVerifiedOfficial ? 'official' : 'unofficial';
}

function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

function triggerBrowserDownload(url, fileName) {
  const link = document.createElement('a');
  link.href = url;
  if (fileName) link.setAttribute('download', fileName);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function normalizeCourseCode(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/^([A-Z]{3})\s*(\d{3})$/, '$1 $2');
}

export default function MaterialsSection({ user, token, onSelectUploader = null }) {
  const [materials, setMaterials] = useState([]);
  const [counts, setCounts] = useState({ all: 0, official: 0, unofficial: 0, saved: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [downloading, setDownloading] = useState({});
  const [togglingOfficial, setTogglingOfficial] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filter state
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'official' | 'unofficial' | 'saved'
  const [selectedLevel, setSelectedLevel] = useState('All Levels');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedSemester, setSelectedSemester] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedSort, setSelectedSort] = useState('latest');
  const [reportingMaterialId, setReportingMaterialId] = useState(null);

  // Upload modal state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showBarrierNotice, setShowBarrierNotice] = useState(false);
  const fileInputRef = useRef(null);

  // Edit modal state
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editFile, setEditFile] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [copiedMaterialId, setCopiedMaterialId] = useState(null);
  const editFileInputRef = useRef(null);

  // Details / Preview modal state
  const [viewingMaterial, setViewingMaterial] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const isVerified = Boolean(
    user?.verificationStatus === 'verified' || user?.role === 'admin'
  );
  const isStaff = Boolean(
    user && ['admin', 'moderator', 'pans_exec'].includes(user.role)
  );

  const buildInitialForm = () => ({
    title: '',
    courseCode: '',
    department: user?.department || 'CPH',
    level: user?.level || '300L',
    semester: 'First Semester',
    materialType: 'Lecture Note',
    academicSession: '2024/2025',
    sourceType: 'unofficial',
    sourceAttribution: '',
    fileUrl: '',
    fileName: '',
    description: ''
  });

  const [formData, setFormData] = useState(buildInitialForm);

  // Auto-dismiss success banner
  useEffect(() => {
    if (!successMsg) return;
    const timer = setTimeout(() => setSuccessMsg(null), 3500);
    return () => clearTimeout(timer);
  }, [successMsg]);

  // Escape key closes open modals
  useEffect(() => {
    const anyModalOpen = isUploadModalOpen || Boolean(editingMaterial) || Boolean(viewingMaterial);
    if (!anyModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (viewingMaterial) setViewingMaterial(null);
        else if (editingMaterial) {
          setEditingMaterial(null);
          setEditError('');
        } else if (isUploadModalOpen) {
          setIsUploadModalOpen(false);
          setUploadError('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUploadModalOpen, editingMaterial, viewingMaterial]);

  const loadMaterials = async (overrides = {}) => {
    const targetPage = overrides.page ?? 1;
    const append = Boolean(overrides.append && targetPage > 1);
    const activeSource = overrides.sourceType ?? sourceFilter;
    const activeLevel = overrides.level ?? selectedLevel;
    const activeDept = overrides.department ?? selectedDept;
    const activeType = overrides.materialType ?? selectedType;
    const activeSemester = overrides.semester ?? selectedSemester;
    const activeSearch = overrides.search !== undefined ? overrides.search : debouncedSearchQuery;
    const activeSort = overrides.sort ?? selectedSort;

    try {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const data = await fetchMaterials(token, {
        sourceType: activeSource !== 'all' && activeSource !== 'saved' ? activeSource : undefined,
        bookmarked: activeSource === 'saved' ? 'true' : undefined,
        level: activeLevel !== 'All Levels' ? activeLevel : undefined,
        department: activeDept !== 'all' ? activeDept : undefined,
        materialType: activeType !== 'all' ? activeType : undefined,
        semester: activeSemester !== 'all' ? activeSemester : undefined,
        search: activeSearch.trim() || undefined,
        sort: activeSort,
        page: targetPage
      });

      const incoming = (data.materials || []).map((m) => ({
        ...m,
        sourceType: getEffectiveSourceType(m),
        sourceAttribution: m.sourceAttribution || '',
        isVerifiedOfficial: Boolean(m.isVerifiedOfficial)
      }));

      if (append) {
        setMaterials((prev) => {
          const seen = new Set(prev.map((m) => m._id));
          return [...prev, ...incoming.filter((m) => !seen.has(m._id))];
        });
      } else {
        setMaterials(incoming);
      }

      if (data.counts) {
        setCounts((prev) => ({
          all: data.counts.all ?? prev.all,
          official: data.counts.official ?? prev.official,
          unofficial: data.counts.unofficial ?? prev.unofficial,
          saved: data.counts.saved ?? prev.saved
        }));
      } else {
        const off = incoming.filter((m) => getEffectiveSourceType(m) === 'official').length;
        const unoff = incoming.length - off;
        setCounts((prev) => ({ ...prev, all: incoming.length, official: off, unofficial: unoff }));
      }

      setPage(data.pagination?.page || targetPage);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      if (!append) {
        setMaterials([]);
        setCounts((prev) => ({ ...prev, all: 0, official: 0, unofficial: 0 }));
      }
      setError(err.message || 'Unable to load materials from the Vault. Please try again.');
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (token) {
      loadMaterials({ page: 1, append: false });
    }
  }, [token, sourceFilter, selectedLevel, selectedDept, selectedType, selectedSemester, debouncedSearchQuery, selectedSort]);

  const { officialMaterials, unofficialMaterials } = useMemo(() => {
    const official = [];
    const unofficial = [];
    for (const mat of materials) {
      if (getEffectiveSourceType(mat) === 'official') official.push(mat);
      else unofficial.push(mat);
    }
    return { officialMaterials: official, unofficialMaterials: unofficial };
  }, [materials]);

  const hasActiveFilters = Boolean(
    sourceFilter !== 'all' ||
      selectedLevel !== 'All Levels' ||
      selectedDept !== 'all' ||
      selectedType !== 'all' ||
      selectedSemester !== 'all' ||
      searchQuery.trim()
  );

  const handleResetFilters = () => {
    setSourceFilter('all');
    setSelectedLevel('All Levels');
    setSelectedDept('all');
    setSelectedType('all');
    setSelectedSemester('all');
    setSearchQuery('');
    setSelectedSort('latest');
  };

  const handleOpenUpload = () => {
    if (!isVerified) {
      setShowBarrierNotice(true);
      setError('Student verification is required to upload materials.');
      return;
    }
    setFormData(buildInitialForm());
    setSelectedFile(null);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsUploadModalOpen(true);
    setError(null);
  };

  const handleCloseUpload = () => {
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (file && file.size > 4 * 1024 * 1024) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadError('Direct file uploads are capped at 4 MB. For larger PDFs or slides, upload to Google Drive and paste the link below.');
      return;
    }
    setSelectedFile(file);
    setUploadError('');
    if (file) {
      setFormData((prev) => ({
        ...prev,
        fileName: prev.fileName.trim() || file.name
      }));
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError('');
    setError(null);

    const trimmedTitle = formData.title.trim();
    const trimmedCourse = normalizeCourseCode(formData.courseCode);
    const trimmedUrl = formData.fileUrl.trim();
    const trimmedFileName = formData.fileName.trim();

    if (trimmedTitle.length < 3) {
      setUploadError('Material title must be at least 3 characters long.');
      return;
    }
    if (!trimmedCourse) {
      setUploadError('Course code is required (e.g. PCH 301).');
      return;
    }
    if (!selectedFile && !trimmedUrl) {
      setUploadError('Attach a file or enter a valid https:// file link.');
      return;
    }
    if (!selectedFile && !isSafeOpenUrl(trimmedUrl)) {
      setUploadError('File link must start with https:// or http://.');
      return;
    }
    if (formData.sourceType === 'official' && !formData.sourceAttribution.trim()) {
      setUploadError('Please enter the lecturer or instructor name for official materials.');
      return;
    }

    const derivedFileName =
      trimmedFileName ||
      selectedFile?.name ||
      `${trimmedCourse.replace(/\s+/g, '')}_${trimmedTitle.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40)}.pdf`;

    try {
      setUploading(true);
      let res;
      if (selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('title', trimmedTitle);
        fd.append('description', formData.description.trim());
        fd.append('courseCode', trimmedCourse);
        fd.append('department', formData.department);
        fd.append('level', formData.level);
        fd.append('semester', formData.semester);
        fd.append('materialType', formData.materialType);
        fd.append('academicSession', formData.academicSession.trim() || '2024/2025');
        fd.append('sourceType', formData.sourceType);
        fd.append('sourceAttribution', formData.sourceAttribution.trim());
        fd.append('fileName', derivedFileName);
        res = await uploadMaterial(token, fd);
      } else {
        res = await uploadMaterial(token, {
          title: trimmedTitle,
          description: formData.description.trim(),
          courseCode: trimmedCourse,
          department: formData.department,
          level: formData.level,
          semester: formData.semester,
          materialType: formData.materialType,
          academicSession: formData.academicSession.trim() || '2024/2025',
          sourceType: formData.sourceType,
          sourceAttribution: formData.sourceAttribution.trim(),
          fileUrl: trimmedUrl,
          fileName: derivedFileName
        });
      }

      const newMaterial = res.material
        ? {
            ...res.material,
            sourceType: getEffectiveSourceType(res.material),
            sourceAttribution: res.material.sourceAttribution || '',
            isVerifiedOfficial: Boolean(res.material.isVerifiedOfficial)
          }
        : null;

      if (newMaterial) {
        const src = getEffectiveSourceType(newMaterial);
        setCounts((prev) => ({
          all: prev.all + 1,
          official: prev.official + (src === 'official' ? 1 : 0),
          unofficial: prev.unofficial + (src === 'unofficial' ? 1 : 0)
        }));
        if (sourceFilter === 'all' || sourceFilter === src) {
          setMaterials((prev) => [newMaterial, ...prev]);
        }
      } else {
        loadMaterials({ page: 1, append: false });
      }

      handleCloseUpload();
      setSuccessMsg(
        formData.sourceType === 'official'
          ? 'Official lecturer/instructor material published to the Vault!'
          : 'Student-recommended material published to the Vault!'
      );
    } catch (err) {
      setUploadError(err.message || 'Failed to upload material.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenDetails = async (material) => {
    setViewingMaterial(material);
    try {
      setLoadingDetails(true);
      const data = await fetchMaterialById(token, material._id);
      if (data.material) {
        const refreshed = {
          ...data.material,
          sourceType: getEffectiveSourceType(data.material),
          sourceAttribution: data.material.sourceAttribution || '',
          isVerifiedOfficial: Boolean(data.material.isVerifiedOfficial)
        };
        setViewingMaterial(refreshed);
        setMaterials((prev) =>
          prev.map((m) => (m._id === refreshed._id ? { ...m, viewsCount: refreshed.viewsCount } : m))
        );
      }
    } catch (err) {
      setError(err.message || 'Could not load material details.');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleDownload = async (materialId) => {
    const existing = materials.find((m) => m._id === materialId) || viewingMaterial;
    try {
      setDownloading((prev) => ({ ...prev, [materialId]: true }));
      setError(null);
      const res = await downloadMaterial(token, materialId);
      const nextCount =
        res.downloadsCount !== undefined ? res.downloadsCount : (existing?.downloadsCount || 0) + 1;

      setMaterials((prev) =>
        prev.map((m) => (m._id === materialId ? { ...m, downloadsCount: nextCount } : m))
      );
      setViewingMaterial((prev) =>
        prev && prev._id === materialId ? { ...prev, downloadsCount: nextCount } : prev
      );

      if (res.downloadUrl && isSafeOpenUrl(res.downloadUrl)) {
        triggerBrowserDownload(res.downloadUrl, res.fileName || existing?.fileName);
        setSuccessMsg(`Opening download: ${res.fileName || 'Material document'}`);
      } else {
        setError('This material does not have a valid downloadable link.');
      }
    } catch (err) {
      setError(err.message || 'Failed to download material');
    } finally {
      setDownloading((prev) => ({ ...prev, [materialId]: false }));
    }
  };

  const handleToggleBookmark = async (material) => {
    try {
      setError(null);
      const res = await toggleBookmarkMaterial(token, material._id);
      const hasBookmarked = Boolean(res.hasBookmarked);
      setMaterials((prev) => {
        if (sourceFilter === 'saved' && !hasBookmarked) {
          return prev.filter((m) => m._id !== material._id);
        }
        return prev.map((m) => (m._id === material._id ? { ...m, hasBookmarked } : m));
      });
      setViewingMaterial((prev) =>
        prev && prev._id === material._id ? { ...prev, hasBookmarked } : prev
      );
      setCounts((prev) => ({
        ...prev,
        saved: Math.max(0, (prev.saved || 0) + (hasBookmarked ? 1 : -1))
      }));
    } catch (err) {
      setError(err.message || 'Could not update saved material.');
    }
  };

  const handleToggleHelpful = async (material) => {
    try {
      setError(null);
      const res = await toggleHelpfulMaterial(token, material._id);
      const nextCount = res.helpfulCount ?? material.helpfulCount ?? 0;
      const hasMarkedHelpful = Boolean(res.hasMarkedHelpful);
      setMaterials((prev) =>
        prev.map((m) =>
          m._id === material._id ? { ...m, helpfulCount: nextCount, hasMarkedHelpful } : m
        )
      );
      setViewingMaterial((prev) =>
        prev && prev._id === material._id
          ? { ...prev, helpfulCount: nextCount, hasMarkedHelpful }
          : prev
      );
    } catch (err) {
      setError(err.message || 'Could not update helpful vote.');
    }
  };

  const handleShareMaterial = async (material) => {
    const shareUrl = `${window.location.origin}/#vault`;
    const shareText = `${material.courseCode ? `${material.courseCode} · ` : ''}${material.title} — BD-Pharm Academic Vault`;
    try {
      if (navigator.share) {
        await navigator.share({ title: material.title, text: shareText, url: shareUrl });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setCopiedMaterialId(material._id);
      setSuccessMsg('Material link copied to clipboard.');
      setTimeout(() => {
        setCopiedMaterialId((prev) => (prev === material._id ? null : prev));
      }, 2000);
    } catch {
      setError('Could not copy link. Please copy the browser address manually.');
    }
  };

  const handleEditFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setEditFile(null);
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setEditError(
        'Direct uploads must be 4 MB or smaller on this server. For larger files, paste a Google Drive or external link instead.'
      );
      e.target.value = '';
      setEditFile(null);
      return;
    }
    setEditError('');
    setEditFile(file);
    setEditForm((prev) => (prev ? { ...prev, fileName: file.name } : prev));
  };

  const handleStartEdit = (material) => {
    setEditingMaterial(material);
    setEditError('');
    setEditFile(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
    setEditForm({
      title: material.title || '',
      courseCode: material.courseCode || '',
      department: material.department || 'CPH',
      level: material.level || '300L',
      semester: material.semester || 'First Semester',
      materialType: material.materialType || 'Lecture Note',
      academicSession: material.academicSession || '2024/2025',
      sourceType: getEffectiveSourceType(material),
      sourceAttribution: material.sourceAttribution || '',
      fileUrl: material.fileUrl || '',
      fileName: material.fileName || '',
      description: material.description || ''
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingMaterial || !editForm) return;
    setEditError('');

    const trimmedTitle = editForm.title.trim();
    const trimmedUrl = editForm.fileUrl.trim();
    if (trimmedTitle.length < 3) {
      setEditError('Material title must be at least 3 characters long.');
      return;
    }
    if (!editForm.courseCode.trim()) {
      setEditError('Course code is required.');
      return;
    }
    if (!editFile && trimmedUrl && !isSafeOpenUrl(trimmedUrl)) {
      setEditError('File URL must start with https://, http://, or be an uploaded file.');
      return;
    }
    if (editForm.sourceType === 'official' && !editForm.sourceAttribution.trim()) {
      setEditError('Please include the lecturer or instructor name for official materials.');
      return;
    }

    try {
      setSavingEdit(true);
      let payload;
      if (editFile) {
        payload = new FormData();
        payload.append('title', trimmedTitle);
        payload.append('courseCode', normalizeCourseCode(editForm.courseCode));
        payload.append('department', editForm.department);
        payload.append('level', editForm.level);
        payload.append('semester', editForm.semester);
        payload.append('materialType', editForm.materialType);
        if (editForm.academicSession.trim()) {
          payload.append('academicSession', editForm.academicSession.trim());
        }
        payload.append('sourceType', editForm.sourceType);
        payload.append('sourceAttribution', editForm.sourceAttribution.trim());
        if (editForm.fileName.trim()) payload.append('fileName', editForm.fileName.trim());
        payload.append('description', editForm.description.trim());
        payload.append('file', editFile);
      } else {
        payload = {
          title: trimmedTitle,
          courseCode: normalizeCourseCode(editForm.courseCode),
          department: editForm.department,
          level: editForm.level,
          semester: editForm.semester,
          materialType: editForm.materialType,
          academicSession: editForm.academicSession.trim() || null,
          sourceType: editForm.sourceType,
          sourceAttribution: editForm.sourceAttribution.trim(),
          fileUrl: trimmedUrl || undefined,
          fileName: editForm.fileName.trim() || undefined,
          description: editForm.description.trim()
        };
      }

      const res = await updateMaterial(token, editingMaterial._id, payload);

      const updated = {
        ...editingMaterial,
        ...res.material,
        sourceType: getEffectiveSourceType(res.material),
        sourceAttribution: res.material?.sourceAttribution || '',
        isVerifiedOfficial: Boolean(res.material?.isVerifiedOfficial)
      };

      const oldSource = getEffectiveSourceType(editingMaterial);
      const newSource = getEffectiveSourceType(updated);
      if (oldSource !== newSource) {
        setCounts((prev) => ({
          ...prev,
          official: Math.max(0, prev.official + (newSource === 'official' ? 1 : -1)),
          unofficial: Math.max(0, prev.unofficial + (newSource === 'unofficial' ? 1 : -1))
        }));
      }

      setMaterials((prev) => {
        if (sourceFilter !== 'all' && sourceFilter !== 'saved' && newSource !== sourceFilter) {
          return prev.filter((m) => m._id !== updated._id);
        }
        return prev.map((m) => (m._id === updated._id ? updated : m));
      });
      setViewingMaterial((prev) => (prev && prev._id === updated._id ? updated : prev));
      setEditingMaterial(null);
      setEditForm(null);
      setEditFile(null);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
      setSuccessMsg('Material updated successfully.');
    } catch (err) {
      setEditError(err.message || 'Failed to update material.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleVerifyOfficial = async (material) => {
    const nextVerified = !material.isVerifiedOfficial;
    const nextSource = nextVerified ? 'official' : getEffectiveSourceType(material);
    try {
      setTogglingOfficial((prev) => ({ ...prev, [material._id]: true }));
      setError(null);
      const res = await updateMaterial(token, material._id, {
        isVerifiedOfficial: nextVerified,
        sourceType: nextSource
      });
      const updated = {
        ...material,
        ...res.material,
        sourceType: getEffectiveSourceType(res.material),
        isVerifiedOfficial: Boolean(res.material?.isVerifiedOfficial)
      };
      const oldSource = getEffectiveSourceType(material);
      const updatedSource = getEffectiveSourceType(updated);
      if (oldSource !== updatedSource) {
        setCounts((prev) => ({
          ...prev,
          official: Math.max(0, prev.official + (updatedSource === 'official' ? 1 : -1)),
          unofficial: Math.max(0, prev.unofficial + (updatedSource === 'unofficial' ? 1 : -1))
        }));
      }
      setMaterials((prev) => {
        if (sourceFilter !== 'all' && updatedSource !== sourceFilter) {
          return prev.filter((m) => m._id !== updated._id);
        }
        return prev.map((m) => (m._id === updated._id ? updated : m));
      });
      setViewingMaterial((prev) => (prev && prev._id === updated._id ? updated : prev));
      setSuccessMsg(
        nextVerified
          ? 'Marked as verified official lecturer/instructor material.'
          : 'Official verification badge removed.'
      );
    } catch (err) {
      setError(err.message || 'Failed to update official verification status.');
    } finally {
      setTogglingOfficial((prev) => ({ ...prev, [material._id]: false }));
    }
  };

  const handleDelete = async (materialId) => {
    const target = materials.find((m) => m._id === materialId);
    try {
      setDeletingId(materialId);
      setError(null);
      await deleteMaterial(token, materialId);
      const removedSource = target ? getEffectiveSourceType(target) : null;
      setMaterials((prev) => prev.filter((m) => m._id !== materialId));
      if (removedSource) {
        setCounts((prev) => ({
          all: Math.max(0, prev.all - 1),
          official: Math.max(0, prev.official - (removedSource === 'official' ? 1 : 0)),
          unofficial: Math.max(0, prev.unofficial - (removedSource === 'unofficial' ? 1 : 0))
        }));
      }
      setViewingMaterial((prev) => (prev && prev._id === materialId ? null : prev));
      setConfirmDeleteId(null);
      setSuccessMsg('Academic material removed from the Vault.');
    } catch (err) {
      setError(err.message || 'Failed to delete material');
    } finally {
      setDeletingId(null);
    }
  };

  const renderMaterialCard = (material) => {
    const effectiveSource = getEffectiveSourceType(material);
    const isOfficial = effectiveSource === 'official';
    const isUploaderOrAdmin = Boolean(
      user &&
        (user.role === 'admin' ||
          material.isUploader ||
          (material.uploader?._id && material.uploader._id.toString() === user._id?.toString()) ||
          (material.uploader?.matricNumber && material.uploader.matricNumber === user.matricNumber))
    );
    const canDelete = Boolean(isUploaderOrAdmin || user?.role === 'moderator');
    const isConfirmingDelete = confirmDeleteId === material._id;

    return (
      <div
        key={material._id}
        className="feature-box"
        data-testid={`material-card-${material._id}`}
        style={{ position: 'relative' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '5px' }}>
              <span
                className={`vault-source-badge ${isOfficial ? 'official' : 'unofficial'}`}
                data-testid={`material-source-${material._id}`}
              >
                {isOfficial ? <ShieldCheck size={11} /> : <Users size={11} />}
                {isOfficial ? 'Official · Lecturer/Instructor' : 'Unofficial · Student Recommended'}
              </span>
              {isOfficial && material.isVerifiedOfficial && (
                <span className="vault-verified-chip" title="Confirmed by faculty staff">
                  <CheckCircle2 size={10} />
                  Verified
                </span>
              )}
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  background: 'var(--primary)',
                  color: '#fff',
                  padding: '2px 7px',
                  borderRadius: '4px'
                }}
                data-testid={`material-course-${material._id}`}
              >
                {material.courseCode}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  background: 'var(--indigo-bg)',
                  color: 'var(--indigo-text)',
                  padding: '2px 7px',
                  borderRadius: '4px',
                  fontWeight: 600
                }}
                data-testid={`material-type-${material._id}`}
              >
                {material.materialType}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  background: 'var(--surface-subtle)',
                  color: 'var(--text-muted)',
                  padding: '2px 7px',
                  borderRadius: '4px'
                }}
              >
                {material.department} &bull; {material.level}
              </span>
              {material.semester && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {material.semester}
                </span>
              )}
            </div>

            <button
              type="button"
              className="vault-card-title-btn"
              onClick={() => handleOpenDetails(material)}
              data-testid={`view-material-title-${material._id}`}
            >
              {material.title}
            </button>

            {material.sourceAttribution ? (
              <div style={{ fontSize: '11.5px', color: isOfficial ? 'var(--primary)' : 'var(--text-muted)', fontWeight: isOfficial ? 600 : 500, marginBottom: '3px' }}>
                {isOfficial ? 'Source: ' : 'Recommended by: '}
                {material.sourceAttribution}
              </div>
            ) : null}

            {material.description ? (
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '3px 0 6px 0', lineHeight: 1.4 }}>
                {material.description}
              </p>
            ) : null}

            <div
              style={{
                fontSize: '11px',
                color: 'var(--text-muted)',
                display: 'flex',
                gap: '12px',
                flexWrap: 'wrap',
                alignItems: 'center',
                marginTop: '6px'
              }}
            >
              <span>
                Uploaded by{' '}
                {onSelectUploader && material.uploader ? (
                  <button
                    type="button"
                    onClick={() => onSelectUploader(material.uploader)}
                    style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: 'var(--text-main)', cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    {material.uploader.fullName || 'Pharmacy Student'}
                  </button>
                ) : (
                  <strong>{material.uploader?.fullName || 'Pharmacy Student'}</strong>
                )}{' '}
                ({material.uploader?.level || material.level})
              </span>
              <span data-testid={`material-downloads-${material._id}`}>
                <Download size={12} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
                <strong>{material.downloadsCount || 0}</strong> Downloads
              </span>
              <span data-testid={`material-views-${material._id}`}>
                <Eye size={12} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
                {material.viewsCount || 0} Views
              </span>
              {formatFileSize(material.fileSizeBytes) && (
                <span>{formatFileSize(material.fileSizeBytes)}</span>
              )}
            </div>
          </div>

          <div className="vault-card-actions">
            <button
              type="button"
              onClick={() => handleDownload(material._id)}
              className="btn-primary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              data-testid={`download-material-btn-${material._id}`}
              disabled={downloading[material._id]}
            >
              <Download size={13} />
              {downloading[material._id] ? 'Opening...' : 'Download'}
            </button>

            <div className="vault-action-row">
              <button
                type="button"
                onClick={() => handleOpenDetails(material)}
                className="btn-secondary"
                style={{ padding: '4px 8px', fontSize: '11px' }}
                data-testid={`view-material-btn-${material._id}`}
                title="Preview material details"
              >
                <Eye size={12} />
                View
              </button>

              <button
                type="button"
                onClick={() => handleToggleHelpful(material)}
                className="btn-secondary"
                style={{
                  padding: '4px 8px',
                  fontSize: '11px',
                  color: material.hasMarkedHelpful ? 'var(--primary)' : 'var(--text-main)',
                  borderColor: material.hasMarkedHelpful ? 'var(--primary)' : undefined
                }}
                data-testid={`helpful-material-btn-${material._id}`}
                title={material.hasMarkedHelpful ? 'Remove helpful vote' : 'Mark as helpful'}
              >
                <ThumbsUp size={12} />
                {material.helpfulCount || 0}
              </button>

              <button
                type="button"
                onClick={() => handleToggleBookmark(material)}
                className="btn-secondary"
                style={{
                  padding: '4px 8px',
                  fontSize: '11px',
                  color: material.hasBookmarked ? 'var(--primary)' : 'var(--text-main)',
                  borderColor: material.hasBookmarked ? 'var(--primary)' : undefined
                }}
                data-testid={`bookmark-material-btn-${material._id}`}
                title={material.hasBookmarked ? 'Remove from Saved' : 'Save material'}
              >
                <Bookmark size={12} fill={material.hasBookmarked ? 'currentColor' : 'none'} />
                {material.hasBookmarked ? 'Saved' : 'Save'}
              </button>

              <button
                type="button"
                onClick={() => handleShareMaterial(material)}
                className="btn-secondary"
                style={{ padding: '4px 8px', fontSize: '11px' }}
                data-testid={`share-material-btn-${material._id}`}
                title="Share or copy link"
              >
                <Share2 size={12} />
                {copiedMaterialId === material._id ? 'Copied!' : 'Share'}
              </button>

              {isStaff && (
                <button
                  type="button"
                  onClick={() => handleToggleVerifyOfficial(material)}
                  disabled={togglingOfficial[material._id]}
                  className="btn-secondary"
                  style={{
                    padding: '4px 8px',
                    fontSize: '11px',
                    color: material.isVerifiedOfficial ? 'var(--primary)' : 'var(--text-main)'
                  }}
                  data-testid={`verify-material-btn-${material._id}`}
                  title={material.isVerifiedOfficial ? 'Remove official verification' : 'Verify as official lecturer/instructor material'}
                >
                  <ShieldCheck size={12} />
                  {material.isVerifiedOfficial ? 'Unverify' : 'Verify'}
                </button>
              )}

              {isUploaderOrAdmin && (
                <button
                  type="button"
                  onClick={() => handleStartEdit(material)}
                  className="btn-secondary"
                  style={{ padding: '4px 8px', fontSize: '11px' }}
                  data-testid={`edit-material-btn-${material._id}`}
                  title="Edit material"
                >
                  <Edit2 size={12} />
                  Edit
                </button>
              )}

              {!isUploaderOrAdmin && (
                <button
                  type="button"
                  onClick={() => setReportingMaterialId(material._id)}
                  className="btn-secondary"
                  style={{ padding: '4px 8px', fontSize: '11px' }}
                  data-testid={`report-material-btn-${material._id}`}
                  title="Report material"
                >
                  <Flag size={12} />
                  Report
                </button>
              )}

              {canDelete && !isConfirmingDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(material._id)}
                  className="btn-secondary"
                  style={{
                    padding: '4px 8px',
                    fontSize: '11px',
                    color: 'var(--danger, #dc2626)',
                    borderColor: 'var(--danger-border, #fca5a5)'
                  }}
                  data-testid={`delete-material-btn-${material._id}`}
                  title="Delete material"
                >
                  <Trash2 size={12} />
                  Delete
                </button>
              )}

              {canDelete && isConfirmingDelete && (
                <>
                  <button
                    type="button"
                    onClick={() => handleDelete(material._id)}
                    disabled={deletingId === material._id}
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      background: 'var(--danger, #dc2626)',
                      color: '#fff'
                    }}
                    data-testid={`confirm-delete-material-btn-${material._id}`}
                  >
                    {deletingId === material._id ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="btn-secondary"
                    style={{ padding: '4px 8px', fontSize: '11px' }}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="card" data-testid="materials-section">
      {/* Header and Upload Action */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          flexWrap: 'wrap',
          gap: '10px'
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={19} color="var(--primary)" />
            Materials Vault & Academic Repository
          </h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            Grouped into Official lecturer/instructor releases and Unofficial student-recommended resources.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenUpload}
          className="btn-primary"
          style={{ padding: '7px 14px', fontSize: '12.5px' }}
          data-testid="open-upload-modal-btn"
        >
          <Upload size={14} />
          Upload Material
        </button>
      </div>

      {/* Official vs Unofficial Group Switcher */}
      <div className="feed-tabs-bar" role="tablist" aria-label="Material source groups" style={{ marginBottom: '10px' }}>
        <button
          type="button"
          role="tab"
          aria-selected={sourceFilter === 'all'}
          onClick={() => setSourceFilter('all')}
          className={`feed-tab-btn ${sourceFilter === 'all' ? 'active' : ''}`}
          data-testid="vault-tab-all"
        >
          All Materials
          <span className="vault-tab-count">{counts.all}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sourceFilter === 'official'}
          onClick={() => setSourceFilter('official')}
          className={`feed-tab-btn ${sourceFilter === 'official' ? 'active' : ''}`}
          data-testid="vault-tab-official"
        >
          <ShieldCheck size={13} />
          Official
          <span className="vault-tab-count">{counts.official}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sourceFilter === 'unofficial'}
          onClick={() => setSourceFilter('unofficial')}
          className={`feed-tab-btn ${sourceFilter === 'unofficial' ? 'active' : ''}`}
          data-testid="vault-tab-unofficial"
        >
          <Users size={13} />
          Unofficial
          <span className="vault-tab-count">{counts.unofficial}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sourceFilter === 'saved'}
          onClick={() => setSourceFilter('saved')}
          className={`feed-tab-btn ${sourceFilter === 'saved' ? 'active' : ''}`}
          data-testid="vault-tab-saved"
        >
          <Bookmark size={13} />
          Saved
          <span className="vault-tab-count">{counts.saved || 0}</span>
        </button>
      </div>

      {/* Unverified student barrier */}
      {(!isVerified || showBarrierNotice) && (
        <div
          className="barrier-card"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          data-testid="unverified-material-barrier"
        >
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>
            Student verification is required to upload materials. Please complete verification to contribute.
          </span>
        </div>
      )}

      {error ? (
        <div className="alert-box error" data-testid="materials-error" style={{ marginBottom: '12px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {successMsg ? (
        <div
          className="alert-box success"
          data-testid="materials-success"
          style={{ marginBottom: '12px', justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss message"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {/* Upload Modal / Form */}
      {isUploadModalOpen && (
        <div
          style={{
            background: 'var(--surface-muted)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '14px',
            marginBottom: '14px'
          }}
          data-testid="upload-material-modal"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h3 style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--primary)', margin: 0 }}>
              Upload Academic Material
            </h3>
            <button
              type="button"
              onClick={handleCloseUpload}
              className="btn-icon-close"
              aria-label="Close upload form"
              title="Close form"
            >
              <X size={16} />
            </button>
          </div>

          {uploadError && (
            <div className="alert-box error" data-testid="upload-material-error" style={{ marginBottom: '10px', fontSize: '12px' }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{uploadError}</span>
            </div>
          )}

          <form onSubmit={handleUploadSubmit} className="auth-form">
            {/* Official vs Unofficial Selector */}
            <div className="form-group">
              <label>Material Source Group *</label>
              <div className="vault-source-picker">
                <button
                  type="button"
                  className={`vault-source-option ${formData.sourceType === 'official' ? 'active' : ''}`}
                  onClick={() => setFormData({ ...formData, sourceType: 'official' })}
                  data-testid="upload-source-official"
                >
                  <ShieldCheck size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Official</strong>
                    <span>From lecturer or course instructor</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`vault-source-option ${formData.sourceType === 'unofficial' ? 'active' : ''}`}
                  onClick={() => setFormData({ ...formData, sourceType: 'unofficial' })}
                  data-testid="upload-source-unofficial"
                >
                  <Users size={16} color="var(--indigo-text)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Unofficial</strong>
                    <span>Student-recommended note or guide</span>
                  </div>
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>
                {formData.sourceType === 'official'
                  ? 'Lecturer / Instructor Name *'
                  : 'Recommended By / Credit (Optional)'}
              </label>
              <input
                type="text"
                placeholder={
                  formData.sourceType === 'official'
                    ? 'e.g. Dr. Adebayo — PCH 301 Official Slides'
                    : 'e.g. 300L Study Group or textbook author'
                }
                value={formData.sourceAttribution}
                onChange={(e) => setFormData({ ...formData, sourceAttribution: e.target.value })}
                maxLength={120}
                data-testid="material-source-attribution-input"
              />
              {formData.sourceType === 'official' && !isStaff && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', display: 'block' }}>
                  Faculty reps or admins will review and add the Verified badge after confirming the lecturer source.
                </span>
              )}
            </div>

            <div className="form-group">
              <label>Material Title *</label>
              <input
                type="text"
                placeholder="e.g. CPH 401 Pharmacokinetics Complete Exam Revision Notes"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
                data-testid="material-title-input"
              />
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label>Course Code *</label>
                <input
                  type="text"
                  placeholder="e.g. CPH 401"
                  value={formData.courseCode}
                  onChange={(e) => setFormData({ ...formData, courseCode: e.target.value })}
                  required
                  data-testid="material-course-input"
                />
              </div>

              <div className="form-group flex-1">
                <label>Department *</label>
                <select
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  data-testid="material-dept-select"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.code} - {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group flex-1">
                <label>Academic Level *</label>
                <select
                  value={formData.level}
                  onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                  data-testid="material-level-select"
                >
                  {ELIGIBLE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label>Semester *</label>
                <select
                  value={formData.semester}
                  onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                  data-testid="material-semester-select"
                >
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group flex-1">
                <label>Material Type *</label>
                <select
                  value={formData.materialType}
                  onChange={(e) => setFormData({ ...formData, materialType: e.target.value })}
                  data-testid="material-type-select"
                >
                  {MATERIAL_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group flex-1">
                <label>Academic Session</label>
                <input
                  type="text"
                  placeholder="e.g. 2024/2025"
                  value={formData.academicSession}
                  onChange={(e) => setFormData({ ...formData, academicSession: e.target.value })}
                  data-testid="material-session-input"
                />
              </div>
            </div>

            {/* Real File Upload */}
            <div className="form-group">
              <label>Upload File (PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, Images)</label>
              <div className="vault-file-drop">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={handleFileChange}
                  data-testid="material-file-input"
                  style={{ fontSize: '12px', maxWidth: '100%' }}
                />
                {selectedFile && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '11px' }}
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label>{selectedFile ? 'Or External Link (Ignored if file attached)' : 'File URL (if not uploading a file)'}</label>
                <input
                  type="text"
                  placeholder="https://drive.google.com/... or https://..."
                  value={formData.fileUrl}
                  onChange={(e) => setFormData({ ...formData, fileUrl: e.target.value })}
                  disabled={Boolean(selectedFile)}
                  data-testid="material-url-input"
                />
              </div>

              <div className="form-group flex-1">
                <label>File Name (Optional)</label>
                <input
                  type="text"
                  placeholder="CPH401_Revision_Notes.pdf"
                  value={formData.fileName}
                  onChange={(e) => setFormData({ ...formData, fileName: e.target.value })}
                  data-testid="material-filename-input"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Description & Scope (Optional)</label>
              <textarea
                rows="2"
                placeholder="Key topics, lecture coverage, or practical notes included..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                data-testid="material-description-input"
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                type="button"
                onClick={handleCloseUpload}
                className="btn-secondary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                style={{ padding: '6px 16px', fontSize: '12px' }}
                disabled={uploading}
                data-testid="submit-material-btn"
              >
                {uploading ? 'Uploading...' : 'Publish to Vault'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter Bar */}
      <div
        style={{
          background: 'var(--surface-muted)',
          border: '1px solid var(--border)',
          padding: '10px',
          borderRadius: '10px',
          marginBottom: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        {/* Row 1: Level selectors and search */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {LEVEL_FILTERS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSelectedLevel(lvl)}
                className={`auth-tab-btn ${selectedLevel === lvl ? 'active' : ''}`}
                style={{ padding: '4px 8px', fontSize: '12px' }}
                data-testid={`filter-level-${lvl}`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              placeholder="Search title, course, lecturer or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: searchQuery ? '6px 28px 6px 28px' : '6px 8px 6px 28px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: 'var(--input-bg)',
                color: 'var(--text-main)',
                fontSize: '12px'
              }}
              data-testid="materials-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                data-testid="materials-search-clear"
                style={{
                  position: 'absolute',
                  right: '4px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex'
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Dropdowns for Dept, Material Type, Semester, Sort */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              background: 'var(--input-bg)',
              color: 'var(--text-main)',
              fontSize: '12px'
            }}
            data-testid="materials-dept-select"
          >
            <option value="all">All Departments</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept.code} value={dept.code}>
                {dept.code} - {dept.name}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              background: 'var(--input-bg)',
              color: 'var(--text-main)',
              fontSize: '12px'
            }}
            data-testid="materials-type-select"
          >
            <option value="all">All Material Types</option>
            {MATERIAL_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              background: 'var(--input-bg)',
              color: 'var(--text-main)',
              fontSize: '12px'
            }}
            data-testid="materials-semester-select"
          >
            <option value="all">All Semesters</option>
            {SEMESTERS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>

          <select
            value={selectedSort}
            onChange={(e) => setSelectedSort(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              background: 'var(--input-bg)',
              color: 'var(--text-main)',
              fontSize: '12px',
              marginLeft: 'auto'
            }}
            data-testid="materials-sort-select"
          >
            <option value="latest">Sort: Latest</option>
            <option value="downloads">Sort: Most Downloaded</option>
            <option value="popular">Sort: Popular</option>
          </select>
        </div>
      </div>

      {/* Materials Grouped List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '20px 12px', color: 'var(--text-muted)', fontSize: '13px' }}>
          Loading academic materials from vault...
        </div>
      ) : materials.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '24px 14px',
            background: 'var(--surface-muted)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            color: 'var(--text-muted)',
            fontSize: '13px'
          }}
          data-testid="materials-empty"
        >
          <FileText size={24} style={{ margin: '0 auto 8px auto', opacity: 0.7 }} />
          <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
            {sourceFilter === 'official'
              ? 'No official lecturer/instructor materials found'
              : sourceFilter === 'unofficial'
                ? 'No student-recommended materials found'
                : 'No academic materials found'}
          </div>
          <p style={{ fontSize: '12px', margin: '0 0 10px 0' }}>
            {hasActiveFilters
              ? 'No materials match your current filters.'
              : 'Be the first verified student to share a course resource!'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              data-testid="materials-reset-filters-btn"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : sourceFilter === 'all' ? (
        <div>
          {officialMaterials.length > 0 && (
            <section className="vault-group" data-testid="vault-group-official">
              <div className="vault-group-header official">
                <div>
                  <div className="vault-group-title">
                    <ShieldCheck size={15} />
                    Official Materials
                    <span className="vault-group-count">{officialMaterials.length}</span>
                  </div>
                  <div className="vault-group-sub">From lecturers, course coordinators, and instructors</div>
                </div>
              </div>
              {officialMaterials.map(renderMaterialCard)}
            </section>
          )}

          {unofficialMaterials.length > 0 && (
            <section className="vault-group" data-testid="vault-group-unofficial">
              <div className="vault-group-header unofficial">
                <div>
                  <div className="vault-group-title">
                    <Users size={15} />
                    Unofficial Materials
                    <span className="vault-group-count">{unofficialMaterials.length}</span>
                  </div>
                  <div className="vault-group-sub">Student-recommended notes, study guides, and references</div>
                </div>
              </div>
              {unofficialMaterials.map(renderMaterialCard)}
            </section>
          )}
        </div>
      ) : (
        <section
          className="vault-group"
          data-testid={sourceFilter === 'official' ? 'vault-group-official' : 'vault-group-unofficial'}
        >
          <div className={`vault-group-header ${sourceFilter}`}>
            <div>
              <div className="vault-group-title">
                {sourceFilter === 'official' ? <ShieldCheck size={15} /> : <Users size={15} />}
                {sourceFilter === 'official' ? 'Official Materials' : 'Unofficial Materials'}
                <span className="vault-group-count">{materials.length}</span>
              </div>
              <div className="vault-group-sub">
                {sourceFilter === 'official'
                  ? 'From lecturers, course coordinators, and instructors'
                  : 'Student-recommended notes, study guides, and references'}
              </div>
            </div>
          </div>
          {materials.map(renderMaterialCard)}
        </section>
      )}

      {/* Pagination Load More */}
      {!loading && page < totalPages && (
        <div style={{ textAlign: 'center', marginTop: '12px' }}>
          <button
            type="button"
            onClick={() => loadMaterials({ page: page + 1, append: true })}
            disabled={loadingMore}
            className="btn-secondary"
            style={{ padding: '7px 16px', fontSize: '12.5px' }}
            data-testid="materials-load-more-btn"
          >
            {loadingMore ? 'Loading more...' : 'Load more materials'}
          </button>
        </div>
      )}

      {/* Material Details Modal */}
      {viewingMaterial && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingMaterial(null);
          }}
          data-testid="material-details-modal"
        >
          <div className="modal-container" style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <div className="modal-title">
                <FileText size={16} color="var(--primary)" />
                <span>Material Details</span>
              </div>
              <button
                type="button"
                onClick={() => setViewingMaterial(null)}
                className="btn-icon-close"
                aria-label="Close material details"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`vault-source-badge ${getEffectiveSourceType(viewingMaterial)}`}>
                  {getEffectiveSourceType(viewingMaterial) === 'official' ? (
                    <ShieldCheck size={11} />
                  ) : (
                    <Users size={11} />
                  )}
                  {getEffectiveSourceType(viewingMaterial) === 'official'
                    ? 'Official · Lecturer/Instructor'
                    : 'Unofficial · Student Recommended'}
                </span>
                {viewingMaterial.isVerifiedOfficial && (
                  <span className="vault-verified-chip">
                    <CheckCircle2 size={10} />
                    Verified
                  </span>
                )}
                <span style={{ fontSize: '11px', fontWeight: 700, background: 'var(--primary)', color: '#fff', padding: '2px 7px', borderRadius: '4px' }}>
                  {viewingMaterial.courseCode}
                </span>
              </div>

              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
                {viewingMaterial.title}
              </h3>

              {viewingMaterial.sourceAttribution && (
                <div style={{ fontSize: '12.5px', color: 'var(--primary)', fontWeight: 600 }}>
                  {getEffectiveSourceType(viewingMaterial) === 'official' ? 'Source: ' : 'Recommended by: '}
                  {viewingMaterial.sourceAttribution}
                </div>
              )}

              {viewingMaterial.description && (
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>
                  {viewingMaterial.description}
                </p>
              )}

              {viewingMaterial.fileUrl && isSafeOpenUrl(viewingMaterial.fileUrl) && (() => {
                const urlStr = String(viewingMaterial.fileUrl || '');
                const mime = String(viewingMaterial.mimeType || '').toLowerCase();
                const isImage = mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)(\?|#|$)/i.test(urlStr);
                const isPdf = mime === 'application/pdf' || /\.pdf(\?|#|$)/i.test(urlStr);
                if (isImage) {
                  return (
                    <div
                      style={{
                        borderRadius: '8px',
                        overflow: 'hidden',
                        border: '1px solid var(--border)',
                        background: 'var(--surface-muted)',
                        maxHeight: '360px',
                        display: 'flex',
                        justifyContent: 'center'
                      }}
                    >
                      <img
                        src={urlStr}
                        alt={viewingMaterial.title || 'Material preview'}
                        style={{ maxWidth: '100%', maxHeight: '360px', objectFit: 'contain', display: 'block' }}
                      />
                    </div>
                  );
                }
                if (isPdf) {
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div
                        style={{
                          borderRadius: '8px',
                          overflow: 'hidden',
                          border: '1px solid var(--border)',
                          background: 'var(--surface-muted)',
                          height: '380px'
                        }}
                      >
                        <iframe
                          src={urlStr}
                          title={viewingMaterial.title || 'PDF preview'}
                          style={{ width: '100%', height: '100%', border: 'none' }}
                        />
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        If the inline preview looks blank on your browser, tap <strong>Download / Open File</strong> below.
                      </span>
                    </div>
                  );
                }
                return null;
              })()}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '8px',
                  padding: '10px',
                  borderRadius: '8px',
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border)',
                  fontSize: '12px'
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>Department</span>
                  <strong>{viewingMaterial.department}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>Level / Semester</span>
                  <strong>{viewingMaterial.level} &bull; {viewingMaterial.semester}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>Type</span>
                  <strong>{viewingMaterial.materialType}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>Session</span>
                  <strong>{viewingMaterial.academicSession || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>File Name</span>
                  <strong style={{ wordBreak: 'break-word' }}>{viewingMaterial.fileName || 'Document'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '11px' }}>Stats</span>
                  <strong>
                    {viewingMaterial.downloadsCount || 0} Downloads &bull; {viewingMaterial.viewsCount || 0} Views &bull; {viewingMaterial.helpfulCount || 0} Helpful
                  </strong>
                </div>
              </div>

              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Uploaded by <strong>{viewingMaterial.uploader?.fullName || 'Pharmacy Student'}</strong>
                {viewingMaterial.uploader?.level ? ` (${viewingMaterial.uploader.level})` : ''}
                {loadingDetails ? ' · Refreshing stats...' : ''}
              </div>
            </div>
            <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleToggleHelpful(viewingMaterial)}
                className="btn-secondary"
                style={{
                  padding: '6px 10px',
                  fontSize: '12px',
                  color: viewingMaterial.hasMarkedHelpful ? 'var(--primary)' : undefined,
                  borderColor: viewingMaterial.hasMarkedHelpful ? 'var(--primary)' : undefined
                }}
              >
                <ThumbsUp size={13} />
                {viewingMaterial.helpfulCount || 0}
              </button>
              <button
                type="button"
                onClick={() => handleToggleBookmark(viewingMaterial)}
                className="btn-secondary"
                style={{
                  padding: '6px 10px',
                  fontSize: '12px',
                  color: viewingMaterial.hasBookmarked ? 'var(--primary)' : undefined,
                  borderColor: viewingMaterial.hasBookmarked ? 'var(--primary)' : undefined
                }}
              >
                <Bookmark size={13} fill={viewingMaterial.hasBookmarked ? 'currentColor' : 'none'} />
                {viewingMaterial.hasBookmarked ? 'Saved' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => handleShareMaterial(viewingMaterial)}
                className="btn-secondary"
                style={{ padding: '6px 10px', fontSize: '12px' }}
              >
                <Share2 size={13} />
                {copiedMaterialId === viewingMaterial._id ? 'Copied!' : 'Share'}
              </button>
              <button
                type="button"
                onClick={() => setViewingMaterial(null)}
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '12px' }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleDownload(viewingMaterial._id)}
                disabled={downloading[viewingMaterial._id]}
                className="btn-primary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
                data-testid="details-download-btn"
              >
                <ExternalLink size={13} />
                {downloading[viewingMaterial._id] ? 'Opening...' : 'Download / Open File'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Material Modal */}
      {editingMaterial && editForm && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingMaterial(null);
              setEditError('');
            }
          }}
          data-testid="edit-material-modal"
        >
          <div className="modal-container" style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div className="modal-title">
                <Edit2 size={15} color="var(--primary)" />
                <span>Edit Material</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMaterial(null);
                  setEditError('');
                }}
                className="btn-icon-close"
                aria-label="Close edit modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="modal-body auth-form" style={{ gap: '10px' }}>
                {editError && (
                  <div className="alert-box error" data-testid="edit-material-error" style={{ fontSize: '12px' }}>
                    <AlertCircle size={14} style={{ flexShrink: 0 }} />
                    <span>{editError}</span>
                  </div>
                )}

                <div className="form-group">
                  <label>Material Source Group *</label>
                  <div className="vault-source-picker">
                    <button
                      type="button"
                      className={`vault-source-option ${editForm.sourceType === 'official' ? 'active' : ''}`}
                      onClick={() => setEditForm({ ...editForm, sourceType: 'official' })}
                      data-testid="edit-source-official"
                    >
                      <ShieldCheck size={15} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <strong>Official</strong>
                        <span>From lecturer or instructor</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`vault-source-option ${editForm.sourceType === 'unofficial' ? 'active' : ''}`}
                      onClick={() => setEditForm({ ...editForm, sourceType: 'unofficial' })}
                      data-testid="edit-source-unofficial"
                    >
                      <Users size={15} color="var(--indigo-text)" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <strong>Unofficial</strong>
                        <span>Student recommended</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>
                    {editForm.sourceType === 'official'
                      ? 'Lecturer / Instructor Name *'
                      : 'Recommended By / Credit (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={editForm.sourceAttribution}
                    onChange={(e) => setEditForm({ ...editForm, sourceAttribution: e.target.value })}
                    maxLength={120}
                    data-testid="edit-material-attribution-input"
                  />
                </div>

                <div className="form-group">
                  <label>Material Title *</label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    required
                    data-testid="edit-material-title-input"
                  />
                </div>

                <div className="form-row">
                  <div className="form-group flex-1">
                    <label>Course Code *</label>
                    <input
                      type="text"
                      value={editForm.courseCode}
                      onChange={(e) => setEditForm({ ...editForm, courseCode: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label>Department</label>
                    <select
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept.code} value={dept.code}>{dept.code}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group flex-1">
                    <label>Level</label>
                    <select
                      value={editForm.level}
                      onChange={(e) => setEditForm({ ...editForm, level: e.target.value })}
                    >
                      {ELIGIBLE_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group flex-1">
                    <label>Semester</label>
                    <select
                      value={editForm.semester}
                      onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}
                    >
                      {SEMESTERS.map((sem) => (
                        <option key={sem} value={sem}>{sem}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group flex-1">
                    <label>Material Type</label>
                    <select
                      value={editForm.materialType}
                      onChange={(e) => setEditForm({ ...editForm, materialType: e.target.value })}
                    >
                      {MATERIAL_TYPES.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group flex-1">
                    <label>Session</label>
                    <input
                      type="text"
                      value={editForm.academicSession}
                      onChange={(e) => setEditForm({ ...editForm, academicSession: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group flex-1">
                    <label>File URL</label>
                    <input
                      type="text"
                      value={editForm.fileUrl}
                      onChange={(e) => setEditForm({ ...editForm, fileUrl: e.target.value })}
                    />
                  </div>
                  <div className="form-group flex-1">
                    <label>File Name</label>
                    <input
                      type="text"
                      value={editForm.fileName}
                      onChange={(e) => setEditForm({ ...editForm, fileName: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Replace Uploaded File (Optional, max 4 MB)</label>
                  <div className="vault-file-drop">
                    <input
                      ref={editFileInputRef}
                      type="file"
                      accept={ACCEPTED_FILE_TYPES}
                      onChange={handleEditFileChange}
                      data-testid="edit-material-file-input"
                      style={{ fontSize: '12px', maxWidth: '100%' }}
                    />
                    {editFile && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                        onClick={() => {
                          setEditFile(null);
                          if (editFileInputRef.current) editFileInputRef.current.value = '';
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {editFile && (
                    <span style={{ fontSize: '11px', color: 'var(--primary)' }}>
                      Ready to replace with: {editFile.name}
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <label>Description</label>
                  <textarea
                    rows="2"
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMaterial(null);
                    setEditError('');
                  }}
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-primary"
                  style={{ padding: '6px 16px', fontSize: '12px' }}
                  data-testid="save-material-edit-btn"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {reportingMaterialId && (
        <ReportModal
          isOpen={Boolean(reportingMaterialId)}
          onClose={() => setReportingMaterialId(null)}
          contentType="material"
          contentId={reportingMaterialId}
          token={token}
          user={user}
        />
      )}
    </div>
  );
}
