import React, { useEffect, useState, useCallback } from 'react';
import {
  Flame,
  Trophy,
  CheckCircle2,
  XCircle,
  Layers,
  Compass,
  ChevronDown,
  ChevronUp,
  History
} from 'lucide-react';
import { fetchTodayQuiz, submitQuizAttempt, fetchQuizHistory } from '../api/quiz';
import { fetchActiveQuests, fetchCompletedQuests, submitQuestAttempt } from '../api/quests';

export default function QuizQuestsSection({ user, token }) {
  const [tab, setTab] = useState('quiz'); // 'quiz' | 'quests'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quiz state
  const [quizData, setQuizData] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Quest state
  const [quests, setQuests] = useState([]);
  const [completedQuests, setCompletedQuests] = useState([]);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [activeQuestId, setActiveQuestId] = useState(null);
  const [questAnswers, setQuestAnswers] = useState({});
  const [questResults, setQuestResults] = useState({});
  const [submittingQuest, setSubmittingQuest] = useState(false);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [todayRes, histRes, activeRes, compRes] = await Promise.all([
        fetchTodayQuiz({ token }),
        fetchQuizHistory({ token }),
        fetchActiveQuests({ token }),
        fetchCompletedQuests({ token })
      ]);
      setQuizData(todayRes);
      setHistory(histRes.attempts || []);
      setQuests(activeRes.quests || []);
      setCompletedQuests(compRes.completed || []);
    } catch (err) {
      setError(err.message || 'Could not load quizzes and quests.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitQuiz = async (quiz) => {
    const answers = quiz.questions.map((_, i) =>
      quizAnswers[quiz._id]?.[i] !== undefined ? quizAnswers[quiz._id][i] : null
    );
    setSubmittingQuiz(true);
    setError('');
    try {
      const res = await submitQuizAttempt(quiz._id, answers, { token });
      setQuizResult({ quizId: quiz._id, ...res });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to submit quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleSubmitQuest = async (quest) => {
    const answers = quest.questions.map((_, i) =>
      questAnswers[quest._id]?.[i] !== undefined ? questAnswers[quest._id][i] : null
    );
    setSubmittingQuest(true);
    setError('');
    try {
      const res = await submitQuestAttempt(quest._id, answers, { token });
      setQuestResults((prev) => ({ ...prev, [quest._id]: res }));
      setActiveQuestId(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to submit quest.');
    } finally {
      setSubmittingQuest(false);
    }
  };

  if (user && user.verificationStatus !== 'verified') {
    return (
      <div className="card" data-testid="quiz-verification-required">
        <h2 className="card-title">Daily Dose &amp; Side Quests</h2>
        <p className="card-subtitle" style={{ marginBottom: 0 }}>
          Verify your UNILAG Pharmacy student status to unlock daily quizzes and side quests.
        </p>
      </div>
    );
  }

  return (
    <div className="quiz-shell" data-testid="quiz-quests-section">
      {/* Compact Challenge Header & Switcher */}
      <div className="quiz-header-card">
        <div className="quiz-header-top">
          <div>
            <h2 className="card-title" style={{ marginBottom: '2px' }}>
              Daily Dose &amp; Side Quests
            </h2>
            <p className="card-subtitle" style={{ margin: 0 }}>
              Focused daily pharmacy drills and timed bonus challenges.
            </p>
          </div>

          {quizData?.streak && (
            <div className="quiz-streak-strip" data-testid="quiz-streak-banner">
              <span className="quiz-streak-item">
                <Flame size={14} color="#f97316" />
                {quizData.streak.currentStreak}d streak
              </span>
              <span className="quiz-streak-muted" aria-hidden="true">·</span>
              <span className="quiz-streak-item quiz-streak-muted">
                <Trophy size={14} color="#eab308" />
                Best {quizData.streak.longestStreak}d
              </span>
            </div>
          )}
        </div>

        <div className="segmented-tabs" role="tablist" aria-label="Quizzes and Quests">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'quiz'}
            className={`segmented-tab-btn ${tab === 'quiz' ? 'active' : ''}`}
            onClick={() => setTab('quiz')}
            data-testid="tab-daily-quiz"
          >
            <Layers size={14} /> Daily Dose Quiz
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'quests'}
            className={`segmented-tab-btn ${tab === 'quests' ? 'active' : ''}`}
            onClick={() => setTab('quests')}
            data-testid="tab-side-quests"
          >
            <Compass size={14} /> Side Quests ({quests.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-box error" role="alert" style={{ marginBottom: 0 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="quiz-challenge-card" style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Loading daily challenges...
        </div>
      ) : tab === 'quiz' ? (
        <div className="quiz-shell" data-testid="daily-quiz-panel">
          {!quizData?.quizzes?.length ? (
            <div className="quiz-challenge-card" style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>
              No Daily Dose quiz is published for today{quizData?.dateKey ? ` (${quizData.dateKey})` : ''}. Check back soon!
            </div>
          ) : (
            quizData.quizzes.map((quiz) => {
              const totalQ = quiz.questions?.length || quiz.questionCount || 0;
              const answeredCount = Object.keys(quizAnswers[quiz._id] || {}).length;
              const progressPct = totalQ > 0 ? Math.round((answeredCount / totalQ) * 100) : 0;

              return (
                <div key={quiz._id} className="quiz-challenge-card">
                  <div className="quiz-challenge-head">
                    <div>
                      <h3 className="quiz-challenge-title">{quiz.title}</h3>
                      <div className="quiz-challenge-meta">
                        {quiz.topic ? `${quiz.topic} · ` : ''}{quiz.questionCount} question(s)
                      </div>
                    </div>

                    {!quiz.attempted && quiz.questions && totalQ > 0 && (
                      <div className="quiz-progress-wrap" aria-label="Progress">
                        <span>{answeredCount}/{totalQ} answered</span>
                        <div className="quiz-progress-track">
                          <div className="quiz-progress-fill" style={{ width: `${progressPct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  {quiz.attempted ? (
                    <div className="quiz-completed-banner" data-testid="quiz-completed-summary">
                      <CheckCircle2 size={16} />
                      <span>
                        Completed today — Score: <strong>{quiz.score}/{quiz.total}</strong>
                      </span>
                    </div>
                  ) : quiz.questions ? (
                    <div>
                      <div className="quiz-questions-stack">
                        {quiz.questions.map((q, idx) => (
                          <div key={q._id || idx} className="quiz-question-block">
                            <div className="quiz-question-title">
                              {idx + 1}. {q.text}
                            </div>
                            <div className="quiz-options-list">
                              {q.options.map((opt, optIdx) => {
                                const isSelected = quizAnswers[quiz._id]?.[idx] === optIdx;
                                return (
                                  <label
                                    key={optIdx}
                                    className={`quiz-option-row ${isSelected ? 'selected' : ''}`}
                                  >
                                    <input
                                      type="radio"
                                      name={`quiz-${quiz._id}-q-${idx}`}
                                      checked={isSelected}
                                      onChange={() =>
                                        setQuizAnswers((prev) => ({
                                          ...prev,
                                          [quiz._id]: { ...(prev[quiz._id] || {}), [idx]: optIdx }
                                        }))
                                      }
                                    />
                                    <span>{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="quiz-submit-row">
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {answeredCount === totalQ
                            ? 'All questions answered — ready to submit.'
                            : `${Math.max(0, totalQ - answeredCount)} remaining`}
                        </span>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={submittingQuiz}
                          onClick={() => handleSubmitQuiz(quiz)}
                          data-testid="submit-quiz-btn"
                        >
                          {submittingQuiz ? 'Submitting...' : 'Submit Daily Dose'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                      You have already completed today&apos;s Daily Dose attempt.
                    </p>
                  )}

                  {quizResult && quizResult.quizId === quiz._id && (
                    <div className="quiz-review-box">
                      <strong>
                        Result: {quizResult.score}/{quizResult.total}
                      </strong>
                      {quizResult.points?.awarded ? ` · +${quizResult.points.points} pts` : ''}
                      <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                        {(quizResult.review || []).map((r, i) => (
                          <li key={i} style={{ marginBottom: '3px' }}>
                            Q{i + 1}: {r.correct ? 'Correct' : 'Incorrect'}
                            {r.explanation ? ` — ${r.explanation}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {history.length > 0 && (
            <div className="quiz-collapsible">
              <button
                type="button"
                className="quiz-collapsible-trigger"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((prev) => !prev)}
                data-testid="toggle-quiz-history-btn"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <History size={15} color="var(--primary)" />
                  Recent Attempts ({history.length})
                </span>
                {historyOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {historyOpen && (
                <div className="quiz-history-list">
                  {history.slice(0, 10).map((h) => (
                    <div key={h._id} className="quiz-history-row">
                      <span>
                        {h.quiz?.title || 'Daily Quiz'} ·{' '}
                        <span style={{ color: 'var(--text-muted)' }}>{h.dateKey}</span>
                      </span>
                      <strong>{h.score}/{h.total}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="quiz-shell" data-testid="side-quests-panel">
          {!quests.length ? (
            <div className="quiz-challenge-card" style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>
              No active side quests right now.
            </div>
          ) : (
            quests.map((quest) => {
              const localResult = questResults[quest._id];
              const isExpanded = activeQuestId === quest._id;
              return (
                <div key={quest._id} className="quest-card">
                  <div className="quest-card-top">
                    <div style={{ minWidth: 0 }}>
                      <h3 className="quiz-challenge-title">{quest.title}</h3>
                      {quest.description && (
                        <p style={{ margin: '0 0 4px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          {quest.description}
                        </p>
                      )}
                      <div className="quiz-challenge-meta">
                        <span style={{ textTransform: 'capitalize' }}>{quest.difficulty}</span>
                        {' · '}Pass: <strong>{quest.passMark}%</strong>
                        {' · '}Reward: <strong>+{quest.rewardPoints} pts</strong>
                      </div>
                    </div>

                    {quest.attempted ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          color: quest.result?.passed ? 'var(--success-text)' : 'var(--error-text)',
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0
                        }}
                      >
                        {quest.result?.passed ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                        {quest.result?.score}/{quest.result?.total}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={isExpanded ? 'btn-secondary' : 'btn-primary'}
                        onClick={() => setActiveQuestId(isExpanded ? null : quest._id)}
                        data-testid={`start-quest-${quest._id}`}
                      >
                        {isExpanded ? 'Close' : 'Start Quest'}
                      </button>
                    )}
                  </div>

                  {isExpanded && quest.questions && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                      <div className="quiz-questions-stack">
                        {quest.questions.map((q, idx) => (
                          <div key={q._id || idx} className="quiz-question-block">
                            <div className="quiz-question-title">
                              {idx + 1}. {q.text}
                            </div>
                            <div className="quiz-options-list">
                              {q.options.map((opt, optIdx) => {
                                const isSelected = questAnswers[quest._id]?.[idx] === optIdx;
                                return (
                                  <label
                                    key={optIdx}
                                    className={`quiz-option-row ${isSelected ? 'selected' : ''}`}
                                  >
                                    <input
                                      type="radio"
                                      name={`quest-${quest._id}-q-${idx}`}
                                      checked={isSelected}
                                      onChange={() =>
                                        setQuestAnswers((prev) => ({
                                          ...prev,
                                          [quest._id]: { ...(prev[quest._id] || {}), [idx]: optIdx }
                                        }))
                                      }
                                    />
                                    <span>{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="quiz-submit-row">
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {Object.keys(questAnswers[quest._id] || {}).length}/{quest.questions.length} answered · Pass mark: {quest.passMark}%
                        </span>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={submittingQuest}
                          onClick={() => handleSubmitQuest(quest)}
                          data-testid={`submit-quest-${quest._id}`}
                        >
                          {submittingQuest ? 'Submitting...' : 'Submit Quest'}
                        </button>
                      </div>
                    </div>
                  )}

                  {localResult && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: localResult.passed ? 'var(--success-bg)' : 'var(--error-bg)',
                        color: localResult.passed ? 'var(--success-text)' : 'var(--error-text)',
                        fontSize: '12.5px',
                        fontWeight: 600
                      }}
                    >
                      {localResult.passed
                        ? `Passed (${localResult.score}/${localResult.total}) — Earned ${localResult.pointsAwarded} pts!`
                        : `Not passed (${localResult.score}/${localResult.total}). Pass mark: ${localResult.passMark}%.`}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {completedQuests.length > 0 && (
            <div className="quiz-collapsible">
              <button
                type="button"
                className="quiz-collapsible-trigger"
                aria-expanded={completedOpen}
                onClick={() => setCompletedOpen((prev) => !prev)}
                data-testid="toggle-completed-quests-btn"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <History size={15} color="var(--primary)" />
                  Completed Quests ({completedQuests.length})
                </span>
                {completedOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {completedOpen && (
                <div className="quiz-history-list">
                  {completedQuests.map((c) => (
                    <div key={c._id} className="quiz-history-row">
                      <span>{c.quest?.title || 'Quest'}</span>
                      <span>
                        <strong>{c.score}/{c.total}</strong> ·{' '}
                        {c.passed ? `Passed (+${c.pointsAwarded} pts)` : 'Failed'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
