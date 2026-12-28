require('dotenv').config({ quiet: true });
const app = require('./app');
const fs = require('fs');
const path = require('path');
const { pool } = require('./db');
const port = process.env.PORT || 5000;
// bring an existing database up to date before taking requests; the API still starts if this fails
pool.query(fs.readFileSync(path.join(__dirname, 'migrate.sql'), 'utf8'))
  .catch((e) => console.error('[db] migration failed:', e.message))
  .finally(() => app.listen(port, () => console.log(`Institute API listening on :${port}`)));
