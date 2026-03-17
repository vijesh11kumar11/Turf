const express = require('express');
const router = express.Router();
const { ownerProfileUpload } = require('../middleware/upload');
const authenticate = require('../middleware/authenticate');
const { verifyToken } = require('../middleware/auth');
const ownerController = require('../controllers/ownerController');
const slotController = require('../controllers/slotController');
// Layout controllers
const layoutController = require('../controllers/layoutController');
const layoutPreviewController = require('../controllers/layoutPreviewController');
// Category pricing controller
const categoryPricingController = require('../controllers/categoryPricingController');


router.post(
  '/profile-setup',
  authenticate,
  ownerProfileUpload.fields([
    { name: 'gstDoc', maxCount: 1 },
    { name: 'landDoc', maxCount: 1 },
    { name: 'profilePhoto', maxCount: 1 },
  ]),
  ownerController.profileSetup
);


// Search verified owners
router.get('/search', ownerController.searchVerifiedOwners);

// Slot management (owner)
router.post('/slots/generate', authenticate, slotController.generateSlots);
router.get('/slots/check-today-cleanup', authenticate, slotController.checkTodayRulesCleanup);
router.get('/slots/check-week-cleanup', authenticate, slotController.checkWeekRulesCleanup);
router.get('/slots/category-prices', authenticate, slotController.getCategoryPrices);
router.post('/slots/category-discounts', authenticate, slotController.saveCategoryDiscounts);
router.patch('/slots/:id/status', authenticate, slotController.setSlotStatus);
router.get('/slots', authenticate, slotController.listOwnerSlots); // owner private list
router.delete('/slots', authenticate, slotController.deleteOwnerSlots); // bulk delete

// TEMP debug: create a single test slot now (remove later)
const Slot = require('../models/Slot');
router.post('/slots/debug-create-one', authenticate, async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});
    const start = new Date(); start.setMinutes(0,0,0);
    const end = new Date(start.getTime()+30*60000);
    const doc = await Slot.create({ owner: ownerModel._id, turf: ownerModel.turf||null, date: new Date(start.setHours(0,0,0,0)), startTime:start, endTime:end, durationMinutes:30, price:100, baseComparisonPrice:120, pricingMeta:{ dayType:'weekday', timeBand:'day', durationGroup:'30' } });
    res.json({ success:true, created:doc });
  } catch(e){ console.error('debug-create-one', e); res.status(500).json({ error:'debug create failed'}); }
});

// TEMP debug: dump slot counts for this owner grouped by date
router.get('/slots/debug-dump', authenticate, async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});
    const slots = await Slot.find({ owner: ownerModel._id }).sort({ startTime:1 });
    const summary = {};
    slots.forEach(s=> {
      const key = new Date(s.startTime).toLocaleDateString('en-CA');
      if(!summary[key]) summary[key] = { total:0, byStatus:{} };
      summary[key].total++;
      summary[key].byStatus[s.status] = (summary[key].byStatus[s.status]||0)+1;
    });
    res.json({ success:true, count: slots.length, dates: summary, first: slots[0], last: slots[slots.length-1] });
  } catch(e){ console.error('debug-dump', e); res.status(500).json({ error:'debug dump failed'}); }
});

// Public + booking + payment (reuse here or could be separate router)
router.get('/slots/public-sports', slotController.listPublicSports);
router.get('/slots/public', slotController.listPublicSlots);
router.post('/slots/:id/reserve', verifyToken, slotController.reserveSlot); // user reserve before payment
router.post('/slots/pay', verifyToken, slotController.payForSlot);

// Rule management
router.post('/slot-rules', authenticate, slotController.createRules);
router.get('/slot-rules', authenticate, slotController.listRules);
router.delete('/slot-rules/:id', authenticate, slotController.deleteRule);
router.patch('/slot-rules/:id', authenticate, slotController.updateRule);
router.get('/slot-rules/evaluate', slotController.evaluate);

// Sync endpoints for Today mode
router.post('/slots/sync-from-rules', authenticate, slotController.syncSlotsFromRules);
router.post('/slots/reset-for-date', authenticate, slotController.resetSlotsForDate); // public evaluation (optional auth)

// Archive endpoints for slot history
router.post('/slots/archive-old', authenticate, slotController.archiveOldSlots);
router.get('/slots/history', authenticate, slotController.getSlotHistory);

// Category pricing configuration (flexible time categories)
router.get('/category-pricing', authenticate, categoryPricingController.getCategoryPricing);
router.post('/category-pricing', authenticate, categoryPricingController.updateCategoryPricing);
router.patch('/category-pricing/hours', authenticate, categoryPricingController.updateCategoryHours);

// Lightweight status
router.get('/status', authenticate, ownerController.status);

// Secure password change
router.post('/change-password', authenticate, ownerController.changePassword);


module.exports = router;
// ===== Layout Feature Routes (mounted under /owner/layout/*) =====
// NOTE: We append after module.exports so existing exports stay valid; Express already captured router reference.

router.post('/layout/enable', authenticate, layoutController.enableLayout);
router.post('/layout/disable', authenticate, layoutController.disableLayout);
router.get('/layout/units', authenticate, layoutController.listUnits);
router.post('/layout/units', authenticate, layoutController.createUnit);
router.patch('/layout/units/:id', authenticate, layoutController.updateUnit);
router.delete('/layout/units/:id', authenticate, layoutController.deleteUnit);
router.post('/layout/apply-template', authenticate, layoutController.applySportTemplate);
router.get('/layout/preview', authenticate, layoutPreviewController.preview);
// Dynamic football split/merge
router.post('/layout/football/split', authenticate, layoutController.splitFootball);
router.post('/layout/football/merge', authenticate, layoutController.mergeFootball);
// Save sport display counts
router.post('/layout/sport-counts', authenticate, layoutController.saveSportDisplayCounts);

// Sports management
const sportController = require('../controllers/sportController');
router.get('/sports', authenticate, sportController.listSports);
router.get('/sports/:id', authenticate, sportController.getSport);
router.post('/sports', authenticate, sportController.createSport);
router.put('/sports/:id', authenticate, sportController.updateSport);
router.delete('/sports/:id', authenticate, sportController.deleteSport);
router.post('/sports/create-units', authenticate, sportController.createUnitsForSport);
