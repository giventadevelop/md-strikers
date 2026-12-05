'use server';

import type { SfManualPaymentRequestInput } from '@adwiise/site-features/manual-checkout';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';
import { getApiBaseUrl, getTenantId } from '@/lib/env';
import { sendManualPaymentConfirmationEmailServer } from '@/app/events/[id]/manual-checkout/success/ApiServerActions';

/**
 * Server actions the shared manual checkout (@adwiise/site-features) calls from the browser.
 * The tenant always comes from this site's env, never from the browser.
 */
function apiBase(): string {
  const base = getApiBaseUrl();
  if (!base) throw new Error('API base URL is not configured');
  return base;
}

async function backendMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    return typeof data?.message === 'string' ? data.message : typeof data?.title === 'string' ? data.title : '';
  } catch {
    return '';
  }
}

export async function createManualPaymentRequestAction(payload: SfManualPaymentRequestInput): Promise<{ id: number | null }> {
  // The backend reads paymentMethodType (not manualPaymentMethodType).
  const { manualPaymentMethodType, ...rest } = payload;
  const body = { ...rest, paymentMethodType: manualPaymentMethodType, tenantId: getTenantId() };
  const res = await fetchWithJwtRetry(`${apiBase()}/api/manual-payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) {
    const message = await backendMessage(res);
    throw new Error(message || 'Failed to create payment request. Please try again.');
  }
  const created = await res.json();
  return { id: created?.id ?? null };
}

export async function fetchManualPaymentMethodsAction(): Promise<Array<{ providerName: string; enabled: boolean }>> {
  const res = await fetchWithJwtRetry(`${apiBase()}/api/manual-payment-methods`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch manual payment methods: ${res.status}`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map(({ providerName, enabled }: { providerName: string; enabled: boolean }) => ({ providerName, enabled }));
}

export async function sendManualPaymentConfirmationEmailAction(requestId: number): Promise<{ success: boolean; error?: string }> {
  return sendManualPaymentConfirmationEmailServer(requestId);
}
