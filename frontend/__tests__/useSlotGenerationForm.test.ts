// @ts-nocheck
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import useSlotGenerationForm from '../hooks/useSlotGenerationForm';

jest.mock('../services/slots', () => ({
  __esModule: true,
  default: {
    createRules: jest.fn(),
    updateRule: jest.fn(),
    generate: jest.fn(),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const AsyncStorage = require('@react-native-async-storage/async-storage');
const SlotsService = require('../services/slots').default;

function HookHarness({ args, onReady }: any) {
  const hook = useSlotGenerationForm(args);
  onReady?.(hook);
  return null;
}

const baseArgs = () => ({
  mode: 'today',
  dates: { startDate: '2025-01-01', endDate: '2025-01-01' },
  pricing: { singleDayPricing: { '10:00': '500' }, patternPricing: {} },
  options: { durations: [60], eveningCutoff: '18:00', closeHours: [] },
  layout: { layoutEnabled: false, selectedUnitIds: [], includeBundles: false, bundlePricingStrategy: 'SUM', sumMultiplier: '1' },
  weekRanges: [],
  custom: { customStaged: [] },
  setters: { setWeekRanges: jest.fn(), setCustomStaged: jest.fn(), setCustomConflicts: jest.fn(), setCustomSuccess: jest.fn() },
  ui: { toast: { show: jest.fn() }, nav: { goBack: jest.fn() } },
});

describe('useSlotGenerationForm', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.setItem('authToken', 't');
    // ensure global alert exists for error path
    global.alert = jest.fn();
  });

  test('submits today mode payload with singleDayPricing', async () => {
    SlotsService.generate.mockResolvedValueOnce({});
    let hookRef: any;
    const args = baseArgs();
    await act(async () => {
      TestRenderer.create(React.createElement(HookHarness, { args, onReady: (h: any) => (hookRef = h) }));
    });
    await act(async () => { await hookRef.submit(); });
    expect(SlotsService.generate).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'today',
      singleDayPricing: { '10:00': '500' },
      durations: [60],
    }));
  });

  test('validates week start date before submission (error path)', async () => {
    let hookRef: any;
    const args = { ...baseArgs(), mode: 'week', dates: { startDate: 'bad-date', endDate: '' } };
    await act(async () => {
      TestRenderer.create(React.createElement(HookHarness, { args, onReady: (h: any) => (hookRef = h) }));
    });
    await act(async () => { await hookRef.submit(); });
    expect(global.alert).toHaveBeenCalled();
    expect(SlotsService.generate).not.toHaveBeenCalled();
  });

  test('saves custom staged rules via slot-rules API', async () => {
    let hookRef: any;
    const customStaged = [
      { id: 'csr-1', action: 'PRICE', price: 600, date_start: '2025-01-01', date_end: '2025-01-02', days: [1,2,3], timeRanges: [{ start:'10:00', end:'12:00' }], exclusions: [], unit: 'A' },
      { id: 'r-2', action: 'CLOSE', date_start: '2025-01-03', date_end: '2025-01-03', days: [6,7], timeRanges: [], exclusions: [] },
    ];
    const args = { ...baseArgs(), mode: 'custom', custom: { customStaged } };
    await act(async () => {
      TestRenderer.create(React.createElement(HookHarness, { args, onReady: (h: any) => (hookRef = h) }));
    });
    await act(async () => { await hookRef.submit(); });
    // createRules called for csr-1, updateRule called for r-2
    expect(SlotsService.createRules).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ action: 'PRICE', price: 600 })
    ]));
    expect(SlotsService.updateRule).toHaveBeenCalledWith('r-2', expect.objectContaining({ action: 'CLOSE' }));
  });
});
