import { api } from './api';

export const BookingPolicyService = {
  // Get active policy for turf/unit
  async getPolicy(turfId?: string, unitId?: string) {
    const params: any = {};
    if (turfId) params.turfId = turfId;
    if (unitId) params.unitId = unitId;
    
    return api.get('/booking/policy', { params });
  },

  // Create or update policy
  async upsertPolicy(data: {
    turfId?: string;
    unitId?: string;
    min_booking_duration?: number;
    max_booking_duration?: number;
    min_lead_time?: number;
    max_advance_booking?: number;
    cancellation_window?: number;
    cancellation_fee_percent?: number;
    recurring_blackouts?: any[];
    maintenance_windows?: any[];
    status?: 'ACTIVE' | 'INACTIVE';
    priority?: number;
  }) {
    return api.post('/booking/policy', data);
  },

  // List all policies
  async listPolicies() {
    return api.get('/booking/policies');
  },

  // Delete policy
  async deletePolicy(id: string) {
    return api.delete(`/booking/policy/${id}`);
  }
};
