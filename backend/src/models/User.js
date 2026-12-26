const bcrypt = require('bcryptjs');
const { createTursoModel } = require('../db/createTursoModel');

const User = createTursoModel('users', {
  beforeSave: async (user) => {
    if (user.email) user.email = String(user.email).toLowerCase().trim();
    if (user.matricNumber) user.matricNumber = String(user.matricNumber).trim();
    if (!user.role) user.role = 'student';
    if (!user.verificationStatus) user.verificationStatus = 'unverified';
    if (user.isSuspended === undefined) user.isSuspended = false;
    if (!user.stats || typeof user.stats !== 'object') {
      user.stats = {
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        materialsCount: 0,
        reputationPoints: 10
      };
    } else {
      user.stats.followersCount = user.stats.followersCount ?? 0;
      user.stats.followingCount = user.stats.followingCount ?? 0;
      user.stats.postsCount = user.stats.postsCount ?? 0;
      user.stats.materialsCount = user.stats.materialsCount ?? 0;
      user.stats.reputationPoints = user.stats.reputationPoints ?? 10;
    }
    if (!user.privacy || typeof user.privacy !== 'object') {
      user.privacy = {
        showEmail: false,
        showMatricNumber: false,
        showSocialLinks: true,
        showOnlineStatus: true,
        showReadReceipts: true,
        allowDMs: 'everyone'
      };
    } else {
      user.privacy = {
        showEmail: Boolean(user.privacy.showEmail),
        showMatricNumber: Boolean(user.privacy.showMatricNumber),
        showSocialLinks: user.privacy.showSocialLinks !== false,
        showOnlineStatus: user.privacy.showOnlineStatus !== false,
        showReadReceipts: user.privacy.showReadReceipts !== false,
        allowDMs: ['everyone', 'followers', 'nobody'].includes(user.privacy.allowDMs)
          ? user.privacy.allowDMs
          : 'everyone'
      };
    }
    if (!user.notificationPreferences || typeof user.notificationPreferences !== 'object') {
      user.notificationPreferences = {
        likes: true,
        comments: true,
        relinks: true,
        follows: true,
        announcements: true,
        materials: true
      };
    } else {
      user.notificationPreferences = {
        likes: user.notificationPreferences.likes !== false,
        comments: user.notificationPreferences.comments !== false,
        relinks: user.notificationPreferences.relinks !== false,
        follows: user.notificationPreferences.follows !== false,
        announcements: user.notificationPreferences.announcements !== false,
        materials: user.notificationPreferences.materials !== false
      };
    }
    if (user.password && !String(user.password).startsWith('$2a$') && !String(user.password).startsWith('$2b$')) {
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(String(user.password), salt);
    }
  },
  methods: {
    async comparePassword(candidatePassword) {
      if (!this.password || !candidatePassword) return false;
      return bcrypt.compare(String(candidatePassword), String(this.password));
    },
    toSafeObject() {
      const obj = typeof this.toObject === 'function' ? this.toObject() : { ...this };
      delete obj.password;
      if (!obj.privacy || typeof obj.privacy !== 'object') {
        obj.privacy = {
          showEmail: false,
          showMatricNumber: false,
          showSocialLinks: true,
          showOnlineStatus: true,
          showReadReceipts: true,
          allowDMs: 'everyone'
        };
      }
      if (!obj.notificationPreferences || typeof obj.notificationPreferences !== 'object') {
        obj.notificationPreferences = {
          likes: true,
          comments: true,
          relinks: true,
          follows: true,
          announcements: true,
          materials: true
        };
      }
      return obj;
    },
    toPublicProfile() {
      const privacy = {
        showEmail: Boolean(this.privacy?.showEmail),
        showMatricNumber: Boolean(this.privacy?.showMatricNumber),
        showSocialLinks: this.privacy?.showSocialLinks !== false,
        showOnlineStatus: this.privacy?.showOnlineStatus !== false,
        showReadReceipts: this.privacy?.showReadReceipts !== false,
        allowDMs: ['everyone', 'followers', 'nobody'].includes(this.privacy?.allowDMs)
          ? this.privacy.allowDMs
          : 'everyone'
      };
      const stats = this.stats || {
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        materialsCount: 0,
        reputationPoints: 10
      };
      const lastActiveMs = this.lastActiveAt ? new Date(this.lastActiveAt).getTime() : 0;
      const isOnline = privacy.showOnlineStatus && lastActiveMs > 0 && Date.now() - lastActiveMs < 3 * 60 * 1000;
      return {
        _id: this._id,
        fullName: this.fullName,
        level: this.level,
        department: this.department || null,
        avatar: this.avatar || null,
        bio: this.bio || '',
        interests: this.interests || [],
        email: privacy.showEmail ? this.email : null,
        matricNumber: privacy.showMatricNumber ? this.matricNumber : null,
        socialLinks: privacy.showSocialLinks ? this.socialLinks || {} : {},
        verificationStatus: this.verificationStatus || 'unverified',
        role: this.role || 'student',
        isSuperAdmin: Boolean(this.isSuperAdmin),
        isOnline,
        lastActiveAt: privacy.showOnlineStatus ? this.lastActiveAt || null : null,
        allowDMs: privacy.allowDMs,
        stats,
        followersCount: stats.followersCount,
        followingCount: stats.followingCount,
        createdAt: this.createdAt
      };
    }
  }
});

module.exports = User;
