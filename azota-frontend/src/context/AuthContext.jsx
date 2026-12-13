import { useEffect, useState } from "react";
import { AuthContext } from "./auth-context";
import { tokenStorage } from "../api/tokenStorage";
import {
  getProfileApi,
  loginApi,
  logoutApi,
  registerApi,
  restoreAccessToken,
  updateProfileApi,
} from "../services/authService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const expire = () => {
      tokenStorage.clear();
      setUser(null);
      setLoading(false);
    };
    window.addEventListener("azota:session-expired", expire);

    const restore = async () => {
      if (!tokenStorage.getAccessToken() && !tokenStorage.getRefreshToken()) {
        if (active) setLoading(false);
        return;
      }
      try {
        await restoreAccessToken();
        const profile = await getProfileApi();
        if (active) setUser(profile);
      } catch {
        tokenStorage.clear();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    restore();
    return () => {
      active = false;
      window.removeEventListener("azota:session-expired", expire);
    };
  }, []);

  const login = async (identifier, password) => {
    const session = await loginApi(identifier, password);
    tokenStorage.setTokens(session);
    try {
      const profile = await getProfileApi();
      setUser(profile);
      return profile;
    } catch (error) {
      tokenStorage.clear();
      throw error;
    }
  };

  const register = async (details) => {
    await registerApi(details);
    try {
      return await login(details.email, details.password);
    } catch {
      throw new Error("Tài khoản đã được tạo, nhưng chưa thể đăng nhập tự động. Hãy mở trang đăng nhập.");
    }
  };

  const logout = async () => {
    try {
      await logoutApi();
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  };

  const updateProfile = async (formData) => {
    const updated = await updateProfileApi(formData);
    setUser((current) => ({ ...current, ...updated }));
    return updated;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}
