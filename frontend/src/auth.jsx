// auth.jsx — кто вошёл, вход и выход
import { setDraftUser, ErrorBox } from './ui';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // session: undefined — проверяем, null — не вошёл, объект — { user, students }
  const [session, setSession] = useState(getToken() ? undefined : null);
  const [error, setError] = useState(null);

  const attempt = useRef(0);
  const check = useRef(0);
  const refresh = async () => {
    const sequence = ++check.current;
    const token = getToken();
    setError(null);
    try {
      const next = await api.me();
      if (sequence === check.current && token === getToken()) setSession(next);
    } catch (err) {
      if (sequence !== check.current || token !== getToken()) return;
      if (err.status === 401) {
        setToken(null);
        setSession(null);
      } else {
        setError(err);
        throw err;
      }
    }
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      ++attempt.current;
      ++check.current;
      setError(null);
      setToken(null);
      setSession(null);
    });
    if (getToken()) refresh().catch(() => {});
    const changed = (event) => {
      if (event.key !== 'tp_token' && event.key !== null) return;
      ++attempt.current;
      ++check.current;
      setError(null);
      if (getToken() && event.oldValue) window.location.hash = '/';
      setSession(getToken() ? undefined : null);
      if (getToken()) refresh().catch(() => {});
    };
    const billing = () => {
      if (getToken()) refresh().catch(() => {});
    };
    window.addEventListener('storage', changed);
    window.addEventListener('lf-billing-updated', billing);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('lf-billing-updated', billing);
      setUnauthorizedHandler(() => {});
    };
  }, []);

  // A delayed login must never replace a newer account from another tab.
  const enter = async (request) => {
    const owner = getToken();
    const id = ++attempt.current;
    const { token } = await request();
    if (id !== attempt.current || owner !== getToken()) return;
    setSession(undefined);
    setToken(token);
    await refresh();
  };
  const login = (name, password) => enter(() => api.login(name, password));
  const register = (data, learner = false) =>
    enter(() => (learner ? api.registerLearner(data) : api.register(data)));
  const switchProfile = (mode) => enter(() => api.switchProfile(mode));

  const logout = () => {
    ++attempt.current;
    ++check.current;
    setError(null);
    setToken(null);
    setSession(null);
    window.location.hash = '/';
  };

  setDraftUser(session?.user?.id); // черновики форм хранятся отдельно для каждого пользователя
  if (session === undefined && error)
    return (
      <main className="page">
        <ErrorBox error={error} onRetry={() => refresh().catch(() => {})} />
        <p>
          <a href="/connection-check.html" target="_blank" rel="noreferrer">
            Проверить соединение с сайтом и сервером
          </a>
        </p>
        <button type="button" className="btn btn-secondary" onClick={logout}>
          На главную
        </button>
      </main>
    );
  return (
    <AuthContext.Provider
      key={String(session?.user?.id || 'anonymous') + ':' + (session?.user?.role || 'guest')}
      value={{
        session,
        user: session?.user,
        students: session?.students || [],
        login,
        register,
        logout,
        refresh,
        switchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
