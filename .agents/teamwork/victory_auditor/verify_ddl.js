const fs = require('fs');
const path = require('path');
const { Pool } = require('../../../backend/node_modules/pg');

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || '12345678',
  database: process.env.PGDATABASE || 'bookworms_db',
  connectionTimeoutMillis: 5000,
});

async function main() {
  console.log('Connecting to PostgreSQL to verify init_database_complete.sql...');
  let client;
  try {
    client = await pool.connect();
    console.log('Connected to PostgreSQL successfully.');
    
    const ddlPath = path.resolve('backend/src/infrastructure/database/init_database_complete.sql');
    const ddlSql = fs.readFileSync(ddlPath, 'utf8');
    
    console.log(`Read DDL file (${ddlSql.length} characters). Executing in BEGIN ... ROLLBACK transaction...`);
    await client.query('BEGIN');
    await client.query(ddlSql);
    console.log('DDL EXECUTED CLEANLY WITH ZERO SYNTAX OR CONSTRAINT ERRORS.');
    await client.query('ROLLBACK');
    console.log('Transaction rolled back cleanly.');
    process.exit(0);
  } catch (err) {
    console.error('PostgreSQL DDL Execution Error:', err.message);
    if (client) {
      try { await client.query('ROLLBACK'); } catch (_) {}
    }
    process.exit(1);
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

main();
