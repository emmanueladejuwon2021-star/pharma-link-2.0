import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  BookOpen,
  Calendar,
  Search,
  PlusCircle,
  Filter,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit2,
  Layers
} from 'lucide-react';
import {
  getDepartments,
  getAcademicSessions,
  getCurrentAcademicSession,
  getCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  createAcademicSession,
  setCurrentAcademicSession
} from '../api/academic';

const ELIGIBLE_LEVELS = ['200L', '300L', '400L', '500L'];
const SEMESTERS = ['First Semester', 'Second Semester'];

export default function AcademicSection({ user, token }) {
  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Filters
  const [selectedLevel, setSelectedLevel] = useState(user?.level || 'all');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedSemester, setSelectedSemester] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin mod states
  const isAdmin = user && user.role === 'admin';
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState(null);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [courseFormData, setCourseFormData] = useState({
    code: '',
    title: '',
    department: 'PCH',
    level: user?.level || '300L',
    semester: 'First Semester',
    units: 3,
    description: ''
  });
  const [newSessionData, setNewSessionData] = useState({
    name: '2025/2026',
    currentSemester: 'First Semester',
    isCurrent: true
  });

  const loadData = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);

      const [deptRes, sessionRes, allSessionsRes, courseRes] = await Promise.all([
        getDepartments(),
        getCurrentAcademicSession(),
        getAcademicSessions(token).catch(() => ({ sessions: [] })),
        getCourses(token, {
          level: selectedLevel,
          department: selectedDept,
          semester: selectedSemester,
          search: searchQuery
        })
      ]);

      setDepartments(deptRes.departments || []);
      setCurrentSession(sessionRes.session || null);
      setSessions(allSessionsRes.sessions || []);
      setCourses(courseRes.courses || []);
    } catch (err) {
      setDepartments([]);
      setCurrentSession(null);
      setCourses([]);
      setError(err.message || 'Failed to load academic catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadData();
    }
  }, [token, selectedLevel, selectedDept, selectedSemester, searchQuery]);

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseFormData({
      code: '',
      title: '',
      department: 'PCH',
      level: user?.level || '300L',
      semester: 'First Semester',
      units: 3,
      description: ''
    });
  };

  const handleStartEditCourse = (course) => {
    setEditingCourseId(course._id);
    setCourseFormData({
      code: course.code || '',
      title: course.title || '',
      department: course.department || 'PCH',
      level: course.level || '300L',
      semester: course.semester || 'First Semester',
      units: course.units || 3,
      description: course.description || ''
    });
    setShowAddCourse(true);
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    try {
      setError(null);
      setSuccessMsg(null);
      if (editingCourseId) {
        const res = await updateCourse(token, editingCourseId, courseFormData);
        setSuccessMsg(res.message || `Course ${courseFormData.code} updated successfully.`);
      } else {
        const res = await createCourse(token, courseFormData);
        setSuccessMsg(res.message);
      }
      setShowAddCourse(false);
      resetCourseForm();
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteCourse = async (courseId, courseCode) => {
    try {
      setError(null);
      await deleteCourse(token, courseId);
      setConfirmDeleteCourseId(null);
      setSuccessMsg(`Course ${courseCode} deleted successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    try {
      setError(null);
      await createAcademicSession(token, newSessionData);
      setSuccessMsg(`Academic session ${newSessionData.name} activated.`);
      setShowSessionModal(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleActivateSession = async (session) => {
    try {
      setError(null);
      await setCurrentAcademicSession(token, session._id, session.currentSemester);
      setSuccessMsg(`Active session switched to ${session.name} (${session.currentSemester}).`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="card" data-testid="academic-section">
      {/* Header Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <GraduationCap size={20} color="var(--primary)" />
            Courses & Academic Sessions
          </h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            UNILAG Faculty of Pharmacy: 5 Specialized Departments, Levels 200L–500L, and Accredited Curricula.
          </p>
        </div>

        {/* Current Session Badge */}
        {currentSession ? (
          <div className="status-pill online" style={{ padding: '6px 12px', borderRadius: '8px' }} data-testid="current-session-badge">
            <Calendar size={14} />
            <span>
              Session: <strong>{currentSession.name}</strong> &bull; {currentSession.currentSemester}
            </span>
          </div>
        ) : null}
      </div>

      {/* Admin Action Bar */}
      {isAdmin ? (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
          <button
            onClick={() => setShowAddCourse(!showAddCourse)}
            className="submit-button"
            style={{ margin: 0, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
            data-testid="toggle-add-course-btn"
          >
            <PlusCircle size={14} />
            {showAddCourse ? 'Close Form' : 'Register New Course'}
          </button>

          <button
            onClick={() => setShowSessionModal(!showSessionModal)}
            className="btn-secondary"
            style={{ padding: '6px 12px', fontSize: '13px' }}
            data-testid="toggle-session-modal-btn"
          >
            <Calendar size={14} />
            {showSessionModal ? 'Close Session Setup' : 'Manage Academic Session'}
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="alert-box error" data-testid="academic-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className="alert-box success">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {/* Admin Add/Edit Course Form */}
      {showAddCourse && isAdmin ? (
        <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ fontSize: '14px', fontWeight: 600, margin: 0, color: 'var(--primary)' }}>
              {editingCourseId ? 'Edit Course Details' : 'Register Course into BD-Pharm Curriculum'}
            </h4>
            {editingCourseId && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '3px 8px', fontSize: '11px' }}
                onClick={() => {
                  resetCourseForm();
                  setShowAddCourse(false);
                }}
              >
                Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={handleCreateCourse} className="auth-form" data-testid="create-course-form">
            <div className="form-row">
              <div className="form-group flex-1">
                <label>Course Code (e.g. PCH 301)</label>
                <input
                  type="text"
                  placeholder="PCH 301"
                  value={courseFormData.code}
                  onChange={(e) => setCourseFormData({ ...courseFormData, code: e.target.value })}
                  required
                  data-testid="course-code-input"
                />
              </div>
              <div className="form-group flex-1">
                <label>Course Title</label>
                <input
                  type="text"
                  placeholder="e.g. Medicinal Chemistry I"
                  value={courseFormData.title}
                  onChange={(e) => setCourseFormData({ ...courseFormData, title: e.target.value })}
                  required
                  data-testid="course-title-input"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label>Department</label>
                <select
                  value={courseFormData.department}
                  onChange={(e) => setCourseFormData({ ...courseFormData, department: e.target.value })}
                  data-testid="course-dept-select"
                >
                  {departments.map((dept) => (
                    <option key={dept.code} value={dept.code}>
                      {dept.code} - {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group flex-1">
                <label>Academic Level</label>
                <select
                  value={courseFormData.level}
                  onChange={(e) => setCourseFormData({ ...courseFormData, level: e.target.value })}
                  data-testid="course-level-select"
                >
                  {ELIGIBLE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div className="form-group flex-1">
                <label>Semester</label>
                <select
                  value={courseFormData.semester}
                  onChange={(e) => setCourseFormData({ ...courseFormData, semester: e.target.value })}
                >
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>{sem}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ width: '90px' }}>
                <label>Units</label>
                <input
                  type="number"
                  min="1"
                  max="6"
                  value={courseFormData.units}
                  onChange={(e) => setCourseFormData({ ...courseFormData, units: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Syllabus & Course Description</label>
              <input
                type="text"
                placeholder="Brief course objectives and overview..."
                value={courseFormData.description}
                onChange={(e) => setCourseFormData({ ...courseFormData, description: e.target.value })}
              />
            </div>

            <button type="submit" className="submit-button" data-testid="save-course-btn">
              {editingCourseId ? 'Update Course Changes' : 'Save Course to BD-Pharm Catalog'}
            </button>
          </form>
        </div>
      ) : null}

      {/* Admin New Session Form & Existing Sessions Switcher */}
      {showSessionModal && isAdmin ? (
        <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
          <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px', color: 'var(--primary)' }}>
            Configure Active Academic Session
          </h4>
          <form onSubmit={handleCreateSession} className="auth-form" data-testid="create-session-form">
            <div className="form-row">
              <div className="form-group flex-1">
                <label>Academic Session (YYYY/YYYY)</label>
                <input
                  type="text"
                  placeholder="2025/2026"
                  value={newSessionData.name}
                  onChange={(e) => setNewSessionData({ ...newSessionData, name: e.target.value })}
                  required
                  data-testid="session-name-input"
                />
              </div>
              <div className="form-group flex-1">
                <label>Semester</label>
                <select
                  value={newSessionData.currentSemester}
                  onChange={(e) => setNewSessionData({ ...newSessionData, currentSemester: e.target.value })}
                >
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>{sem}</option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" className="submit-button" data-testid="save-session-btn">
              Set as Active Session
            </button>
          </form>

          {sessions.length > 0 && (
            <div style={{ marginTop: '14px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                Existing Academic Sessions
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {sessions.map((sess) => (
                  <div
                    key={sess._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      fontSize: '12px'
                    }}
                  >
                    <span>
                      <strong>{sess.name}</strong> &bull; {sess.currentSemester}
                    </span>
                    {sess.isCurrent ? (
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)' }}>Active</span>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                        onClick={() => handleActivateSession(sess)}
                      >
                        Set Active
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Departments Overview Cards */}
      <div style={{ marginBottom: '18px' }}>
        <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase' }}>
          Faculty Departments
        </h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '8px' }}>
          <div
            onClick={() => setSelectedDept('all')}
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: `1px solid ${selectedDept === 'all' ? 'var(--primary)' : 'var(--border)'}`,
              background: selectedDept === 'all' ? 'var(--primary-light)' : 'var(--surface)',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-main)' }}>All Departments</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Complete faculty curriculum</div>
          </div>
          {departments.map((dept) => (
            <div
              key={dept.code}
              onClick={() => setSelectedDept(selectedDept === dept.code ? 'all' : dept.code)}
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: `1px solid ${selectedDept === dept.code ? 'var(--primary)' : 'var(--border)'}`,
                background: selectedDept === dept.code ? 'var(--primary-light)' : 'var(--surface)',
                cursor: 'pointer'
              }}
              data-testid={`dept-card-${dept.code}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--primary)' }}>{dept.code}</span>
                <span style={{ fontSize: '11px', background: 'var(--surface-subtle)', color: 'var(--text-secondary)', padding: '2px 6px', borderRadius: '10px' }}>
                  {dept.courseCount} courses
                </span>
              </div>
              <div style={{ fontSize: '11px', fontWeight: 500, marginTop: '2px', lineHeight: 1.2, color: 'var(--text-main)' }}>
                {dept.name}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px', background: 'var(--surface-muted)', border: '1px solid var(--border)', padding: '10px', borderRadius: '10px' }}>
        {/* Level filter */}
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedLevel('all')}
            className={`auth-tab-btn ${selectedLevel === 'all' ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: '12px' }}
          >
            All Levels
          </button>
          {ELIGIBLE_LEVELS.map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSelectedLevel(lvl)}
              className={`auth-tab-btn ${selectedLevel === lvl ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: '12px' }}
              data-testid={`level-filter-${lvl}`}
            >
              {lvl} {user?.level === lvl ? '★' : ''}
            </button>
          ))}
        </div>

        {/* Semester Filter */}
        <select
          value={selectedSemester}
          onChange={(e) => setSelectedSemester(e.target.value)}
          style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '12px' }}
          data-testid="semester-filter"
        >
          <option value="all">All Semesters</option>
          <option value="First Semester">First Semester</option>
          <option value="Second Semester">Second Semester</option>
        </select>

        {/* Keyword Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: '160px' }}>
          <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search course code or title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', padding: '5px 8px 5px 26px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '12px' }}
            data-testid="course-search-input"
          />
        </div>
      </div>

      {/* Course Catalog List */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 600 }}>
            Curriculum Courses ({courses.length})
          </span>
          {loading && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Loading courses...</span>}
        </div>

        {courses.length === 0 && !loading ? (
          <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }}>
            No courses found matching the selected filters.
          </div>
        ) : (
          <div className="feature-grid" data-testid="courses-grid" style={{ marginTop: 0 }}>
            {courses.map((course) => (
              <div key={course._id} className="feature-box" data-testid={`course-card-${course.code}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--primary)' }}>
                    {course.code}
                  </span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <span style={{ fontSize: '10px', background: 'var(--info-bg)', color: 'var(--info-text)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {course.units} Units
                    </span>
                    <span style={{ fontSize: '10px', background: 'var(--indigo-bg)', color: 'var(--indigo-text)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {course.level}
                    </span>
                  </div>
                </div>

                <h4 style={{ fontSize: '13px', color: 'var(--text-main)', marginTop: '4px', marginBottom: '4px' }}>
                  {course.title}
                </h4>

                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  <strong>Dept:</strong> {course.department} &bull; {course.semester}
                </div>

                {course.description ? (
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.3 }}>
                    {course.description}
                  </p>
                ) : null}

                {isAdmin ? (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                    {confirmDeleteCourseId === course._id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(course._id, course.code)}
                          style={{
                            color: '#fff',
                            background: 'var(--danger, #dc2626)',
                            border: 'none',
                            borderRadius: '5px',
                            padding: '3px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                          data-testid={`confirm-delete-course-btn-${course.code}`}
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourseId(null)}
                          className="btn-secondary"
                          style={{ padding: '3px 8px', fontSize: '11px' }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartEditCourse(course)}
                          style={{
                            color: 'var(--primary)',
                            fontSize: '11px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer'
                          }}
                          title="Edit Course"
                          data-testid={`edit-course-btn-${course.code}`}
                        >
                          <Edit2 size={12} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourseId(course._id)}
                          style={{
                            color: 'var(--danger)',
                            fontSize: '11px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer'
                          }}
                          title="Delete Course"
                          data-testid={`delete-course-btn-${course.code}`}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
