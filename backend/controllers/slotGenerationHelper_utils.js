// Utility re-export of startOfDay for helper separation (non-destructive extraction)
function startOfDay(d){ const dt = new Date(d); dt.setHours(0,0,0,0); return dt; }
module.exports = { startOfDay };
