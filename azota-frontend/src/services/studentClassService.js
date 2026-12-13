import axiosClient from "../api/axiosClient";

export const getStudentClassErrorMessage = (error) => {
  const body = error.response?.data;
  if (body?.errors?.[0]?.message) return body.errors[0].message;
  if (body?.message) return body.message;
  if (error.isAxiosError && !error.response) return "Không thể kết nối máy chủ. Vui lòng thử lại.";
  return error.message || "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
};

export async function listStudentClasses() {
  const { data } = await axiosClient.get("/classes");
  if (data?.success !== true || !Array.isArray(data.data)) {
    throw new Error("Dữ liệu lớp học không hợp lệ.");
  }
  return data.data;
}

export async function getStudentClass(classId) {
  const { data } = await axiosClient.get(`/classes/${encodeURIComponent(classId)}`);
  if (data?.success !== true || !data.data?.classId) {
    throw new Error("Dữ liệu lớp học không hợp lệ.");
  }
  return data.data;
}

export async function joinStudentClass(inviteCode) {
  const { data } = await axiosClient.post("/classes/join", { inviteCode });
  if (data?.success !== true || !data.classId) {
    throw new Error(data?.message || "Không thể tham gia lớp học.");
  }
  return data;
}

export async function leaveStudentClass(classId) {
  const { data } = await axiosClient.post(`/classes/${encodeURIComponent(classId)}/leave`);
  if (data?.success !== true) throw new Error(data?.message || "Không thể rời lớp học.");
  return data.message || "Đã rời lớp học.";
}
