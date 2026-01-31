const fs = require('fs');
const path = require('path');
const pool = require('../config/database');

const migrate = async () => {
  try {
    console.log('Starting database migration...');

    // Read schema file
    const schemaPath = path.join(__dirname, '../../database/schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');

    // Execute schema
    await pool.query(schema);

    console.log('Database migration completed successfully!');
    
    // Check if we should seed data
    if (process.argv.includes('--seed')) {
      console.log('Seeding database with sample data...');
      
      const sampleDataPath = path.join(__dirname, '../../database/sample_data.sql');
      const sampleData = fs.readFileSync(sampleDataPath, 'utf8');
      
      await pool.query(sampleData);
      
      console.log('Database seeded successfully!');
    }

    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
};

// Run migration if called directly
if (require.main === module) {
  migrate();
}

module.exports = migrate;