import axios from 'axios';
import Cookies from 'js-cookie';
import toast from 'react-hot-toast';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = Cookies.get('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      Cookies.remove('token');
      window.location.href = '/login';
    } else if (error.response?.status >= 500) {
      toast.error('Server error. Please try again later.');
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (userData) => api.post('/auth/register', userData),
  getCurrentUser: () => api.get('/auth/me'),
  sendOTP: (email, purpose) => api.post('/auth/send-otp', { email, purpose }),
  verifyOTP: (email, token, purpose) => api.post('/auth/verify-otp', { email, token, purpose }),
  resetPassword: (email, token, newPassword) => api.post('/auth/reset-password', { email, token, newPassword }),
};

// Donor API
export const donorAPI = {
  createProfile: (profileData) => api.post('/donors/profile', profileData),
  updateProfile: (profileData) => api.put('/donors/profile', profileData),
  getProfile: () => api.get('/donors/profile'),
  updateMedicalInfo: (medicalData) => api.put('/donors/medical-info', medicalData),
  updateAvailability: (availabilityData) => api.put('/donors/availability', availabilityData),
  searchDonors: (params) => api.get('/donors/search', { params }),
};

// Request API
export const requestAPI = {
  createRequest: (requestData) => api.post('/requests', requestData),
  getMyRequests: (params) => api.get('/requests/my-requests', { params }),
  getRequest: (id) => api.get(`/requests/${id}`),
  updateRequestStatus: (id, status) => api.put(`/requests/${id}/status`, { status }),
  getNearbyRequests: (params) => api.get('/requests/active/nearby', { params }),
};

// Match API
export const matchAPI = {
  getRequestMatches: (requestId) => api.get(`/matches/request/${requestId}`),
  getDonorMatches: () => api.get('/matches/donor/my-matches'),
  respondToMatch: (matchId, status) => api.put(`/matches/${matchId}/respond`, { status }),
  contactDonor: (matchId) => api.put(`/matches/${matchId}/contact`),
  getMatchDetails: (matchId) => api.get(`/matches/${matchId}`),
  getMatchStats: () => api.get('/matches/stats/overview'),
};

// Message API
export const messageAPI = {
  sendMessage: (matchId, messageText) => api.post('/messages', { matchId, messageText }),
  getMessages: (matchId) => api.get(`/messages/match/${matchId}`),
  getConversations: () => api.get('/messages/conversations'),
  markAsRead: (matchId) => api.put(`/messages/match/${matchId}/read`),
  getUnreadCount: () => api.get('/messages/unread-count'),
};

// Admin API
export const adminAPI = {
  getDashboard: () => api.get('/admin/dashboard'),
  getUsers: (params) => api.get('/admin/users', { params }),
  updateUserStatus: (userId, statusData) => api.put(`/admin/users/${userId}/status`, statusData),
  getRequests: (params) => api.get('/admin/requests', { params }),
  getVerificationRequests: (params) => api.get('/admin/verification-requests', { params }),
  processVerification: (requestId, statusData) => api.put(`/admin/verification-requests/${requestId}`, statusData),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
  generateReport: (reportType, params) => api.get(`/admin/reports/${reportType}`, { params }),
};

export default api;