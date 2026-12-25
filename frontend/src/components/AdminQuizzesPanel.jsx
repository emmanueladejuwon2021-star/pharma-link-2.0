import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, CheckCircle2, AlertCircle, Loader2, HelpCircle, Award } from 'lucide-react';
import { parseJsonResponse } from '../api/http';

const LEVELS = ['All Levels', '200L', '300L', '400L', '500L'];
const emptyQuestion = () => ({ prompt: '', options: ['', '', '', ''], correctIndex: 0 });

export default function AdminQuizzesPanel({ token }) {
  const [subTab, setSubTab] = useState('quizzes'); // 'quizzes' | 'quests'
  const [quizzes, setQuizzes] = useState([]);
  const [quests, setQuests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Quiz form
  const [quizTitle, setQuizTitle] = useState('');
  const [quizTopic, setQuizTopic] = useState('');
  const [quizDateKey, setQuizDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [quizLevel, setQuizLevel] = useState('All Levels');
  const [quizStatus, setQuizStatus] = useState('published');
  const [questions, setQuestions] = useState([emptyQuestion()]);

  // Quest extra fields
  const [questDesc, setQuestDesc] = useState('');
  const [questDifficulty, setQuestDifficulty] = useState('medium');
  const [questPassMark, setQuestPassMark] = useState(60);
  const [questReward, setQuestReward] = useState(50);
  const [questDays, setQuestDays] = useState(7);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [qzRes, qsRes] = await Promise.all([
        fetch('/api/quizzes/admin/all', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/quests/admin/all', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      const [qzData, qsData] = await Promise.all([
        parseJsonResponse(qzRes, 'Could not load quizzes.'),
        parseJsonResponse(qsRes, 'Could not load quests.')
      ]);
      setQuizzes(qzData.quizzes || []);
      setQuests(qsData.quests || []);
    } catch (err) {
      setError(err.message || 'Could not load quizzes and quests.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateQuestion = (idx, field, value) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, [field]: value } : q)));
  };

  const updateOption = (qIdx, oIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx ? { ...q, options: q.options.map((opt, j) => (j === oIdx ? value : opt)) } : q
      )
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const cleanedQuestions = questions.map((q) => ({
      prompt: q.prompt.trim(),
      options: q.options.map((o) => o.trim()).filter(Boolean),
      correctIndex: Number(q.correctIndex) || 0
    }));

    if (!quizTitle.trim()) {
      setError('Title is required.');
      return;
    }
    if (cleanedQuestions.some((q) => !q.prompt || q.options.length < 2)) {
      setError('Each question needs a prompt and at least 2 answer options.');
      return;
    }

    setSaving(true);
    try {
      if (subTab === 'quizzes') {
        const res = await fetch('/api/quizzes/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            title: quizTitle.trim(),
            topic: quizTopic.trim(),
            dateKey: quizDateKey,
            targetLevels: [quizLevel],
            status: quizStatus,
            questions: cleanedQuestions
          })
        });
        await parseJsonResponse(res, 'Could not create quiz.');
        setMsg('Daily Dose quiz created!');
      } else {
        const startsAt = new Date();
        const endsAt = new Date(Date.now() + Math.max(1, Number(questDays) || 7) * 86400000);
        const res = await fetch('/api/quests/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            title: quizTitle.trim(),
            description: questDesc.trim(),
            difficulty: questDifficulty,
            passMark: Number(questPassMark) || 60,
            rewardPoints: Number(questReward) || 50,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            targetLevels: [quizLevel],
            status: quizStatus,
            questions: cleanedQuestions
          })
        });
        await parseJsonResponse(res, 'Could not create quest.');
        setMsg('Quest created!');
      }
      setQuizTitle('');
      setQuizTopic('');
      setQuestDesc('');
      setQuestions([emptyQuestion()]);
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not save item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (type, item) => {
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    const url = type === 'quiz' ? `/api/quizzes/admin/${item._id}` : `/api/quests/admin/${item._id}`;
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus })
      });
      await parseJsonResponse(res, 'Could not update status.');
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not update status.');
    }
  };

  const handleDelete = async (type, id) => {
    const url = type === 'quiz' ? `/api/quizzes/admin/${id}` : `/api/quests/admin/${id}`;
    try {
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      await parseJsonResponse(res, 'Could not delete item.');
      setMsg('Deleted successfully.');
      loadAll();
    } catch (err) {
      setError(err.message || 'Could not delete item.');
    }
  };

  const list = subTab === 'quizzes' ? quizzes : quests;

  return (
    <div className="admin-section" data-testid="admin-quizzes-panel">
      <div className="admin-card" style={{ marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className={subTab === 'quizzes' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => setSubTab('quizzes')}
            >
              <HelpCircle size={13} /> Daily Dose Quizzes ({quizzes.length})
            </button>
            <button
              type="button"
              className={subTab === 'quests' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => setSubTab('quests')}
            >
              <Award size={13} /> Weekly Quests ({quests.length})
            </button>
          </div>
        </div>

        {msg && (
          <div className="alert-box success" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
            <CheckCircle2 size={14} /> <span>{msg}</span>
          </div>
        )}
        {error && (
          <div className="alert-box error" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
            <AlertCircle size={14} /> <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="form-row">
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label>{subTab === 'quizzes' ? 'Quiz Title *' : 'Quest Title *'}</label>
              <input
                type="text"
                placeholder={subTab === 'quizzes' ? 'e.g. Pharmacology Daily Dose #1' : 'e.g. Beta-Lactam Mastery Quest'}
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                required
              />
            </div>
            {subTab === 'quizzes' ? (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label>Topic</label>
                <input
                  type="text"
                  placeholder="e.g. Autonomic Pharmacology"
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                />
              </div>
            ) : (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label>Difficulty</label>
                <select value={questDifficulty} onChange={(e) => setQuestDifficulty(e.target.value)}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            )}
          </div>

          {subTab === 'quests' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Description</label>
              <input
                type="text"
                placeholder="Brief challenge overview for students..."
                value={questDesc}
                onChange={(e) => setQuestDesc(e.target.value)}
              />
            </div>
          )}

          <div className="form-row">
            {subTab === 'quizzes' ? (
              <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                <label>Publish Date</label>
                <input type="date" value={quizDateKey} onChange={(e) => setQuizDateKey(e.target.value)} required />
              </div>
            ) : (
              <>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label>Pass Mark (%)</label>
                  <input type="number" min={1} max={100} value={questPassMark} onChange={(e) => setQuestPassMark(e.target.value)} />
                </div>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label>Reward Points</label>
                  <input type="number" min={0} max={1000} value={questReward} onChange={(e) => setQuestReward(e.target.value)} />
                </div>
                <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                  <label>Open Days</label>
                  <input type="number" min={1} max={60} value={questDays} onChange={(e) => setQuestDays(e.target.value)} />
                </div>
              </>
            )}
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label>Target Level</label>
              <select value={quizLevel} onChange={(e) => setQuizLevel(e.target.value)}>
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
              <label>Status</label>
              <select value={quizStatus} onChange={(e) => setQuizStatus(e.target.value)}>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            <strong style={{ fontSize: '0.84rem' }}>Questions ({questions.length})</strong>
            {questions.map((q, qIdx) => (
              <div key={qIdx} style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder={`Question ${qIdx + 1} prompt`}
                    value={q.prompt}
                    onChange={(e) => updateQuestion(qIdx, 'prompt', e.target.value)}
                    style={{ flex: 1 }}
                    required
                  />
                  {questions.length > 1 && (
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}>
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '6px' }}>
                  {q.options.map((opt, oIdx) => (
                    <label key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}>
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={q.correctIndex === oIdx}
                        onChange={() => updateQuestion(qIdx, 'correctIndex', oIdx)}
                        title="Mark as correct answer"
                      />
                      <input
                        type="text"
                        placeholder={`Option ${oIdx + 1}`}
                        value={opt}
                        onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                        style={{ width: '100%' }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
                disabled={questions.length >= 20}
              >
                <Plus size={13} /> Add Question
              </button>
              <button type="submit" className="btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : subTab === 'quizzes' ? 'Create Daily Quiz' : 'Create Quest'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="admin-card">
        <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem' }}>
          Existing {subTab === 'quizzes' ? 'Daily Quizzes' : 'Quests'}
        </h4>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
            <Loader2 size={14} className="admin-spin" /> Loading...
          </div>
        ) : list.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            No {subTab} created yet. Use the form above to add one!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {list.map((item) => (
              <div
                key={item._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  padding: '8px 10px',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '0.84rem'
                }}
              >
                <div>
                  <strong>{item.title}</strong>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {subTab === 'quizzes' ? `${item.dateKey} · ` : `${item.difficulty} · ${item.rewardPoints} pts · `}
                    {(item.questions || []).length} question(s) · {(item.targetLevels || ['All Levels']).join(', ')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => handleToggleStatus(subTab === 'quizzes' ? 'quiz' : 'quest', item)}
                  >
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    style={{ color: '#dc2626' }}
                    onClick={() => handleDelete(subTab === 'quizzes' ? 'quiz' : 'quest', item._id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
