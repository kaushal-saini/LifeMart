const fs = require('fs');
const path = require('path');
const pool = require('../config/database');

const seed = async () => {
  try {
    console.log('Seeding database with sample data...');

    // Read sample data file
    const sampleDataPath = path.join(__dirname, '../../database/sample_data.sql');
    const sampleData = fs.readFileSync(sampleDataPath, 'utf8');

    // Execute sample data
    await pool.query(sampleData);

    console.log('Database seeded successfully!');
    console.log('Test users created:');
    console.log('- john.donor@email.com (donor)');
    console.log('- jane.donor@email.com (donor)');
    console.log('- hospital@email.com (requester)');
    console.log('- admin@lifemart.com (admin)');
    console.log('Password for all users: password123');

    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

// Run seeding if called directly
if (require.main === module) {
  seed();
}

module.exports = seed;