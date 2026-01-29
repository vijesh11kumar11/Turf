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
        console.error('\n🚨 ========== CRITICAL: DUPLICATE ERROR ==========');
        console.error('❌ ZERO SLOTS CREATED!');
        console.error('🔄 Duplicate conflicts:', duplicates);
        console.error('📋 This means ALL slots already exist in database!');
        console.error('\n💡 ROOT CAUSE:');
        console.error('  Old slots from previous generation are blocking new slots.');
        console.error('  Database has duplicate entries that prevent insertion.');
        console.error('\n🔧 SOLUTION:');
        console.error('  1. Click "Reset Today" to delete old slots');
        console.error('  2. Then click "Generate Slots" again');
        console.error('\n⚠️ Backend response:', generateResponse?.data);
        console.error('========== END CRITICAL ERROR ==========\n');
        
        // Show error toast to user
        if (toast && toast.show) {
          toast.show('Generation failed: Slots already exist. Click Reset Today first.', { kind: 'error' });
        }
      } else if (slotsCreated === 0 && otherErrors > 0) {
        console.error('\n🚨 CRITICAL ERROR: No slots created!');
        console.error('❌ Errors encountered:', otherErrors);
        console.error('📋 This means slot generation FAILED');
        console.error('🔍 Check backend logs for details');
      } else if (slotsCreated > 0) {
        console.log(`\n✅ SUCCESS: ${slotsCreated} slot documents created in database!`);
      } else if (slotsCreated === 0 && duplicates === 0 && otherErrors === 0 && skippedNoPrice > 0) {
        console.warn('\n⚠️ WARNING: No slots created because all slots had no price');
        console.warn('📋 Skipped (no price):', skippedNoPrice);
      }
      
      // Auto-send to dashboard for Today mode
      if (mode === 'today') {
        console.log('\n📊 Step 4: Auto-sending to dashboard (Today mode)');
        try {
          const sportName = selectedSport || 'football';
          console.log('🏀 Sport to send:', sportName);
          console.log('💾 Saving to AsyncStorage...');
          await AsyncStorage.setItem('dashboardSentSport', sportName);
          await AsyncStorage.setItem('dashboardSentDate', new Date().toISOString());
          console.log('✅ AsyncStorage updated');
          
          const sportDisplayName = sportName.charAt(0).toUpperCase() + sportName.slice(1);
          
          // Show success toast
          const toastMessage = `${sportDisplayName} slots generated and sent to Dashboard!`;
          console.log('🔔 Preparing toast message:', toastMessage);
          console.log('🔔 Preparing toast message:', toastMessage);
          if (toast && toast.show) {
            toast.show(toastMessage, { kind: 'success' });
            console.log('✅ Toast.show called successfully');
          } else {
            console.warn('⚠️ Toast object missing or invalid:', toast);
          }
          console.log(`✅ ${sportDisplayName} slots sent to dashboard successfully`);
        } catch (dashboardErr) {
          console.warn('⚠️ Failed to auto-send to dashboard:', dashboardErr);
          if (toast && toast.show) {
            toast.show('Slots generated', { kind: 'success' });
          }
        }
      } else if (mode === 'week') {
        // Lock only the current sport for this week range, not the entire range
        setWeekRanges?.((prev: any[]) => prev.map((r) => {
          const currentLockedSports = r.lockedSports || [];
          const updatedLockedSports = selectedSport && !currentLockedSports.includes(selectedSport)
            ? [...currentLockedSports, selectedSport]
            : currentLockedSports;
          return { ...r, lockedSports: updatedLockedSports };
        }));
        toast?.show?.('Week management saved', { kind: 'success' });
      } else {
        toast?.show?.('Slots generated', { kind: 'success' });
      }
      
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
