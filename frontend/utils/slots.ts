// Shared slot utilities extracted from CreateSlotsScreen

export const hourLabel12 = (h: number) => {
  const period = h < 12 ? 'AM' : 'PM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12} ${period}`;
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
export const buildTodayRanges = (indices: number[]) => {
  if (!indices.length) return [] as { start: string; end: string }[];
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: { start: string; end: string }[] = [];
  let rs = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    const sH = Math.floor(rs / 2),
      sM = rs % 2 ? 30 : 0;
    const eH = Math.floor((prev + 1) / 2),
      eM = (prev + 1) % 2 ? 30 : 0;
    ranges.push({
      start: `${sH.toString().padStart(2, '0')}:${sM === 0 ? '00' : '30'}`,
      end: `${eH.toString().padStart(2, '0')}:${eM === 0 ? '00' : '30'}`,
    });
    rs = sorted[i];
    prev = sorted[i];
  }
  const sH = Math.floor(rs / 2),
    sM = rs % 2 ? 30 : 0;
  const eH = Math.floor((prev + 1) / 2),
    eM = (prev + 1) % 2 ? 30 : 0;
  ranges.push({
    start: `${sH.toString().padStart(2, '0')}:${sM === 0 ? '00' : '30'}`,
    end: `${eH.toString().padStart(2, '0')}:${eM === 0 ? '00' : '30'}`,
  });
  return ranges;
};

// Build hourly time ranges from hour integers
// Build time ranges from half-hour segment indices (0-47)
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
