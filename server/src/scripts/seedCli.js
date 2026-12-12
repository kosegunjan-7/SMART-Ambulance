const { connectDB, disconnectDB } = require('../config/db');
const { seedDemoDataIfEmpty } = require('../services/seedService');

async function run() {
  await connectDB();
  const res = await seedDemoDataIfEmpty();
  console.log('[SeedCLI]', res);
  await disconnectDB();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
