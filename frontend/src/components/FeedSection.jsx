import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Pin,
  Trash2,
  Edit2,
  CheckCircle2,
  Search,
  Filter,
  AlertCircle,
  Eye,
  Heart,
  Share2,
  Bookmark,
  Hash,
  ShieldCheck,
  Flag,
  X,
  Link2,
  RefreshCw,
  ArrowLeft,
  CornerDownRight,
  Image as ImageIcon,
  Film
} from 'lucide-react';
import ReportModal from './ReportModal';
import DeletePostModal from './DeletePostModal';
import { processPostMediaFile, MAX_TOTAL_MEDIA_BYTES } from '../utils/mediaUpload';
import {
  fetchFeed,
  fetchPostById,
  createPost,
  updatePost,
  deletePost,
  recordPostView,
  togglePinPost,
  fetchComments,
  createComment,
  updateComment,
  deleteComment,
  toggleLikePost,
  toggleLikeComment,
  toggleReLinkPost,
  toggleBookmarkPost,
  fetchBookmarks
} from '../api/posts';

const CATEGORIES = [
  'All',
  'Academic Discussion',
  'Exam Preparation',
  'Lab & Practical',
  'General Announcement',
  'PANS Official',
  'Student Life'
];

const AUDIENCE_LEVELS = ['All Levels', '200L', '300L', '400L', '500L'];

const DEPARTMENTS = [
  { code: 'all', name: 'All Departments' },
  { code: 'CPH', name: 'Clinical Pharmacy' },
  { code: 'PCH', name: 'Pharm Chemistry' },
  { code: 'PCT', name: 'Pharmaceutics' },
  { code: 'PCG', name: 'Pharmacognosy' },
  { code: 'PCL', name: 'Pharmacology' }
];

export default function FeedSection({
  user,
  token,
  selectedPostId = null,
  onClearSelectedPost = null,
  onSelectAuthor = null,
  onGoToVerification = null
}) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [activeView, setActiveView] = useState('feed'); // 'feed' | 'following' | 'bookmarks'

  // Filter state
  const [selectedLevel, setSelectedLevel] = useState('All Levels');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedDept, setSelectedDept] = useState('all');
  const [courseFilter, setCourseFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [sortBy, setSortBy] = useState('latest');

  // Creator state
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [postForm, setPostForm] = useState({
    title: '',
    content: '',
    category: 'Academic Discussion',
    level: user?.level || 'All Levels',
    department: user?.department || '',
    courseCode: '',
    tags: '',
    isPinned: false
  });

  const [postMedia, setPostMedia] = useState([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [adminDeleteTarget, setAdminDeleteTarget] = useState(null);
  const [adminDeleting, setAdminDeleting] = useState(false);
  const mediaInputRef = useRef(null);
  const viewedPostIdsRef = useRef(new Set());

  // Edit post state (full metadata)
  const [editingPost, setEditingPost] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editForm, setEditForm] = useState({
    title: '',
    category: 'Academic Discussion',
    level: 'All Levels',
    department: '',
    courseCode: '',
    tags: ''
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editMedia, setEditMedia] = useState([]);
  const [uploadingEditMedia, setUploadingEditMedia] = useState(false);
  const editMediaInputRef = useRef(null);
  const [lightboxMedia, setLightboxMedia] = useState(null);
  const [bookmarksVisibleCount, setBookmarksVisibleCount] = useState(10);
  const [hasNewPosts, setHasNewPosts] = useState(false);

  // Pagination state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState(null);

  // Discussion & Comments state (EPIC-008)
  const [expandedComments, setExpandedComments] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});
  const [loadingComments, setLoadingComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [submittingComment, setSubmittingComment] = useState({});
  const [replyingToByPost, setReplyingToByPost] = useState({});
  const [editingComment, setEditingComment] = useState(null); // { postId, commentId, content }
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [reportingTarget, setReportingTarget] = useState(null); // { contentType, contentId }
  const [likingPosts, setLikingPosts] = useState({});
  const [relinkingPosts, setRelinkingPosts] = useState({});
  const [bookmarkingPosts, setBookmarkingPosts] = useState({});
  const [confirmDeletePostId, setConfirmDeletePostId] = useState(null);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState(null);

  const isVerified = user?.verificationStatus === 'verified';
  const canEngage = Boolean(isVerified || user?.role === 'admin');
  const canPin = user && ['admin', 'moderator', 'pans_exec'].includes(user.role);

  const sortPostsList = (list) => {
    return [...list].sort((a, b) => {
      const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (sortBy === 'popular') {
        const likeDiff = (b.likesCount || 0) - (a.likesCount || 0);
        if (likeDiff !== 0) return likeDiff;
        const replyDiff = (b.repliesCount || 0) - (a.repliesCount || 0);
        if (replyDiff !== 0) return replyDiff;
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  };

  // Auto-dismiss success banner after 3.5 seconds
  useEffect(() => {
    if (!successMsg) return;
    const timer = setTimeout(() => setSuccessMsg(null), 3500);
    return () => clearTimeout(timer);
  }, [successMsg]);

  // Sync default level/department when user profile loads
  useEffect(() => {
    if (!user || creatorOpen) return;
    setPostForm((prev) => ({
      ...prev,
      level: prev.level === 'All Levels' && user.level ? user.level : prev.level,
      department: !prev.department && user.department ? user.department : prev.department
    }));
  }, [user?.level, user?.department, creatorOpen]);

  // Close Edit modal with Escape key
  useEffect(() => {
    if (!editingPost) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setEditingPost(null);
        setEditError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingPost]);

  const loadFeed = async (overrides = {}) => {
    const targetPage = overrides.page ?? 1;
    const append = Boolean(overrides.append && targetPage > 1);
    const activeSearch = overrides.search !== undefined ? overrides.search : searchQuery;
    const activeTagVal = overrides.tag !== undefined ? overrides.tag : activeTag;
    const activeLevelVal = overrides.level !== undefined ? overrides.level : selectedLevel;
    const activeCategoryVal = overrides.category !== undefined ? overrides.category : selectedCategory;
    const activeDeptVal = overrides.department !== undefined ? overrides.department : selectedDept;
    const activeCourseVal = overrides.courseCode !== undefined ? overrides.courseCode : courseFilter;
    const activeSortVal = overrides.sort !== undefined ? overrides.sort : sortBy;

    try {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      if (selectedPostId) {
        const data = await fetchPostById(token, selectedPostId);
        if (data?.post) {
          setPosts([data.post]);
          setExpandedComments((prev) => ({ ...prev, [selectedPostId]: true }));
          if (!commentsByPost[selectedPostId]) {
            try {
              setLoadingComments((prev) => ({ ...prev, [selectedPostId]: true }));
              const cData = await fetchComments(token, selectedPostId);
              setCommentsByPost((prev) => ({ ...prev, [selectedPostId]: cData.comments || [] }));
            } catch (_) {
              // Post itself still loads even if comments request fails
            } finally {
              setLoadingComments((prev) => ({ ...prev, [selectedPostId]: false }));
            }
          }
        } else {
          setPosts([]);
        }
        setPage(1);
        setTotalPages(1);
        return;
      }

      if (activeView === 'bookmarks') {
        const data = await fetchBookmarks(token);
        let bookmarkedPosts = (data.bookmarks || []).map((b) => ({
          ...b.post,
          hasBookmarked: true
        }));
        if (activeLevelVal !== 'All Levels') {
          bookmarkedPosts = bookmarkedPosts.filter((p) => p.level === activeLevelVal || p.level === 'All Levels');
        }
        if (activeCategoryVal !== 'All') {
          bookmarkedPosts = bookmarkedPosts.filter((p) => p.category === activeCategoryVal);
        }
        if (activeDeptVal !== 'all') {
          bookmarkedPosts = bookmarkedPosts.filter((p) => p.department === activeDeptVal);
        }
        if (activeCourseVal.trim()) {
          const norm = activeCourseVal.trim().toUpperCase().replace(/\s+/g, '');
          bookmarkedPosts = bookmarkedPosts.filter((p) => (p.courseCode || '').toUpperCase().replace(/\s+/g, '') === norm);
        }
        if (activeTagVal) {
          bookmarkedPosts = bookmarkedPosts.filter((p) => Array.isArray(p.tags) && p.tags.includes(activeTagVal));
        }
        if (activeSearch.trim()) {
          const q = activeSearch.trim().toLowerCase();
          bookmarkedPosts = bookmarkedPosts.filter(
            (p) =>
              p.title?.toLowerCase().includes(q) ||
              p.content?.toLowerCase().includes(q) ||
              p.courseCode?.toLowerCase().includes(q)
          );
        }
        setPosts(sortPostsList(bookmarkedPosts));
        setPage(1);
        setTotalPages(1);
      } else {
        const data = await fetchFeed(token, {
          level: activeLevelVal !== 'All Levels' ? activeLevelVal : undefined,
          category: activeCategoryVal !== 'All' ? activeCategoryVal : undefined,
          department: activeDeptVal !== 'all' ? activeDeptVal : undefined,
          courseCode: activeCourseVal.trim() || undefined,
          search: activeSearch.trim() || undefined,
          tag: activeTagVal || undefined,
          sort: activeSortVal,
          feed: activeView === 'following' ? 'following' : undefined,
          page: targetPage
        });
        const incoming = data.posts || [];
        if (append) {
          setPosts((prev) => {
            const seen = new Set(prev.map((p) => p._id));
            return [...prev, ...incoming.filter((p) => !seen.has(p._id))];
          });
        } else {
          setPosts(incoming);
        }
        setPage(data.pagination?.page || targetPage);
        setTotalPages(data.pagination?.totalPages || 1);
      }
    } catch (err) {
      if (!append) setPosts([]);
      setError(err.message || 'Unable to load posts right now. Please try again.');
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadFeed({ page: 1, append: false });
    }
  }, [token, activeView, selectedLevel, selectedCategory, selectedDept, courseFilter, activeTag, sortBy, selectedPostId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadFeed({ page: 1, append: false });
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    loadFeed({ search: '', page: 1, append: false });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveTag('');
    setCourseFilter('');
    setSelectedLevel('All Levels');
    setSelectedCategory('All');
    setSelectedDept('all');
    setSortBy('latest');
    loadFeed({
      search: '',
      tag: '',
      courseCode: '',
      level: 'All Levels',
      category: 'All',
      department: 'all',
      sort: 'latest',
      page: 1,
      append: false
    });
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    activeTag ||
    courseFilter.trim() ||
    selectedLevel !== 'All Levels' ||
    selectedCategory !== 'All' ||
    selectedDept !== 'all'
  );

  const handleCreatePost = async (e) => {
    e.preventDefault();
    const trimmedContent = postForm.content.trim();
    if (!trimmedContent) return;
    if (trimmedContent.length < 3) {
      setError('Post content must be at least 3 characters long.');
      return;
    }

    const parsedTags = postForm.tags
      ? postForm.tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean)
      : [];

    try {
      setPublishing(true);
      setError(null);
      setSuccessMsg(null);

      const res = await createPost(token, {
        title: postForm.title,
        content: postForm.content,
        category: postForm.category,
        level: postForm.level,
        department: postForm.department || null,
        courseCode: postForm.courseCode || null,
        tags: parsedTags,
        media: postMedia,
        isPinned: postForm.isPinned
      });

      setSuccessMsg('Your post has been published to the BD-Pharm network!');
      setPostForm({
        title: '',
        content: '',
        category: 'Academic Discussion',
        level: user?.level || 'All Levels',
        department: user?.department || '',
        courseCode: '',
        tags: '',
        isPinned: false
      });
      setPostMedia([]);
      setCreatorOpen(false);

      // Show newly created post on For You (keep pinned posts at top)
      if (activeView === 'following') {
        setActiveView('feed');
      } else {
        setPosts((prev) => sortPostsList([res.post, ...prev]));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handlePickPostMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setError(null);
    setUploadingMedia(true);
    try {
      const remaining = Math.max(0, 4 - postMedia.length);
      if (remaining === 0) {
        setError('You can attach up to 4 photos or videos per post.');
        return;
      }
      const currentBytes = postMedia.reduce((sum, m) => sum + (Number(m?.size) || 0), 0);
      let runningBytes = currentBytes;
      const processed = [];
      for (const file of files.slice(0, remaining)) {
        const item = await processPostMediaFile(file);
        const itemSize = Number(item?.size) || 0;
        if (runningBytes + itemSize > MAX_TOTAL_MEDIA_BYTES) {
          throw new Error(
            'Combined media size exceeds 3.1 MB. Please remove a large file or upload fewer photos/videos at once.'
          );
        }
        runningBytes += itemSize;
        processed.push(item);
      }
      setPostMedia((prev) => [...prev, ...processed].slice(0, 4));
    } catch (err) {
      setError(err.message || 'Could not attach media file.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const trackHonestPostView = (postId) => {
    if (!token || !postId || viewedPostIdsRef.current.has(postId)) return;
    viewedPostIdsRef.current.add(postId);
    recordPostView(token, postId)
      .then((res) => {
        if (typeof res?.viewsCount === 'number') {
          setPosts((prev) =>
            prev.map((p) => (p._id === postId ? { ...p, viewsCount: res.viewsCount } : p))
          );
        }
      })
      .catch(() => {
        viewedPostIdsRef.current.delete(postId);
      });
  };

  const handlePickEditMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setEditError('');
    setUploadingEditMedia(true);
    try {
      const remaining = Math.max(0, 4 - editMedia.length);
      if (remaining === 0) {
        setEditError('You can attach up to 4 photos or videos per post.');
        return;
      }
      const currentBytes = editMedia.reduce((sum, m) => sum + (Number(m?.size) || 0), 0);
      let runningBytes = currentBytes;
      const processed = [];
      for (const file of files.slice(0, remaining)) {
        const item = await processPostMediaFile(file);
        const itemSize = Number(item?.size) || 0;
        if (runningBytes + itemSize > MAX_TOTAL_MEDIA_BYTES) {
          throw new Error(
            'Combined media size exceeds 3.1 MB. Please remove a large file or upload fewer photos/videos at once.'
          );
        }
        runningBytes += itemSize;
        processed.push(item);
      }
      setEditMedia((prev) => [...prev, ...processed].slice(0, 4));
    } catch (err) {
      setEditError(err.message || 'Could not attach media file.');
    } finally {
      setUploadingEditMedia(false);
    }
  };

  // Honest view tracking via IntersectionObserver when a post is actually visible on screen
  useEffect(() => {
    if (!token || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            const postId = entry.target.getAttribute('data-observe-post-id');
            if (postId) trackHonestPostView(postId);
          }
        });
      },
      { threshold: 0.5 }
    );
    const nodes = document.querySelectorAll('[data-observe-post-id]');
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [token, posts.length, activeView]);

  // Lightweight background check for new posts (shows "New posts available" pill banner)
  useEffect(() => {
    if (!token || activeView !== 'feed' || selectedPostId) {
      setHasNewPosts(false);
      return undefined;
    }
    const checkLatest = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const topId = posts.find((p) => !p.isPinned)?._id || posts[0]?._id;
      if (!topId) return;
      fetchFeed(token, { page: 1, limit: 1, sort: 'newest' })
        .then((data) => {
          const newest = (data?.posts || [])[0];
          if (newest && String(newest._id) !== String(topId) && !posts.some((p) => String(p._id) === String(newest._id))) {
            setHasNewPosts(true);
          }
        })
        .catch(() => {});
    };
    const timer = setInterval(checkLatest, 30000);
    return () => clearInterval(timer);
  }, [token, activeView, selectedPostId, posts]);

  // Close image lightbox on Escape key
  useEffect(() => {
    if (!lightboxMedia) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxMedia(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxMedia]);

  // Reset bookmark pagination when switching view or filters
  useEffect(() => {
    setBookmarksVisibleCount(10);
  }, [activeView, selectedLevel, selectedCategory, selectedDepartment, courseFilter, activeTag, searchQuery]);

  const handleDeletePost = async (postId) => {
    try {
      await deletePost(token, postId);
      setPosts((prev) => prev.filter((p) => p._id !== postId));
      setSuccessMsg('Post deleted successfully.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirmAdminDelete = async ({ reason, note }) => {
    if (!adminDeleteTarget) return;
    setAdminDeleting(true);
    try {
      await deletePost(token, adminDeleteTarget._id, { reason, note });
      setPosts((prev) => prev.filter((p) => p._id !== adminDeleteTarget._id));
      setAdminDeleteTarget(null);
      setSuccessMsg('Post removed and author notified.');
    } catch (err) {
      setError(err.message || 'Failed to remove post.');
    } finally {
      setAdminDeleting(false);
    }
  };

  const handleTogglePin = async (postId) => {
    try {
      const res = await togglePinPost(token, postId);
      setPosts((prev) =>
        sortPostsList(prev.map((p) => (p._id === postId ? { ...p, isPinned: res.post.isPinned } : p)))
      );
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStartEdit = (post) => {
    setEditingPost(post);
    setEditContent(post.content || '');
    setEditForm({
      title: post.title || '',
      category: post.category || 'Academic Discussion',
      level: post.level || 'All Levels',
      department: post.department || '',
      courseCode: post.courseCode || '',
      tags: Array.isArray(post.tags) ? post.tags.join(', ') : ''
    });
    setEditMedia(Array.isArray(post.media) ? post.media : []);
    setEditError('');
  };

  const handleSaveEdit = async () => {
    if (!editingPost) return;
    const trimmed = editContent.trim();
    if (trimmed.length < 3) {
      setEditError('Post content must be at least 3 characters long.');
      return;
    }
    const parsedTags = editForm.tags
      ? editForm.tags.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean)
      : [];
    const payload = {
      title: editForm.title.trim(),
      content: trimmed,
      category: editForm.category,
      level: editForm.level,
      department: editForm.department || null,
      courseCode: editForm.courseCode.trim() || null,
      tags: parsedTags,
      media: editMedia
    };
    try {
      setSavingEdit(true);
      setEditError('');
      const res = await updatePost(token, editingPost._id, payload);
      setPosts((prev) =>
        prev.map((p) =>
          p._id === editingPost._id
            ? {
                ...p,
                ...res.post,
                hasLiked: res.post?.hasLiked ?? p.hasLiked,
                hasReLinked: res.post?.hasReLinked ?? p.hasReLinked,
                hasBookmarked: res.post?.hasBookmarked ?? p.hasBookmarked,
                isEdited: true
              }
            : p
        )
      );
      setEditingPost(null);
      setSuccessMsg('Post updated successfully.');
    } catch (err) {
      setEditError(err.message || 'Failed to update post.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Engagement handlers (EPIC-009)
  const handleToggleLike = async (postId) => {
    if (!canEngage) {
      setError('Student verification required to like posts.');
      return;
    }
    if (likingPosts[postId]) return;
    try {
      setLikingPosts((prev) => ({ ...prev, [postId]: true }));
      const res = await toggleLikePost(token, postId);
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId ? { ...p, hasLiked: res.liked, likesCount: res.likesCount } : p
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLikingPosts((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleToggleReLink = async (postId) => {
    if (!canEngage) {
      setError('Student verification required to re-link posts.');
      return;
    }
    if (relinkingPosts[postId]) return;
    try {
      setRelinkingPosts((prev) => ({ ...prev, [postId]: true }));
      const res = await toggleReLinkPost(token, postId);
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId ? { ...p, hasReLinked: res.relinked, reLinksCount: res.reLinksCount } : p
        )
      );
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setRelinkingPosts((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleToggleBookmark = async (postId) => {
    if (bookmarkingPosts[postId]) return;
    try {
      setBookmarkingPosts((prev) => ({ ...prev, [postId]: true }));
      const res = await toggleBookmarkPost(token, postId);
      setPosts((prev) => {
        if (activeView === 'bookmarks' && !res.bookmarked) {
          return prev.filter((p) => p._id !== postId);
        }
        return prev.map((p) =>
          p._id === postId ? { ...p, hasBookmarked: res.bookmarked } : p
        );
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBookmarkingPosts((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleToggleCommentLike = async (postId, commentId) => {
    if (!isVerified) {
      setError('Student verification required to like comments.');
      return;
    }
    try {
      const res = await toggleLikeComment(token, postId, commentId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c._id === commentId ? { ...c, hasLiked: res.liked, likesCount: res.likesCount } : c
        )
      }));
    } catch (err) {
      setError(err.message);
    }
  };

  // Discussion & Comments handlers (EPIC-008)
  const handleToggleComments = async (postId) => {
    const isCurrentlyOpen = !!expandedComments[postId];
    setExpandedComments((prev) => ({ ...prev, [postId]: !isCurrentlyOpen }));

    if (!isCurrentlyOpen && !commentsByPost[postId]) {
      try {
        setLoadingComments((prev) => ({ ...prev, [postId]: true }));
        const data = await fetchComments(token, postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: data.comments || [] }));
        setPosts((prev) =>
          prev.map((p) =>
            p._id === postId
              ? { ...p, viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : (p.viewsCount || 0) + 1 }
              : p
          )
        );
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingComments((prev) => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleAddComment = async (postId, e) => {
    e.preventDefault();
    const content = (commentInputs[postId] || '').trim();
    if (!content) return;
    if (content.length > 1000) {
      setError('Comment cannot exceed 1000 characters.');
      return;
    }

    const replyTarget = replyingToByPost[postId] || null;
    const parentCommentId = replyTarget?._id || null;

    try {
      setSubmittingComment((prev) => ({ ...prev, [postId]: true }));
      setError(null);
      const payload = parentCommentId ? { content, parentCommentId } : { content };
      const res = await createComment(token, postId, payload);

      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), res.comment]
      }));

      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, repliesCount: (p.repliesCount || 0) + 1 } : p))
      );

      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setReplyingToByPost((prev) => ({ ...prev, [postId]: null }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleSaveCommentEdit = async (postId, commentId) => {
    const trimmed = (editingComment?.content || '').trim();
    if (!trimmed) {
      setError('Comment content cannot be empty.');
      return;
    }
    if (trimmed.length > 1000) {
      setError('Comment cannot exceed 1000 characters.');
      return;
    }
    try {
      setSavingCommentEdit(true);
      setError(null);
      const res = await updateComment(token, postId, commentId, { content: trimmed });
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c._id === commentId
            ? {
                ...c,
                content: res.comment?.content ?? trimmed,
                isEdited: true,
                hasLiked: c.hasLiked,
                likesCount: c.likesCount
              }
            : c
        )
      }));
      setEditingComment(null);
      setSuccessMsg('Comment updated.');
    } catch (err) {
      setError(err.message || 'Failed to update comment.');
    } finally {
      setSavingCommentEdit(false);
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      await deleteComment(token, postId, commentId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c._id === commentId ? { ...c, isDeleted: true, content: '[This comment was deleted]' } : c
        )
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId ? { ...p, repliesCount: Math.max(0, (p.repliesCount || 1) - 1) } : p
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopyPostLink = async (postId) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#post/${postId}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedPostId(postId);
      setSuccessMsg('Post link copied to clipboard.');
      setTimeout(() => setCopiedPostId((cur) => (cur === postId ? null : cur)), 2500);
    } catch (_) {
      setError('Unable to copy link automatically. Please copy it from the address bar.');
    }
  };

  const renderContentWithHashtags = (text) => {
    if (!text) return null;
    const parts = String(text).split(/(#[a-zA-Z0-9_]+)/g);
    return parts.map((part, idx) => {
      if (/^#[a-zA-Z0-9_]+$/.test(part)) {
        const clean = part.slice(1).toLowerCase();
        return (
          <button
            key={idx}
            type="button"
            onClick={() => {
              if (selectedPostId && onClearSelectedPost) onClearSelectedPost();
              if (activeView === 'bookmarks') setActiveView('feed');
              setActiveTag(clean);
            }}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--primary)',
              fontWeight: 600,
              font: 'inherit',
              cursor: 'pointer'
            }}
            data-testid={`inline-tag-${clean}`}
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const buildCommentTree = (flatComments = []) => {
    const byId = new Map();
    const roots = [];
    const childrenByParent = new Map();
    for (const c of flatComments) {
      byId.set(String(c._id), c);
    }
    for (const c of flatComments) {
      const pid = c.parentComment
        ? (typeof c.parentComment === 'object' ? String(c.parentComment._id) : String(c.parentComment))
        : null;
      if (pid && byId.has(pid) && pid !== String(c._id)) {
        if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
        childrenByParent.get(pid).push(c);
      } else {
        roots.push(c);
      }
    }
    return { roots, childrenByParent };
  };

  const getInitials = (name) => {
    if (!name) return 'UN';
    return name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="feed-shell" data-testid="feed-section">
      {/* Compact Feed Header */}
      <div className="feed-top-row">
        <div style={{ minWidth: 0 }}>
          {selectedPostId ? (
            <button
              type="button"
              onClick={() => onClearSelectedPost && onClearSelectedPost()}
              className="btn-secondary"
              style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              data-testid="back-to-feed-btn"
            >
              <ArrowLeft size={14} />
              Back to Feed
            </button>
          ) : (
            <>
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                <MessageSquare size={18} color="var(--primary)" />
                Home
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 0, fontSize: '12.5px' }}>
                Discussions, study tips, and faculty updates.
              </p>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              setCommentsByPost({});
              setExpandedComments({});
              loadFeed({ page: 1, append: false });
            }}
            disabled={loading}
            className="btn-secondary"
            style={{ padding: '7px 10px', borderRadius: '8px', fontSize: '12.5px' }}
            title="Refresh feed"
            aria-label="Refresh feed"
            data-testid="refresh-feed-btn"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          {canEngage && activeView !== 'bookmarks' && !selectedPostId && (
            <button
              type="button"
              onClick={() => setCreatorOpen(!creatorOpen)}
              className={creatorOpen ? 'btn-secondary' : 'btn-primary'}
              style={{ padding: '7px 14px', borderRadius: '8px', fontSize: '12.5px' }}
              data-testid="create-post-btn"
            >
              <Send size={13} />
              {creatorOpen ? 'Close' : 'New Post'}
            </button>
          )}
        </div>
      </div>

      {/* Feed View Switcher */}
      {!selectedPostId && (
      <div className="feed-tabs-bar" role="tablist" aria-label="Feed views">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'feed'}
          onClick={() => setActiveView('feed')}
          className={`feed-tab-btn ${activeView === 'feed' ? 'active' : ''}`}
          data-testid="tab-all-posts"
        >
          For You
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'following'}
          onClick={() => setActiveView('following')}
          className={`feed-tab-btn ${activeView === 'following' ? 'active' : ''}`}
          data-testid="tab-following"
        >
          Following
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'bookmarks'}
          onClick={() => setActiveView('bookmarks')}
          className={`feed-tab-btn ${activeView === 'bookmarks' ? 'active' : ''}`}
          data-testid="tab-bookmarks"
        >
          <Bookmark size={13} />
          Bookmarks
        </button>
      </div>
      )}

      {/* Inline Quick Composer */}
      {canEngage && activeView !== 'bookmarks' && !creatorOpen && !selectedPostId && (
        <form onSubmit={handleCreatePost} className="feed-composer-box">
          <span className="user-avatar" style={{ width: '34px', height: '34px', fontSize: '12px', marginTop: '2px' }}>
            {getInitials(user?.fullName)}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <textarea
              rows={2}
              maxLength={3000}
              placeholder="What's happening in Pharmacy today?"
              value={postForm.content}
              onChange={(e) => setPostForm({ ...postForm, content: e.target.value })}
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontSize: '14px',
                fontFamily: 'inherit',
                background: 'transparent',
                color: 'var(--text-main)'
              }}
              data-testid="quick-composer-textarea"
            />
            {postMedia.length > 0 && (
              <div className="x-post-media-grid" style={{ margin: '6px 0 8px' }}>
                {postMedia.map((m, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    {m.type === 'video' ? (
                      <video src={m.url} controls playsInline preload="metadata" className="x-post-media-item" />
                    ) : (
                      <img src={m.url} alt={m.name || 'Attachment preview'} className="x-post-media-item" />
                    )}
                    <button
                      type="button"
                      onClick={() => setPostMedia((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove media"
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        border: 'none',
                        background: 'rgba(0,0,0,0.68)',
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '8px', marginTop: '4px', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  disabled={uploadingMedia || postMedia.length >= 4}
                  data-testid="attach-post-media-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', color: 'var(--primary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: '4px 2px', whiteSpace: 'nowrap' }}
                >
                  <ImageIcon size={14} /> <Film size={14} /> {uploadingMedia ? 'Adding...' : 'Photo / Video'}
                </button>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  multiple
                  onChange={handlePickPostMedia}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => setCreatorOpen(true)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '12px', cursor: 'pointer', padding: '4px 2px', whiteSpace: 'nowrap' }}
                >
                  + Add title, course or tags
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {postForm.content.length > 0 && (
                  <span style={{ fontSize: '11px', color: postForm.content.trim().length < 3 ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {postForm.content.trim().length < 3 ? 'Min 3 chars' : `${postForm.content.length}/3000`}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={publishing || uploadingMedia || postForm.content.trim().length < 3}
                  className="btn-primary"
                  style={{ borderRadius: '8px', padding: '6px 14px', fontSize: '12.5px' }}
                  data-testid="quick-composer-submit"
                >
                  {publishing ? 'Posting...' : 'Post'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Messages */}
      {error && (
        <div className="alert-box error" data-testid="feed-error" style={{ marginBottom: '12px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', display: 'flex', flexShrink: 0 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="alert-box success" data-testid="feed-success" style={{ marginBottom: '12px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss message"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', display: 'flex', flexShrink: 0 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Unverified student prompt */}
      {!canEngage && (
        <div className="barrier-card" data-testid="unverified-feed-banner">
          <div className="barrier-header">
            <ShieldCheck size={18} />
            <span>Posting & Interaction Restricted to Verified Pharmacy Students</span>
          </div>
          <p style={{ fontSize: '12px', marginTop: '4px' }}>
            Your account is currently <strong>{user?.verificationStatus?.toUpperCase() || 'UNVERIFIED'}</strong>. You can browse public faculty discussions, but must submit your UNILAG ID card in the{' '}
            {onGoToVerification ? (
              <button
                type="button"
                onClick={onGoToVerification}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                data-testid="go-to-verification-link"
              >
                Student Verification
              </button>
            ) : (
              <strong>Student Verification</strong>
            )}{' '}
            tab to publish posts, reply, or like discussions.
          </p>
        </div>
      )}

      {/* Post Creator Form */}
      {canEngage && creatorOpen && (
        <div
          style={{
            background: 'var(--surface-muted)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '16px',
            marginBottom: '20px'
          }}
          data-testid="post-creator-box"
        >
          <h3 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
            <Send size={15} color="var(--primary)" /> Publish to BD-Pharm Network
          </h3>

          <form onSubmit={handleCreatePost}>
            <div className="form-group" style={{ marginBottom: '10px' }}>
              <input
                type="text"
                placeholder="Post title or topic summary (optional)"
                value={postForm.title}
                onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
                maxLength={150}
                style={{ width: '100%', padding: '8px', fontSize: '13px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="post-title-input"
              />
            </div>

            <div className="form-group" style={{ marginBottom: '10px' }}>
              <textarea
                placeholder="Share academic insights, exam preparation tips, lab notes, or questions... Include #hashtags like #PCH301 or #medicinalchem"
                value={postForm.content}
                onChange={(e) => setPostForm({ ...postForm, content: e.target.value })}
                required
                rows={4}
                maxLength={3000}
                style={{ width: '100%', padding: '8px', fontSize: '13px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', resize: 'vertical' }}
                data-testid="post-content-textarea"
              />
              <div style={{ fontSize: '11px', color: postForm.content.length > 0 && postForm.content.trim().length < 3 ? 'var(--danger)' : 'var(--text-muted)', textAlign: 'right', marginTop: '3px' }}>
                {postForm.content.length > 0 && postForm.content.trim().length < 3
                  ? 'Minimum 3 characters required'
                  : `${postForm.content.length}/3000`}
              </div>
            </div>

            {/* Metadata selections */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Category</label>
                <select
                  value={postForm.category}
                  onChange={(e) => setPostForm({ ...postForm, category: e.target.value })}
                  style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="post-category-select"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Target Level</label>
                <select
                  value={postForm.level}
                  onChange={(e) => setPostForm({ ...postForm, level: e.target.value })}
                  style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="post-level-select"
                >
                  {AUDIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Department</label>
                <select
                  value={postForm.department}
                  onChange={(e) => setPostForm({ ...postForm, department: e.target.value })}
                  style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="post-dept-select"
                >
                  <option value="">General / All Departments</option>
                  {DEPARTMENTS.filter((d) => d.code !== 'all').map((d) => (
                    <option key={d.code} value={d.code}>{d.code} - {d.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Course Code</label>
                <input
                  type="text"
                  placeholder="e.g. PCH 301 (optional)"
                  value={postForm.courseCode}
                  onChange={(e) => setPostForm({ ...postForm, courseCode: e.target.value })}
                  style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="post-course-input"
                />
              </div>
            </div>

            {postMedia.length > 0 && (
              <div className="x-post-media-grid" style={{ marginBottom: '10px' }}>
                {postMedia.map((m, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    {m.type === 'video' ? (
                      <video src={m.url} controls playsInline preload="metadata" className="x-post-media-item" />
                    ) : (
                      <img src={m.url} alt={m.name || 'Attachment preview'} className="x-post-media-item" />
                    )}
                    <button
                      type="button"
                      onClick={() => setPostMedia((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove media"
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        background: 'rgba(15,23,42,0.72)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '999px',
                        width: '22px',
                        height: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => mediaInputRef.current?.click()}
                  disabled={uploadingMedia || postMedia.length >= 4}
                  data-testid="modal-attach-post-media-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <ImageIcon size={14} /> <Film size={14} /> {uploadingMedia ? 'Adding...' : 'Photo / Video'}
                </button>
                <input
                  type="text"
                  placeholder="Additional tags separated by commas"
                  value={postForm.tags}
                  onChange={(e) => setPostForm({ ...postForm, tags: e.target.value })}
                  style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', flex: '1 1 180px', maxWidth: '100%', minWidth: 0 }}
                  data-testid="post-tags-input"
                />

                {canPin && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer', color: 'var(--warn-text)', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={postForm.isPinned}
                      onChange={(e) => setPostForm({ ...postForm, isPinned: e.target.checked })}
                      data-testid="pin-checkbox"
                    />
                    <Pin size={13} /> Pin as Official Announcement
                  </label>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setCreatorOpen(false)}
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing || !postForm.content.trim()}
                  className="submit-button"
                  style={{ padding: '6px 16px', margin: 0, fontSize: '12px' }}
                  data-testid="submit-post-btn"
                >
                  {publishing ? 'Publishing...' : 'Publish Post (+5 pts)'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Feed Filters & Search Toolbar (visible on For You, Following & Bookmarks views) */}
      {!selectedPostId && (activeView === 'feed' || activeView === 'following' || activeView === 'bookmarks') && (
        <div className="feed-search-toolbar" data-testid="feed-filters-toolbar">
          {/* Single-row search bar */}
          <form onSubmit={handleSearchSubmit} className="feed-search-row">
            <div className="feed-search-input-wrap">
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder={activeView === 'following' ? 'Search posts from peers...' : 'Search posts...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  height: '36px',
                  padding: searchQuery ? '6px 30px 6px 30px' : '6px 10px 6px 30px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  fontSize: '13px',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)'
                }}
                data-testid="feed-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  data-testid="feed-search-clear"
                  style={{
                    position: 'absolute',
                    right: '6px',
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
            <button
              type="submit"
              className="btn-primary"
              style={{ height: '36px', padding: '0 12px', fontSize: '12.5px', borderRadius: '8px' }}
              data-testid="feed-search-btn"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="btn-secondary"
              style={{ height: '36px', padding: '0 10px', fontSize: '12.5px', borderRadius: '8px' }}
              aria-expanded={showFilters}
            >
              <Filter size={13} />
              <span>{showFilters ? 'Hide' : 'Filters'}</span>
            </button>
          </form>

          {(activeTag || courseFilter.trim()) && (
            <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => setActiveTag('')}
                  style={{ padding: '4px 10px', fontSize: '11.5px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                >
                  #{activeTag} &times;
                </button>
              )}
              {courseFilter.trim() && (
                <button
                  type="button"
                  onClick={() => setCourseFilter('')}
                  style={{ padding: '4px 10px', fontSize: '11.5px', background: 'var(--purple-bg)', color: 'var(--purple-text)', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                  data-testid="active-course-filter-chip"
                >
                  {courseFilter.trim().toUpperCase()} &times;
                </button>
              )}
            </div>
          )}

          {/* Collapsible Level tabs & Department/Category dropdowns */}
          {showFilters && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {AUDIENCE_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`auth-tab-btn ${selectedLevel === lvl ? 'active' : ''}`}
                    style={{ padding: '5px 10px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                    data-testid={`filter-level-${lvl}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Course e.g. PCH 301"
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', width: '132px' }}
                  data-testid="filter-course-input"
                />

                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', maxWidth: '100%' }}
                  data-testid="filter-category-select"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="filter-dept-select"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                  data-testid="sort-by-select"
                >
                  <option value="latest">Latest</option>
                  <option value="popular">Popular</option>
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Feed Post List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '20px 12px', color: 'var(--text-muted)', fontSize: '13px' }} data-testid="feed-loading">
          Loading discussion feed...
        </div>
      ) : posts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '24px 14px', background: 'var(--surface-muted)', borderRadius: '10px', border: '1px solid var(--border)' }} data-testid="empty-feed">
          <MessageSquare size={26} color="var(--text-muted)" style={{ margin: '0 auto 8px auto' }} />
          <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
            {activeView === 'bookmarks'
              ? 'No saved bookmarks yet'
              : activeView === 'following'
                ? 'No posts from people you follow'
                : 'No discussions found'}
          </h4>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: hasActiveFilters && activeView !== 'bookmarks' ? '10px' : 0 }}>
            {activeView === 'bookmarks'
              ? 'Click the bookmark icon on any post to save it for quick reference.'
              : activeView === 'following'
                ? hasActiveFilters
                  ? 'No posts from followed classmates match your current filters.'
                  : 'Follow classmates from your Profile directory to see their posts here.'
                : 'No posts match the current filter. Be the first to start an academic discussion!'}
          </p>
          {hasActiveFilters && activeView !== 'bookmarks' && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '8px' }}
              data-testid="reset-filters-btn"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} data-testid="feed-list">
          {hasNewPosts && activeView === 'feed' && !selectedPostId && (
            <button
              type="button"
              onClick={() => {
                setHasNewPosts(false);
                loadFeed(1, false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              data-testid="new-posts-banner"
              className="btn-primary btn-sm"
              style={{
                alignSelf: 'center',
                borderRadius: '999px',
                padding: '7px 16px',
                marginBottom: '6px',
                boxShadow: '0 4px 14px rgba(4, 120, 87, 0.28)'
              }}
            >
              ↑ New posts available — Tap to refresh
            </button>
          )}
          {(activeView === 'bookmarks' ? posts.slice(0, bookmarksVisibleCount) : posts).map((post) => (
            <div
              key={post._id}
              className={`feed-post-card ${post.isPinned ? 'pinned' : ''}`}
              data-observe-post-id={post._id}
              data-testid={`post-card-${post._id}`}
            >
              {/* Pinned announcement banner */}
              {post.isPinned && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--warn-text)', fontSize: '11px', fontWeight: 700, marginBottom: '6px' }}>
                  <Pin size={12} fill="currentColor" />
                  PINNED ANNOUNCEMENT
                </div>
              )}

              {/* Re-linked banner when surfaced in Following feed via a followed peer */}
              {post.relinkedBy?.fullName && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#10b981', fontSize: '11px', fontWeight: 600, marginBottom: '6px' }} data-testid={`relinked-by-${post._id}`}>
                  <Share2 size={11} />
                  <span>
                    Re-linked by{' '}
                    <button
                      type="button"
                      onClick={() => onSelectAuthor && onSelectAuthor(post.relinkedBy)}
                      style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', fontWeight: 700, font: 'inherit', cursor: onSelectAuthor ? 'pointer' : 'default', textDecoration: onSelectAuthor ? 'underline' : 'none' }}
                    >
                      {post.relinkedBy.fullName}
                    </button>
                  </span>
                </div>
              )}

              {/* Author Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => onSelectAuthor && post.author && onSelectAuthor(post.author)}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '13px',
                      fontWeight: 700,
                      border: 'none',
                      padding: 0,
                      cursor: onSelectAuthor ? 'pointer' : 'default'
                    }}
                    aria-label={post.author?.fullName ? `View ${post.author.fullName}'s profile` : 'Author avatar'}
                  >
                    {getInitials(post.author?.fullName)}
                  </button>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => onSelectAuthor && post.author && onSelectAuthor(post.author)}
                        style={{
                          fontSize: '13px',
                          fontWeight: 700,
                          color: 'var(--text-main)',
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: onSelectAuthor ? 'pointer' : 'default'
                        }}
                      >
                        {post.author?.fullName}
                      </button>
                      {post.author?.verificationStatus === 'verified' && (
                        <span title="Verified Pharmacy Student" style={{ display: 'inline-flex' }}>
                          <CheckCircle2 size={13} color="var(--success)" />
                        </span>
                      )}
                      <span style={{ fontSize: '10px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', padding: '1px 6px', borderRadius: '10px', fontWeight: 600 }}>
                        {post.author?.level || post.level}
                      </span>
                      {post.author?.department && (
                        <span style={{ fontSize: '10px', background: 'var(--surface-subtle)', color: 'var(--text-muted)', padding: '1px 6px', borderRadius: '10px' }}>
                          {post.author.department}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {formatDate(post.createdAt)}
                      {post.isEdited && <span style={{ marginLeft: '4px', fontStyle: 'italic' }}>(edited)</span>}
                    </div>
                  </div>
                </div>

                {/* Badges & Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '11px', background: 'var(--surface-muted)', border: '1px solid var(--border)', padding: '2px 8px', borderRadius: '12px', fontWeight: 500, color: 'var(--text-muted)' }}>
                    {post.category}
                  </span>

                  {post.courseCode && (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPostId && onClearSelectedPost) onClearSelectedPost();
                        if (activeView === 'bookmarks') setActiveView('feed');
                        setCourseFilter(post.courseCode);
                      }}
                      title={`Filter feed by ${post.courseCode}`}
                      style={{ fontSize: '11px', background: 'var(--purple-bg)', color: 'var(--purple-text)', border: '1px solid var(--border)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}
                      data-testid={`course-badge-${post._id}`}
                    >
                      {post.courseCode}
                    </button>
                  )}

                  {/* Pin toggle for privileged users */}
                  {canPin && (
                    <button
                      onClick={() => handleTogglePin(post._id)}
                      title={post.isPinned ? 'Unpin' : 'Pin Announcement'}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: post.isPinned ? 'var(--accent)' : 'var(--text-muted)', padding: '2px' }}
                      data-testid={`pin-btn-${post._id}`}
                    >
                      <Pin size={14} fill={post.isPinned ? 'currentColor' : 'none'} />
                    </button>
                  )}

                  {/* Report content violation for non-author students */}
                  {!post.isAuthor && (
                    <button
                      onClick={() => setReportingTarget({ contentType: 'post', contentId: post._id })}
                      title="Report violation"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                      data-testid={`report-post-${post._id}`}
                    >
                      <Flag size={13} />
                    </button>
                  )}

                  {/* Edit/Delete for author or admin */}
                  {(post.isAuthor || user?.role === 'admin') && (
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        onClick={() => handleStartEdit(post)}
                        title="Edit post"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                        data-testid={`edit-post-${post._id}`}
                      >
                        <Edit2 size={13} />
                      </button>
                      {confirmDeletePostId === post._id ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeletePostId(null);
                              handleDeletePost(post._id);
                            }}
                            style={{ background: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', fontWeight: 600, padding: '2px 6px' }}
                            data-testid={`confirm-delete-post-${post._id}`}
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(null)}
                            style={{ background: 'var(--surface-muted)', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', padding: '2px 6px' }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const isStaff = Boolean(user?.isSuperAdmin || ['admin', 'moderator'].includes(user?.role));
                            if (isStaff && !post.isAuthor) {
                              setAdminDeleteTarget(post);
                            } else {
                              setConfirmDeletePostId(post._id);
                            }
                          }}
                          title={!post.isAuthor ? 'Remove student post & notify author' : 'Delete post'}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '2px' }}
                          data-testid={`delete-post-${post._id}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Title if present */}
              {post.title ? (
                <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                  {post.title}
                </h3>
              ) : null}

              {/* Post Content (clickable like Twitter/X to open thread & record honest view) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  trackHonestPostView(post._id);
                  if (!expandedComments[post._id]) handleToggleComments(post._id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    trackHonestPostView(post._id);
                    if (!expandedComments[post._id]) handleToggleComments(post._id);
                  }
                }}
                style={{ fontSize: '13.5px', lineHeight: 1.5, color: 'var(--text-main)', marginBottom: '10px', whiteSpace: 'pre-wrap', cursor: 'pointer' }}
              >
                {renderContentWithHashtags(post.content)}
              </div>

              {/* Inline Photo & Video Media */}
              {Array.isArray(post.media) && post.media.length > 0 && (
                <div className="x-post-media-grid" style={{ marginBottom: '10px' }}>
                  {post.media.slice(0, 4).map((m, idx) =>
                    m.type === 'video' ? (
                      <video
                        key={idx}
                        src={m.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="x-post-media-item"
                        onPlay={() => trackHonestPostView(post._id)}
                      />
                    ) : (
                      <img
                        key={idx}
                        src={m.url}
                        alt={m.name || 'Post attachment'}
                        className="x-post-media-item"
                        style={{ cursor: 'zoom-in' }}
                        onClick={() => {
                          trackHonestPostView(post._id);
                          setLightboxMedia(m);
                        }}
                      />
                    )
                  )}
                </div>
              )}

              {/* Hashtags */}
              {post.tags && post.tags.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  {post.tags.map((tag, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (activeView === 'bookmarks') setActiveView('feed');
                        setActiveTag(tag);
                      }}
                      style={{
                        background: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                        color: 'var(--primary)',
                        fontSize: '11px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                      data-testid={`tag-${tag}`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Engagement Interaction Toolbar (EPIC-009) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', borderTop: '1px solid var(--border)', paddingTop: '8px', fontSize: '12px', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                {/* Like Button */}
                <button
                  onClick={() => handleToggleLike(post._id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    cursor: isVerified ? 'pointer' : 'not-allowed',
                    color: post.hasLiked ? '#ef4444' : 'var(--text-muted)',
                    fontWeight: post.hasLiked ? 600 : 400,
                    fontSize: '12px',
                    padding: '2px 4px',
                    borderRadius: '4px'
                  }}
                  data-testid={`like-btn-${post._id}`}
                  title={isVerified ? (post.hasLiked ? 'Unlike' : 'Like (+1 rep to author)') : 'Verification required to like'}
                >
                  <Heart size={14} fill={post.hasLiked ? '#ef4444' : 'none'} color={post.hasLiked ? '#ef4444' : 'currentColor'} />
                  <span>{post.likesCount || 0}</span>
                </button>

                {/* Clickable replies toggle button */}
                <button
                  onClick={() => handleToggleComments(post._id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: expandedComments[post._id] ? 'var(--primary)' : 'var(--text-muted)',
                    fontWeight: expandedComments[post._id] ? 600 : 400,
                    fontSize: '12px',
                    padding: '2px 4px',
                    borderRadius: '4px'
                  }}
                  data-testid={`toggle-comments-${post._id}`}
                >
                  <MessageSquare size={14} />
                  <span>{post.repliesCount || 0} replies</span>
                </button>

                {/* Re-Link Button */}
                <button
                  onClick={() => handleToggleReLink(post._id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    cursor: isVerified ? 'pointer' : 'not-allowed',
                    color: post.hasReLinked ? '#10b981' : 'var(--text-muted)',
                    fontWeight: post.hasReLinked ? 600 : 400,
                    fontSize: '12px',
                    padding: '2px 4px',
                    borderRadius: '4px'
                  }}
                  data-testid={`relink-btn-${post._id}`}
                  title={isVerified ? (post.hasReLinked ? 'Undo Re-Link' : 'Re-Link to Network (+1 rep)') : 'Verification required to re-link'}
                >
                  <Share2 size={14} color={post.hasReLinked ? '#10b981' : 'currentColor'} />
                  <span>{post.reLinksCount || 0}</span>
                </button>

                {/* Bookmark Button */}
                <button
                  onClick={() => handleToggleBookmark(post._id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: post.hasBookmarked ? 'var(--primary)' : 'var(--text-muted)',
                    fontWeight: post.hasBookmarked ? 600 : 400,
                    fontSize: '12px',
                    padding: '2px 4px',
                    borderRadius: '4px'
                  }}
                  data-testid={`bookmark-btn-${post._id}`}
                  title={post.hasBookmarked ? 'Remove Bookmark' : 'Save Bookmark'}
                >
                  <Bookmark size={14} fill={post.hasBookmarked ? 'var(--primary)' : 'none'} color={post.hasBookmarked ? 'var(--primary)' : 'currentColor'} />
                  <span>{post.hasBookmarked ? 'Saved' : 'Bookmark'}</span>
                </button>

                {/* Copy Link Button */}
                <button
                  type="button"
                  onClick={() => handleCopyPostLink(post._id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: copiedPostId === post._id ? 'var(--success)' : 'var(--text-muted)',
                    fontWeight: copiedPostId === post._id ? 600 : 400,
                    fontSize: '12px',
                    padding: '2px 4px',
                    borderRadius: '4px'
                  }}
                  data-testid={`copy-link-btn-${post._id}`}
                  title="Copy link to post"
                >
                  <Link2 size={14} />
                  <span>{copiedPostId === post._id ? 'Copied' : 'Link'}</span>
                </button>

                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
                  <Eye size={13} /> {post.viewsCount || 0} views
                </span>
              </div>

              {/* Threaded Comments & Discussions Section (EPIC-008 & EPIC-009) */}
              {expandedComments[post._id] && (
                <div
                  style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--border)'
                  }}
                  data-testid={`comments-section-${post._id}`}
                >
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px' }}>
                    Discussions & Peer Answers
                  </div>

                  {loadingComments[post._id] ? (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', padding: '8px 0' }} data-testid={`comments-loading-${post._id}`}>
                      Loading replies...
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                      {(!commentsByPost[post._id] || commentsByPost[post._id].length === 0) ? (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                          No comments yet. Start the conversation!
                        </div>
                      ) : (
                        (() => {
                          const { roots, childrenByParent } = buildCommentTree(commentsByPost[post._id]);
                          const renderCommentNode = (comment, depth = 0) => {
                            const canModify = !comment.isDeleted && (
                              comment.isAuthor ||
                              (comment.author && comment.author._id === user?._id) ||
                              user?.role === 'admin'
                            );
                            const canDelete = canModify || (!comment.isDeleted && user?.role === 'moderator');
                            const isEditingThis = editingComment && editingComment.postId === post._id && editingComment.commentId === comment._id;
                            const children = childrenByParent.get(String(comment._id)) || [];
                            const indentPx = Math.min(depth, 3) * 18;

                            return (
                              <div key={comment._id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div
                                  style={{
                                    marginLeft: indentPx ? `${indentPx}px` : 0,
                                    background: 'var(--surface-muted)',
                                    border: '1px solid var(--border)',
                                    borderLeft: depth > 0 ? '2px solid var(--primary)' : '1px solid var(--border)',
                                    borderRadius: '8px',
                                    padding: '8px 12px',
                                    fontSize: '12px'
                                  }}
                                  data-testid={`comment-card-${comment._id}`}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '6px', flexWrap: 'wrap' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                      {depth > 0 && <CornerDownRight size={11} color="var(--text-muted)" />}
                                      <button
                                        type="button"
                                        onClick={() => onSelectAuthor && comment.author && !comment.isDeleted && onSelectAuthor(comment.author)}
                                        style={{ fontWeight: 600, color: 'var(--text-main)', background: 'none', border: 'none', padding: 0, cursor: onSelectAuthor && !comment.isDeleted ? 'pointer' : 'default', fontSize: '12px' }}
                                      >
                                        {comment.author?.fullName || (comment.isDeleted ? 'Deleted User' : 'Unknown')}
                                      </button>
                                      {comment.author?.verificationStatus === 'verified' && (
                                        <CheckCircle2 size={11} color="var(--success)" />
                                      )}
                                      {comment.author?.level && (
                                        <span style={{ fontSize: '9px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', padding: '1px 4px', borderRadius: '4px' }}>
                                          {comment.author.level}
                                        </span>
                                      )}
                                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                        {formatDate(comment.createdAt)}
                                      </span>
                                      {comment.isEdited && (
                                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                          (edited)
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      {/* Comment Like button */}
                                      {!comment.isDeleted && (
                                        <button
                                          type="button"
                                          onClick={() => handleToggleCommentLike(post._id, comment._id)}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '3px',
                                            background: 'none',
                                            border: 'none',
                                            cursor: isVerified ? 'pointer' : 'not-allowed',
                                            color: comment.hasLiked ? '#ef4444' : 'var(--text-muted)',
                                            fontSize: '11px',
                                            padding: '1px 3px'
                                          }}
                                          data-testid={`like-comment-${comment._id}`}
                                          title="Like comment (+1 rep)"
                                        >
                                          <Heart size={11} fill={comment.hasLiked ? '#ef4444' : 'none'} color={comment.hasLiked ? '#ef4444' : 'currentColor'} />
                                          <span>{comment.likesCount || 0}</span>
                                        </button>
                                      )}

                                      {/* Reply to comment button */}
                                      {!comment.isDeleted && isVerified && (
                                        <button
                                          type="button"
                                          onClick={() => setReplyingToByPost((prev) => ({ ...prev, [post._id]: comment }))}
                                          title="Reply to this comment"
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '11px', padding: '1px 3px', display: 'flex', alignItems: 'center', gap: '2px' }}
                                          data-testid={`reply-comment-${comment._id}`}
                                        >
                                          <CornerDownRight size={11} />
                                          <span>Reply</span>
                                        </button>
                                      )}

                                      {/* Edit comment button */}
                                      {canModify && !isEditingThis && (
                                        <button
                                          type="button"
                                          onClick={() => setEditingComment({ postId: post._id, commentId: comment._id, content: comment.content || '' })}
                                          title="Edit reply"
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                                          data-testid={`edit-comment-${comment._id}`}
                                        >
                                          <Edit2 size={11} />
                                        </button>
                                      )}

                                      {/* Report comment button */}
                                      {!comment.isDeleted && !(comment.isAuthor || (comment.author && comment.author._id === user?._id)) && (
                                        <button
                                          type="button"
                                          onClick={() => setReportingTarget({ contentType: 'comment', contentId: comment._id })}
                                          title="Report comment"
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                                          data-testid={`report-comment-${comment._id}`}
                                        >
                                          <Flag size={11} />
                                        </button>
                                      )}

                                      {/* Delete button if authorized and not already deleted */}
                                      {canDelete && (
                                        confirmDeleteCommentId === comment._id ? (
                                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setConfirmDeleteCommentId(null);
                                                handleDeleteComment(post._id, comment._id);
                                              }}
                                              style={{ background: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', fontWeight: 600, padding: '1px 5px' }}
                                              data-testid={`confirm-delete-comment-${comment._id}`}
                                            >
                                              Delete
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteCommentId(null)}
                                              style={{ background: 'var(--surface-muted)', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', padding: '1px 5px' }}
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteCommentId(comment._id)}
                                            title="Delete reply"
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '2px' }}
                                            data-testid={`delete-comment-${comment._id}`}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        )
                                      )}
                                    </div>
                                  </div>

                                  {isEditingThis ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                                      <textarea
                                        rows={2}
                                        maxLength={1000}
                                        value={editingComment.content}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setEditingComment((prev) => (prev ? { ...prev, content: val } : prev));
                                        }}
                                        style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', resize: 'vertical' }}
                                        data-testid={`edit-comment-input-${comment._id}`}
                                      />
                                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                        <button
                                          type="button"
                                          onClick={() => setEditingComment(null)}
                                          className="btn-secondary"
                                          style={{ padding: '4px 10px', fontSize: '11px' }}
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingCommentEdit || !editingComment.content.trim()}
                                          onClick={() => handleSaveCommentEdit(post._id, comment._id)}
                                          className="btn-primary"
                                          style={{ padding: '4px 10px', fontSize: '11px' }}
                                          data-testid={`save-comment-edit-${comment._id}`}
                                        >
                                          {savingCommentEdit ? 'Saving...' : 'Save'}
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div style={{ color: comment.isDeleted ? 'var(--text-muted)' : 'var(--text-main)', fontStyle: comment.isDeleted ? 'italic' : 'normal', whiteSpace: 'pre-wrap' }}>
                                      {comment.isDeleted ? comment.content : renderContentWithHashtags(comment.content)}
                                    </div>
                                  )}
                                </div>
                                {children.map((child) => renderCommentNode(child, depth + 1))}
                              </div>
                            );
                          };
                          return roots.map((root) => renderCommentNode(root, 0));
                        })()
                      )}
                    </div>
                  )}

                  {/* Add comment form */}
                  {isVerified ? (
                    <form onSubmit={(e) => handleAddComment(post._id, e)} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {replyingToByPost[post._id] && (
                        <div
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: 'var(--primary)', background: 'var(--indigo-bg)', padding: '4px 8px', borderRadius: '6px' }}
                          data-testid={`replying-to-banner-${post._id}`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <CornerDownRight size={11} />
                            Replying to <strong>{replyingToByPost[post._id].author?.fullName || 'comment'}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setReplyingToByPost((prev) => ({ ...prev, [post._id]: null }))}
                            aria-label="Cancel reply"
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', padding: 0 }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          placeholder={replyingToByPost[post._id] ? 'Write your reply...' : 'Write a comment or academic answer...'}
                          value={commentInputs[post._id] || ''}
                          onChange={(e) => setCommentInputs({ ...commentInputs, [post._id]: e.target.value })}
                          maxLength={1000}
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            fontSize: '12px',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'var(--input-bg)',
                            color: 'var(--text-main)'
                          }}
                          data-testid={`comment-input-${post._id}`}
                        />
                        <button
                          type="submit"
                          disabled={submittingComment[post._id] || !(commentInputs[post._id] || '').trim()}
                          className="submit-button"
                          style={{ padding: '6px 12px', margin: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                          data-testid={`submit-comment-btn-${post._id}`}
                        >
                          <Send size={12} />
                          {submittingComment[post._id] ? 'Posting...' : 'Reply (+2 pts)'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ fontSize: '11px', color: 'var(--warn-text)', background: 'var(--warn-bg)', border: '1px solid var(--warn-border)', padding: '6px 10px', borderRadius: '6px' }} data-testid={`comment-unverified-prompt-${post._id}`}>
                      <ShieldCheck size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
                      Verified students only can participate in discussions.
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {!selectedPostId && activeView === 'bookmarks' && posts.length > bookmarksVisibleCount && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '12px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setBookmarksVisibleCount((c) => c + 10)}
                data-testid="load-more-bookmarks-btn"
              >
                Load More Bookmarks ({posts.length - bookmarksVisibleCount} left)
              </button>
            </div>
          )}
          {!selectedPostId && activeView !== 'bookmarks' && page < totalPages && (
            <div style={{ textAlign: 'center', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => loadFeed({ page: page + 1, append: true })}
                disabled={loadingMore}
                className="btn-secondary"
                style={{ padding: '7px 16px', fontSize: '12.5px', borderRadius: '8px' }}
                data-testid="load-more-posts-btn"
              >
                {loadingMore ? 'Loading more...' : 'Load more posts'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Report Modal (EPIC-017: supports both posts and comments) */}
      {reportingTarget && (
        <ReportModal
          isOpen={Boolean(reportingTarget)}
          onClose={() => setReportingTarget(null)}
          contentType={reportingTarget.contentType}
          contentId={reportingTarget.contentId}
          token={token}
          user={user}
        />
      )}

      {/* Edit Post Modal (full metadata editing) */}
      {editingPost && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingPost(null);
              setEditError('');
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--backdrop)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px'
          }}
          data-testid="edit-modal"
        >
          <div style={{ background: 'var(--surface)', color: 'var(--text-main)', border: '1px solid var(--border)', borderRadius: '12px', padding: '18px', width: '100%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0 }}>Edit Post</h3>
              <button
                type="button"
                onClick={() => {
                  setEditingPost(null);
                  setEditError('');
                }}
                aria-label="Close edit dialog"
                className="btn-icon-close"
              >
                <X size={16} />
              </button>
            </div>
            {editError && (
              <div className="alert-box error" data-testid="edit-modal-error" style={{ marginBottom: '10px', fontSize: '12px' }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>{editError}</span>
              </div>
            )}
            <input
              type="text"
              placeholder="Post title (optional)"
              value={editForm.title}
              onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))}
              maxLength={150}
              style={{ width: '100%', padding: '8px', fontSize: '13px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', marginBottom: '8px' }}
              data-testid="edit-title-input"
            />
            <textarea
              value={editContent}
              onChange={(e) => {
                setEditContent(e.target.value);
                if (editError) setEditError('');
              }}
              rows={5}
              maxLength={3000}
              style={{ width: '100%', padding: '8px', fontSize: '13px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', resize: 'vertical', marginBottom: '8px' }}
              data-testid="edit-content-textarea"
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginBottom: '8px' }}>
              <select
                value={editForm.category}
                onChange={(e) => setEditForm((prev) => ({ ...prev, category: e.target.value }))}
                style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="edit-category-select"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select
                value={editForm.level}
                onChange={(e) => setEditForm((prev) => ({ ...prev, level: e.target.value }))}
                style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="edit-level-select"
              >
                {AUDIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
              <select
                value={editForm.department}
                onChange={(e) => setEditForm((prev) => ({ ...prev, department: e.target.value }))}
                style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="edit-dept-select"
              >
                <option value="">All Departments</option>
                {DEPARTMENTS.filter((d) => d.code !== 'all').map((d) => (
                  <option key={d.code} value={d.code}>{d.code} - {d.name}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Course e.g. PCH 301"
                value={editForm.courseCode}
                onChange={(e) => setEditForm((prev) => ({ ...prev, courseCode: e.target.value }))}
                style={{ width: '100%', padding: '6px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)' }}
                data-testid="edit-course-input"
              />
            </div>
            <input
              type="text"
              placeholder="Tags separated by commas"
              value={editForm.tags}
              onChange={(e) => setEditForm((prev) => ({ ...prev, tags: e.target.value }))}
              style={{ width: '100%', padding: '6px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', marginBottom: '10px' }}
              data-testid="edit-tags-input"
            />
            {editMedia.length > 0 && (
              <div className="x-post-media-grid" style={{ marginBottom: '10px' }}>
                {editMedia.map((m, idx) => (
                  <div key={idx} style={{ position: 'relative' }}>
                    {m.type === 'video' ? (
                      <video src={m.url} controls playsInline preload="metadata" className="x-post-media-item" />
                    ) : (
                      <img src={m.url} alt={m.name || 'Post media'} className="x-post-media-item" />
                    )}
                    <button
                      type="button"
                      onClick={() => setEditMedia((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove media"
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        background: 'rgba(15,23,42,0.72)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '999px',
                        width: '22px',
                        height: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ marginBottom: '10px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => editMediaInputRef.current?.click()}
                disabled={uploadingEditMedia || editMedia.length >= 4}
                data-testid="edit-attach-media-btn"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <ImageIcon size={14} /> <Film size={14} /> {uploadingEditMedia ? 'Adding...' : 'Add Photo / Video'}
              </button>
              <input
                ref={editMediaInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handlePickEditMedia}
                style={{ display: 'none' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {editContent.trim().length < 3 ? 'Minimum 3 characters required' : `${editContent.trim().length}/3000`}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPost(null);
                    setEditError('');
                  }}
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={savingEdit || editContent.trim().length < 3}
                  className="submit-button"
                  style={{ padding: '6px 16px', margin: 0, fontSize: '12px' }}
                  data-testid="save-edit-btn"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {lightboxMedia && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen photo preview"
          data-testid="feed-image-lightbox"
          onClick={() => setLightboxMedia(null)}
          style={{ zIndex: 1200, background: 'rgba(15, 23, 42, 0.92)' }}
        >
          <button
            type="button"
            onClick={() => setLightboxMedia(null)}
            aria-label="Close photo preview"
            style={{
              position: 'fixed',
              top: '16px',
              right: '16px',
              width: '36px',
              height: '36px',
              borderRadius: '999px',
              border: 'none',
              background: 'rgba(255,255,255,0.18)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={20} />
          </button>
          <img
            src={lightboxMedia.url}
            alt={lightboxMedia.name || 'Full size preview'}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '94vw', maxHeight: '88vh', borderRadius: '10px', objectFit: 'contain' }}
          />
        </div>
      )}

      <DeletePostModal
        isOpen={Boolean(adminDeleteTarget)}
        postTitle={adminDeleteTarget?.title || adminDeleteTarget?.content || ''}
        deleting={adminDeleting}
        onClose={() => setAdminDeleteTarget(null)}
        onConfirm={handleConfirmAdminDelete}
      />
    </div>
  );
}
