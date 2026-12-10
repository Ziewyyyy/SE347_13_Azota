import api from '../api/axiosClient';
const get = async (url, params) => (await api.get(url, { params })).data.data;
const id = encodeURIComponent;
export const errorText = e => e.response?.data?.message || e.message || 'Không thể kết nối máy chủ';
export async function teacherClasses(user) {
  if (!user?.teacherCode && !user?.teacherId) throw new Error('Tài khoản chưa có hồ sơ giảng viên.');
  const rows = await get('/classes', user.teacherId ? { teacherId: user.teacherId } : {});
  return rows.filter(c => user.teacherId ? c.teacherId === user.teacherId : c.teacherCode === user.teacherCode);
}
export const subjects = () => get('/subjects', { status: 'ACTIVE' });
export const students = async c => (await get(`/classes/${id(c)}/students`)).students;
export const assignments = c => get(`/classes/${id(c)}/assignments`);
export const exams = c => get(`/classes/${id(c)}/exams`);
export const submissions = a => get(`/assignments/${id(a)}/submissions`);
export const saveClass = (c, body) => c ? api.put(`/classes/${id(c)}`, body) : api.post('/classes', body);
export const saveAssignment = (c, a, body) => a ? api.put(`/assignments/${id(a)}`, body) : api.post(`/classes/${id(c)}/assignments`, body);
export const disableAssignment = a => api.delete(`/assignments/${id(a)}`);
export const grade = (s, body) => api.post(`/assignments/submissions/${id(s)}/grade`, body);
export async function getTeacherDashboard(user) {
  const classes = await teacherClasses(user);
  const groups = await Promise.all(classes.map(async c => ({ c, a: await assignments(c.classId), e: await exams(c.classId) })));
  const all = groups.flatMap(({ c, a }) => a.map(x => ({ ...x, className: c.className })));
  const pendingAssignments = (await Promise.all(all.map(async a => ({ ...a, pendingCount: (await submissions(a.assignmentId)).submissions.filter(s => s.status !== "GRADED").length })))).filter(a => a.pendingCount > 0);
  const upcomingExams = groups.flatMap(({ c, e }) => e.map(x => ({ ...x, className: c.className }))).filter(e => e.status === 'PUBLISHED' && new Date(e.startTime) > new Date());
  return { classes, pendingAssignments, upcomingExams, stats: { totalClasses: classes.length, totalStudents: classes.reduce((n, c) => n + Number(c.studentCount || 0), 0), pendingSubmissions: pendingAssignments.reduce((n, a) => n + a.pendingCount, 0), upcomingExams: upcomingExams.length } };
}
