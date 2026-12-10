import { useState } from "react";
import { AuthContext } from "./auth-context";

import {
  loginApi,
  logoutApi,
} from "../services/authService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = sessionStorage.getItem("azota_user");
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const login = async (identifier, password) => {
    const loggedInUser = await loginApi(identifier, password);

    sessionStorage.setItem(
      "azota_user",
      JSON.stringify(loggedInUser)
    );

    setUser(loggedInUser);
    return loggedInUser;
  };

  const logout = async () => {
    try {
      await logoutApi();
    } finally {
      sessionStorage.removeItem("azota_user");
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
