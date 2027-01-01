import { Platform } from 'react-native';
import Constants from 'expo-constants';
import axios from 'axios';
import { assertSecureUrl, getSecurityHeaders } from '../utils/security';
import { ensureDeviceId, getCachedDeviceId } from '../utils/deviceId';

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

/**
 * Dynamically determine the backend server URL.
 * Production: Vercel deployed backend
 * Development: Auto-detect LAN IP from Expo dev server
 */
const PRODUCTION_API_URL = 'https://dcp-quizzy-62ya-murex.vercel.app/api';

export function getBackendBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // In dev mode (Expo Go), use local LAN server for faster debugging
  if (__DEV__) {
    const hostUri =
      Constants.expoConfig?.hostUri ||
      Constants.manifest2?.extra?.expoClient?.hostUri ||
      Constants.manifest?.debuggerHost;
    if (hostUri) {
      const ip = hostUri.split(':')[0];
      if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
        return `http://${ip}:5000/api`;
      }
    }
    if (Platform.OS === 'android') {
      return 'http://192.168.1.243:5000/api';
    }
    return 'http://localhost:5000/api';
  }

  // Production builds use the deployed Vercel backend
  return PRODUCTION_API_URL;
}

export const API_BASE_URL = getBackendBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 0, // 0 = No client-side timeout; wait until backend sends response or error
});

// Secure Request Interceptor: Attach JWT Bearer Token & lightweight security headers
api.interceptors.request.use((config) => {
  config.baseURL = assertSecureUrl(getBackendBaseUrl());
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  const secHeaders = getSecurityHeaders();
  Object.keys(secHeaders).forEach((k) => {
    config.headers[k] = secHeaders[k];
  });
  const deviceId = getCachedDeviceId();
  if (deviceId) {
    config.headers['X-Device-Id'] = deviceId;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Response Interceptor: clear invalid/expired JWT tokens cleanly
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      authToken = null;
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const registerApi = async (userData) => {
  const deviceId = await ensureDeviceId();
  const response = await api.post('/auth/register', userData, {
    headers: { 'X-Device-Id': deviceId },
  });
  if (response.data?.token) {
    setAuthToken(response.data.token);
  }
  return response.data;
};

export const loginApi = async (credentials) => {
  const deviceId = await ensureDeviceId();
  const response = await api.post('/auth/login', credentials, {
    headers: { 'X-Device-Id': deviceId },
  });
  if (response.data?.token) {
    setAuthToken(response.data.token);
  }
  return response.data;
};

export const logoutApi = async () => {
  if (!authToken) return { success: true };
  try {
    const response = await api.post('/auth/logout');
    return response.data;
  } catch (err) {
    // Always let client finish logging out locally even if offline or token expired
    return { success: false, message: err.message };
  }
};

export const checkSessionApi = async () => {
  if (!authToken) return null;
  const response = await api.get('/auth/session');
  return response.data;
};

// Quiz APIs
export const fetchQuizzes = async () => {
  const response = await api.get('/quizzes');
  return response.data;
};

export const fetchQuizById = async (id) => {
  const response = await api.get(`/quizzes/${id}`);
  return response.data;
};

export const fetchQuizChunkApi = async (id, offset = 0, limit = 40) => {
  const response = await api.get(`/quizzes/${id}?offset=${offset}&limit=${limit}`);
  return response.data;
};

export const fetchQuizAnswerKeyApi = async (id) => {
  const response = await api.get(`/quizzes/${id}/answer-key`);
  return response.data;
};

export const createQuizApi = async (quizData) => {
  const response = await api.post('/quizzes', quizData);
  return response.data;
};

export const updateQuizApi = async (id, quizData) => {
  const response = await api.put(`/quizzes/${id}`, quizData);
  return response.data;
};

export const fetchQuizSourcesApi = async () => {
  const response = await api.get('/quizzes/sources');
  return response.data;
};

export const fetchStudyStructureApi = async () => {
  const response = await api.get('/quizzes/study-structure');
  return response.data;
};

export const fetchQuestionsByTopicApi = async (topicName) => {
  const response = await api.get(`/quizzes/topic/${encodeURIComponent(topicName)}`);
  return response.data;
};

export const generateCustomQuizApi = async (payload) => {
  const response = await api.post('/quizzes/generate-custom', payload);
  return response.data;
};

export const deleteQuiz = async (id) => {
  const response = await api.delete(`/quizzes/${id}`);
  return response.data;
};

export const addQuestionApi = async (quizId, questionData) => {
  const response = await api.post(`/quizzes/${quizId}/questions`, questionData);
  return response.data;
};

export const updateQuestionApi = async (quizId, questionId, questionData) => {
  const response = await api.put(`/quizzes/${quizId}/questions/${questionId}`, questionData);
  return response.data;
};

export const deleteQuestionApi = async (quizId, questionId) => {
  const response = await api.delete(`/quizzes/${quizId}/questions/${questionId}`);
  return response.data;
};

// History APIs
export const saveHistoryApi = async (attemptData) => {
  const response = await api.post('/history', attemptData);
  return response.data;
};

export const fetchHistoryApi = async (page = 1, limit = 15) => {
  const response = await api.get(`/history?page=${page}&limit=${limit}`);
  return response.data;
};

export const fetchHistoryByIdApi = async (id) => {
  const response = await api.get(`/history/${id}`);
  return response.data;
};

export const deleteHistoryApi = async (id) => {
  const response = await api.delete(`/history/${id}`);
  return response.data;
};

// AI Engine APIs (Wait indefinitely until the backend completes or returns its error message)
export const fetchAiExplanationApi = async (questionData) => {
  const response = await api.post('/ai/explain', questionData, { timeout: 0 });
  return response.data;
};

export const sendAiChatApi = async (chatPayload) => {
  const response = await api.post('/ai/chat', chatPayload, { timeout: 0 });
  return response.data;
};

export const changePasswordApi = async (passwordData) => {
  const response = await api.post('/auth/change-password', passwordData);
  return response.data;
};

// User Collections APIs (lightweight question references stored in MongoDB, max 10 collections/user)
export const fetchCollectionsApi = async () => {
  const response = await api.get('/collections');
  return response.data;
};

export const createCollectionApi = async (payload) => {
  const response = await api.post('/collections', payload);
  return response.data;
};

export const updateCollectionApi = async (id, payload) => {
  const response = await api.put(`/collections/${id}`, payload);
  return response.data;
};

export const deleteCollectionApi = async (id) => {
  const response = await api.delete(`/collections/${id}`);
  return response.data;
};

export const addQuestionToCollectionApi = async (collectionId, itemRef) => {
  const response = await api.post(`/collections/${collectionId}/items`, itemRef);
  return response.data;
};

export const removeQuestionFromCollectionApi = async (collectionId, itemRef) => {
  const response = await api.delete(`/collections/${collectionId}/items`, { data: itemRef });
  return response.data;
};

export const fetchCollectionByIdApi = async (collectionId) => {
  const response = await api.get(`/collections/${collectionId}`);
  return response.data;
};

// Subscription & Promo Code APIs (100% backend-enforced; promo code activation only)
export const fetchSubscriptionStatusApi = async () => {
  const response = await api.get('/subscription/status');
  return response.data;
};

export const redeemPromoCodeApi = async (code) => {
  const response = await api.post('/subscription/redeem', { code });
  return response.data;
};

export default api;
