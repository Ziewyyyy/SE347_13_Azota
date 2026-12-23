import api from '../api/axiosClient';

const enc = (value) => encodeURIComponent(value);
const payload = (response) => response?.data?.data ?? response?.data;
export const serviceError = (error) =>
  error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Không thể kết nối máy chủ';

export async function listQuestions(params = {}) {
  const response = await api.get('/questions', { params: { page: 1, limit: 100, ...params } });
  const body = response.data;
  return { rows: Array.isArray(body?.data) ? body.data : [], total: Number(body?.total || 0) };
}
export async function getQuestion(questionId) {
  return payload(await api.get(`/questions/${enc(questionId)}`));
}
export async function createQuestion(body) {
  return payload(await api.post('/questions', body));
}
export async function updateQuestion(questionId, body) {
  return payload(await api.put(`/questions/${enc(questionId)}`, body));
}
export async function disableQuestion(questionId) {
  return payload(await api.delete(`/questions/${enc(questionId)}`));
}
export async function listTeacherClasses(user) {
  if (!user?.teacherId && !user?.teacherCode) throw new Error('Tài khoản chưa có hồ sơ giảng viên.');
  const response = await api.get('/classes');
  const rows = response.data?.data;
  if (!Array.isArray(rows)) throw new Error('API danh sách lớp trả về dữ liệu không đúng định dạng.');
  return rows.filter((item) => user.teacherId ? item.teacherId === user.teacherId : item.teacherCode === user.teacherCode);
}
export async function listExams(classId) {
  return payload(await api.get(`/classes/${enc(classId)}/exams`)) || [];
}
export async function createExam(classId, body) {
  return payload(await api.post(`/classes/${enc(classId)}/exams`, body));
}
export async function updateExam(examId, body) {
  return payload(await api.put(`/exams/${enc(examId)}`, body));
}
export async function addExamQuestions(examId, questions) {
  return payload(await api.post(`/exams/${enc(examId)}/questions`, { questions }));
}
export async function publishExam(examId) {
  return payload(await api.patch(`/exams/${enc(examId)}/publish`));
}
export async function listExamAttempts(examId) {
  return payload(await api.get(`/exams/${enc(examId)}/attempts`)) || [];
}
export async function getAttemptDetail(attemptId) {
  const data = payload(await api.get(`/exams/attempts/${enc(attemptId)}`));
  if (!data?.attemptId || !Array.isArray(data.questions)) throw new Error('Dữ liệu lượt thi không hợp lệ.');
  return data;
}
export async function gradeEssay(attemptId, body) {
  return api.post(`/exams/attempts/${enc(attemptId)}/grade-essay`, body).then((r) => r.data);
}

// Default export tương thích với cách import trong TeacherQuestionExam.jsx.
const teacherQuestionExamService = {
  serviceError,
  listQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  disableQuestion,
  listTeacherClasses,
  listExams,
  createExam,
  updateExam,
  addExamQuestions,
  publishExam,
  listExamAttempts,
  getAttemptDetail,
  gradeEssay,
};

export default teacherQuestionExamService;
