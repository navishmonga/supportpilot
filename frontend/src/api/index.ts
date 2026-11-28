import { apiClient } from './client';
import {
  TicketListResponse, TicketDetail, KBDocument, KBSearchResultItem,
  AppSettings, AnalyticsOverview, User
} from '../types';

export const api = {
  // Health
  getHealth: async () => {
    const res = await apiClient.get('/health');
    return res.data;
  },

  // Auth
  login: async (email: string, password: string) => {
    const res = await apiClient.post('/auth/login', { email, password });
    return res.data;
  },
  getGoogleConfig: async () => {
    const res = await apiClient.get<{ client_id: string; enabled: boolean }>('/auth/google/config');
    return res.data;
  },
  loginWithGoogle: async (payload: { credential?: string; code?: string; redirect_uri?: string }) => {
    const res = await apiClient.post('/auth/google', payload);
    return res.data;
  },
  getMe: async () => {
    const res = await apiClient.get<User>('/auth/me');
    return res.data;
  },

  // Public Form
  submitPublicTicket: async (payload: {
    customer_name: string;
    customer_email: string;
    subject: string;
    message: string;
    order_ref?: string;
  }) => {
    const res = await apiClient.post('/public/tickets', payload);
    return res.data;
  },

  // Tickets
  getTickets: async (params: Record<string, any>) => {
    const res = await apiClient.get<TicketListResponse>('/tickets', { params });
    return res.data;
  },
  getTicket: async (id: string) => {
    const res = await apiClient.get<TicketDetail>(`/tickets/${id}`);
    return res.data;
  },
  updateTicket: async (id: string, payload: Record<string, any>) => {
    const res = await apiClient.patch<TicketDetail>(`/tickets/${id}`, payload);
    return res.data;
  },
  addMessage: async (id: string, body: string, is_internal_note: boolean = false) => {
    const res = await apiClient.post(`/tickets/${id}/messages`, { body, is_internal_note });
    return res.data;
  },
  regenerateDraft: async (id: string) => {
    const res = await apiClient.post(`/tickets/${id}/draft`);
    return res.data;
  },
  discardDraft: async (id: string) => {
    const res = await apiClient.post(`/tickets/${id}/draft/discard`);
    return res.data;
  },
  reanalyzeTicket: async (id: string) => {
    const res = await apiClient.post(`/tickets/${id}/reanalyze`);
    return res.data;
  },
  simulateCustomerReply: async (id: string, body: string) => {
    const res = await apiClient.post(`/tickets/${id}/customer-reply`, { body });
    return res.data;
  },

  // Agents
  getAgents: async () => {
    const res = await apiClient.get<User[]>('/agents');
    return res.data;
  },
  updateMyAvailability: async (is_available: boolean) => {
    const res = await apiClient.patch('/agents/me/availability', { is_available });
    return res.data;
  },

  // Knowledge Base
  getKBDocuments: async () => {
    const res = await apiClient.get<KBDocument[]>('/kb/documents');
    return res.data;
  },
  getKBDocument: async (id: string) => {
    const res = await apiClient.get<KBDocument>(`/kb/documents/${id}`);
    return res.data;
  },
  createKBDocument: async (formData: FormData) => {
    const res = await apiClient.post<KBDocument>('/kb/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  },
  deleteKBDocument: async (id: string) => {
    const res = await apiClient.delete(`/kb/documents/${id}`);
    return res.data;
  },
  searchKB: async (query: string) => {
    const res = await apiClient.post<KBSearchResultItem[]>('/kb/search', { query });
    return res.data;
  },

  // Analytics
  getAnalyticsOverview: async (from?: string, to?: string) => {
    const res = await apiClient.get<AnalyticsOverview>('/analytics/overview', { params: { from, to } });
    return res.data;
  },
  getAnalyticsVolume: async (from?: string, to?: string) => {
    const res = await apiClient.get<any[]>('/analytics/volume', { params: { from, to } });
    return res.data;
  },
  getAnalyticsCategories: async (from?: string, to?: string) => {
    const res = await apiClient.get<any[]>('/analytics/categories', { params: { from, to } });
    return res.data;
  },
  getAnalyticsSentiment: async (from?: string, to?: string) => {
    const res = await apiClient.get<any[]>('/analytics/sentiment', { params: { from, to } });
    return res.data;
  },
  getAnalyticsResponseTime: async (from?: string, to?: string) => {
    const res = await apiClient.get<any[]>('/analytics/response-time', { params: { from, to } });
    return res.data;
  },
  getAnalyticsAIPerformance: async (from?: string, to?: string) => {
    const res = await apiClient.get<any>('/analytics/ai-performance', { params: { from, to } });
    return res.data;
  },
  getAnalyticsQueues: async (from?: string, to?: string) => {
    const res = await apiClient.get<any>('/analytics/queues', { params: { from, to } });
    return res.data;
  },

  // Settings
  getSettings: async () => {
    const res = await apiClient.get<AppSettings>('/settings');
    return res.data;
  },
  updateSettings: async (payload: Partial<AppSettings>) => {
    const res = await apiClient.put<AppSettings>('/settings', payload);
    return res.data;
  }
};
