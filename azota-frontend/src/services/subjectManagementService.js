import axiosClient from '../api/axiosClient';

async function request(config) {
  try {
    const { data } = await axiosClient(config);
    if (data?.success !== true) throw new Error(data?.message || 'Phản hồi API không hợp lệ.');
    return data.data;
  } catch (error) {
    throw new Error(error.response?.data?.message || error.message || 'Không thể kết nối máy chủ.', { cause: error });
  }
}
export async function getSubjects() {
  const rows = await request({ method: 'get', url: '/subjects' });
  if (!Array.isArray(rows)) throw new Error('Danh sách môn học không hợp lệ.');
  return rows.map(row => ({ ...row, id: row.subjectId }));
}
export function createSubject({ subjectCode, subjectName, credits, description }) {
  return request({ method: 'post', url: '/subjects', data: { subjectCode, subjectName, credits, description } });
}
export function updateSubject(id, { subjectName, credits, description }) {
  return request({ method: 'put', url: `/subjects/${encodeURIComponent(id)}`, data: { subjectName, credits, description } });
}
export function toggleSubjectStatus(id, status) {
  return request({ method: 'put', url: `/subjects/${encodeURIComponent(id)}`, data: { status: status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } });
}
