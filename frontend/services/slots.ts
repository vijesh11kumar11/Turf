import api from './api';

export type SlotRule = {
  _id?: string;
  action: 'CLOSE' | 'PRICE';
  price?: number;
  date_start: string;
  date_end: string;
  days_of_week: number;
  time_ranges?: Array<{ start: string; end: string }>;
  exclusions?: string[];
  unit?: string;
};

export const SlotsService = {
  // Rules CRUD
  listRules: () => api.get('/owner/slot-rules'),
  createRules: (rules: SlotRule[]) => api.post('/owner/slot-rules', { rules }),
  updateRule: (id: string, payload: Partial<SlotRule>) => api.patch(`/owner/slot-rules/${id}`, payload),
  deleteRule: (id: string) => api.delete(`/owner/slot-rules/${id}`),

  // Slots and layout
  listSlots: (params?: Record<string, any>) => api.get('/owner/slots', { params }),
  listUnits: () => api.get('/owner/layout/units'),
  layoutEnable: () => api.post('/owner/layout/enable', {}),
  layoutFootball: (action: 'split' | 'merge') => api.post(`/owner/layout/football/${action}`, {}),
  layoutApplyTemplate: (sport: string) => api.post('/owner/layout/apply-template', { sport }),
  saveSportCounts: (sportDisplayCounts: Record<string, number>) => api.post('/owner/layout/sport-counts', { sportDisplayCounts }),

  // Generation
  generate: (body: any) => api.post('/owner/slots/generate', body),
  
  // Today mode cleanup check
  checkTodayCleanup: () => api.get('/owner/slots/check-today-cleanup'),
  
  // Week mode cleanup check (delete past week rules)
  checkWeekCleanup: () => api.get('/owner/slots/check-week-cleanup'),
  
  // Get category prices from existing slots
  getCategoryPrices: (sport?: string) => api.get('/owner/slots/category-prices', { params: { sport } }),
  
  // Save category discounts (multi-hour pricing)
  // Expects: { sport: string, discounts: { offpeak: {...}, morning: {...}, ... } }
  saveCategoryDiscounts: (payload: { sport: string; discounts: any }) => api.post('/owner/slots/category-discounts', payload),

  // Category Pricing Configuration (Database storage with flexible hours)
  getCategoryPricing: (sport?: string) => api.get('/owner/category-pricing', { params: { sport } }),
  updateCategoryPricing: (data: { sport?: string; categories: any }) => api.post('/owner/category-pricing', data),
  updateCategoryHours: (data: { sport?: string; category: string; startHour: number; endHour: number }) => 
    api.patch('/owner/category-pricing/hours', data),

  // Sync Slot documents from SlotRule changes (Today mode)
  syncSlotsFromRules: (data: { date: string; unitIds: string[]; rules: any[] }) => 
    api.post('/owner/slots/sync-from-rules', data),
  
  // Reset Slot documents when rules deleted
  resetSlotsForDate: (data: { date: string; unitIds: string[] }) => 
    api.post('/owner/slots/reset-for-date', data),
};

export default SlotsService;
