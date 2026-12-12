import type { CompetitorListing, Product, RecommendationStatus } from './types/pricing';

export interface StoredDecision {
  status: Exclude<RecommendationStatus, 'pending'>;
  acceptedPrice?: number;
  decidedAt: string;
}

export interface PricePulseState {
  businessName: string;
  products: Product[];
  competitorListings: CompetitorListing[];
  minMarginPct: number;
  alertThresholdPct: number;
  decisions: Record<string, StoredDecision>;
}

export interface SettingsUpdate {
  businessName?: string;
  minMarginPct?: number;
  alertThresholdPct?: number;
}

export interface DecisionUpdate {
  sku: string;
  status: 'accepted' | 'rejected';
  acceptedPrice?: number;
}

export interface AssistantStatus {
  provider: 'Gemini';
  available: boolean;
  model: string;
}

export interface AssistantChatRequest {
  conversationId: string;
  question: string;
  responseLanguage: string;
  context: unknown;
}

export interface AssistantChatResponse {
  answer: string;
  provider: 'Gemini';
  model: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(payload.error || `Request failed with status ${response.status}.`);
  return payload as T;
}

const jsonBody = (value: unknown) => JSON.stringify(value);

export const pricePulseApi = {
  getState: () => request<PricePulseState>('/state'),
  getAssistantStatus: () => request<AssistantStatus>('/assistant/status'),
  askAssistant: (message: AssistantChatRequest) => request<AssistantChatResponse>('/assistant/chat', {
    method: 'POST',
    body: jsonBody(message),
  }),

  updateSettings: (settings: SettingsUpdate) => request<PricePulseState>('/settings', {
    method: 'PUT',
    body: jsonBody(settings),
  }),

  importProducts: (products: Product[], businessName?: string) => request<PricePulseState>('/products/import', {
    method: 'POST',
    body: jsonBody({ products, businessName }),
  }),

  addProducts: (products: Product[]) => request<PricePulseState>('/products/add', {
    method: 'POST',
    body: jsonBody({ products }),
  }),

  saveDecision: (decision: DecisionUpdate) => request<PricePulseState>(`/decisions/${encodeURIComponent(decision.sku)}`, {
    method: 'POST',
    body: jsonBody(decision),
  }),

  saveDecisions: (decisions: DecisionUpdate[]) => request<PricePulseState>('/decisions/bulk', {
    method: 'POST',
    body: jsonBody({ decisions }),
  }),

  resetDecision: (sku: string) => request<PricePulseState>(`/decisions/${encodeURIComponent(sku)}`, {
    method: 'DELETE',
  }),

  resetDemo: () => request<PricePulseState>('/demo/reset', { method: 'POST' }),
};

