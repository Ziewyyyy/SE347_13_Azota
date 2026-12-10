import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import * as teacherApi from '../../services/teacherQuestionExamService';
import '../../styles/TeacherQuestionExam.css';

const TYPES = [
  ['MULTIPLE_CHOICE', 'Một đáp án đúng'],
  ['MULTIPLE_ANSWER', 'Nhiều đáp án đúng'],
  ['TRUE_FALSE', 'Đúng / Sai'],
  ['ESSAY', 'Tự luận'],
];
const DIFFICULTIES = [['EASY', 'Dễ'], ['MEDIUM', 'Trung bình'], ['HARD', 'Khó']];
const RESULT_MODES = [
  ['VIEW_IMMEDIATELY', 'Xem ngay sau khi nộp'],
  ['VIEW_AFTER_CLOSE', 'Xem sau khi đóng bài thi'],
  ['NO_VIEW', 'Không công bố kết quả'],
];
const dateTimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
};
const toIso = (value) => value ? new Date(value).toISOString() : '';

function useRemote(loader, deps) {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    setState({ loading: true, error: '', data: null });
    loader().then((data) => active && setState({ loading: false, error: '', data }))
      .catch((error) => active && setState({ loading: false, error: teacherApi.serviceError(error), data: null }));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);
  return [state, reload];
}

function Notice({ state, onRetry }) {
  if (state.loading) return <div className="tqe-notice">Đang tải dữ liệu từ máy chủ…</div>;
  if (state.error) return <div className="tqe-notice tqe-error" role="alert">{state.error}{onRetry && <button onClick={onRetry}>Thử lại</button>}</div>;
  return null;
}
function Modal({ title, onClose, children }) {
  return <div className="tqe-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="tqe-modal" role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button type="button" className="tqe-icon-btn" onClick={onClose} aria-label="Đóng">×</button></header>
      {children}
    </section>
  </div>;
}
function FormActions({ busy, error, onCancel }) {
  return <><div className="tqe-form-error" role="alert">{error}</div><div className="tqe-actions"><button className="tqe-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button><button type="button" className="tqe-secondary" disabled={busy} onClick={onCancel}>Hủy</button></div></>;
}
function QuestionForm({ item, subjects, onClose, onSaved }) {
  const [type, setType] = useState(item?.type || 'MULTIPLE_CHOICE');
  const [options, setOptions] = useState(item?.options?.map((option) => ({ content: option.content, isCorrect: Boolean(option.isCorrect) })) || [{ content: '', isCorrect: true }, { content: '', isCorrect: false }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsOptions = type !== 'ESSAY';
  const setOption = (index, patch) => setOptions((old) => old.map((option, i) => i === index ? { ...option, ...patch } : option));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const form = new FormData(event.currentTarget);
      const body = {
        ...(item ? {} : { subjectId: form.get('subjectId') }),
        type,
        content: String(form.get('content') || '').trim(),
        difficulty: form.get('difficulty'),
        defaultScore: Number(form.get('defaultScore')),
        options: needsOptions ? options.map((option, index) => ({ ...option, content: option.content.trim(), orderIndex: index })) : [],
      };
      if (body.content.length < 5) throw new Error('Nội dung câu hỏi phải có ít nhất 5 ký tự.');
      if (needsOptions && (options.length < 2 || options.some((option) => !option.content.trim()))) throw new Error('Cần ít nhất 2 đáp án và không được để trống.');
      if (type === 'MULTIPLE_CHOICE' || type === 'TRUE_FALSE') {
        if (options.filter((option) => option.isCorrect).length !== 1) throw new Error('Loại câu hỏi này cần chính xác một đáp án đúng.');
      }
      if (type === 'MULTIPLE_ANSWER' && !options.some((option) => option.isCorrect)) throw new Error('Hãy chọn ít nhất một đáp án đúng.');
      if (type === 'TRUE_FALSE' && options.length !== 2) throw new Error('Câu Đúng/Sai phải có đúng hai lựa chọn.');
      if (item) await teacherApi.updateQuestion(item.questionId, body); else await teacherApi.createQuestion(body);
      onSaved();
    } catch (err) { setError(teacherApi.serviceError(err)); }
    finally { setBusy(false); }
  };
  return <Modal title={item ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'} onClose={onClose}>
    <form className="tqe-form" onSubmit={submit}>
      {!item && <label>Môn học<select name="subjectId" required defaultValue=""><option value="" disabled>Chọn môn học</option>{subjects.map((subject) => <option key={subject.subjectId} value={subject.subjectId}>{subject.subjectCode} – {subject.subjectName}</option>)}</select></label>}
      <label>Loại câu hỏi<select value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Nội dung câu hỏi<textarea name="content" required minLength={5} rows={4} defaultValue={item?.content || ''} placeholder="Nhập nội dung câu hỏi…" /></label>
      <div className="tqe-two-cols"><label>Độ khó<select name="difficulty" defaultValue={item?.difficulty || 'MEDIUM'}>{DIFFICULTIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Điểm mặc định<input name="defaultScore" type="number" min="0.25" step="0.25" defaultValue={item?.defaultScore ?? 1} /></label></div>
      {needsOptions && <div className="tqe-options"><div className="tqe-section-title"><strong>Danh sách đáp án</strong>{type !== 'TRUE_FALSE' && <button type="button" className="tqe-link" onClick={() => setOptions((old) => [...old, { content: '', isCorrect: false }])}>+ Thêm đáp án</button>}</div>
        {options.map((option, index) => <div className="tqe-option" key={index}><input aria-label={`Nội dung đáp án ${index + 1}`} value={option.content} onChange={(e) => setOption(index, { content: e.target.value })} placeholder={`Đáp án ${index + 1}`} /><label className="tqe-correct"><input type={type === 'MULTIPLE_ANSWER' ? 'checkbox' : 'radio'} name="correct-option" checked={option.isCorrect} onChange={(e) => setOptions((old) => old.map((row, i) => ({ ...row, isCorrect: type === 'MULTIPLE_ANSWER' ? (i === index ? e.target.checked : row.isCorrect) : i === index })))} /> Đúng</label>{type !== 'TRUE_FALSE' && options.length > 2 && <button type="button" className="tqe-icon-btn" onClick={() => setOptions((old) => old.filter((_, i) => i !== index))}>×</button>}</div>)}
      </div>}
      <FormActions busy={busy} error={error} onCancel={onClose} />
    </form>
  </Modal>;
}

export function TeacherQuestions() {
  const [subjectsState, reloadSubjects] = useRemote(async () => { const r = await import('../../services/teacherService'); return r.subjects(); }, []);
  const [search, setSearch] = useState(''); const [type, setType] = useState(''); const [difficulty, setDifficulty] = useState('');
  const [formItem, setFormItem] = useState(null); const [editLoading, setEditLoading] = useState(false); const [editError, setEditError] = useState('');
  const [state, reload] = useRemote(() => teacherApi.listQuestions({ search, type: type || undefined, difficulty: difficulty || undefined }), [search, type, difficulty]);
  const rows = state.data?.rows || [];
  const subjects = subjectsState.data || [];
  const openEdit = async (row) => { setEditLoading(true); setEditError(''); try { setFormItem(await teacherApi.getQuestion(row.questionId)); } catch (e) { setEditError(teacherApi.serviceError(e)); } finally { setEditLoading(false); } };
  const disable = async (row) => { if (!window.confirm('Vô hiệu hóa câu hỏi này? Câu hỏi đã dùng trong đề thi lịch sử sẽ không bị xóa vật lý.')) return; try { await teacherApi.disableQuestion(row.questionId); reload(); } catch (e) { setEditError(teacherApi.serviceError(e)); } };
  return <div className="tqe-page"><div className="tqe-heading"><div><span className="tqe-eyebrow">TEACHER WORKSPACE</span><h1>Ngân hàng câu hỏi</h1><p>Tạo và quản lý câu hỏi theo môn học, loại câu hỏi và độ khó.</p></div><button className="tqe-primary" disabled={!subjectsState.data?.length} onClick={() => setFormItem('new')}>+ Tạo câu hỏi</button></div>
    <Notice state={subjectsState} onRetry={reloadSubjects} /><Notice state={state} onRetry={reload} />{editError && <div className="tqe-notice tqe-error">{editError}</div>}
    <div className="tqe-toolbar"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm nội dung câu hỏi…" /><select value={type} onChange={(e) => setType(e.target.value)}><option value="">Tất cả loại câu hỏi</option>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option value="">Tất cả độ khó</option>{DIFFICULTIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
    {!state.loading && !state.error && rows.length === 0 && <div className="tqe-empty"><h3>Chưa có câu hỏi</h3><p>Tạo câu hỏi đầu tiên để sử dụng trong đề thi.</p></div>}
    <div className="tqe-table-wrap"><table className="tqe-table"><thead><tr><th>Nội dung</th><th>Môn học</th><th>Loại</th><th>Độ khó</th><th>Điểm</th><th>Thao tác</th></tr></thead><tbody>{rows.map((row) => <tr key={row.questionId}><td className="tqe-question-cell">{row.content}</td><td>{row.subjectCode || '—'}<small>{row.subjectName}</small></td><td>{TYPES.find(([v]) => v === row.type)?.[1] || row.type}</td><td><span className={`tqe-badge ${row.difficulty?.toLowerCase()}`}>{DIFFICULTIES.find(([v]) => v === row.difficulty)?.[1] || row.difficulty}</span></td><td>{row.defaultScore}</td><td><div className="tqe-row-actions"><button onClick={() => openEdit(row)}>Sửa</button><button className="tqe-danger-link" onClick={() => disable(row)}>Vô hiệu hóa</button></div></td></tr>)}</tbody></table></div>
    {editLoading && <div className="tqe-notice">Đang tải chi tiết câu hỏi…</div>}
    {formItem && <QuestionForm item={formItem === 'new' ? null : formItem} subjects={subjects} onClose={() => setFormItem(null)} onSaved={() => { setFormItem(null); reload(); }} />}
  </div>;
}

function ExamForm({ classes, onClose, onCreated }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event) => { event.preventDefault(); setBusy(true); setError(''); try { const f = new FormData(event.currentTarget); const startTime = toIso(f.get('startTime')); const endTime = toIso(f.get('endTime')); if (new Date(endTime) <= new Date(startTime)) throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu.'); const classId = f.get('classId'); const exam = await teacherApi.createExam(classId, { title: f.get('title'), description: f.get('description'), startTime, endTime, durationMinutes: Number(f.get('durationMinutes')), maxAttempts: Number(f.get('maxAttempts')), totalScore: Number(f.get('totalScore')), shuffleQuestions: f.has('shuffleQuestions'), shuffleAnswers: f.has('shuffleAnswers'), resultMode: f.get('resultMode') }); onCreated(classId, exam); } catch (e) { setError(teacherApi.serviceError(e)); } finally { setBusy(false); } };
  return <Modal title="Tạo bài thi" onClose={onClose}><form className="tqe-form" onSubmit={submit}><label>Lớp học<select name="classId" required defaultValue=""><option value="" disabled>Chọn lớp</option>{classes.map((c) => <option key={c.classId} value={c.classId}>{c.classCode} – {c.className}</option>)}</select></label><label>Tên bài thi<input name="title" required minLength={3} /></label><label>Mô tả<textarea name="description" rows={2} /></label><div className="tqe-two-cols"><label>Thời gian mở<input name="startTime" type="datetime-local" required /></label><label>Thời gian đóng<input name="endTime" type="datetime-local" required /></label><label>Thời lượng (phút)<input name="durationMinutes" type="number" min="1" defaultValue="45" required /></label><label>Số lượt làm tối đa<input name="maxAttempts" type="number" min="1" defaultValue="1" required /></label><label>Tổng điểm<input name="totalScore" type="number" min="1" step="0.25" defaultValue="10" required /></label><label>Công bố kết quả<select name="resultMode">{RESULT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></div><label className="tqe-check"><input type="checkbox" name="shuffleQuestions" /> Xáo trộn câu hỏi</label><label className="tqe-check"><input type="checkbox" name="shuffleAnswers" /> Xáo trộn đáp án</label><FormActions busy={busy} error={error} onCancel={onClose} /></form></Modal>;
}
function ExamQuestionPicker({ exam, classRoom, onClose, onSaved }) {
  const [filters, setFilters] = useState({ search: '', type: '', difficulty: '' });
  const [state, reload] = useRemote(() => teacherApi.listQuestions({ subjectId: classRoom.subjectId, search: filters.search || undefined, type: filters.type || undefined, difficulty: filters.difficulty || undefined }), [classRoom.subjectId, filters.search, filters.type, filters.difficulty]);
  const [selected, setSelected] = useState({}); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const save = async () => { const questions = Object.entries(selected).filter(([, value]) => value.checked).map(([questionId], index) => ({ questionId, score: Number(selected[questionId].score || 1), orderIndex: index })); if (!questions.length) { setError('Chọn ít nhất một câu hỏi.'); return; } setBusy(true); setError(''); try { await teacherApi.addExamQuestions(exam.examId, questions); onSaved(); } catch (e) { setError(teacherApi.serviceError(e)); } finally { setBusy(false); } };
  return <Modal title="Thêm câu hỏi vào đề" onClose={onClose}><div className="tqe-form"><p className="tqe-muted">Danh sách câu hỏi được lọc theo môn học của lớp: {classRoom.subjectName || classRoom.className}.</p><div className="tqe-toolbar"><input placeholder="Tìm câu hỏi" value={filters.search} onChange={(e) => setFilters((v) => ({ ...v, search: e.target.value }))} /><select value={filters.type} onChange={(e) => setFilters((v) => ({ ...v, type: e.target.value }))}><option value="">Tất cả loại</option>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><select value={filters.difficulty} onChange={(e) => setFilters((v) => ({ ...v, difficulty: e.target.value }))}><option value="">Tất cả độ khó</option>{DIFFICULTIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div><Notice state={state} onRetry={reload} /><div className="tqe-picker-list">{state.data?.rows.map((q) => <div className="tqe-picker-row" key={q.questionId}><label><input type="checkbox" checked={Boolean(selected[q.questionId]?.checked)} onChange={(e) => setSelected((old) => ({ ...old, [q.questionId]: { ...old[q.questionId], checked: e.target.checked, score: old[q.questionId]?.score || q.defaultScore || 1 } }))} /><span>{q.content}<small>{TYPES.find(([v]) => v === q.type)?.[1]} · {q.difficulty}</small></span></label><input aria-label="Điểm câu hỏi" type="number" min="0.1" step="0.1" value={selected[q.questionId]?.score ?? q.defaultScore ?? 1} onChange={(e) => setSelected((old) => ({ ...old, [q.questionId]: { ...old[q.questionId], score: e.target.value } }))} /></div>)}</div><FormActions busy={busy} error={error} onCancel={onClose} /><button type="button" className="tqe-primary" disabled={busy} onClick={save}>Thêm câu hỏi đã chọn</button></div></Modal>;
}

export function TeacherExams() {
  const { user } = useAuth();
  const [classesState, reloadClasses] = useRemote(() => teacherApi.listTeacherClasses(user), [user?.teacherId, user?.teacherCode]);
  const [classId, setClassId] = useState(''); const [examState, reloadExams] = useRemote(() => classId ? teacherApi.listExams(classId) : Promise.resolve([]), [classId]);
  const [createOpen, setCreateOpen] = useState(false); const [picker, setPicker] = useState(null); const [busyId, setBusyId] = useState(''); const [error, setError] = useState('');
  const selectedClass = useMemo(() => classesState.data?.find((c) => c.classId === classId), [classesState.data, classId]);
  const publish = async (exam) => { if (!window.confirm(`Xuất bản bài thi "${exam.title}"? Sau khi xuất bản, hãy hạn chế chỉnh sửa để bảo toàn lịch sử.`)) return; setBusyId(exam.examId); setError(''); try { await teacherApi.publishExam(exam.examId); reloadExams(); } catch (e) { setError(teacherApi.serviceError(e)); } finally { setBusyId(''); } };
  return <div className="tqe-page"><div className="tqe-heading"><div><span className="tqe-eyebrow">TEACHER WORKSPACE</span><h1>Quản lý bài thi</h1><p>Tạo đề, chọn câu hỏi từ ngân hàng và xuất bản bài thi cho lớp.</p></div><button className="tqe-primary" disabled={!classesState.data?.length} onClick={() => setCreateOpen(true)}>+ Tạo bài thi</button></div><Notice state={classesState} onRetry={reloadClasses} /><div className="tqe-toolbar"><select value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">Chọn lớp phụ trách</option>{classesState.data?.map((c) => <option key={c.classId} value={c.classId}>{c.classCode} – {c.className}</option>)}</select></div>{error && <div className="tqe-notice tqe-error">{error}</div>}<Notice state={examState} onRetry={reloadExams} />{!examState.loading && !examState.error && classId && examState.data?.length === 0 && <div className="tqe-empty"><h3>Chưa có bài thi</h3><p>Tạo bài thi đầu tiên cho lớp này.</p></div>}<div className="tqe-exam-grid">{(examState.data || []).map((exam) => <article className="tqe-exam-card" key={exam.examId}><div className="tqe-exam-top"><span className={`tqe-badge ${exam.status?.toLowerCase()}`}>{exam.status}</span><small>{exam.questionCount || 0} câu hỏi</small></div><h2>{exam.title}</h2><p>{exam.description || 'Không có mô tả'}</p><div className="tqe-exam-meta"><span>Thời lượng: {exam.durationMinutes} phút</span><span>Điểm tối đa: {exam.totalScore}</span><span>Số lượt: {exam.maxAttempts}</span><span>Mở: {new Date(exam.startTime).toLocaleString('vi-VN')}</span><span>Đóng: {new Date(exam.endTime).toLocaleString('vi-VN')}</span></div><div className="tqe-actions"><button className="tqe-secondary" disabled={exam.status !== 'DRAFT'} onClick={() => setPicker(exam)}>Thêm câu hỏi</button><button className="tqe-primary" disabled={exam.status !== 'DRAFT' || busyId === exam.examId || Number(exam.questionCount || 0) === 0} onClick={() => publish(exam)}>{busyId === exam.examId ? 'Đang xuất bản…' : 'Xuất bản'}</button></div></article>)}</div>{createOpen && <ExamForm classes={classesState.data || []} onClose={() => setCreateOpen(false)} onCreated={(createdClassId) => { setCreateOpen(false); setClassId(createdClassId); if (createdClassId === classId) reloadExams(); }} />}{picker && selectedClass && <ExamQuestionPicker exam={picker} classRoom={selectedClass} onClose={() => setPicker(null)} onSaved={() => { setPicker(null); reloadExams(); }} />}</div>;
}
