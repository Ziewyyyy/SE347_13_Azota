import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import * as teacherApi from '../../services/teacherQuestionExamService';
import '../../styles/TeacherExamGrading.css';

const statusLabels = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  AUTO_SUBMITTED: 'Tự động nộp',
  GRADED: 'Đã chấm',
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
};

function useRemote(loader, deps) {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    loader()
      .then((data) => {
        if (active) setState({ loading: false, error: '', data });
      })
      .catch((error) => {
        if (active) {
          setState({
            loading: false,
            error: teacherApi.serviceError(error),
            data: null,
          });
        }
      });
    return () => { active = false; };
    // The loader is intentionally refreshed when its explicit dependencies change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  return [state, reload];
}

function StateMessage({ loading, error, empty, onRetry }) {
  if (loading) return <div className="teg-state">Đang tải dữ liệu từ máy chủ…</div>;
  if (error) {
    return (
      <div className="teg-state teg-error" role="alert">
        <span>{error}</span>
        {onRetry && <button type="button" onClick={onRetry}>Thử lại</button>}
      </div>
    );
  }
  if (empty) return <div className="teg-state">{empty}</div>;
  return null;
}

export default function TeacherExamGrading() {
  const { user } = useAuth();
  const [classId, setClassId] = useState('');
  const [examId, setExamId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedAttempt, setSelectedAttempt] = useState(null);

  const [classesState, reloadClasses] = useRemote(
    () => teacherApi.listTeacherClasses(user),
    [user?.teacherId, user?.teacherCode],
  );
  const [examsState, reloadExams] = useRemote(
    () => classId ? teacherApi.listExams(classId) : Promise.resolve([]),
    [classId],
  );
  const [attemptsState, reloadAttempts] = useRemote(
    () => examId ? teacherApi.listExamAttempts(examId) : Promise.resolve([]),
    [examId],
  );

  const exams = Array.isArray(examsState.data) ? examsState.data : [];
  const attempts = useMemo(
    () => (Array.isArray(attemptsState.data) ? attemptsState.data : []),
    [attemptsState.data],
  );
  const filteredAttempts = useMemo(
    () => attempts.filter((attempt) => !statusFilter || attempt.status === statusFilter),
    [attempts, statusFilter],
  );

  const stats = useMemo(() => ({
    total: attempts.length,
    submitted: attempts.filter((item) => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(item.status)).length,
    graded: attempts.filter((item) => item.status === 'GRADED').length,
    inProgress: attempts.filter((item) => item.status === 'IN_PROGRESS').length,
  }), [attempts]);

  const handleClassChange = (event) => {
    setClassId(event.target.value);
    setExamId('');
    setSelectedAttempt(null);
  };

  const handleExamChange = (event) => {
    setExamId(event.target.value);
    setSelectedAttempt(null);
  };

  return (
    <section className="teg-page">
      <header className="teg-heading">
        <div>
          <span className="teg-eyebrow">TEACHER WORKSPACE</span>
          <h1>Chấm bài thi</h1>
          <p>Theo dõi lượt thi của sinh viên và kiểm tra trạng thái chấm điểm.</p>
        </div>
        <button type="button" className="teg-refresh" onClick={() => { reloadClasses(); reloadExams(); reloadAttempts(); }}>
          Làm mới dữ liệu
        </button>
      </header>

      <div className="teg-filters">
        <label>
          Lớp học
          <select value={classId} onChange={handleClassChange} disabled={classesState.loading || Boolean(classesState.error)}>
            <option value="">Chọn lớp phụ trách</option>
            {(classesState.data || []).map((item) => (
              <option key={item.classId} value={item.classId}>{item.classCode} – {item.className}</option>
            ))}
          </select>
        </label>
        <label>
          Bài thi
          <select value={examId} onChange={handleExamChange} disabled={!classId || examsState.loading || Boolean(examsState.error)}>
            <option value="">Chọn bài thi</option>
            {exams.map((item) => (
              <option key={item.examId} value={item.examId}>{item.title}</option>
            ))}
          </select>
        </label>
        <label>
          Trạng thái lượt thi
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      <StateMessage {...classesState} onRetry={reloadClasses} />
      {classId && <StateMessage {...examsState} onRetry={reloadExams} empty={!exams.length && "Lớp này chưa có bài thi."} />}
      {examId && <StateMessage {...attemptsState} onRetry={reloadAttempts} empty={!attempts.length && "Chưa có sinh viên tham gia bài thi này."} />}

      {examId && !attemptsState.loading && !attemptsState.error && (
        <>
          <div className="teg-stats">
            <article><span>Tổng lượt thi</span><strong>{stats.total}</strong></article>
            <article><span>Chờ chấm</span><strong>{stats.submitted}</strong></article>
            <article><span>Đã chấm</span><strong>{stats.graded}</strong></article>
            <article><span>Đang làm</span><strong>{stats.inProgress}</strong></article>
          </div>

          <div className="teg-table-card">
            <div className="teg-table-heading">
              <div><h2>Danh sách lượt thi</h2><p>Dữ liệu được lấy từ API bài thi của Backend.</p></div>
              <span>{filteredAttempts.length} lượt</span>
            </div>
            <div className="teg-table-scroll">
              <table className="teg-table">
                <thead>
                  <tr>
                    <th>Sinh viên</th>
                    <th>MSSV</th>
                    <th>Thời gian nộp</th>
                    <th>Trạng thái</th>
                    <th>Điểm hiện tại</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAttempts.map((attempt) => (
                    <tr key={attempt.attemptId}>
                      <td><strong>{attempt.fullName || 'Chưa có tên'}</strong><small>{attempt.email || '—'}</small></td>
                      <td>{attempt.studentCode || '—'}</td>
                      <td>{formatDate(attempt.submittedAt)}</td>
                      <td><span className={`teg-badge teg-${String(attempt.status || '').toLowerCase()}`}>{statusLabels[attempt.status] || attempt.status || 'Không rõ'}</span></td>
                      <td>{attempt.score === null || attempt.score === undefined ? '—' : attempt.score}</td>
                      <td><button type="button" className="teg-view" disabled={attempt.status === 'IN_PROGRESS'} onClick={() => setSelectedAttempt(attempt)}>Xem lượt thi</button></td>
                    </tr>
                  ))}
                  {filteredAttempts.length === 0 && (
                    <tr><td colSpan="6" className="teg-no-rows">Không có lượt thi phù hợp bộ lọc.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {selectedAttempt && (
        <div className="teg-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelectedAttempt(null)}>
          <section className="teg-detail" role="dialog" aria-modal="true" aria-label="Chi tiết lượt thi">
            <header><div><span className="teg-eyebrow">ATTEMPT DETAIL</span><h2>Chi tiết lượt thi</h2></div><button type="button" className="teg-close" onClick={() => setSelectedAttempt(null)} aria-label="Đóng">×</button></header>
            <div className="teg-student-summary">
              <strong>{selectedAttempt.fullName || 'Chưa có tên sinh viên'}</strong>
              <span>{selectedAttempt.studentCode || 'Chưa có MSSV'} · {selectedAttempt.email || 'Không có email'}</span>
              <span>Bắt đầu: {formatDate(selectedAttempt.startedAt)}</span>
              <span>Nộp bài: {formatDate(selectedAttempt.submittedAt)}</span>
            </div>
            <AttemptAnswers key={selectedAttempt.attemptId} attemptId={selectedAttempt.attemptId} onGraded={reloadAttempts} />
            <footer><button type="button" className="teg-refresh" onClick={() => setSelectedAttempt(null)}>Đóng</button></footer>
          </section>
        </div>
      )}
    </section>
  );
}

function AttemptAnswers({ attemptId, onGraded }) {
  const [state, reload] = useRemote(() => teacherApi.getAttemptDetail(attemptId), [attemptId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const detail = state.data;
  async function save(event, question) {
    event.preventDefault();
    if (busy) return;
    const raw = new FormData(event.currentTarget).get('score');
    const score = Number(raw);
    if (raw === '' || !Number.isFinite(score) || score < 0 || score > Number(question.score)) {
      setError('Điểm không hợp lệ.'); return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      await teacherApi.gradeEssay(attemptId, { questionId: question.questionId, score });
      setNotice('Đã lưu điểm.'); reload(); onGraded();
    } catch (err) { setError(teacherApi.serviceError(err)); }
    finally { setBusy(false); }
  }
  return <div>
    <StateMessage {...state} onRetry={reload} />
    {error && <p role="alert" className="teg-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!state.loading && !state.error && detail && <>
      <h3>Tổng điểm: {detail.score ?? '—'} / {detail.totalScore}</h3>
      <p>Trạng thái: {statusLabels[detail.status] || detail.status}</p>
      {detail.questions.map((q, i) => <article className="teg-question" key={q.questionId}>
        <h3>Câu {i + 1}: {q.content}</h3>
        <p>Điểm: {q.earnedScore ?? 'Chưa chấm'} / {q.score}</p>
        {q.type === 'ESSAY' ? <>
          <p className="teg-answer">{q.essayAnswer || 'Không có câu trả lời.'}</p>
          {['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(detail.status) && <form onSubmit={e => save(e, q)}>
            <label>Điểm tự luận <input key={String(q.earnedScore)} name="score" type="number" min="0" max={q.score} step="0.01" required defaultValue={q.earnedScore ?? ''} disabled={busy} /></label>
            <button className="teg-view" disabled={busy} type="submit">Lưu điểm</button>
          </form>}
        </> : <ul>{(q.options || []).map(option => <li key={option.optionId}>{option.content}{(q.selectedOptions || []).includes(option.optionId) ? ' (Đã chọn)' : ''}{option.isCorrect ? ' ✓ Đáp án đúng' : ''}</li>)}</ul>}
      </article>)}
    </>}
  </div>;
}
