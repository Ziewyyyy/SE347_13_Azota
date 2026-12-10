import axiosClient from "../api/axiosClient";
export async function adminRequest(method, url, data, params) {
  try {
    const response = await axiosClient({ method, url, data, params });
    if (response.data?.success !== true)
      throw new Error(response.data?.message || "Phản hồi không hợp lệ");
    return response.data;
  } catch (e) {
    throw new Error(e.response?.data?.message || e.message);
  }
}
export const listUsers = (params) =>
  adminRequest("get", "/admin/users", undefined, params);
export const setUserStatus = (id, status) =>
  adminRequest("patch", `/admin/users/${encodeURIComponent(id)}/status`, {
    status,
  });
export const listClasses = (params) =>
  adminRequest("get", "/classes", undefined, params);
export const saveClass = (id, data) =>
  adminRequest(
    id ? "put" : "post",
    id ? `/classes/${encodeURIComponent(id)}` : "/classes",
    data,
  );
export const classStudents = (id) =>
  adminRequest("get", `/classes/${encodeURIComponent(id)}/students`);
