// Utility re-export of startOfDay for helper separation (non-destructive extraction)
// Uses UTC to ensure consistency across timezones
function startOfDay(d){ const dt = new Date(d); dt.setUTCHours(0,0,0,0); return dt; }

// Determine category based on hour (0-23) and minute
// This should be called with LOCAL/IST time, not UTC
function getTimeCategory(hour, minute = 0) {
  const totalMinutes = hour * 60 + minute;
  
  // Evening: 6 PM - 12:59 AM (1080-1439 minutes, plus midnight 0-59 minutes)
  // Check midnight to 12:59 AM (0-59) OR evening hours (1080-1439)
  // Note: Minute 60 = 1:00 AM is the START of offpeak, not end of evening
  if (totalMinutes < 60 || (totalMinutes >= 1080 && totalMinutes < 1440)) return 'evening';
  
  // Off Peak: 1:00 AM - 5:59 AM (60-359 minutes)
  if (totalMinutes >= 60 && totalMinutes < 360) return 'offpeak';
  
  // Morning: 6 AM - 12 PM (360-719 minutes)
  if (totalMinutes >= 360 && totalMinutes < 720) return 'morning';
  
  // Afternoon: 12 PM - 6 PM (720-1079 minutes)
  if (totalMinutes >= 720 && totalMinutes < 1080) return 'afternoon';
  
  // Should never reach here (all 1440 minutes covered)
  return null;
}

module.exports = { startOfDay, getTimeCategory };
