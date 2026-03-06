const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Owner = require('./models/Owner');
  const User = require('./models/User');

  const owners = await Owner.find({ location: { $exists: true, $ne: '' } })
    .select('email username location updatedAt');
  const users = await User.find({ location: { $exists: true, $ne: '' } })
    .select('email username location updatedAt');

  console.log('\n=== OWNERS WITH LOCATION ===');
  owners.forEach(o => console.log(`  ${o.username} (${o.email}) → "${o.location}" [${o.updatedAt}]`));

  console.log('\n=== USERS WITH LOCATION ===');
  users.forEach(u => console.log(`  ${u.username} (${u.email}) → "${u.location}" [${u.updatedAt}]`));

  if (!owners.length && !users.length) console.log('  No location saved yet.');

  mongoose.disconnect();
});
