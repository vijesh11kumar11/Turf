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
  
  // Track which hours are actually generating slots
  const hourlyCount = {};
  const skippedByHour = {}; // Track skipped slots by hour
  const insertedByHour = {}; // Track inserted slots by hour
  
  for(let day=new Date(from); day<=to; day.setDate(day.getDate()+1)) {
    const dayClone = new Date(day);
    const dayType = [0,6].includes(dayClone.getDay()) ? 'weekend':'weekday';
    console.log('\n📅 Generating slots for date:', dayClone.toISOString().split('T')[0]);
    for(let hour=0; hour<24; hour++) {
      if (!hourlyCount[hour]) hourlyCount[hour] = 0;
      if (!skippedByHour[hour]) skippedByHour[hour] = 0;
      if (!insertedByHour[hour]) insertedByHour[hour] = 0;
      const minuteSteps = durations.includes(30)? [0,30]: [0];
      for(const minute of minuteSteps){
        for(const dur of durations){
          if(dur===30 && minute===30) { /* allowed */ }
          // Use UTC hours to avoid timezone shifts
          const start = new Date(dayClone); 
          start.setUTCHours(hour, minute, 0, 0);
          const end = new Date(start.getTime()+ dur*60000);
          
          // Allow slots to end exactly at midnight (00:00 next day) but not beyond
          const nextDayMidnight = new Date(dayClone);
          nextDayMidnight.setUTCDate(nextDayMidnight.getUTCDate() + 1);
          nextDayMidnight.setUTCHours(0, 0, 0, 0);
          
          if(end.getTime() > nextDayMidnight.getTime()) continue; // don't extend past midnight
          const band = start.getUTCHours() >= eveningHour ? 'evening':'day';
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
          if(price==null) { 
            skippedNoPrice++; 
            skippedByHour[hour]++;
            console.log(`⏭️  Skipped slot at ${hour}:${minute.toString().padStart(2,'0')} (dur=${dur}min) - NO PRICE`);
            continue; 
          }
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
          hourlyCount[hour]++;  // Track this hour
          
          // Log detail for evening hours (16-23) to track construction
          if(hour >= 16) {
            console.log(`✅ Constructed slot #${constructed}: ${hour}:${minute.toString().padStart(2,'0')}-${end.getUTCHours()}:${end.getUTCMinutes().toString().padStart(2,'0')} (dur=${dur}min, price=₹${price}, band=${band})`);
          }
          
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
              metadata: { sport: sportType, category: category }, // Add metadata to match SlotRule structure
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
                
                // Track which hours were successfully inserted
                docsBuffer.forEach(doc => {
                  const slotHour = new Date(doc.startTime).getUTCHours();
                  insertedByHour[slotHour] = (insertedByHour[slotHour] || 0) + 1;
                });
                
                console.log(`✅ Batch inserted ${inserted.length} slots successfully`);
              } catch(e){
                if(e?.writeErrors){
                  console.error(`\n🚨 BATCH INSERT ERRORS (${e.writeErrors.length} errors):` );
                  
                  // Count error types
                  let batchDupCount = 0;
                  let batchOtherCount = 0;
                  
                  e.writeErrors.slice(0, 5).forEach((we, idx)=> {
                    const isDup = we.err?.code === 11000 || we.code === 11000;
                    if (isDup) {
                      batchDupCount++;
                      // Extract duplicate details
                      const doc = we.err?.op || we.op;
                      console.error(`\n🔍 Duplicate Error ${idx+1}:`);
                      console.error('  Date:', doc?.date?.toISOString()?.split('T')[0]);
                      console.error('  Start Time:', doc?.startTime?.toISOString());
                      console.error('  Time:', new Date(doc?.startTime).toISOString().substr(11, 8));
                      console.error('  Duration:', doc?.durationMinutes, 'mins');
                      console.error('  Price:', doc?.price);
                      console.error('  Unit:', doc?.unit);
                      console.error('  Sport:', doc?.sportType || doc?.metadata?.sport);
                      console.error('\n  🔧 This slot ALREADY EXISTS in database!');
                      console.error('  💡 Need to delete old slot before inserting new one.');
                    } else {
                      batchOtherCount++;
                      console.error(`\nError ${idx+1}:`, {
                        code: we.err?.code || we.code,
                        message: we.err?.errmsg || we.errmsg
                      });
                    }
                  });
                  
                  if(e.writeErrors.length > 5) {
                    console.error(`\n... and ${e.writeErrors.length - 5} more errors`);
                    // Count remaining errors
                    e.writeErrors.slice(5).forEach(we => {
                      if (we.err?.code === 11000 || we.code === 11000) batchDupCount++;
                      else batchOtherCount++;
                    });
                  }
                  
                  dupCount += batchDupCount;
                  otherErrors += batchOtherCount;
                  
                  console.error('\n📊 Batch error summary:', {
                    duplicates: batchDupCount,
                    otherErrors: batchOtherCount,
                    total: e.writeErrors.length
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
      
      // Track final batch by hour
      docsBuffer.forEach(doc => {
        const slotHour = new Date(doc.startTime).getHours();
        insertedByHour[slotHour] = (insertedByHour[slotHour] || 0) + 1;
      });
      
      console.log(`✅ Final batch inserted ${inserted.length} slots`);
    } catch(e){
      if(e?.writeErrors){
        console.error(`\n🚨 FINAL BATCH INSERT ERRORS (${e.writeErrors.length} errors):`);
        
        // Count error types
        let finalDupCount = 0;
        let finalOtherCount = 0;
        
        e.writeErrors.slice(0, 5).forEach((we, idx)=> {
          const isDup = we.err?.code === 11000 || we.code === 11000;
          if (isDup) {
            finalDupCount++;
            // Extract duplicate details
            const doc = we.err?.op || we.op;
            console.error(`\n🔍 Duplicate Error ${idx+1}:`);
            console.error('  Date:', doc?.date?.toISOString()?.split('T')[0]);
            console.error('  Start Time:', doc?.startTime?.toISOString());
            console.error('  Time:', new Date(doc?.startTime).toISOString().substr(11, 8));
            console.error('  Duration:', doc?.durationMinutes, 'mins');
            console.error('  Price:', doc?.price);
            console.error('  Unit:', doc?.unit);
            console.error('  Sport:', doc?.sportType || doc?.metadata?.sport);
            console.error('\n  🔧 This slot ALREADY EXISTS in database!');
            console.error('  💡 Need to delete old slot before inserting new one.');
          } else {
            finalOtherCount++;
            console.error(`\nError ${idx+1}:`, {
              code: we.err?.code || we.code,
              message: we.err?.errmsg || we.errmsg
            });
          }
        });
        
        if(e.writeErrors.length > 5) {
          console.error(`\n... and ${e.writeErrors.length - 5} more errors`);
          // Count remaining errors
          e.writeErrors.slice(5).forEach(we => {
            if (we.err?.code === 11000 || we.code === 11000) finalDupCount++;
            else finalOtherCount++;
          });
        }
        
        dupCount += finalDupCount;
        otherErrors += finalOtherCount;
        
        console.error('\n📊 Final batch error summary:', {
          duplicates: finalDupCount,
          otherErrors: finalOtherCount,
          total: e.writeErrors.length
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
  // Log hourly distribution
  console.log('\n� DETAILED HOURLY BREAKDOWN:');
  console.log('='.repeat(70));
  console.log('Hour    | Constructed | Inserted | Skipped | Status');
  console.log('-'.repeat(70));
  
  let totalEveningConstructed = 0;
  let totalEveningInserted = 0;
  let totalEveningSkipped = 0;
  
  for(let h=0; h<24; h++) {
    const cons = hourlyCount[h] || 0;
    const ins = insertedByHour[h] || 0;
    const skip = skippedByHour[h] || 0;
    const hourStr = String(h).padStart(2, '0') + ':00';
    
    let status = '';
    if(cons === 0) status = '⚠️  ZERO';
    else if(ins === 0 && cons > 0) status = '❌ NOT INSERTED';
    else if(ins < cons) status = '⚠️  PARTIAL';
    else status = '✅ OK';
    
    console.log(`${hourStr}   | ${String(cons).padStart(11)} | ${String(ins).padStart(8)} | ${String(skip).padStart(7)} | ${status}`);
    
    // Track evening hours (18-23)
    if(h >= 18 && h < 24) {
      totalEveningConstructed += cons;
      totalEveningInserted += ins;
      totalEveningSkipped += skip;
    }
  }
  
  console.log('='.repeat(70));
  console.log('\n🌆 EVENING HOURS (18:00-23:59) SUMMARY:');
  console.log('  Constructed: ' + totalEveningConstructed);
  console.log('  Inserted:    ' + totalEveningInserted);
  console.log('  Skipped:     ' + totalEveningSkipped);
  
  if(totalEveningConstructed === 0) {
    console.error('\n🚨 CRITICAL: NO evening slots were constructed!');
    console.error('  This means the generation loop is NOT creating slots for hours 18-23.');
    console.error('  Check pricing logic or time boundaries.');
  } else if(totalEveningInserted === 0) {
    console.error('\n🚨 CRITICAL: Evening slots were CONSTRUCTED but NOT INSERTED!');
    console.error('  Constructed: ' + totalEveningConstructed);
    console.error('  This suggests insertion failures (duplicates or validation errors).');
  } else if(totalEveningInserted < totalEveningConstructed) {
    console.warn('\n⚠️  WARNING: Partial evening slot insertion!');
    console.warn('  Constructed: ' + totalEveningConstructed);
    console.warn('  Inserted: ' + totalEveningInserted);
    console.warn('  Missing: ' + (totalEveningConstructed - totalEveningInserted));
  } else {
    console.log('\n✅ SUCCESS: All evening slots inserted successfully!');
  }
  
  
  return { insertedCount, dupCount, skippedNoPrice, otherErrors, constructed };
}

module.exports = { performSlotGeneration };
