import axios from "axios";
import { tokenStorage } from "./tokenStorage";

const baseURL = import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1";
const axiosClient = axios.create({ baseURL, timeout: 10000 });
let refreshRequest = null;

export const refreshAccessToken = async () => {
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) throw new Error("Your session has expired. Please log in again.");

  if (!refreshRequest) {
    refreshRequest = axios
      .post(`${baseURL}/auth/refresh-token`, { refreshToken }, { timeout: 10000 })
      .then(({ data }) => {
        const accessToken = data?.data?.accessToken;
        if (!accessToken) throw new Error("The server did not return an access token.");
        tokenStorage.setAccessToken(accessToken);
        return accessToken;
      })
      .catch((error) => {
        tokenStorage.clear();
        window.dispatchEvent(new Event("azota:session-expired"));
        throw error;
      })
      .finally(() => {
        refreshRequest = null;
      });
  }

  return refreshRequest;
};

axiosClient.interceptors.request.use((config) => {
  if (!config.skipAuth) {
    const token = tokenStorage.getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest.skipAuthRefresh ||
      originalRequest._retried
    ) {
      throw error;
    }

    originalRequest._retried = true;
    const accessToken = await refreshAccessToken();
    originalRequest.headers.Authorization = `Bearer ${accessToken}`;
    return axiosClient(originalRequest);
  },
);

export default axiosClient;
