import { useState, useCallback, useEffect } from "react";
import { auth as authApi } from "../lib/api";
import { AuthContext } from "./authContextValue";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authApi.getStoredUser());
  const [checking, setChecking] = useState(true);

  // On mount, verify the stored token is still valid against the backend
  // rather than trusting localStorage blindly.
  useEffect(() => {
    const token = authApi.getToken();
    if (!token) {
      setChecking(false);
      return;
    }
    authApi
      .me()
      .then((freshUser) => {
        setUser(freshUser);
        authApi.saveSession(token, freshUser);
      })
      .catch((error) => {
        // Only a refusal ends the session. A server that could not be reached says nothing
        // about whether the sign-in is still good.
        if (error?.status !== 401 && error?.status !== 403) return;
        authApi.clearSession();
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await authApi.login(email, password);
    authApi.saveSession(token, u);
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const { token, user: u } = await authApi.register(name, email, password);
    authApi.saveSession(token, u);
    setUser(u);
    return u;
  }, []);

  const demoLogin = useCallback(async () => {
    const { token, user: u } = await authApi.demo();
    authApi.saveSession(token, u);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    authApi.clearSession();
    setUser(null);
  }, []);

  // Any request that finds the sign-in expired ends the session everywhere at once.
  useEffect(() => {
    const expired = () => setUser(null);
    window.addEventListener("skilldna:session-expired", expired);
    return () => window.removeEventListener("skilldna:session-expired", expired);
  }, []);

  // The role comes from the server with the user (sign-in, sign-up and the check on load).
  // It only decides what to show; the server enforces it on every admin request.
  const role = user?.role || null;
  const isAdmin = role === "admin";

  return (
    <AuthContext.Provider value={{ user, role, isAdmin, checking, login, register, demoLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
