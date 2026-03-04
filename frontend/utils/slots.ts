// Shared slot utilities extracted from CreateSlotsScreen

export const hourLabel12 = (h: number) => {
  const period = h < 12 ? 'AM' : 'PM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12} ${period}`;
};

// Convert UTC time string "HH:MM" to IST time string "HH:MM"
// Rules are stored in UTC but must be displayed in IST
// IST = UTC + 5:30
export const convertUTCTimeToIST = (utcTime: string): string => {
  const [hour, minute] = utcTime.split(':').map(Number);
  const totalMinutes = hour * 60 + minute;
  const istMinutes = totalMinutes + 330; // Add 5 hours 30 minutes
  const normalized = ((istMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  const istHour = Math.floor(normalized / 60);
  const istMin = normalized % 60;
  return `${istHour.toString().padStart(2, '0')}:${istMin.toString().padStart(2, '0')}`;
};

// Validate fully-typed ISO date (YYYY-MM-DD)
export const isValidISODate = (s?: string) => {
  if (!s) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s);
  return !isNaN(d.getTime());
};

// Format staged rule preview for display
export const formatRulePreview = (r: {
  action: 'CLOSE' | 'PRICE' | 'OPEN';
  price?: number;
  priceHalf?: number;
  priceFull?: number;
  date_start: string;
  date_end: string;
  days: number[]; // 1..7 Mon..Sun
  timeRanges: { start: string; end: string }[];
}) => {
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayLabel = (() => {
    if (r.days.length === 7) return 'All Days';
    const wk = r.days.filter((d) => d <= 5).length === 5;
    const we = r.days.includes(6) && r.days.includes(7) && r.days.length === 2;
    if (wk && we) return 'All Days';
    if (wk && !we && r.days.length === 5) return 'Weekdays';
    if (we && !wk) return 'Weekend';
    return r.days.map((d) => dayNames[d - 1]).join(',');
  })();
  
  // Format time ranges with AM/PM
  const formatTime = (time: string) => {
    const [h, m] = time.split(':').map(Number);
    const period = h < 12 ? 'AM' : 'PM';
    const hour12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return m === 0 ? `${hour12}${period}` : `${hour12}:${m.toString().padStart(2,'0')}${period}`;
  };
  
  const ranges = r.timeRanges
    .map((tr) => `${formatTime(tr.start)}-${formatTime(tr.end)}`)
    .join(', ');
  
  let actionLabel: string = r.action;
  if (r.action === 'PRICE') {
    if (r.priceHalf !== undefined || r.priceFull !== undefined) {
      // Split pricing
      const halfLabel = r.priceHalf !== undefined ? `H:₹${r.priceHalf}` : '';
      const fullLabel = r.priceFull !== undefined ? `F:₹${r.priceFull}` : '';
      actionLabel = `PRICE ${[halfLabel, fullLabel].filter(Boolean).join(' ')}`;
    } else if (r.price !== undefined) {
      // Regular pricing
      actionLabel = `PRICE ₹${r.price}`;
    }
  }
  
  return `${r.date_start === r.date_end ? r.date_start : `${r.date_start}→${r.date_end}`} • ${dayLabel} • ${ranges} • ${actionLabel}`;
};

// 30-minute segment index (0..47) to label like "12, 12:30 AM/PM"
export const idxToLabel = (i: number) => {
  const h = Math.floor(i / 2);
  const m = i % 2 ? 30 : 0;
  const period = h < 12 ? 'AM' : 'PM';
  const hr12 = h % 12 || 12;
  return `${hr12}${m ? ':' + m.toString().padStart(2, '0') : ''} ${period}`;
};

export const contiguousGroups = (indices: number[]) => {
  const sorted = [...indices].sort((a, b) => a - b);
  const groups: number[][] = [];
  let cur: number[] = [];
  sorted.forEach((n) => {
    if (!cur.length || n === cur[cur.length - 1] + 1) cur.push(n);
    else {
      groups.push(cur);
      cur = [n];
    }
  });
  if (cur.length) groups.push(cur);
  return groups;
};

// Build half-hour time ranges from half-hour indices
// CRITICAL: Converts local time indices to UTC time strings for backend storage
// This fixes the timezone bug where user's local time selections were being
// interpreted as UTC, causing a timezone offset shift in rule execution
export const buildTodayRanges = (indices: number[]) => {
  console.log('🔧 buildTodayRanges called with indices:', indices);
  console.log('🔧 First 5 indices:', indices.slice(0, 5));
  console.log('🔧 Last 5 indices:', indices.slice(-5));
  
  if (!indices.length) return [] as { start: string; end: string }[];
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: { start: string; end: string }[] = [];
  
  // CRITICAL: Backend stores slots as UTC Date objects using setUTCHours()
  // Backend queries: rangeStart.setUTCHours(6, 0) → matches slots at UTC 06:00
  // BUT user selections are in IST (UTC+5:30)
  // So we must convert IST → UTC before sending to backend
  // Example: User selects 6:00 AM IST → Convert to 00:30 UTC → Backend matches correctly
  const timezoneOffsetMinutes = -330; // IST is UTC+5:30 = -330 minutes offset
  console.log('🔧 Using IST offset:', timezoneOffsetMinutes, 'minutes (IST → UTC conversion)');
  
  let rs = sorted[0];
  let prev = sorted[0];
  
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    
    // Convert indices to IST time first
    const startLocalMinutes = rs * 30; // Half-hour segments to minutes (IST)
    const endLocalMinutes = (prev + 1) * 30;
    
    console.log(`🔧 Range segment: indices [${rs}-${prev}]`);
    console.log(`   IST: ${Math.floor(startLocalMinutes/60)}:${String(startLocalMinutes%60).padStart(2,'0')} - ${Math.floor(endLocalMinutes/60)}:${String(endLocalMinutes%60).padStart(2,'0')}`);
    
    // Convert IST to UTC by SUBTRACTING 330 minutes
    // Example: 6:00 AM IST = 360 min → 360 - 330 = 30 min = 00:30 UTC ✅
    const startUTCMinutes = startLocalMinutes - 330;
    const endUTCMinutes = endLocalMinutes - 330;
    
    console.log(`   UTC (before normalize): ${startUTCMinutes} - ${endUTCMinutes} minutes`);
    
    // Handle day wrapping (normalize to 0-1439 range)
    const startNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    const endNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    
    console.log(`   UTC (normalized): ${Math.floor(startNormalized/60)}:${String(startNormalized%60).padStart(2,'0')} - ${Math.floor(endNormalized/60)}:${String(endNormalized%60).padStart(2,'0')}`);
    
    const sH = Math.floor(startNormalized / 60);
    const sM = startNormalized % 60;
    const eH = Math.floor(endNormalized / 60);
    const eM = endNormalized % 60;
    
    // Handle full-day ranges in loop (same logic as final range)
    if (endNormalized === startNormalized && endLocalMinutes - startLocalMinutes >= 24 * 60) {
      console.log('   → Full day range detected, splitting at midnight');
      
      // Use '24:00' instead of '23:59' to avoid 1-minute gap when converting back to IST
      const range1 = {
        start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
        end: '24:00',
      };
      const range2 = {
        start: '00:00',
        end: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
      };
      
      console.log('   → Range 1:', range1);
      console.log('   → Range 2:', range2);
      
      ranges.push(range1);
      ranges.push(range2);
    } else {
      const range = {
        start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
        end: `${eH.toString().padStart(2, '0')}:${eM.toString().padStart(2, '0')}`,
      };
      
      console.log('   → Range:', range);
      ranges.push(range);
    }
    
    rs = sorted[i];
    prev = sorted[i];
  }
  
  // Final range
  console.log('🔧 Processing final range segment');
  const startLocalMinutes = rs * 30;
  const endLocalMinutes = (prev + 1) * 30;
  
  console.log(`   IST: ${Math.floor(startLocalMinutes/60)}:${String(startLocalMinutes%60).padStart(2,'0')} - ${Math.floor(endLocalMinutes/60)}:${String(endLocalMinutes%60).padStart(2,'0')}`);
  
  // Convert IST to UTC
  const startUTCMinutes = startLocalMinutes - 330;
  const endUTCMinutes = endLocalMinutes - 330;
  
  console.log(`   UTC (before normalize): ${startUTCMinutes} - ${endUTCMinutes} minutes`);
  
  const startNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  const endNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  
  console.log(`   UTC (normalized): ${Math.floor(startNormalized/60)}:${String(startNormalized%60).padStart(2,'0')} - ${Math.floor(endNormalized/60)}:${String(endNormalized%60).padStart(2,'0')}`);
  
  // Handle full-day ranges (when end wraps to same as start after normalization)
  // This happens when selecting all 48 half-hour segments (0-47)
  // Split into two ranges at midnight boundary
  if (endNormalized === startNormalized && endLocalMinutes - startLocalMinutes >= 24 * 60) {
    console.log('   → Full day range detected, splitting at midnight');
    // First range: from start to midnight
    // Use '24:00' instead of '23:59' to avoid 1-minute gap when converting back to IST
    const sH = Math.floor(startNormalized / 60);
    const sM = startNormalized % 60;
    
    const range1 = {
      start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
      end: '24:00',
    };
    const range2 = {
      start: '00:00',
      end: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
    };
    
    console.log('   → Range 1:', range1);
    console.log('   → Range 2:', range2);
    
    ranges.push(range1);
    ranges.push(range2);
  } else {
    // Normal range
    const sH = Math.floor(startNormalized / 60);
    const sM = startNormalized % 60;
    const eH = Math.floor(endNormalized / 60);
    const eM = endNormalized % 60;
    
    const range = {
      start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
      end: `${eH.toString().padStart(2, '0')}:${eM.toString().padStart(2, '0')}`,
    };
    
    console.log('   → Final range:', range);
    ranges.push(range);
  }
  
  console.log('🔧 buildTodayRanges complete. Total ranges:', ranges.length);
  console.log('🔧 All ranges:', JSON.stringify(ranges, null, 2));
  
  return ranges;
};

// Shared UTC conversion helper for Week and Custom modes
// Converts local time string (HH:MM) to UTC time string
export const convertLocalTimeToUTC = (localTime: string): string => {
  const [hour, minute] = localTime.split(':').map(Number);
  const totalMinutes = hour * 60 + minute;
  const timezoneOffsetMinutes = new Date().getTimezoneOffset();
  const utcMinutes = totalMinutes + timezoneOffsetMinutes;
  const normalized = ((utcMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  const utcHour = Math.floor(normalized / 60);
  const utcMin = normalized % 60;
  return `${utcHour.toString().padStart(2, '0')}:${utcMin.toString().padStart(2, '0')}`;
};

// Build time ranges from half-hour segment indices with UTC conversion
// Used by Week and Custom modes
export const buildRangesWithTimezoneConversion = (halfHourIndices: number[]) => {
  if (!halfHourIndices.length) return [] as { start: string; end: string }[];
  const sorted = [...halfHourIndices].sort((a, b) => a - b);
  const ranges: { start: string; end: string }[] = [];
  
  const timezoneOffsetMinutes = new Date().getTimezoneOffset();
  let rs = sorted[0];
  let prev = sorted[0];
  
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    
    // Convert local indices to UTC
    const startLocalMinutes = rs * 30;
    const endLocalMinutes = (prev + 1) * 30;
    const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes;
    const endUTCMinutes = endLocalMinutes + timezoneOffsetMinutes;
    const startUTCMinutesNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    const endUTCMinutesNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    
    const sH = Math.floor(startUTCMinutesNormalized / 60);
    const sM = startUTCMinutesNormalized % 60;
    const eH = Math.floor(endUTCMinutesNormalized / 60);
    const eM = endUTCMinutesNormalized % 60;
    
    ranges.push({
      start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
      end: `${eH.toString().padStart(2, '0')}:${eM.toString().padStart(2, '0')}`,
    });
    rs = sorted[i];
    prev = sorted[i];
  }
  
  // Final range
  const startLocalMinutes = rs * 30;
  const endLocalMinutes = (prev + 1) * 30;
  const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes;
  const endUTCMinutes = endLocalMinutes + timezoneOffsetMinutes;
  const startUTCMinutesNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  const endUTCMinutesNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  
  const sH = Math.floor(startUTCMinutesNormalized / 60);
  const sM = startUTCMinutesNormalized % 60;
  const eH = Math.floor(endUTCMinutesNormalized / 60);
  const eM = endUTCMinutesNormalized % 60;
  
  ranges.push({
    start: `${sH.toString().padStart(2, '0')}:${sM.toString().padStart(2, '0')}`,
    end: `${eH.toString().padStart(2, '0')}:${eM.toString().padStart(2, '0')}`,
  });
  return ranges;
};

// Build time ranges from half-hour segment indices (0-47) WITHOUT timezone conversion
// DEPRECATED: Use buildRangesWithTimezoneConversion for new code
export const buildRangesFromHalfHours = (halfHourIndices: number[]) => {
  if (!halfHourIndices.length) return [] as { start: string; end: string }[];
  const sorted = [...halfHourIndices].sort((a, b) => a - b);
  const ranges: { start: string; end: string }[] = [];
  let rs = sorted[0];
  let prev = sorted[0];
  
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    // Convert indices to time
    const startHour = Math.floor(rs / 2);
    const startMin = (rs % 2) * 30;
    const endHour = Math.floor((prev + 1) / 2);
    const endMin = ((prev + 1) % 2) * 30;
    ranges.push({
      start: `${startHour.toString().padStart(2,'0')}:${startMin.toString().padStart(2,'0')}`,
      end: `${endHour.toString().padStart(2,'0')}:${endMin.toString().padStart(2,'0')}`,
    });
    rs = sorted[i];
    prev = sorted[i];
  }
  // Add final range
  const startHour = Math.floor(rs / 2);
  const startMin = (rs % 2) * 30;
  const endHour = Math.floor((prev + 1) / 2);
  const endMin = ((prev + 1) % 2) * 30;
  ranges.push({
    start: `${startHour.toString().padStart(2,'0')}:${startMin.toString().padStart(2,'0')}`,
    end: `${endHour.toString().padStart(2,'0')}:${endMin.toString().padStart(2,'0')}`,
  });
  return ranges;
};

// Legacy function for full hour indices (0-23) - kept for backward compatibility
export const buildRangesFromHours = (hours: number[]) => {
  if (!hours.length) return [] as { start: string; end: string }[];
  const sorted = [...hours].sort((a, b) => a - b);
  const ranges: { start: string; end: string }[] = [];
  let rs = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    ranges.push({
      start: (rs < 10 ? `0${rs}` : rs) + ':00',
      end: ((prev + 1) < 10 ? `0${prev + 1}` : prev + 1) + ':00',
    });
    rs = sorted[i];
    prev = sorted[i];
  }
  ranges.push({
    start: (rs < 10 ? `0${rs}` : rs) + ':00',
    end: ((prev + 1) < 10 ? `0${prev + 1}` : prev + 1) + ':00',
  });
  return ranges;
};

export const maskFromDays = (days: number[]) => days.reduce((m, d) => m | (1 << (d - 1)), 0);

export const timeOverlap = (
  a: { start: string; end: string },
  b: { start: string; end: string }
) => {
  const toMin = (t: string) => {
    const [H, M] = t.split(':').map(Number);
    return H * 60 + M;
  };
  return toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
};
