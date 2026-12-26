const SystemSettings = require('../models/SystemSettings');

const DEFAULT_SETTINGS = {
  key: 'global',
  maintenanceMode: false,
  postingFreeze: false,
  uploadsFreeze: false,
  signupsFreeze: false,
  maintenanceMessage: 'BD-Pharm is undergoing brief maintenance. Please check back shortly.',
  automodEnabled: false,
  bannedWords: [],
  blockSpamLinks: false,
  rolePermissions: {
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
  }
};

async function getSystemSettings() {
  let doc = await SystemSettings.findOne({ key: 'global' });
  if (!doc) {
    doc = await SystemSettings.create({ ...DEFAULT_SETTINGS });
  }
  return doc;
}

const SPAM_LINK_PATTERNS = [
  /t\.me\//i,
  /bit\.ly\//i,
  /tinyurl\.com\//i,
  /chat\.whatsapp\.com\//i,
  /free[-_\s]?money|crypto[-_\s]?giveaway|airdrop/i
];

async function evaluateAutoMod(text = '') {
  const settings = await getSystemSettings();
  if (!settings.automodEnabled) return { flagged: false, reasons: [] };

  const content = String(text || '');
  const lower = content.toLowerCase();
  const reasons = [];

  for (const rawWord of settings.bannedWords || []) {
    const word = String(rawWord || '').trim().toLowerCase();
    if (word && lower.includes(word)) {
      reasons.push(`Contains restricted term: "${word}"`);
    }
  }

  if (settings.blockSpamLinks) {
    for (const pattern of SPAM_LINK_PATTERNS) {
      if (pattern.test(content)) {
        reasons.push('Contains blocked spam/invite link pattern');
        break;
      }
    }
  }

  return { flagged: reasons.length > 0, reasons };
}

module.exports = {
  DEFAULT_SETTINGS,
  getSystemSettings,
  evaluateAutoMod
};
