import axiosClient, { refreshAccessToken } from "../api/axiosClient";
import { tokenStorage } from "../api/tokenStorage";

const publicRequest = { skipAuth: true, skipAuthRefresh: true };

export const getAuthErrorMessage = (error) => {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.isAxiosError && !error.response) return "Không thể kết nối máy chủ. Vui lòng thử lại.";
  return error.message || "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
};

export const loginApi = async (identifier, password) => {
  const { data } = await axiosClient.post(
    "/auth/login",
    { identifier: identifier.trim(), password },
    publicRequest,
  );
  const session = data?.data;
  if (!session?.accessToken || !session?.refreshToken) {
    throw new Error("The server did not return a complete session.");
  }
  return session;
};

export const sendRegisterOtpApi = async (email) => {
  const { data } = await axiosClient.post("/auth/send-otp", { email: email.trim() }, publicRequest);
  return data;
};

export const sendPasswordResetOtpApi = async (email) => {
  const { data } = await axiosClient.post(
    "/auth/forgot-password/send-otp",
    { email: email.trim() },
    publicRequest,
  );
  return data;
};

export const resetPasswordApi = async ({ email, otp, newPassword }) => {
  const { data } = await axiosClient.post(
    "/auth/forgot-password/reset",
    { email: email.trim(), otp: otp.trim(), newPassword },
    publicRequest,
  );
  return data;
};

export const registerApi = async (details) => {
  const { data } = await axiosClient.post("/auth/register", details, publicRequest);
  return data.data.user;
};

export const getProfileApi = async () => {
  const { data } = await axiosClient.get("/auth/me");
  return data.data;
};

export const updateProfileApi = async (formData) => {
  const { data } = await axiosClient.put("/auth/profile", formData);
  return data.data;
};

export const changePasswordApi = async ({ oldPassword, newPassword }) => {
  const { data } = await axiosClient.post("/auth/change-password", { oldPassword, newPassword });
  return data;
};

export const restoreAccessToken = async () => {
  if (!tokenStorage.getAccessToken() && tokenStorage.getRefreshToken()) {
    await refreshAccessToken();
  }
};

export const logoutApi = async () => {
  const refreshToken = tokenStorage.getRefreshToken();
  if (refreshToken) {
    await axiosClient.post("/auth/logout", { refreshToken }, publicRequest);
  }
};
