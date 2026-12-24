const TABLES = [
  'users',
  'verification_requests',
  'academic_sessions',
  'courses',
  'posts',
  'comments',
  'likes',
  'relinks',
  'bookmarks',
  'follows',
  'materials',
  'notifications',
  'announcements',
  'reports',
  'point_transactions',
  'user_badges',
  'quizzes',
  'quiz_attempts',
  'quiz_streaks',
  'quests',
  'quest_attempts',
  'faq_items',
  'feedback',
  'support_tickets',
  'audit_logs'
];

async function initializeTursoSchema(db) {
  const statements = [];

  for (const table of TABLES) {
    statements.push(`
      CREATE TABLE IF NOT EXISTS ${table} (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
    statements.push(`
      CREATE INDEX IF NOT EXISTS idx_${table}_created_at ON ${table} (created_at)
    `);
  }

  if (typeof db.batch === 'function') {
    await db.batch(statements, 'write');
    return;
  }

  for (const sql of statements) {
    await db.execute(sql);
  }
}

module.exports = {
  TABLES,
  initializeTursoSchema
};
