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
      {classId && <StateMessage {...examsState} onRetry={reloadExams} empty="Lớp này chưa có bài thi." />}
      {examId && <StateMessage {...attemptsState} onRetry={reloadAttempts} empty="Chưa có sinh viên tham gia bài thi này." />}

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
                      <td><button type="button" className="teg-view" onClick={() => setSelectedAttempt(attempt)}>Xem lượt thi</button></td>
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
              <span>Trạng thái: {statusLabels[selectedAttempt.status] || selectedAttempt.status}</span>
              <span>Điểm hiện tại: {selectedAttempt.score ?? 'Chưa có điểm'}</span>
            </div>
            <div className="teg-api-blocker" role="status">
              <strong>Chưa thể hiển thị câu trả lời để chấm tự luận</strong>
              <p>API <code>GET /exams/:id/attempts</code> hiện chỉ trả về thông tin lượt thi và sinh viên; Backend chưa trả về nội dung câu trả lời trong <code>student_answers</code> và điểm tối đa từng câu. Vì vậy giao diện chưa gửi lệnh chấm điểm để tránh chấm nhầm câu hoặc nhập điểm vượt giới hạn.</p>
              <p>Cần Backend bổ sung dữ liệu câu trả lời tự luận theo từng lượt thi. Sau khi có response thực tế, có thể hoàn thiện form chấm và gọi API <code>POST /exams/attempts/:attemptId/grade-essay</code>.</p>
            </div>
            <footer><button type="button" className="teg-refresh" onClick={() => setSelectedAttempt(null)}>Đóng</button></footer>
          </section>
        </div>
      )}
    </section>
  );
}
