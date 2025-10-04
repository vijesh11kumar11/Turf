import { useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SlotsService from '../services/slots';
import { maskFromDays } from '../utils/slots';

type ToastLike = { show: (msg: string, opts?: any) => void };

export type UseSlotGenerationFormArgs = {
  mode: 'today' | 'week' | 'custom';
  dates: { startDate: string; endDate: string };
  pricing: { singleDayPricing: Record<string, string>; patternPricing: any };
  options: { durations: number[]; eveningCutoff: string; closeHours: number[] };
  layout: {
    layoutEnabled: boolean;
    selectedUnitIds: string[];
    includeBundles: boolean;
    bundlePricingStrategy: 'EXPLICIT' | 'SUM' | 'SUM_MULTIPLIER';
    sumMultiplier: string;
  };
  weekRanges: any[]; // shape from screen
  custom: { customStaged: any[] };
  setters: {
    setWeekRanges: (updater: any) => void;
    setCustomStaged: (val: any) => void;
    setCustomConflicts: (val: any) => void;
    setCustomSuccess: (val: string) => void;
  };
  ui: { toast: ToastLike; nav: any };
};

export const useSlotGenerationForm = (args: UseSlotGenerationFormArgs) => {
  const { mode, dates, pricing, options, layout, weekRanges, custom, setters, ui } = args;
  const { startDate, endDate } = dates;
  const { singleDayPricing, patternPricing } = pricing;
  const { durations, eveningCutoff, closeHours } = options;
  const { layoutEnabled, selectedUnitIds, includeBundles, bundlePricingStrategy, sumMultiplier } = layout;
  const { customStaged } = custom;
  const { setWeekRanges, setCustomStaged, setCustomConflicts, setCustomSuccess } = setters;
  const { toast, nav } = ui;

  const [submitting, setSubmitting] = useState(false);

  const submit = useCallback(async () => {
    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        alert('Auth: Missing token');
        return;
      }

      // Custom rules branch mirrors screen behavior
      if (mode === 'custom') {
        if (!startDate || !endDate) {
          alert('Validation: Provide start and end date');
          return;
        }
        if (new Date(startDate) > new Date(endDate)) {
          alert('Validation: Start cannot be after End');
          return;
        }
        if (!customStaged.length) {
          alert('Rules: Stage at least one rule');
          return;
        }
        const newRulesPayload: any[] = [];
        for (const r of customStaged) {
          const payload: any = {
            action: r.action,
            price: r.action === 'PRICE' ? r.price : undefined,
            date_start: r.date_start,
            date_end: r.date_end,
            days_of_week: maskFromDays(r.days || []),
            time_ranges: r.timeRanges || [],
            exclusions: r.exclusions || [],
            priority: 20,
          };
          if (r.unit) payload.unit = r.unit;
          if (String(r.id || '').startsWith('csr')) {
            newRulesPayload.push(payload);
          } else {
            await SlotsService.updateRule(r.id, payload);
          }
        }
        if (newRulesPayload.length) {
          await SlotsService.createRules(newRulesPayload);
        }
        const savedCount = customStaged.length;
        toast?.show?.(`Saved ${savedCount} custom rule(s)`, { kind: 'success' });
        setCustomSuccess?.(`Saved ${savedCount} rule(s)`);
        setTimeout(() => setCustomSuccess?.(''), 3000);
        setCustomStaged?.([]);
        setCustomConflicts?.([]);
        return;
      }

      // Build request body for today/week slot generation
      const body: any = { mode };
      if (layoutEnabled && selectedUnitIds.length) {
        body.unitIds = selectedUnitIds;
        body.includeBundles = includeBundles;
        body.bundlePricingStrategy = bundlePricingStrategy;
        if (bundlePricingStrategy === 'SUM_MULTIPLIER') body.sumMultiplier = parseFloat(sumMultiplier) || 1;
      }
      if (mode === 'week') {
        body.durations = [60, 120];
        body.eveningCutoff = '18:00';
        body.closeHours = [];
      } else {
        body.durations = durations;
        body.eveningCutoff = eveningCutoff;
        body.closeHours = closeHours;
      }
      if (mode === 'week') {
        if (!startDate) {
          alert('Validation: Provide start date (YYYY-MM-DD) for week generation');
          return;
        }
        const cleaned = startDate.trim().replace(/-+/g, '-');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
          alert('Validation: Invalid start date format');
          return;
        }
        body.startDate = cleaned;
      }
      if (mode === 'today') body.singleDayPricing = singleDayPricing;
      else body.patternPricing = patternPricing;

      if (mode === 'week' && weekRanges?.length) {
        const mr: any[] = [];
        weekRanges.forEach((r: any) => {
          const dayFrom = new Date(r.startDate).getDay();
          const dayTo = new Date(r.endDate).getDay();
          const hours = Object.keys(r.hourStates || {})
            .map((h) => parseInt(h, 10))
            .sort((a, b) => a - b);
          if (hours.length === 0) {
            mr.push({ fromDayIndex: dayFrom, toDayIndex: dayTo, fromHour: 0, toHour: 24, prices: {}, close: false });
          } else {
            hours.forEach((h) => {
              const st = r.hourStates[h];
              mr.push({
                fromDayIndex: dayFrom,
                toDayIndex: dayTo,
                fromHour: h,
                toHour: h + 1,
                prices: st.prices || {},
                close: !!st.close,
              });
            });
          }
        });
        body.manageRanges = mr;
      }

      await SlotsService.generate(body);
      if (mode === 'week') {
        setWeekRanges?.((prev: any[]) => prev.map((r) => ({ ...r, locked: true })));
        toast?.show?.('Week management saved', { kind: 'success' });
      } else {
        toast?.show?.('Slots generated', { kind: 'success' });
        nav?.goBack?.();
      }
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Error submitting';
      if (typeof alert !== 'undefined') alert(msg);
      else toast?.show?.(msg, { kind: 'error' });
    } finally {
      setSubmitting(false);
    }
  }, [
    mode,
    startDate,
    endDate,
    singleDayPricing,
    patternPricing,
    durations,
    eveningCutoff,
    closeHours,
    layoutEnabled,
    selectedUnitIds,
    includeBundles,
    bundlePricingStrategy,
    sumMultiplier,
    weekRanges,
    customStaged,
    setWeekRanges,
    setCustomStaged,
    setCustomConflicts,
    setCustomSuccess,
    toast,
    nav,
  ]);

  return { submitting, submit };
};

export default useSlotGenerationForm;
