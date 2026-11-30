import { request, isBackendUnavailableError } from './apiClient';

const LOCAL_ORDERS_KEY = 'tyrelink_local_orders_v1';

function readLocalOrders(): AdminLeadRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalOrders(orders: AdminLeadRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders));
  } catch {}
}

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

export async function submitOrderLead(payload: OrderLeadPayload): Promise<{ success: boolean; leadId?: string }> {
  const localRecord: AdminLeadRecord = {
    id: `local-${Date.now()}`,
    orderRef: payload.orderRef,
    customerName: payload.customerName,
    phone1: payload.phone1,
    phone2: payload.phone2,
    address: payload.address,
    paymentMethod: payload.paymentMethod,
    subtotal: payload.subtotal,
    courierCharge: payload.courierCharge,
    grandTotal: payload.grandTotal,
    status: 'new',
    adminNotes: '',
    createdAt: payload.timestamp || new Date().toISOString(),
    items: payload.items.map((i) => ({ id: i.id, title: i.title, price: i.price, quantity: i.quantity })),
  };
  try {
    const res = await request<{ leadId: string }>('/v1/order-leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { success: true, leadId: res?.leadId };
  } catch (err) {
    if (isBackendUnavailableError(err)) {
      writeLocalOrders([localRecord, ...readLocalOrders()]);
      return { success: true, leadId: localRecord.id };
    }
    console.warn('[leadService] Order lead submission failed:', err);
    return { success: false };
  }
}

export async function fetchAdminLeads(filters?: { status?: string; q?: string }): Promise<AdminLeadRecord[]> {
  try {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await request<{ data: AdminLeadRecord[] }>(`/v1/admin/leads${qs}`, {
      method: 'GET',
    });
    if (Array.isArray(res?.data)) {
      return res.data;
    }
  } catch {
    let local = readLocalOrders();
    if (filters?.status && filters.status !== 'all') {
      local = local.filter((l) => l.status === filters.status);
    }
    if (filters?.q?.trim()) {
      const q = filters.q.trim().toLowerCase();
      local = local.filter((l) => `${l.orderRef} ${l.customerName} ${l.phone1} ${l.address}`.toLowerCase().includes(q));
    }
    return local;
  }
  return [];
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
    if (isBackendUnavailableError(err)) {
      const next = readLocalOrders().map((l) =>
        l.id === id ? { ...l, status, adminNotes, updatedAt: new Date().toISOString() } : l
      );
      writeLocalOrders(next);
      return { success: true };
    }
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
    if (isBackendUnavailableError(err)) {
      writeLocalOrders(readLocalOrders().filter((l) => l.id !== id));
      return { success: true };
    }
    return { success: false, error: err?.message || 'Could not delete order lead' };
  }
}
