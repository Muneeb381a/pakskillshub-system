import axios from 'axios';
import api from './axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'https://school-management-backend-taupe.vercel.app/api/v1';

export const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-PK')}`;

/** Pull the payload out of either an unwrapped array response or { success, data } */
export const unwrap = (res) => (Array.isArray(res.data) ? res.data : res.data?.data);
export const errMsg = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || fallback;

// ── Admin (JWT) ──────────────────────────────────────────────────────────────
export const getOverview      = ()          => api.get('/institute/overview');
export const getCourses       = ()          => api.get('/institute/courses');
export const createCourse     = (d)         => api.post('/institute/courses', d);
export const updateCourse     = (id, d)     => api.put(`/institute/courses/${id}`, d);
export const deleteCourse     = (id)        => api.delete(`/institute/courses/${id}`);

export const getBatches       = (params={}) => api.get('/institute/batches', { params });
export const createBatch      = (d)         => api.post('/institute/batches', d);
export const updateBatch      = (id, d)     => api.put(`/institute/batches/${id}`, d);
export const deleteBatch      = (id)        => api.delete(`/institute/batches/${id}`);

export const getInquiries     = (params={}) => api.get('/institute/inquiries', { params });
export const createInquiry    = (d)         => api.post('/institute/inquiries', d);
export const updateInquiry    = (id, d)     => api.patch(`/institute/inquiries/${id}`, d);
export const deleteInquiry    = (id)        => api.delete(`/institute/inquiries/${id}`);
export const getInquiryNotes  = (id)        => api.get(`/institute/inquiries/${id}/notes`);
export const addInquiryNote   = (id, note)  => api.post(`/institute/inquiries/${id}/notes`, { note });

export const getApplications  = (params={}) => api.get('/institute/applications', { params });
export const createApplication= (d)         => api.post('/institute/applications', d);
export const approveApplication = (id, d)   => api.post(`/institute/applications/${id}/approve`, d);
export const rejectApplication  = (id, note)=> api.post(`/institute/applications/${id}/reject`, { note });

export const getInstituteSettings    = ()   => api.get('/institute/settings');
export const updateInstituteSettings = (d)  => api.put('/institute/settings', d);

// ── Public (no JWT, no refresh/redirect interceptors) ────────────────────────
const pub = axios.create({ baseURL: `${BASE_URL}/public/institute`, timeout: 30000 });

export const pubGetInstitute   = (code)          => pub.get(`/${code}`).then(r => r.data.data);
export const pubInquiry        = (code, d)       => pub.post(`/${code}/inquiries`, d).then(r => r.data);
export const pubApply          = (code, d)       => pub.post(`/${code}/applications`, d).then(r => r.data);
export const pubTrack          = (code, t, phone)=> pub.get(`/${code}/applications/${encodeURIComponent(t)}`, { params: { phone } }).then(r => r.data.data);
export const pubUploadProof    = (code, file)    => {
  const fd = new FormData();
  fd.append('file', file);
  return pub.post(`/${code}/upload-proof`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data.data.url);
};
