// Non-destructive extracted helper for slot generation core loop.
// Original logic retained (commented) in slotController.js; this module encapsulates
// the batch construction & insertion so future maintenance can update in one place.
const Slot = require('../models/Slot');
const { startOfDay, getTimeCategory } = require('./slotGenerationHelper_utils');

/**
 * performSlotGeneration
 * @param {Object} params
 * @returns {Object} aggregation of counts { insertedCount, dupCount, skippedNoPrice, otherErrors, constructed }
 */
async function performSlotGeneration(params){
  const { owner, targetUnits, unitDetails = [], from, to, durations, singleDayPricing, patternPricing, eveningHour, closeHours, normManage } = params;
  let skippedNoPrice = 0;
  let constructed = 0;
  const batchSize = parseInt(process.env.SLOT_INSERT_BATCH_SIZE||'500',10);
  const hardCap = parseInt(process.env.SLOT_GENERATION_HARD_CAP||'10000',10);
  let docsBuffer = [];
  let insertedCount = 0;
  let dupCount = 0;
  let otherErrors = 0;
  for(let day=new Date(from); day<=to; day.setDate(day.getDate()+1)) {
    const dayClone = new Date(day);
    const dayType = [0,6].includes(dayClone.getDay()) ? 'weekend':'weekday';
    for(let hour=0; hour<24; hour++) {
      const minuteSteps = durations.includes(30)? [0,30]: [0];
      for(const minute of minuteSteps){
        for(const dur of durations){
          if(dur===30 && minute===30) { /* allowed */ }
          const start = new Date(dayClone); start.setHours(hour, minute,0,0);
          const end = new Date(start.getTime()+ dur*60000);
          if(end.getDate()!==start.getDate()) continue; // don't cross midnight
          const band = start.getHours() >= eveningHour ? 'evening':'day';
          let price;
          if(singleDayPricing) { price = singleDayPricing[String(dur)]; }
          else if(patternPricing) { price = patternPricing?.[dayType]?.[band]?.[String(dur)]; }
          let status = closeHours.includes(hour)? 'closed':'available';
            let appliedTag = null;
            if(normManage.length){
              const di = dayClone.getDay();
              const match = normManage.find(r => di >= r.fromDay && di <= r.toDay && hour >= r.fromHour && hour < r.toHour);
              if(match){
                appliedTag = match.tag;
                if(match.close) status = 'closed';
                const overPrice = match.prices?.[String(dur)];
                if(overPrice!=null && overPrice!=='') price = overPrice;
              }
            }
          if(price==null) { skippedNoPrice++; continue; }
          let baseComparisonPrice;
          if(dur===60 && singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*2;
          if(dur===120){
            if(singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*4;
            else if(singleDayPricing?.['60']) baseComparisonPrice = singleDayPricing['60']*2;
          }
          if(!singleDayPricing && patternPricing){
            const ref30 = patternPricing?.[dayType]?.[band]?.['30'];
            const ref60 = patternPricing?.[dayType]?.[band]?.['60'];
            if(dur===60 && ref30) baseComparisonPrice = ref30*2;
            if(dur===120){
              if(ref30) baseComparisonPrice = ref30*4; else if(ref60) baseComparisonPrice = ref60*2;
            }
          }
          constructed++;
          if(constructed > hardCap){
            console.warn('performSlotGeneration hard cap reached; stopping early', { hardCap });
            day = new Date(to.getTime()+86400000); // break outer loops
            break;
          }
          for(let i = 0; i < targetUnits.length; i++){
            const unitRef = targetUnits[i];
            const unitDetail = unitDetails[i];
            
            // Determine sportType from unit details
            let sportType = 'football'; // default
            if(unitDetail){
              // Check if unit has sportId reference (from ManageSports)
              if(unitDetail.sportId && unitDetail.sportId.name){
                sportType = unitDetail.sportId.name.toLowerCase();
              }
              // Fallback to legacy metadata.sport
              else if(unitDetail.metadata && unitDetail.metadata.sport){
                sportType = unitDetail.metadata.sport.toLowerCase();
              }
            }
            
            // Determine time category based on hour and minute
            const category = getTimeCategory(hour, minute);
            
            docsBuffer.push({
              owner: owner._id,
              turf: owner.turf || null,
              unit: unitRef || undefined,
              sportType,
              metadata: { sport: sportType }, // Add metadata to match SlotRule structure
              date: startOfDay(start),
              startTime: start,
              endTime: end,
              durationMinutes: dur,
              price,
              baseComparisonPrice,
              category,
              pricingMeta: { dayType, timeBand: band, durationGroup: String(dur), managedTag: appliedTag },
              status
            });
            if(docsBuffer.length >= batchSize){
              try {
                const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
                insertedCount += inserted.length;
              } catch(e){
                if(e?.writeErrors){
                  console.error(`\n🚨 BATCH INSERT ERRORS (${e.writeErrors.length} errors):` );
                  e.writeErrors.slice(0, 3).forEach((we, idx)=> {
                    console.error(`Error ${idx+1}:`, {
                      code: we.err?.code,
                      message: we.err?.errmsg || we.errmsg,
                      document: we.err?.op || we.op
                    });
                    if(we.err?.code===11000 || we.code===11000) dupCount++; 
                    else otherErrors++;
                  });
                  if(e.writeErrors.length > 3) {
                    console.error(`... and ${e.writeErrors.length - 3} more errors`);
                  }
                  // Log actual error type
                  console.error('\n📋 Error breakdown:', {
                    totalErrors: e.writeErrors.length,
                    firstErrorType: e.writeErrors[0]?.constructor?.name,
                    hasErrProp: !!e.writeErrors[0]?.err,
                    errorKeys: Object.keys(e.writeErrors[0] || {})
                  });
                } else { 
                  console.error('❌ performSlotGeneration batch insert error:', e.message); 
                  console.error('Full error:', e);
                }
              }
              docsBuffer = [];
            }
          }
        }
      }
    }
  }
  if(docsBuffer.length){
    try {
      const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
      insertedCount += inserted.length;
    } catch(e){
      if(e?.writeErrors){
        console.error(`\n🚨 FINAL BATCH INSERT ERRORS (${e.writeErrors.length} errors):`);
        e.writeErrors.slice(0, 3).forEach((we, idx)=> {
          console.error(`Error ${idx+1}:`, {
            code: we.err?.code,
            message: we.err?.errmsg || we.errmsg,
            document: we.err?.op || we.op
          });
          if(we.err?.code===11000 || we.code===11000) dupCount++; 
          else otherErrors++;
        });
        if(e.writeErrors.length > 3) {
          console.error(`... and ${e.writeErrors.length - 3} more errors`);
        }
        // Log actual error type
        console.error('\n📋 Error breakdown:', {
          totalErrors: e.writeErrors.length,
          firstErrorType: e.writeErrors[0]?.constructor?.name,
          hasErrProp: !!e.writeErrors[0]?.err,
          errorKeys: Object.keys(e.writeErrors[0] || {})
        });
      } else { 
        console.error('❌ performSlotGeneration final batch error:', e.message);
        console.error('Full error:', e);
      }
    }
  }
  
  console.log('\n📊 Slot generation summary:', {
    constructed,
    insertedCount,
    dupCount,
    skippedNoPrice,
    otherErrors
  });
  
  return { insertedCount, dupCount, skippedNoPrice, otherErrors, constructed };
}

module.exports = { performSlotGeneration };
