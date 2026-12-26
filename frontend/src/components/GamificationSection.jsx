import React, { useEffect, useState, useCallback } from 'react';
import { Award, Trophy, Star, RefreshCw } from 'lucide-react';
import { fetchMyGamification, fetchLeaderboard } from '../api/gamification';
import { SkeletonList } from './ui/StatePrimitives';

const LEVELS = ['', '200L', '300L', '400L', '500L'];

const ACTION_LABELS = {
  post_created: 'Created a post',
  comment_created: 'Posted a comment',
  like_received: 'Received a like',
  material_uploaded: 'Uploaded a material',
  relink_received: 'Received a ReLink',
  quiz_completed: 'Completed a quiz',
  quest_completed: 'Completed a quest',
  daily_login: 'Daily login'
};

export function PointsBadgesWidget({ token }) {
  const [data, setData] = useState(null);
  const [historyLimit, setHistoryLimit] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async (nextLimit = historyLimit) => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMyGamification({ historyLimit: nextLimit, token });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, historyLimit]);

  useEffect(() => {
    load(historyLimit);
  }, [token, historyLimit]);

  return (
    <div className="card" data-testid="points-badges-widget">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Award size={20} color="var(--primary, #2563eb)" />
          <h3 className="card-title" style={{ margin: 0 }}>Points &amp; Badges</h3>
        </div>
        <button
          onClick={() => load(historyLimit)}
          className="action-btn"
          title="Refresh"
          data-testid="gamification-refresh-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 10px',
            fontSize: '12px',
            borderRadius: '6px',
            border: '1px solid var(--border)',
            background: 'transparent',
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      {loading && <SkeletonList count={2} lines={2} />}
      {error && (
        <p style={{ color: 'var(--danger, #ef4444)', fontSize: '14px' }} data-testid="gamification-error">
          {error}
        </p>
      )}

      {!loading && !error && data && (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'var(--surface-muted)',
              border: '1px solid var(--border)',
              marginBottom: '12px'
            }}
          >
            <Star size={20} color="var(--accent, #eab308)" />
            <div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Total Points</div>
              <div style={{ fontSize: '21px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} data-testid="total-points">
                {data.totalPoints}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>Badges</h4>
            <div className="feature-grid" data-testid="badges-grid">
              {(data.badges || []).map((b) => (
                <div
                  key={b.key}
                  className="feature-box"
                  data-testid={`badge-${b.key}`}
                  style={{
                    opacity: b.earned ? 1 : 0.55,
                    borderColor: b.earned ? 'var(--success, #16a34a)' : 'var(--border)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px' }}>{b.name}</h4>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: b.earned ? 'var(--success, #16a34a)' : 'inherit'
                      }}
                    >
                      {b.earned ? 'Earned' : 'Locked'}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '12px' }}>{b.description}</p>
                </div>
              ))}
            </div>
          </div>

          {(data.recent || []).length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '14px' }}>Recent Activity</h4>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '6px' }}>
                {data.recent.map((tx, idx) => (
                  <li
                    key={tx._id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '13px',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: '1px solid var(--border)'
                    }}
                  >
                    <span>{ACTION_LABELS[tx.action] || tx.action}</span>
                    <strong style={{ color: 'var(--success, #16a34a)' }}>+{tx.points} pts</strong>
                  </li>
                ))}
              </ul>
              {data.recentTotal > data.recent.length && historyLimit < 50 && (
                <button
                  type="button"
                  onClick={() => setHistoryLimit((prev) => Math.min(50, prev + 15))}
                  className="btn-secondary"
                  style={{ marginTop: '8px', padding: '4px 10px', fontSize: '11.5px' }}
                >
                  Load more activity
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function GamificationSection({ token, user, onSelectStudent = null }) {
  const [period, setPeriod] = useState('weekly');
  const [level, setLevel] = useState('');
  const [leaderboard, setLeaderboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadLeaderboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLeaderboard({ period, level, token });
      setLeaderboard(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [period, level, token]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  return (
    <div data-testid="gamification-section" style={{ display: 'grid', gap: '10px' }}>
      <PointsBadgesWidget token={token} />

      <div className="card" data-testid="leaderboard-card" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Trophy size={20} color="var(--accent, #eab308)" />
            <h3 className="card-title" style={{ margin: 0 }}>Leaderboards</h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setPeriod('weekly')}
              data-testid="lb-tab-weekly"
              style={{
                padding: '5px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: period === 'weekly' ? 'var(--primary, #2563eb)' : 'transparent',
                color: period === 'weekly' ? '#fff' : 'inherit',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Weekly
            </button>
            <button
              onClick={() => setPeriod('all-time')}
              data-testid="lb-tab-all-time"
              style={{
                padding: '5px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: period === 'all-time' ? 'var(--primary, #2563eb)' : 'transparent',
                color: period === 'all-time' ? '#fff' : 'inherit',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              All-Time
            </button>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              data-testid="lb-level-select"
              style={{
                padding: '5px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: 'var(--surface, transparent)',
                color: 'inherit',
                fontSize: '12px'
              }}
            >
              {LEVELS.map((lvl) => (
                <option key={lvl || 'all'} value={lvl}>
                  {lvl ? lvl : 'All Levels'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && <SkeletonList count={3} lines={1} />}
        {error && (
          <p style={{ color: 'var(--danger, #ef4444)', fontSize: '14px' }} data-testid="lb-error">
            {error}
          </p>
        )}

        {!loading && !error && leaderboard && (
          <>
            {leaderboard.me && (
              <div
                data-testid="lb-me-summary"
                style={{
                  marginBottom: '12px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  fontSize: '13px'
                }}
              >
                Your rank: <strong>#{leaderboard.me.rank}</strong> &bull;{' '}
                <strong>{leaderboard.me.points} pts</strong>
              </div>
            )}

            {(leaderboard.entries || []).length === 0 ? (
              <p className="card-subtitle" data-testid="lb-empty">
                No points recorded for this filter yet.
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }} data-testid="lb-table">
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '8px' }}>Rank</th>
                      <th style={{ padding: '8px' }}>Student</th>
                      <th style={{ padding: '8px' }}>Level</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.entries.map((entry) => {
                      const isMe = user && String(entry.userId) === String(user._id || user.id);
                      return (
                        <tr
                          key={entry.userId}
                          style={{
                            borderBottom: '1px solid var(--border)',
                            fontWeight: isMe ? 700 : 400
                          }}
                        >
                          <td style={{ padding: '8px' }}>#{entry.rank}</td>
                          <td style={{ padding: '8px' }}>
                            {onSelectStudent ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectStudent({
                                    _id: entry.userId,
                                    fullName: entry.fullName,
                                    level: entry.level,
                                    department: entry.department,
                                    avatar: entry.avatar
                                  })
                                }
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  font: 'inherit',
                                  fontWeight: isMe ? 700 : 600,
                                  color: 'var(--primary)',
                                  cursor: 'pointer',
                                  textDecoration: 'underline'
                                }}
                              >
                                {entry.fullName} {isMe ? '(You)' : ''}
                              </button>
                            ) : (
                              <>
                                {entry.fullName} {isMe ? '(You)' : ''}
                              </>
                            )}
                          </td>
                          <td style={{ padding: '8px' }}>{entry.level}</td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>{entry.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
