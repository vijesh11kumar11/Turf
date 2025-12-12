const Sport = require('../models/Sport');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

// List all sports for owner
const listSports = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    // Get Owner document _id from custom ownerId
    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const { turfId } = req.query;
    const query = { owner: owner._id };
    if (turfId) query.turf = turfId;

    const sports = await Sport.find(query).sort({ name: 1 });
    res.json({ sports });
  } catch (error) {
    console.error('List sports error:', error);
    res.status(500).json({ error: 'Failed to list sports' });
  }
};

// Get single sport
const getSport = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const { id } = req.params;
    const sport = await Sport.findOne({ _id: id, owner: owner._id });
    
    if (!sport) return res.status(404).json({ error: 'Sport not found' });
    
    res.json({ sport });
  } catch (error) {
    console.error('Get sport error:', error);
    res.status(500).json({ error: 'Failed to get sport' });
  }
};

// Create sport
const createSport = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const {
      name,
      icon,
      active,
      teamSize,
      defaultDuration,
      minBookingDuration,
      maxBookingDuration,
      splitPricingEnabled,
      defaultPrice,
      defaultPriceHalf,
      defaultPriceFull,
      description,
      rules,
      equipment,
      turfId
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Sport name is required' });
    }

    // Check for duplicate
    const existing = await Sport.findOne({ 
      owner: owner._id, 
      name: name.trim() 
    });
    
    if (existing) {
      return res.status(400).json({ error: 'Sport with this name already exists' });
    }

    const sportData = {
      owner: owner._id,
      name: name.trim(),
      icon: icon || '⚽',
      active: active !== undefined ? active : true,
      teamSize: teamSize || { min: 5, max: 11 },
      defaultDuration: defaultDuration || 60,
      minBookingDuration: minBookingDuration || 30,
      maxBookingDuration: maxBookingDuration || 120,
      splitPricingEnabled: splitPricingEnabled || false,
      description: description?.trim(),
      rules: rules || [],
      equipment: equipment || []
    };

    if (turfId) sportData.turf = turfId;

    if (splitPricingEnabled) {
      if (defaultPriceHalf) sportData.defaultPriceHalf = defaultPriceHalf;
      if (defaultPriceFull) sportData.defaultPriceFull = defaultPriceFull;
    } else {
      if (defaultPrice) sportData.defaultPrice = defaultPrice;
    }

    const sport = await Sport.create(sportData);

    // DO NOT auto-create units here - they should be created via "Add Other Sports" in Create Slots screen
    // This allows owners to specify how many courts/units they want for each sport

    res.json({ sport });
  } catch (error) {
    console.error('Create sport error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Sport with this name already exists' });
    }
    res.status(500).json({ error: error.message || 'Failed to create sport' });
  }
};

// Helper to get appropriate unit name based on sport
function getUnitName(sportName) {
  const lower = sportName.toLowerCase();
  if (lower.includes('cricket')) return 'Net 1';
  if (lower.includes('badminton') || lower.includes('tennis') || lower.includes('basketball') || lower.includes('volleyball')) return 'Court 1';
  if (lower.includes('golf')) return 'Hole 1';
  if (lower.includes('swimming') || lower.includes('pool')) return 'Pool 1';
  return `${sportName} 1`;
}

// Update sport
const updateSport = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const { id } = req.params;
    const sport = await Sport.findOne({ _id: id, owner: owner._id });
    
    if (!sport) return res.status(404).json({ error: 'Sport not found' });

    const {
      name,
      icon,
      active,
      teamSize,
      defaultDuration,
      minBookingDuration,
      maxBookingDuration,
      splitPricingEnabled,
      defaultPrice,
      defaultPriceHalf,
      defaultPriceFull,
      description,
      rules,
      equipment
    } = req.body;

    if (name !== undefined) sport.name = name.trim();
    if (icon !== undefined) sport.icon = icon;
    if (active !== undefined) sport.active = active;
    if (teamSize !== undefined) sport.teamSize = teamSize;
    if (defaultDuration !== undefined) sport.defaultDuration = defaultDuration;
    if (minBookingDuration !== undefined) sport.minBookingDuration = minBookingDuration;
    if (maxBookingDuration !== undefined) sport.maxBookingDuration = maxBookingDuration;
    if (splitPricingEnabled !== undefined) sport.splitPricingEnabled = splitPricingEnabled;
    if (description !== undefined) sport.description = description?.trim();
    if (rules !== undefined) sport.rules = rules;
    if (equipment !== undefined) sport.equipment = equipment;

    if (sport.splitPricingEnabled) {
      if (defaultPriceHalf !== undefined) sport.defaultPriceHalf = defaultPriceHalf;
      if (defaultPriceFull !== undefined) sport.defaultPriceFull = defaultPriceFull;
      sport.defaultPrice = undefined;
    } else {
      if (defaultPrice !== undefined) sport.defaultPrice = defaultPrice;
      sport.defaultPriceHalf = undefined;
      sport.defaultPriceFull = undefined;
    }

    await sport.save();
    res.json({ sport });
  } catch (error) {
    console.error('Update sport error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Sport with this name already exists' });
    }
    res.status(500).json({ error: error.message || 'Failed to update sport' });
  }
};

// Delete sport
const deleteSport = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const { id } = req.params;
    const sport = await Sport.findOne({ _id: id, owner: owner._id });
    
    if (!sport) return res.status(404).json({ error: 'Sport not found' });

    // Delete all TurfUnits associated with this sport
    if (owner.turf) {
      await TurfUnit.deleteMany({ turf: owner.turf, sportId: sport._id });
    }

    await Sport.deleteOne({ _id: id });
    res.json({ success: true });
  } catch (error) {
    console.error('Delete sport error:', error);
    res.status(500).json({ error: 'Failed to delete sport' });
  }
};

// Create units for a sport
const createUnitsForSport = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if (!ownerId) return res.status(401).json({ error: 'Not authenticated' });

    const owner = await Owner.findOne({ ownerId });
    if (!owner) return res.status(404).json({ error: 'Owner not found' });

    const { sportId, count } = req.body;
    if (!sportId || !count || count < 1) {
      return res.status(400).json({ error: 'Sport ID and count required' });
    }

    const sport = await Sport.findOne({ _id: sportId, owner: owner._id });
    if (!sport) return res.status(404).json({ error: 'Sport not found' });

    if (!owner.turf) return res.status(400).json({ error: 'No turf configured' });

    const sportKey = sport.name.toLowerCase().replace(/\s+/g, '_');
    const baseUnitName = getUnitName(sport.name);
    const createdUnits = [];

    // Find existing units for this sport
    const existingUnits = await TurfUnit.find({ 
      turf: owner.turf, 
      sportId: sport._id 
    }).sort({ order: 1 });

    // If we already have enough units, don't create more
    if (existingUnits.length >= count) {
      return res.json({ 
        success: true, 
        created: 0, 
        units: existingUnits.slice(0, count),
        message: `Already have ${existingUnits.length} ${sport.name} units` 
      });
    }

    // Create additional units to reach the desired count
    const startIndex = existingUnits.length + 1;
    for (let i = startIndex; i <= count; i++) {
      const unitCode = `${sportKey.toUpperCase()}_${i}`;
      const unitName = baseUnitName.replace(/\s\d+$/, ` ${i}`);
      
      try {
        const unit = await TurfUnit.create({
          turf: owner.turf,
          name: unitName,
          code: unitCode,
          kind: 'UNIT',
          sportId: sport._id,
          metadata: { sport: sportKey },
          active: true,
          order: i
        });
        
        createdUnits.push(unit);
      } catch (unitError) {
        // Skip if unit already exists (duplicate code error)
        if (unitError.code === 11000) {
          console.log(`Unit ${unitCode} already exists, skipping...`);
          // Find and add the existing unit
          const existing = await TurfUnit.findOne({ turf: owner.turf, code: unitCode });
          if (existing) existingUnits.push(existing);
        } else {
          throw unitError; // Rethrow other errors
        }
      }
    }

    res.json({ 
      success: true, 
      created: createdUnits.length, 
      units: [...existingUnits, ...createdUnits],
      message: createdUnits.length > 0 
        ? `Created ${createdUnits.length} new ${sport.name} units` 
        : `All ${sport.name} units already exist`
    });
  } catch (error) {
    console.error('Create units error:', error);
    res.status(500).json({ error: error.message || 'Failed to create units' });
  }
};

module.exports = {
  listSports,
  getSport,
  createSport,
  updateSport,
  deleteSport,
  createUnitsForSport
};
