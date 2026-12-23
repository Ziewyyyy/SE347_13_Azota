import api from '../api/axiosClient';

const unwrap = (response) => response?.data?.data ?? response?.data;

export const errorText = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  'Không thể kết nối máy chủ.';

export async function getTeacherStatistics() {
  return unwrap(await api.get('/dashboard/statistics'));
}

export async function getExamStatistics(examId) {
  if (!examId) throw new Error('Vui lòng chọn bài thi.');
  return unwrap(await api.get(`/dashboard/exams/${encodeURIComponent(examId)}/statistics`));
}

export async function getMyNotifications() {
  const result = unwrap(await api.get('/notifications'));
  if (!result || !Array.isArray(result.notifications)) {
    throw new Error('API thông báo trả về dữ liệu không đúng định dạng.');
  }
  return result;
}

export async function markNotificationAsRead(notificationId) {
  return unwrap(await api.patch(`/notifications/${encodeURIComponent(notificationId)}/read`));
}

export async function markAllNotificationsAsRead() {
  return unwrap(await api.patch('/notifications/read-all'));
}

export async function sendClassNotification(classId, body) {
  return unwrap(await api.post(`/notifications/classes/${encodeURIComponent(classId)}`, body));
}
