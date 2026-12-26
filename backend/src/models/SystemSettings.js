const { createTursoModel } = require('../db/createTursoModel');

const SystemSettings = createTursoModel('system_settings', {
  beforeSave: async (doc) => {
    if (!doc.key) doc.key = 'global';
    if (doc.maintenanceMode === undefined) doc.maintenanceMode = false;
    if (doc.postingFreeze === undefined) doc.postingFreeze = false;
    if (doc.uploadsFreeze === undefined) doc.uploadsFreeze = false;
    if (doc.signupsFreeze === undefined) doc.signupsFreeze = false;
    if (typeof doc.maintenanceMessage !== 'string') {
      doc.maintenanceMessage = 'BD-Pharm is undergoing brief maintenance. Please check back shortly.';
    }
    if (doc.automodEnabled === undefined) doc.automodEnabled = false;
    if (!Array.isArray(doc.bannedWords)) doc.bannedWords = [];
    if (doc.blockSpamLinks === undefined) doc.blockSpamLinks = false;
    if (!doc.rolePermissions || typeof doc.rolePermissions !== 'object') {
      doc.rolePermissions = {
        moderator: {
          verifications: true,
          reports: true,
          content: true,
          vault: true,
          support: true,
          audit: true,
          usersEdit: false,
          announcements: false
        },
        pans_exec: {
          announcements: true,
          vaultVerify: true,
          verifications: false,
          reports: false
        },
        level_rep: {
          announcements: true,
          vaultVerify: true,
          verifications: false,
          reports: false
        }
      };
    }
  }
});

module.exports = SystemSettings;
