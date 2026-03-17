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
  selectedSport?: string | null; // Current selected sport for locking
  setters: {
    setWeekRanges: (updater: any) => void;
    setCustomStaged: (val: any) => void;
    setCustomConflicts: (val: any) => void;
    setCustomSuccess: (val: string) => void;
  };
  ui: { toast: ToastLike; nav: any };
};

export const useSlotGenerationForm = (args: UseSlotGenerationFormArgs) => {
  const { mode, dates, pricing, options, layout, weekRanges, custom, selectedSport, setters, ui } = args;
  const { startDate, endDate } = dates;
  const { singleDayPricing, patternPricing } = pricing;
  const { durations, eveningCutoff, closeHours } = options;
  const { layoutEnabled, selectedUnitIds, includeBundles, bundlePricingStrategy, sumMultiplier } = layout;
  const { customStaged } = custom;
  const { setWeekRanges, setCustomStaged, setCustomConflicts, setCustomSuccess } = setters;
  const { toast, nav } = ui;

  const [submitting, setSubmitting] = useState(false);

  const submit = useCallback(async () => {
    console.log('\n🚀 ========== GENERATE SLOTS STARTED ==========');
    console.log('📋 Mode:', mode);
    console.log('🏀 Selected Sport:', selectedSport);
    console.log('📅 Date context:', { startDate, endDate });
    console.log('🎯 Layout enabled:', layoutEnabled);
    console.log('📦 Selected units:', selectedUnitIds?.length || 0);
    console.log('⏱️ Durations:', durations);
    console.log('💰 Pricing data:', mode === 'today' ? { singleDayPricing } : { patternPricing });
    
    try {
      setSubmitting(true);
      console.log('\n🔑 Step 1: Checking authentication...');
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        console.error('❌ Auth token missing');
        alert('Auth: Missing token');
        return;
      }
      console.log('✅ Auth token found');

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
            priceHalf: r.action === 'PRICE' ? r.priceHalf : undefined,
            priceFull: r.action === 'PRICE' ? r.priceFull : undefined,
            date_start: r.date_start,
            date_end: r.date_end,
            days_of_week: maskFromDays(r.days || []),
            time_ranges: r.timeRanges || [],
            exclusions: r.exclusions || [],
            priority: 20,
            metadata: r.metadata || {}, // Include metadata (sport info)
          };
          if (r.unit) payload.unit = r.unit;
          // Treat temp- and csr prefixes as new rules, otherwise update existing
          if (String(r.id || '').startsWith('csr') || String(r.id || '').startsWith('temp-')) {
            newRulesPayload.push(payload);
          } else {
            await SlotsService.updateRule(r.id, payload);
          }
        }
        if (newRulesPayload.length) {
          const response = await SlotsService.createRules(newRulesPayload);
          // Update IDs of newly created rules from temp-/csr to actual MongoDB IDs
          if (response.data?.rules && Array.isArray(response.data.rules)) {
            // Build mapping of temp/csr rules by their array position
            let newRuleIdx = 0;
            setCustomStaged?.(prev => prev.map((rule) => {
              if (rule.id.startsWith('temp-') || rule.id.startsWith('csr')) {
                const savedRule = response.data.rules[newRuleIdx];
                newRuleIdx++;
                return savedRule ? { ...rule, id: savedRule._id } : rule;
              }
              return rule;
            }));
          }
        }
        const savedCount = customStaged.length;
        
        // Now generate slots based on saved rules
        const generatePayload: any = {
          startDate: dates.startDate,
          endDate: dates.endDate,
          mode: 'custom',
          // Custom mode uses saved rules from database, but backend requires manageRanges
          // Send empty array - backend should load rules from SlotRule collection
          manageRanges: [],
          patternPricing: {} // Empty pattern to satisfy validation
        };
        if (layout.layoutEnabled && layout.selectedUnitIds?.length) {
          generatePayload.unitIds = layout.selectedUnitIds;
        }
        
        await SlotsService.generate(generatePayload);
        
        toast?.show?.(`Saved ${savedCount} rule(s) and generated slots`, { kind: 'success' });
        setCustomSuccess?.(`Saved ${savedCount} rule(s) and generated slots`);
        setTimeout(() => setCustomSuccess?.(''), 3000);
        // DON'T clear customStaged - keep rules visible with their proper IDs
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

      if (mode === 'today') body.singleDayPricing = singleDayPricing;
      else body.patternPricing = patternPricing;

      // Week mode: generate slots for EACH week range separately
      if (mode === 'week') {
        if (!weekRanges?.length) {
          alert('Validation: No week ranges configured');
          return;
        }

        let totalCreated = 0;
        let totalDuplicates = 0;
        let totalSkipped = 0;
        let totalErrors = 0;
        const rangeCount = weekRanges.length;

        console.log(`\n📅 Week mode: generating slots for ${rangeCount} week range(s)`);

        for (let ri = 0; ri < weekRanges.length; ri++) {
          const range = weekRanges[ri];
          const rangeStart = range.startDate?.trim();
          const rangeEnd = range.endDate?.trim();

          if (!rangeStart) {
            console.warn(`⚠️ Skipping week range ${ri + 1}: no startDate`);
            continue;
          }

          // Build manageRanges from this specific range's hourStates
          const mr: any[] = [];
          const dayFrom = new Date(rangeStart).getUTCDay();
          const dayTo = new Date(rangeEnd || rangeStart).getUTCDay();
          const hours = Object.keys(range.hourStates || {})
            .map((h: string) => parseInt(h, 10))
            .sort((a: number, b: number) => a - b);
          if (hours.length === 0) {
            mr.push({ fromDayIndex: dayFrom, toDayIndex: dayTo, fromHour: 0, toHour: 24, prices: {}, close: false });
          } else {
            hours.forEach((h: number) => {
              const st = range.hourStates[h];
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

          const rangeBody = {
            ...body,
            startDate: rangeStart,
            manageRanges: mr,
          };

          console.log(`\n📤 Generating week range ${ri + 1}/${rangeCount}: ${rangeStart} → ${rangeEnd}`);
          console.log('📦 Range body:', JSON.stringify(rangeBody, null, 2));

          try {
            const resp = await SlotsService.generate(rangeBody);
            const created = resp?.data?.created ?? 0;
            const dups = resp?.data?.duplicates ?? 0;
            const skipped = resp?.data?.skippedNoPrice ?? 0;
            const errs = resp?.data?.otherErrors ?? 0;
            totalCreated += created;
            totalDuplicates += dups;
            totalSkipped += skipped;
            totalErrors += errs;
            console.log(`✅ Range ${ri + 1} result: ${created} created, ${dups} duplicates, ${skipped} skipped`);
          } catch (rangeErr: any) {
            console.error(`❌ Range ${ri + 1} failed:`, rangeErr?.response?.data || rangeErr?.message);
            totalErrors++;
          }
        }

        console.log(`\n📊 Week mode totals: ${totalCreated} created, ${totalDuplicates} duplicates, ${totalSkipped} skipped, ${totalErrors} errors`);

        if (totalCreated === 0 && totalDuplicates > 0) {
          toast?.show?.('Generation failed: Slots already exist. Delete old slots first.', { kind: 'error' });
        } else if (totalCreated > 0) {
          toast?.show?.(`${totalCreated} slots generated across ${rangeCount} week(s)`, { kind: 'success' });
        } else if (totalCreated === 0 && totalSkipped > 0) {
          toast?.show?.('No slots created: all slots had no price set', { kind: 'error' });
        } else {
          toast?.show?.('No slots were generated', { kind: 'error' });
        }

        // Lock the current sport for these week ranges
        setWeekRanges?.((prev: any[]) => prev.map((r) => {
          const currentLockedSports = r.lockedSports || [];
          const updatedLockedSports = selectedSport && !currentLockedSports.includes(selectedSport)
            ? [...currentLockedSports, selectedSport]
            : currentLockedSports;
          return { ...r, lockedSports: updatedLockedSports };
        }));

      } else {
        // Today / other modes: single generate call
        if (mode === 'today') {
          body.startDate = startDate || undefined;
        }

      console.log('\n📤 Step 2: Sending generate request to backend...');
      console.log('📦 Full request body:');
      console.log(JSON.stringify(body, null, 2));
      console.log('🎯 Sport metadata:', selectedSport);
      console.log('🌐 Calling API: POST /owner/slots/generate');
      
      const generateResponse = await SlotsService.generate(body);
      
      console.log('\n✅ Step 3: Backend response received');
      console.log('📊 Response data:', generateResponse?.data);
      
      const slotsCreated = generateResponse?.data?.created ?? 0;
      const duplicates = generateResponse?.data?.duplicates ?? 0;
      const skippedNoPrice = generateResponse?.data?.skippedNoPrice ?? 0;
      const otherErrors = generateResponse?.data?.otherErrors ?? 0;
      
      console.log('📈 Slots created:', slotsCreated);
      console.log('🔄 Duplicates skipped:', duplicates);
      console.log('⚠️ Skipped (no price):', skippedNoPrice);
      console.log('❌ Other errors:', otherErrors);
      
      // Critical error detection
      if (slotsCreated === 0 && duplicates > 0) {
        toast?.show?.('Generation failed: Slots already exist. Click Reset Today first.', { kind: 'error' });
      } else if (slotsCreated === 0 && otherErrors > 0) {
        toast?.show?.('Slot generation failed. Check logs.', { kind: 'error' });
      } else if (slotsCreated > 0) {
        console.log(`\n✅ SUCCESS: ${slotsCreated} slot documents created in database!`);
      } else if (slotsCreated === 0 && duplicates === 0 && otherErrors === 0 && skippedNoPrice > 0) {
        console.warn('\n⚠️ WARNING: No slots created because all slots had no price');
      }
      
      // Auto-send to dashboard for Today mode
      if (mode === 'today') {
        try {
          const sportName = selectedSport || 'football';
          await AsyncStorage.setItem('dashboardSentSport', sportName);
          await AsyncStorage.setItem('dashboardSentDate', new Date().toISOString());
          const sportDisplayName = sportName.charAt(0).toUpperCase() + sportName.slice(1);
          toast?.show?.(`${sportDisplayName} slots generated and sent to Dashboard!`, { kind: 'success' });
        } catch (dashboardErr) {
          console.warn('⚠️ Failed to auto-send to dashboard:', dashboardErr);
          toast?.show?.('Slots generated', { kind: 'success' });
        }
      } else {
        toast?.show?.('Slots generated', { kind: 'success' });
      }
      } // end else (non-week modes)
      
      // Don't navigate back - stay on page to see results
    } catch (e: any) {
      console.error('\n❌ ========== ERROR IN GENERATE SLOTS ==========');
      console.error('🔍 Error type:', e?.constructor?.name);
      console.error('📝 Error message:', e?.message);
      console.error('🌐 API response:', e?.response?.data);
      console.error('📊 HTTP status:', e?.response?.status);
      console.error('🔧 Full error object:', e);
      
      const msg = e?.response?.data?.error || e?.message || 'Error submitting';
      console.error('💬 User-facing error message:', msg);
      
      if (typeof alert !== 'undefined') alert(msg);
      else toast?.show?.(msg, { kind: 'error' });
    } finally {
      console.log('\n🏁 ========== GENERATE SLOTS COMPLETED ==========');
      console.log('🔄 Resetting submitting state to false');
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
    selectedSport, // Add selectedSport to dependencies so it updates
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
