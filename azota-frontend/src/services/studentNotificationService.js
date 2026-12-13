import axiosClient from "../api/axiosClient";

export const getStudentNotificationErrorMessage = (error) => {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.isAxiosError && !error.response) return "Không thể kết nối máy chủ. Vui lòng thử lại.";
  return error.message || "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
};

export async function listStudentNotifications() {
  const { data } = await axiosClient.get("/notifications");
  if (data?.success !== true || !Array.isArray(data.data?.notifications)) throw new Error("Danh sách thông báo không hợp lệ.");
  return data.data;
}

export async function markStudentNotificationRead(notificationId) {
  const { data } = await axiosClient.patch(`/notifications/${encodeURIComponent(notificationId)}/read`);
  if (data?.success !== true || !data.data?.notificationId) throw new Error("Không thể đánh dấu đã đọc.");
  return data.data;
}

export async function markAllStudentNotificationsRead() {
  const { data } = await axiosClient.patch("/notifications/read-all");
  if (data?.success !== true) throw new Error("Không thể đánh dấu tất cả đã đọc.");
}
