import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageCircle,
  Search,
  Send,
  Paperclip,
  Image as ImageIcon,
  Film,
  FileText,
  Trash2,
  Palette,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  X,
  Plus,
  Loader2,
  AlertCircle,
  Edit3,
  Flag
} from 'lucide-react';
import ReportModal from './ReportModal';
import {
  fetchConversations,
  startConversation,
  fetchChatMessages,
  sendChatMessage,
  editChatMessage,
  sendTypingPing,
  updateChatWallpaper,
  deleteChatMessage,
  deleteChatConversation
} from '../api/chat';
import { listStudentDirectory } from '../api/profile';
import { processChatAttachmentFile, formatFileSize } from '../utils/mediaUpload';

const WALLPAPER_THEMES = [
  { id: 'default', label: 'Clean', bg: 'var(--bg-main)' },
  { id: 'emerald', label: 'Emerald', bg: 'linear-gradient(160deg, rgba(16,185,129,0.14), rgba(5,150,105,0.06))' },
  { id: 'ocean', label: 'Ocean', bg: 'linear-gradient(160deg, rgba(59,130,246,0.16), rgba(14,165,233,0.06))' },
  { id: 'sunset', label: 'Sunset', bg: 'linear-gradient(160deg, rgba(249,115,22,0.15), rgba(236,72,153,0.08))' },
  { id: 'lavender', label: 'Lavender', bg: 'linear-gradient(160deg, rgba(139,92,246,0.16), rgba(168,85,247,0.06))' },
  { id: 'midnight', label: 'Midnight', bg: 'linear-gradient(160deg, rgba(15,23,42,0.92), rgba(30,41,59,0.88))' },
  { id: 'paper', label: 'Warm Paper', bg: 'linear-gradient(160deg, rgba(245,240,230,0.9), rgba(235,228,215,0.8))' }
];

function getWallpaperStyle(wallpaper) {
  if (!wallpaper) return {};
  if (wallpaper.type === 'image' && wallpaper.value) {
    return {
      backgroundImage: `linear-gradient(rgba(0,0,0,0.22), rgba(0,0,0,0.22)), url("${wallpaper.value}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    };
  }
  const found = WALLPAPER_THEMES.find((t) => t.id === wallpaper.value);
  return found ? { background: found.bg } : {};
}

function formatTime(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatPresence(peer) {
  if (!peer) return '';
  if (peer.isOnline) return 'Online';
  if (!peer.lastActiveAt) return 'Offline';
  const mins = Math.max(1, Math.floor((Date.now() - new Date(peer.lastActiveAt).getTime()) / 60000));
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last seen ${hrs}h ago`;
  return `Last seen ${new Date(peer.lastActiveAt).toLocaleDateString()}`;
}

export default function MessagesSection({
  user,
  token,
  initialPeer,
  onClearInitialPeer,
  onUnreadChange,
  onSelectPeer
}) {
  const meId = String(user?._id || '');
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [activePeer, setActivePeer] = useState(null);
  const [wallpaper, setWallpaper] = useState({ type: 'theme', value: 'default' });
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [peerSearch, setPeerSearch] = useState('');
  const [peerResults, setPeerResults] = useState([]);
  const [showWallpaperPicker, setShowWallpaperPicker] = useState(false);
  const [zoomMedia, setZoomMedia] = useState(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [reportMsgId, setReportMsgId] = useState(null);
  const [error, setError] = useState('');
  const typingTimerRef = useRef(0);
  const fileInputRef = useRef(null);
  const wallpaperInputRef = useRef(null);
  const bottomRef = useRef(null);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!token) return;
    if (!silent) setLoadingList(true);
    try {
      const data = await fetchConversations({ token });
      const list = data.conversations || [];
      setConversations(list);
      if (onUnreadChange) {
        const totalUnread = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        onUnreadChange(totalUnread);
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Could not load conversations.');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [token, onUnreadChange]);

  const loadMessages = useCallback(async (convId, { silent = false } = {}) => {
    if (!token || !convId) return;
    if (!silent) setLoadingMsgs(true);
    try {
      const data = await fetchChatMessages(convId, { token });
      setMessages(data.messages || []);
      if (data.peer) setActivePeer(data.peer);
      setPeerTyping(Boolean(data.peerTyping));
      if (data.wallpaper) setWallpaper(data.wallpaper);
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to load messages.');
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  }, [token]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Auto-open chat if user clicked "Message" from someone's profile
  useEffect(() => {
    if (!initialPeer?._id || !token) return;
    (async () => {
      try {
        const data = await startConversation(initialPeer._id, { token });
        if (data.conversation) {
          setActiveConvId(data.conversation._id);
          setActivePeer(data.conversation.peer);
          setWallpaper(data.conversation.wallpaper || { type: 'theme', value: 'default' });
          await loadMessages(data.conversation._id);
          loadConversations({ silent: true });
        }
      } catch (err) {
        setError(err.message || 'Could not start chat with this user.');
      } finally {
        if (onClearInitialPeer) onClearInitialPeer();
      }
    })();
  }, [initialPeer, token]);

  // Poll active conversation & inbox smoothly every 5s when tab is visible
  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadConversations({ silent: true });
      if (activeConvId) loadMessages(activeConvId, { silent: true });
    }, 5000);
    return () => clearInterval(timer);
  }, [token, activeConvId, loadConversations, loadMessages]);

  useEffect(() => {
    if (bottomRef.current && typeof bottomRef.current.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeConvId]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (activeConvId) {
      document.body.classList.add('dm-fullscreen-open');
    } else {
      document.body.classList.remove('dm-fullscreen-open');
    }
    return () => {
      document.body.classList.remove('dm-fullscreen-open');
    };
  }, [activeConvId]);

  useEffect(() => {
    if (!showNewChat || !token) return;
    const timer = setTimeout(() => {
      listStudentDirectory(token, { search: peerSearch.trim(), limit: 15 })
        .then((data) => {
          const list = (data.students || []).filter((s) => String(s._id) !== meId);
          setPeerResults(list);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [showNewChat, peerSearch, token, meId]);

  const handleOpenConversation = (conv) => {
    setError('');
    setShowWallpaperPicker(false);
    setActiveConvId(conv._id);
    setActivePeer(conv.peer);
    setWallpaper(conv.wallpaper || { type: 'theme', value: 'default' });
    loadMessages(conv._id);
  };

  const handleStartWithPeer = async (peer) => {
    setError('');
    try {
      const data = await startConversation(peer._id, { token });
      setShowNewChat(false);
      setPeerSearch('');
      setActiveConvId(data.conversation._id);
      setActivePeer(data.conversation.peer);
      setWallpaper(data.conversation.wallpaper || { type: 'theme', value: 'default' });
      await loadMessages(data.conversation._id);
      loadConversations({ silent: true });
    } catch (err) {
      setError(err.message || 'Unable to message this student.');
    }
  };

  const handlePickAttachment = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const processed = await processChatAttachmentFile(file);
      setAttachment(processed);
    } catch (err) {
      setError(err.message || 'Could not attach file.');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeConvId || sending || (!text.trim() && !attachment)) return;
    setSending(true);
    setError('');
    try {
      if (editingMsgId) {
        const data = await editChatMessage(editingMsgId, text.trim(), { token });
        setMessages((prev) => prev.map((m) => (m._id === editingMsgId ? data.message : m)));
        setEditingMsgId(null);
        setText('');
        loadConversations({ silent: true });
      } else {
        const data = await sendChatMessage(activeConvId, { text: text.trim(), attachment }, { token });
        setMessages((prev) => [...prev, data.message]);
        setText('');
        setAttachment(null);
        sendTypingPing(activeConvId, false, { token });
        loadConversations({ silent: true });
      }
    } catch (err) {
      setError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSelectWallpaperTheme = async (themeId) => {
    if (!activeConvId) return;
    try {
      const data = await updateChatWallpaper(activeConvId, { type: 'theme', value: themeId }, { token });
      setWallpaper(data.wallpaper);
      setShowWallpaperPicker(false);
    } catch (err) {
      setError(err.message || 'Could not update wallpaper.');
    }
  };

  const handleUploadWallpaper = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConvId) return;
    try {
      const processed = await processChatAttachmentFile(file);
      if (processed.kind !== 'image') {
        setError('Wallpaper must be an image file.');
        return;
      }
      const data = await updateChatWallpaper(activeConvId, { type: 'image', value: processed.url }, { token });
      setWallpaper(data.wallpaper);
      setShowWallpaperPicker(false);
    } catch (err) {
      setError(err.message || 'Could not upload wallpaper image.');
    }
  };

  const handleDeleteMsg = async (msgId, scope) => {
    try {
      await deleteChatMessage(msgId, scope, { token });
      if (scope === 'everyone') {
        setMessages((prev) =>
          prev.map((m) => (m._id === msgId ? { ...m, isDeletedForEveryone: true, text: '', attachment: null } : m))
        );
      } else {
        setMessages((prev) => prev.filter((m) => m._id !== msgId));
      }
      loadConversations({ silent: true });
    } catch (err) {
      setError(err.message || 'Could not delete message.');
    }
  };

  const handleDeleteChat = async () => {
    if (!activeConvId) return;
    try {
      await deleteChatConversation(activeConvId, { token });
      setConversations((prev) => prev.filter((c) => c._id !== activeConvId));
      setActiveConvId(null);
      setActivePeer(null);
      setMessages([]);
    } catch (err) {
      setError(err.message || 'Could not delete chat.');
    }
  };

  const filteredConvs = conversations.filter((c) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (c.peer?.fullName || '').toLowerCase().includes(q) || (c.lastMessageText || '').toLowerCase().includes(q);
  });

  return (
    <div className={`dm-shell ${activeConvId ? 'has-active' : ''}`} data-testid="messages-section">
      {/* LEFT: Inbox List */}
      <aside className="dm-sidebar">
        <div className="dm-sidebar-head">
          <h2>Messages</h2>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => setShowNewChat((v) => !v)}
            data-testid="new-chat-btn"
          >
            <Plus size={14} /> New
          </button>
        </div>

        <div className="dm-search-wrap">
          <Search size={14} />
          <input
            type="search"
            placeholder="Search conversations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {showNewChat && (
          <div className="dm-new-chat-panel">
            <div className="dm-new-chat-head">
              <strong>Start a chat</strong>
              <button type="button" className="btn-icon-close" onClick={() => setShowNewChat(false)}>
                <X size={14} />
              </button>
            </div>
            <input
              type="text"
              placeholder="Search Pharmacy students..."
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
              className="dm-peer-input"
            />
            <div className="dm-peer-results">
              {peerResults.length === 0 ? (
                <div className="dm-empty-small">No matching students found.</div>
              ) : (
                peerResults.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    className="dm-peer-row"
                    onClick={() => handleStartWithPeer(p)}
                  >
                    <span className="dm-avatar-sm">
                      {p.avatar ? <img src={p.avatar} alt="" /> : (p.fullName || 'S').charAt(0).toUpperCase()}
                      {p.isOnline && <span className="dm-online-dot-sm" />}
                    </span>
                    <span className="dm-peer-text">
                      <strong>{p.fullName}</strong>
                      <small>{p.level}{p.department ? ` · ${p.department}` : ''}</small>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="dm-conv-list">
          {loadingList ? (
            <div className="support-empty"><Loader2 size={16} className="admin-spin" /> Loading...</div>
          ) : filteredConvs.length === 0 ? (
            <div className="dm-empty-state">
              <MessageCircle size={28} style={{ opacity: 0.4 }} />
              <p>No messages yet. Tap <strong>New</strong> to chat with a Pharmacy classmate!</p>
            </div>
          ) : (
            filteredConvs.map((conv) => (
              <button
                key={conv._id}
                type="button"
                className={`dm-conv-item ${activeConvId === conv._id ? 'active' : ''}`}
                onClick={() => handleOpenConversation(conv)}
              >
                <span className="dm-avatar">
                  {conv.peer?.avatar ? (
                    <img src={conv.peer.avatar} alt={conv.peer.fullName} />
                  ) : (
                    (conv.peer?.fullName || 'S').charAt(0).toUpperCase()
                  )}
                  {conv.peer?.isOnline && <span className="dm-online-dot" />}
                </span>
                <span className="dm-conv-meta">
                  <span className="dm-conv-top">
                    <strong>{conv.peer?.fullName}</strong>
                    <small>{formatTime(conv.lastMessageAt)}</small>
                  </span>
                  <span className="dm-conv-bottom">
                    <span className="dm-conv-snippet">{conv.lastMessageText || 'Say hello!'}</span>
                    {conv.unreadCount > 0 && <span className="dm-unread-pill">{conv.unreadCount}</span>}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* RIGHT: Active Thread */}
      <section className="dm-thread-pane">
        {!activeConvId ? (
          <div className="dm-empty-thread">
            <MessageCircle size={40} style={{ opacity: 0.35 }} />
            <h3>Your BD-Pharm Messages</h3>
            <p>Send private texts, photos, videos, and study files with read receipts and custom wallpapers.</p>
            <button type="button" className="btn-primary btn-sm" onClick={() => setShowNewChat(true)}>
              Start a Conversation
            </button>
          </div>
        ) : (
          <>
            <header className="dm-thread-head">
              <div className="dm-thread-peer">
                <button
                  type="button"
                  className="dm-back-btn"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Back to inbox"
                >
                  <ArrowLeft size={18} />
                </button>
                <button
                  type="button"
                  className="dm-peer-header-btn"
                  onClick={() => onSelectPeer && activePeer && onSelectPeer(activePeer)}
                >
                  <span className="dm-avatar-sm">
                    {activePeer?.avatar ? (
                      <img src={activePeer.avatar} alt="" />
                    ) : (
                      (activePeer?.fullName || 'S').charAt(0).toUpperCase()
                    )}
                    {activePeer?.isOnline && <span className="dm-online-dot-sm" />}
                  </span>
                  <span>
                    <strong>{activePeer?.fullName || 'Student'}</strong>
                    <small style={{ color: peerTyping || activePeer?.isOnline ? 'var(--success, #16a34a)' : 'var(--text-muted)' }}>
                      {peerTyping ? 'typing...' : formatPresence(activePeer)}
                    </small>
                  </span>
                </button>
              </div>
              <div className="dm-thread-tools">
                <button
                  type="button"
                  className="btn-icon-close"
                  onClick={() => {
                    setShowThreadSearch((v) => !v);
                    setThreadSearch('');
                  }}
                  title="Search in conversation"
                  aria-label="Search in conversation"
                >
                  <Search size={17} />
                </button>
                <button
                  type="button"
                  className="btn-icon-close"
                  onClick={() => setShowWallpaperPicker((v) => !v)}
                  title="Change chat wallpaper"
                  aria-label="Change chat wallpaper"
                >
                  <Palette size={17} />
                </button>
                <button
                  type="button"
                  className="btn-icon-close"
                  onClick={handleDeleteChat}
                  title="Delete conversation"
                  aria-label="Delete conversation"
                  style={{ color: 'var(--danger, #ef4444)' }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </header>

            {showThreadSearch && (
              <div className="dm-wallpaper-bar" style={{ gap: '6px' }}>
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="search"
                  placeholder="Search messages in this chat..."
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  style={{ flex: 1, fontSize: '0.84rem', padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)' }}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-icon-close"
                  onClick={() => {
                    setShowThreadSearch(false);
                    setThreadSearch('');
                  }}
                  aria-label="Close search"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {showWallpaperPicker && (
              <div className="dm-wallpaper-bar">
                <span className="dm-wallpaper-label">Wallpaper:</span>
                {WALLPAPER_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`dm-swatch ${wallpaper?.type === 'theme' && wallpaper?.value === t.id ? 'active' : ''}`}
                    style={{ background: t.bg }}
                    title={t.label}
                    onClick={() => handleSelectWallpaperTheme(t.id)}
                  />
                ))}
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => wallpaperInputRef.current?.click()}
                >
                  <ImageIcon size={12} /> Photo
                </button>
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadWallpaper}
                  style={{ display: 'none' }}
                />
              </div>
            )}

            {error && (
              <div className="alert-box error" style={{ margin: '8px 12px 0' }}>
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div className="dm-messages-area" style={getWallpaperStyle(wallpaper)}>
              {loadingMsgs ? (
                <div className="support-empty"><Loader2 size={18} className="admin-spin" /> Loading messages...</div>
              ) : messages.length === 0 ? (
                <div className="dm-empty-small" style={{ margin: 'auto', textAlign: 'center' }}>
                  No messages yet. Say hi to {activePeer?.fullName}!
                </div>
              ) : (
                messages
                  .filter((m) => !threadSearch.trim() || (m.text || '').toLowerCase().includes(threadSearch.trim().toLowerCase()))
                  .map((m) => {
                  const isMine = String(m.sender) === meId;
                  return (
                    <div key={m._id} className={`dm-bubble-row ${isMine ? 'mine' : 'theirs'}`}>
                      <div className={`dm-bubble ${isMine ? 'mine' : 'theirs'}`}>
                        {m.isDeletedForEveryone ? (
                          <em style={{ opacity: 0.65, fontSize: '0.84rem' }}>Message unsent</em>
                        ) : (
                          <>
                            {m.attachment?.kind === 'image' && (
                              <img
                                src={m.attachment.url}
                                alt={m.attachment.name || 'Photo'}
                                className="dm-att-img"
                                onClick={() => setZoomMedia(m.attachment)}
                              />
                            )}
                            {m.attachment?.kind === 'video' && (
                              <video src={m.attachment.url} controls playsInline preload="metadata" className="dm-att-video" />
                            )}
                            {m.attachment?.kind === 'file' && (
                              <a
                                href={m.attachment.url}
                                download={m.attachment.name || 'file'}
                                className="dm-att-file"
                              >
                                <FileText size={16} />
                                <span>
                                  <strong>{m.attachment.name || 'Document'}</strong>
                                  {m.attachment.size ? <small>{formatFileSize(m.attachment.size)}</small> : null}
                                </span>
                                <Download size={14} />
                              </a>
                            )}
                            {m.text && <p className="dm-bubble-text">{m.text}</p>}
                          </>
                        )}
                        <div className="dm-bubble-meta">
                          <span>
                            {formatTime(m.deliveredAt || m.createdAt)}
                            {m.isEdited && !m.isDeletedForEveryone ? ' · edited' : ''}
                          </span>
                          {isMine && !m.isDeletedForEveryone && (
                            m.readAt ? (
                              <CheckCheck size={13} className="dm-tick read" title={`Read at ${formatTime(m.readAt)}`} />
                            ) : m.deliveredAt ? (
                              <CheckCheck size={13} className="dm-tick delivered" title={`Delivered at ${formatTime(m.deliveredAt)}`} />
                            ) : (
                              <Check size={13} className="dm-tick" title="Sent" />
                            )
                          )}
                          {!m.isDeletedForEveryone && isMine && m.text && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => {
                                setEditingMsgId(m._id);
                                setText(m.text || '');
                              }}
                              title="Edit message"
                              aria-label="Edit message"
                            >
                              <Edit3 size={11} />
                            </button>
                          )}
                          {!m.isDeletedForEveryone && !isMine && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => setReportMsgId(m._id)}
                              title="Report message"
                              aria-label="Report message"
                            >
                              <Flag size={11} />
                            </button>
                          )}
                          {!m.isDeletedForEveryone && (
                            <button
                              type="button"
                              className="dm-msg-del-btn"
                              onClick={() => handleDeleteMsg(m._id, isMine ? 'everyone' : 'me')}
                              title={isMine ? 'Unsend message' : 'Delete for me'}
                              aria-label={isMine ? 'Unsend message' : 'Delete for me'}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {attachment && (
              <div className="dm-pending-att">
                {attachment.kind === 'image' ? <ImageIcon size={14} /> : attachment.kind === 'video' ? <Film size={14} /> : <FileText size={14} />}
                <span className="dm-pending-name">{attachment.name}</span>
                <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
                  <X size={14} />
                </button>
              </div>
            )}

            {editingMsgId && (
              <div className="dm-pending-att" style={{ justifyContent: 'space-between' }}>
                <span className="dm-pending-name"><Edit3 size={13} /> Editing message</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsgId(null);
                    setText('');
                  }}
                  aria-label="Cancel editing"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <form onSubmit={handleSend} className="dm-composer">
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => fileInputRef.current?.click()}
                title="Attach photo, video, or file"
                aria-label="Attach photo, video, or file"
              >
                <Paperclip size={18} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime,.pdf,.doc,.docx,.ppt,.pptx,.txt"
                onChange={handlePickAttachment}
                style={{ display: 'none' }}
              />
              <input
                type="text"
                placeholder={editingMsgId ? 'Edit your message...' : 'Write a message...'}
                value={text}
                onChange={(e) => {
                  const val = e.target.value;
                  setText(val);
                  if (activeConvId && !editingMsgId && Date.now() - typingTimerRef.current > 3000) {
                    typingTimerRef.current = Date.now();
                    sendTypingPing(activeConvId, Boolean(val.trim()), { token });
                  }
                }}
                maxLength={4000}
                className="dm-composer-input"
              />
              <button
                type="submit"
                className="btn-primary btn-sm"
                disabled={sending || (!text.trim() && !attachment)}
                aria-label={editingMsgId ? 'Save edited message' : 'Send message'}
              >
                <Send size={15} />
              </button>
            </form>
          </>
        )}
      </section>

      {zoomMedia && (
        <div className="modal-overlay" onClick={() => setZoomMedia(null)}>
          <img
            src={zoomMedia.url}
            alt={zoomMedia.name || 'Zoomed attachment'}
            style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: '10px' }}
          />
        </div>
      )}

      <ReportModal
        isOpen={Boolean(reportMsgId)}
        onClose={() => setReportMsgId(null)}
        contentType="message"
        contentId={reportMsgId}
        token={token}
        user={user}
      />
    </div>
  );
}
