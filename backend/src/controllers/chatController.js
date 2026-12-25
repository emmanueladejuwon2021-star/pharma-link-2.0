const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const Follow = require('../models/Follow');

const MAX_ATTACHMENT_CHARS = 3_800_000; // ~2.8MB binary safely under serverless limit
const ALLOWED_WALLPAPER_THEMES = ['default', 'emerald', 'midnight', 'ocean', 'sunset', 'lavender', 'paper'];

function sanitizeAttachment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!url || url.length > MAX_ATTACHMENT_CHARS) return null;

  const isHttps = /^https:\/\//i.test(url);
  const isImageData = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url);
  const isVideoData = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(url);
  const isFileData = /^data:(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.[a-z.]+|application\/vnd\.ms-[a-z]+|text\/plain);base64,[A-Za-z0-9+/=]+$/i.test(url);

  if (!isHttps && !isImageData && !isVideoData && !isFileData) return null;

  let kind = 'file';
  if (raw.kind === 'image' || isImageData) kind = 'image';
  else if (raw.kind === 'video' || isVideoData) kind = 'video';

  return {
    kind,
    url,
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : kind,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType.trim().slice(0, 80) : '',
    size: typeof raw.size === 'number' && Number.isFinite(raw.size) ? raw.size : null
  };
}

function buildConversationKey(idA, idB) {
  return [String(idA), String(idB)].sort().join(':');
}

function canExposeReadReceipts(viewer, peer) {
  const viewerAllows = viewer?.privacy?.showReadReceipts !== false;
  const peerAllows = peer?.privacy?.showReadReceipts !== false;
  return viewerAllows && peerAllows;
}

function formatMessageForViewer(msg, viewer, peer) {
  const obj = typeof msg.toObject === 'function' ? msg.toObject() : { ...msg };
  const allowReceipts = canExposeReadReceipts(viewer, peer);
  const isUnsent = Boolean(obj.isDeletedForEveryone);
  return {
    _id: obj._id,
    conversation: obj.conversation,
    sender: String(obj.sender),
    recipient: String(obj.recipient),
    text: isUnsent ? '' : obj.text || '',
    attachment: isUnsent ? null : obj.attachment || null,
    isDeletedForEveryone: isUnsent,
    isEdited: Boolean(obj.isEdited),
    editedAt: obj.editedAt || null,
    createdAt: obj.createdAt,
    deliveredAt: obj.deliveredAt || obj.createdAt || null,
    readAt: allowReceipts ? obj.readAt || null : null
  };
}

/**
 * List current user's conversations with peer online status & unread counts
 * GET /api/messages/conversations
 */
async function listConversations(req, res, next) {
  try {
    const meId = String(req.user._id);
    const allConvs = await Conversation.find({ participants: meId }).sort({ lastMessageAt: -1 });

    const visibleConvs = allConvs.filter((c) => {
      const hidden = Array.isArray(c.hiddenFor) ? c.hiddenFor.map(String) : [];
      return !hidden.includes(meId);
    });

    const results = [];
    for (const conv of visibleConvs) {
      const peerId = (conv.participants || []).map(String).find((id) => id !== meId);
      if (!peerId) continue;
      const peer = await User.findById(peerId);
      if (!peer) continue;

      const clearedAtStr = conv.clearedAt?.[meId] || null;
      const clearedAtMs = clearedAtStr ? new Date(clearedAtStr).getTime() : 0;

      const messages = await Message.find({ conversation: conv._id, recipient: meId });
      let unreadCount = 0;
      const toMarkDelivered = [];
      for (const m of messages) {
        const deletedFor = Array.isArray(m.deletedFor) ? m.deletedFor.map(String) : [];
        if (deletedFor.includes(meId) || m.isDeletedForEveryone) continue;
        const mMs = new Date(m.createdAt).getTime();
        if (clearedAtMs && mMs <= clearedAtMs) continue;
        if (!m.deliveredAt) toMarkDelivered.push(m._id);
        if (!m.readAt) unreadCount += 1;
      }

      if (toMarkDelivered.length > 0) {
        await Message.updateMany(
          { _id: { $in: toMarkDelivered } },
          { $set: { deliveredAt: new Date() } }
        ).catch(() => {});
      }

      const wallpaper = conv.wallpapers?.[meId] || { type: 'theme', value: 'default' };
      results.push({
        _id: conv._id,
        peer: peer.toPublicProfile(),
        lastMessageText: conv.lastMessageText || '',
        lastMessageKind: conv.lastMessageKind || 'text',
        lastMessageSender: conv.lastMessageSender ? String(conv.lastMessageSender) : null,
        lastMessageAt: conv.lastMessageAt || conv.updatedAt || conv.createdAt,
        unreadCount,
        wallpaper
      });
    }

    return res.status(200).json({ success: true, conversations: results });
  } catch (error) {
    next(error);
  }
}

/**
 * Total unread DM count for navbar badge
 * GET /api/messages/unread-count
 */
async function getUnreadMessagesCount(req, res, next) {
  try {
    const meId = String(req.user._id);
    const messages = await Message.find({ recipient: meId });
    let count = 0;
    for (const m of messages) {
      if (m.isDeletedForEveryone) continue;
      const deletedFor = Array.isArray(m.deletedFor) ? m.deletedFor.map(String) : [];
      if (deletedFor.includes(meId)) continue;
      if (!m.readAt) count += 1;
    }
    return res.status(200).json({ success: true, unreadCount: count });
  } catch (error) {
    next(error);
  }
}

/**
 * Start or fetch a 1-on-1 DM conversation (respects recipient allowDMs privacy!)
 * POST /api/messages/conversations
 */
async function getOrCreateConversation(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const recipientId = String(req.body?.recipientId || '').trim();

    if (!recipientId || recipientId === meId) {
      return res.status(400).json({
        success: false,
        message: 'Please select another verified student to start a chat.'
      });
    }

    const peer = await User.findById(recipientId);
    if (!peer || peer.isSuspended) {
      return res.status(404).json({
        success: false,
        message: 'That student account is unavailable for messaging.'
      });
    }

    const meBlocked = Array.isArray(me.blockedUsers) ? me.blockedUsers.map(String) : [];
    const peerBlocked = Array.isArray(peer.blockedUsers) ? peer.blockedUsers.map(String) : [];
    if (meBlocked.includes(String(peer._id)) || peerBlocked.includes(meId)) {
      return res.status(403).json({
        success: false,
        message: 'Direct messaging is unavailable between these accounts.'
      });
    }

    const dmKey = buildConversationKey(meId, recipientId);
    let conv = await Conversation.findOne({ dmKey });

    if (!conv) {
      // Enforce recipient DM privacy settings (staff can always reach students for support)
      const isStaff = Boolean(me.isSuperAdmin || ['admin', 'moderator'].includes(me.role));
      const allowDMs = peer.privacy?.allowDMs || 'everyone';
      if (!isStaff && allowDMs === 'nobody') {
        return res.status(403).json({
          success: false,
          message: `${peer.fullName} has turned off direct messages in their privacy settings.`
        });
      }
      if (!isStaff && allowDMs === 'followers') {
        const peerFollowsMe = await Follow.exists({ follower: recipientId, following: meId });
        if (!peerFollowsMe) {
          return res.status(403).json({
            success: false,
            message: `${peer.fullName} only accepts messages from people they follow.`
          });
        }
      }

      conv = await Conversation.create({
        dmKey,
        participants: [meId, recipientId],
        hiddenFor: [],
        clearedAt: {},
        wallpapers: {},
        lastMessageText: '',
        lastMessageKind: 'text',
        lastMessageSender: null,
        lastMessageAt: new Date()
      });
    } else if (Array.isArray(conv.hiddenFor) && conv.hiddenFor.map(String).includes(meId)) {
      conv.hiddenFor = conv.hiddenFor.map(String).filter((id) => id !== meId);
      await conv.save();
    }

    return res.status(200).json({
      success: true,
      conversation: {
        _id: conv._id,
        peer: peer.toPublicProfile(),
        lastMessageText: conv.lastMessageText || '',
        lastMessageAt: conv.lastMessageAt || conv.createdAt,
        wallpaper: conv.wallpapers?.[meId] || { type: 'theme', value: 'default' }
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fetch messages in a conversation & mark incoming as delivered + read
 * GET /api/messages/conversations/:id/messages
 */
async function getMessages(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { id } = req.params;

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const peerId = conv.participants.map(String).find((pid) => pid !== meId);
    const peer = await User.findById(peerId);
    if (!peer) {
      return res.status(404).json({ success: false, message: 'Participant not found.' });
    }

    const clearedAtStr = conv.clearedAt?.[meId] || null;
    const clearedAtMs = clearedAtStr ? new Date(clearedAtStr).getTime() : 0;

    const allMsgs = await Message.find({ conversation: id }).sort({ createdAt: 1 });
    const now = new Date();
    const toMarkRead = [];
    const visible = [];

    for (const msg of allMsgs) {
      const deletedFor = Array.isArray(msg.deletedFor) ? msg.deletedFor.map(String) : [];
      if (deletedFor.includes(meId)) continue;
      const msgMs = new Date(msg.createdAt).getTime();
      if (clearedAtMs && msgMs <= clearedAtMs) continue;

      if (String(msg.recipient) === meId && !msg.readAt) {
        toMarkRead.push(msg._id);
        msg.deliveredAt = msg.deliveredAt || now;
        msg.readAt = now;
      }
      visible.push(formatMessageForViewer(msg, me, peer));
    }

    if (toMarkRead.length > 0) {
      await Message.updateMany(
        { _id: { $in: toMarkRead } },
        { $set: { deliveredAt: now, readAt: now } }
      ).catch(() => {});
    }

    const peerTypingAt = conv.typing?.[peerId] ? new Date(conv.typing[peerId]).getTime() : 0;
    const peerTyping = Boolean(peerTypingAt && Date.now() - peerTypingAt < 7000);

    return res.status(200).json({
      success: true,
      peer: peer.toPublicProfile(),
      peerTyping,
      wallpaper: conv.wallpapers?.[meId] || { type: 'theme', value: 'default' },
      messages: visible
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Send text, photo, video, or file message
 * POST /api/messages/conversations/:id/messages
 */
async function sendMessage(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { id } = req.params;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 4000) : '';
    const attachment = sanitizeAttachment(req.body?.attachment);

    if (!text && !attachment) {
      return res.status(400).json({
        success: false,
        message: 'Type a message or attach a valid photo, video, or file.'
      });
    }

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const peerId = conv.participants.map(String).find((pid) => pid !== meId);
    const peer = await User.findById(peerId);
    if (!peer || peer.isSuspended) {
      return res.status(404).json({ success: false, message: 'Recipient is unavailable.' });
    }

    const meBlocked = Array.isArray(me.blockedUsers) ? me.blockedUsers.map(String) : [];
    const peerBlocked = Array.isArray(peer.blockedUsers) ? peer.blockedUsers.map(String) : [];
    if (meBlocked.includes(String(peer._id)) || peerBlocked.includes(meId)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot send messages because one of you has blocked the other.'
      });
    }

    const now = new Date();
    const message = await Message.create({
      conversation: conv._id,
      sender: meId,
      recipient: peerId,
      text,
      attachment,
      deliveredAt: now,
      readAt: null,
      deletedFor: [],
      isDeletedForEveryone: false
    });

    // Unhide conversation for both participants on new message
    conv.hiddenFor = [];
    conv.lastMessageText = text || (attachment ? `Sent ${attachment.kind === 'image' ? 'a photo' : attachment.kind === 'video' ? 'a video' : attachment.name || 'a file'}` : '');
    conv.lastMessageKind = attachment ? attachment.kind : 'text';
    conv.lastMessageSender = meId;
    conv.lastMessageAt = now;
    await conv.save();

    // Send outside-app Web Push notification to recipient
    try {
      const { sendPushToUser } = require('../services/pushService');
      const preview = conv.lastMessageText.length > 110
        ? `${conv.lastMessageText.slice(0, 107)}...`
        : conv.lastMessageText;
      sendPushToUser(peerId, {
        title: `New message from ${me.fullName || 'a student'}`,
        body: preview || 'Open BD-Pharm to view this message.',
        url: '/#messages',
        tag: `bdpharm-dm-${conv._id}`
      }).catch(() => {});
    } catch {
      // Non-blocking
    }

    return res.status(201).json({
      success: true,
      message: formatMessageForViewer(message, me, peer)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Set custom chat wallpaper (built-in theme or safe image) for current user
 * PATCH /api/messages/conversations/:id/wallpaper
 */
async function updateWallpaper(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { id } = req.params;
    const type = req.body?.type === 'image' ? 'image' : 'theme';
    const rawValue = typeof req.body?.value === 'string' ? req.body.value.trim() : 'default';

    if (type === 'theme' && !ALLOWED_WALLPAPER_THEMES.includes(rawValue)) {
      return res.status(400).json({ success: false, message: 'Invalid wallpaper theme.' });
    }
    if (type === 'image') {
      const isSafeImg = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawValue) || /^https:\/\//i.test(rawValue);
      if (!isSafeImg || rawValue.length > 2_500_000) {
        return res.status(400).json({ success: false, message: 'Wallpaper image must be a JPG, PNG, or WebP under 1.8 MB.' });
      }
    }

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const wallpapers = { ...(conv.wallpapers || {}) };
    wallpapers[meId] = { type, value: rawValue };
    conv.wallpapers = wallpapers;
    await conv.save();

    return res.status(200).json({
      success: true,
      wallpaper: wallpapers[meId]
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a single message (for me, or unsend for everyone if sender)
 * DELETE /api/messages/:messageId?scope=everyone|me
 */
async function deleteMessage(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { messageId } = req.params;
    const scope = req.query.scope === 'everyone' ? 'everyone' : 'me';

    const msg = await Message.findById(messageId);
    if (!msg) return res.status(404).json({ success: false, message: 'Message not found.' });
    if (String(msg.sender) !== meId && String(msg.recipient) !== meId) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this message.' });
    }

    if (scope === 'everyone') {
      if (String(msg.sender) !== meId) {
        return res.status(403).json({ success: false, message: 'Only the sender can unsend a message for everyone.' });
      }
      msg.isDeletedForEveryone = true;
      msg.text = '';
      msg.attachment = null;
      await msg.save();
    } else {
      const deletedFor = new Set((msg.deletedFor || []).map(String));
      deletedFor.add(meId);
      msg.deletedFor = Array.from(deletedFor);
      await msg.save();
    }

    return res.status(200).json({ success: true, scope });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete / clear a conversation for the current user
 * DELETE /api/messages/conversations/:id
 */
async function deleteConversation(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { id } = req.params;

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const hidden = new Set((conv.hiddenFor || []).map(String));
    hidden.add(meId);
    conv.hiddenFor = Array.from(hidden);

    const clearedAt = { ...(conv.clearedAt || {}) };
    clearedAt[meId] = new Date().toISOString();
    conv.clearedAt = clearedAt;
    await conv.save();

    return res.status(200).json({
      success: true,
      message: 'Conversation deleted from your inbox.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Edit own text message
 * PATCH /api/messages/:messageId
 */
async function editMessage(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { messageId } = req.params;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!text) {
      return res.status(400).json({ success: false, message: 'Message text cannot be empty.' });
    }
    if (text.length > 2000) {
      return res.status(400).json({ success: false, message: 'Message cannot exceed 2000 characters.' });
    }

    const msg = await Message.findById(messageId);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }
    if (String(msg.sender) !== meId) {
      return res.status(403).json({ success: false, message: 'You can only edit your own messages.' });
    }
    if (msg.isDeletedForEveryone) {
      return res.status(400).json({ success: false, message: 'Cannot edit a deleted message.' });
    }

    msg.text = text;
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const peer = await User.findById(msg.recipient);
    return res.status(200).json({
      success: true,
      message: formatMessageForViewer(msg, me, peer)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Ping typing status for a conversation (stored briefly on conv.typing)
 * POST /api/messages/conversations/:id/typing
 */
async function setTyping(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { id } = req.params;
    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }
    const typing = { ...(conv.typing || {}) };
    typing[meId] = req.body?.isTyping === false ? null : new Date().toISOString();
    conv.typing = typing;
    await conv.save();
    return res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listConversations,
  getUnreadMessagesCount,
  getOrCreateConversation,
  getMessages,
  sendMessage,
  editMessage,
  setTyping,
  updateWallpaper,
  deleteMessage,
  deleteConversation
};
