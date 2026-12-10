import { createContext, useContext, useEffect, useState } from "react";
import { tokenStorage } from "../api/tokenStorage";
import {
  getProfileApi,
  loginApi,
  logoutApi,
  registerApi,
  restoreAccessToken,
} from "../services/authService";

const AuthContext = createContext(null);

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

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
