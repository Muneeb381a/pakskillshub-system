import axios from 'axios';

// Tolerate a trailing slash in VITE_API_URL (https://host/ would otherwise produce //api and a redirect without CORS headers).
const ROOT = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const api = axios.create({ baseURL: `${ROOT}/api` });
export const logoSrc = (v = 0) => `${ROOT}/api/public/logo?v=${v}`;
const KEY = 'pldi_token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

api.interceptors.request.use((c) => { const t = getToken(); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use((r) => r, (e) => {
  const code = e.response?.data?.code;
  if (e.response?.status === 401 && ['BAD_TOKEN', 'NO_USER', 'NO_TOKEN'].includes(code) && getToken()) {
    setToken(null); window.location.href = '/login';
  }
  return Promise.reject(e);
});

export const errMsg = (e) => e?.response?.data?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Check your internet.' : 'Something went wrong.');
export const get = (u, params) => api.get(u, { params }).then((r) => r.data);
export const post = (u, b) => api.post(u, b).then((r) => r.data);
export const put = (u, b) => api.put(u, b).then((r) => r.data);
export const patch = (u, b) => api.patch(u, b).then((r) => r.data);
export const del = (u) => api.delete(u).then((r) => r.data);
export default api;
