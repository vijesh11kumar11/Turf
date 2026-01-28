const CategoryPricing = require('../models/CategoryPricing');
const Owner = require('../models/Owner');

/**
 * Get category pricing configuration
 * GET /owner/category-pricing?sport=basketball
 */
exports.getCategoryPricing = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      return res.status(403).json({ error: 'Owner role required' });
    }

    const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }

    const sport = req.query.sport || 'all';

    // Find existing configuration
    let config = await CategoryPricing.findOne({ owner: owner._id, sport });

    // If not found, create default configuration
    if (!config) {
      config = await CategoryPricing.create({
        owner: owner._id,
        sport,
        categories: {
          offpeak: {
            name: 'Off Peak',
            icon: '🌙',
            startHour: 1,
            endHour: 6,
            basePrice: 600,
            selectedHours: 1,
            selectedMinutes: 0,
            discounts: { '1.0': 0 },
            finalPrices: { '1.0': 600 }
          },
          morning: {
            name: 'Morning',
            icon: '☀️',
            startHour: 6,
            endHour: 12,
            basePrice: 800,
            selectedHours: 1,
            selectedMinutes: 0,
            discounts: { '1.0': 0 },
            finalPrices: { '1.0': 800 }
          },
          afternoon: {
            name: 'Afternoon',
            icon: '🌤️',
            startHour: 12,
            endHour: 18,
            basePrice: 1000,
            selectedHours: 1,
            selectedMinutes: 0,
            discounts: { '1.0': 0 },
            finalPrices: { '1.0': 1000 }
          },
          evening: {
            name: 'Evening',
            icon: '🌆',
            startHour: 18,
            endHour: 24,
            basePrice: 1200,
            selectedHours: 1,
            selectedMinutes: 0,
            discounts: { '1.0': 0 },
            finalPrices: { '1.0': 1200 }
          }
        }
      });
    }

    res.json({ success: true, config });
  } catch (e) {
    console.error('getCategoryPricing error', e);
    res.status(500).json({ error: e.message });
  }
};

/**
 * Update category pricing configuration
 * POST /owner/category-pricing
 * Body: { sport, categories: { offpeak: {...}, morning: {...}, ... } }
 */
exports.updateCategoryPricing = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      return res.status(403).json({ error: 'Owner role required' });
    }

    const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }

    const { sport = 'all', categories } = req.body;

    if (!categories) {
      return res.status(400).json({ error: 'categories required' });
    }

    // Find and update or create new
    let config = await CategoryPricing.findOne({ owner: owner._id, sport });

    if (config) {
      // Update existing
      config.categories = categories;
      await config.save();
    } else {
      // Create new
      config = await CategoryPricing.create({
        owner: owner._id,
        sport,
        categories
      });
    }

    console.log(`✅ Updated category pricing for owner ${owner._id}, sport: ${sport}`);
    res.json({ success: true, config });
  } catch (e) {
    console.error('updateCategoryPricing error', e);
    res.status(500).json({ error: e.message });
  }
};

/**
 * Update specific category hour range
 * PATCH /owner/category-pricing/hours
 * Body: { sport, category: 'evening', startHour: 18, endHour: 23 }
 */
exports.updateCategoryHours = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      return res.status(403).json({ error: 'Owner role required' });
    }

    const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }

    const { sport = 'all', category, startHour, endHour } = req.body;

    if (!category || typeof startHour !== 'number' || typeof endHour !== 'number') {
      return res.status(400).json({ error: 'category, startHour, and endHour required' });
    }

    if (!['offpeak', 'morning', 'afternoon', 'evening'].includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    // Find config
    let config = await CategoryPricing.findOne({ owner: owner._id, sport });

    if (!config) {
      return res.status(404).json({ error: 'Category pricing config not found. Create one first.' });
    }

    // Update specific category hours
    config.categories[category].startHour = startHour;
    config.categories[category].endHour = endHour;
    await config.save();

    console.log(`✅ Updated ${category} hours: ${startHour}-${endHour} for sport ${sport}`);
    res.json({ success: true, config });
  } catch (e) {
    console.error('updateCategoryHours error', e);
    res.status(500).json({ error: e.message });
  }
};

module.exports = {
  getCategoryPricing: exports.getCategoryPricing,
  updateCategoryPricing: exports.updateCategoryPricing,
  updateCategoryHours: exports.updateCategoryHours
};
