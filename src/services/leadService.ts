import { request, isBackendUnavailableError } from './apiClient';

export interface OrderLeadPayload {
  orderRef: string;
  customerName: string;
  address: string;
  phone1: string;
  phone2?: string;
  paymentMethod: string;
  items: Array<{
    id: string;
    title: string;
    price: number;
    quantity: number;
    image?: string;
    selectedUpgrades?: string[];
  }>;
  subtotal: number;
  courierCharge: number;
  grandTotal: number;
  timestamp?: string;
}

export interface AdminLeadRecord {
  id: string;
  orderRef: string;
  customerName: string;
  phone1: string;
  phone2?: string;
  address: string;
  paymentMethod: string;
  subtotal: number;
  courierCharge: number;
  grandTotal: number;
  status: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
  items: Array<{
    id: string;
    title: string;
    price: number;
    quantity: number;
  }>;
}

type OrderQuote = Pick<OrderLeadPayload, 'items' | 'subtotal' | 'courierCharge' | 'grandTotal'>;

export async function submitOrderLead(payload: OrderLeadPayload): Promise<{ saved: boolean; quote: OrderQuote }> {
  try {
    const res = await request<{ leadId: string } & Partial<OrderQuote>>('/v1/order-leads', {
      method: 'POST', body: JSON.stringify(payload),
    });
    if (!res?.leadId) throw new Error('The store could not confirm this enquiry.');
    const quote = Array.isArray(res.items) && typeof res.subtotal === 'number' &&
      typeof res.courierCharge === 'number' && typeof res.grandTotal === 'number'
      ? { items: res.items, subtotal: res.subtotal, courierCharge: res.courierCharge, grandTotal: res.grandTotal }
      : payload;
    return { saved: true, quote };
  } catch (err) {
    if (isBackendUnavailableError(err)) return { saved: false, quote: payload };
    throw err;
  }
}

export async function fetchAdminLeads(filters?: { status?: string; q?: string }): Promise<AdminLeadRecord[]> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters?.q?.trim()) params.set('q', filters.q.trim());
  const query = params.toString();
  const res = await request<{ data: AdminLeadRecord[] }>(`/v1/admin/leads${query ? `?${query}` : ''}`, { cache: 'no-store' });
  return res.data;
}

export async function updateOrderLead(
  id: string,
  status: string,
  adminNotes: string = ''
): Promise<{ success: boolean; error?: string }> {
  try {
    await request(`/v1/admin/leads/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status, adminNotes }),
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not update order status' };
  }
}

export async function deleteOrderLead(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    await request(`/v1/admin/leads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not delete order lead' };
  }
}
