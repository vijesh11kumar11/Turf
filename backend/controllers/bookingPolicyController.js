const BookingPolicy = require('../models/BookingPolicy');

// Get active booking policy for a turf/unit
const getPolicy = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const { turfId, unitId } = req.query;
    
    const query = { owner: ownerId, status: 'ACTIVE' };
    if (turfId) query.turf = turfId;
    if (unitId) query.unit = unitId;
    
    // Get most specific policy (unit-level > turf-level > owner-level)
    let policy = null;
    if (unitId) {
      policy = await BookingPolicy.findOne({ ...query, unit: unitId }).sort({ priority: -1 });
    }
    if (!policy && turfId) {
      policy = await BookingPolicy.findOne({ ...query, turf: turfId, unit: null }).sort({ priority: -1 });
    }
    if (!policy) {
      policy = await BookingPolicy.findOne({ owner: ownerId, turf: null, unit: null, status: 'ACTIVE' }).sort({ priority: -1 });
    }
    
    res.json({ policy });
  } catch (error) {
    console.error('Get policy error:', error);
    res.status(500).json({ error: 'Failed to get policy' });
  }
};

// Create or update booking policy
const upsertPolicy = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const {
      turfId,
      unitId,
      min_booking_duration,
      max_booking_duration,
      min_lead_time,
      max_advance_booking,
      cancellation_window,
      cancellation_fee_percent,
      recurring_blackouts,
      maintenance_windows,
      status,
      priority
    } = req.body;

    const query = { owner: ownerId };
    if (turfId) query.turf = turfId;
    if (unitId) query.unit = unitId;
    if (!turfId && !unitId) {
      query.turf = null;
      query.unit = null;
    }

    const updateData = {
      owner: ownerId,
      turf: turfId || null,
      unit: unitId || null
    };

    if (min_booking_duration !== undefined) updateData.min_booking_duration = min_booking_duration;
    if (max_booking_duration !== undefined) updateData.max_booking_duration = max_booking_duration;
    if (min_lead_time !== undefined) updateData.min_lead_time = min_lead_time;
    if (max_advance_booking !== undefined) updateData.max_advance_booking = max_advance_booking;
    if (cancellation_window !== undefined) updateData.cancellation_window = cancellation_window;
    if (cancellation_fee_percent !== undefined) updateData.cancellation_fee_percent = cancellation_fee_percent;
    if (recurring_blackouts !== undefined) updateData.recurring_blackouts = recurring_blackouts;
    if (maintenance_windows !== undefined) updateData.maintenance_windows = maintenance_windows;
    if (status !== undefined) updateData.status = status;
    if (priority !== undefined) updateData.priority = priority;

    const policy = await BookingPolicy.findOneAndUpdate(
      query,
      { $set: updateData },
      { new: true, upsert: true, runValidators: true }
    );

    res.json({ policy });
  } catch (error) {
    console.error('Upsert policy error:', error);
    res.status(500).json({ error: error.message || 'Failed to save policy' });
  }
};

// List all policies for owner
const listPolicies = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const policies = await BookingPolicy.find({ owner: ownerId })
      .populate('turf', 'name')
      .populate('unit', 'name')
      .sort({ priority: -1, created_at: -1 });

    res.json({ policies });
  } catch (error) {
    console.error('List policies error:', error);
    res.status(500).json({ error: 'Failed to list policies' });
  }
};

// Delete policy
const deletePolicy = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const { id } = req.params;
    const policy = await BookingPolicy.findOne({ _id: id, owner: ownerId });
    
    if (!policy) return res.status(404).json({ error: 'Policy not found' });

    await BookingPolicy.deleteOne({ _id: id });
    res.json({ success: true });
  } catch (error) {
    console.error('Delete policy error:', error);
    res.status(500).json({ error: 'Failed to delete policy' });
  }
};

// Check if a slot is available based on policies
const checkSlotAvailability = (slot, policy) => {
  if (!policy) return { available: true };

  const now = new Date();
  const slotTime = new Date(slot.startTime);
  const slotEndTime = new Date(slot.endTime);
  const durationMinutes = (slotEndTime - slotTime) / 60000;

  // Check duration constraints
  if (durationMinutes < policy.min_booking_duration) {
    return { available: false, reason: `Minimum booking duration is ${policy.min_booking_duration} minutes` };
  }
  if (durationMinutes > policy.max_booking_duration) {
    return { available: false, reason: `Maximum booking duration is ${policy.max_booking_duration} minutes` };
  }

  // Check lead time
  const leadTimeMinutes = (slotTime - now) / 60000;
  if (leadTimeMinutes < policy.min_lead_time) {
    return { available: false, reason: `Minimum advance booking time is ${policy.min_lead_time} minutes` };
  }

  // Check max advance booking
  const advanceDays = (slotTime - now) / (24 * 60 * 60 * 1000);
  if (advanceDays > policy.max_advance_booking) {
    return { available: false, reason: `Cannot book more than ${policy.max_advance_booking} days in advance` };
  }

  // Check recurring blackouts
  if (policy.recurring_blackouts && policy.recurring_blackouts.length > 0) {
    for (const blackout of policy.recurring_blackouts) {
      if (blackout.status !== 'ACTIVE') continue;
      
      const slotDate = new Date(slotTime);
      const effectiveFrom = new Date(blackout.effective_from);
      const effectiveUntil = blackout.effective_until ? new Date(blackout.effective_until) : null;
      
      if (slotDate < effectiveFrom || (effectiveUntil && slotDate > effectiveUntil)) continue;

      const slotTimeStr = slotTime.toTimeString().slice(0, 5); // HH:MM
      const blackoutStart = blackout.time_start;
      const blackoutEnd = blackout.time_end;

      if (slotTimeStr >= blackoutStart && slotTimeStr < blackoutEnd) {
        if (blackout.recurrence === 'DAILY') {
          return { available: false, reason: `Daily blackout: ${blackout.name}` };
        }
        if (blackout.recurrence === 'WEEKLY') {
          const dayOfWeek = (slotDate.getDay() + 6) % 7; // Mon=0, Sun=6
          if (blackout.days_of_week & (1 << dayOfWeek)) {
            return { available: false, reason: `Weekly blackout: ${blackout.name}` };
          }
        }
        if (blackout.recurrence === 'MONTHLY') {
          if (slotDate.getDate() === blackout.day_of_month) {
            return { available: false, reason: `Monthly blackout: ${blackout.name}` };
          }
        }
      }
    }
  }

  // Check maintenance windows
  if (policy.maintenance_windows && policy.maintenance_windows.length > 0) {
    for (const window of policy.maintenance_windows) {
      const windowStart = new Date(window.start_time);
      const windowEnd = new Date(window.end_time);
      
      if (slotTime >= windowStart && slotTime < windowEnd) {
        return { available: false, reason: `Maintenance: ${window.name}` };
      }
    }
  }

  return { available: true };
};

module.exports = {
  getPolicy,
  upsertPolicy,
  listPolicies,
  deletePolicy,
  checkSlotAvailability
};
