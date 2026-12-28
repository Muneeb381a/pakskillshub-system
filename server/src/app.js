const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(compression());

// Accept 'https://site.com/' and 'https://site.com' alike; entries may be separated by commas or spaces.
const origins = (process.env.CORS_ORIGINS || '').split(/[,\s]+/).map((s) => s.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || !origins.length || origins.includes(origin.toLowerCase())),
  credentials: false,
}));
app.use(express.json({ limit: '1mb' }));
// Express 5 leaves req.body undefined when a request has no body; routes expect an object.
app.use((req, _res, next) => { req.body ??= {}; next(); });

app.get('/api/health', (_req, res) => res.json({ success: true, status: 'ok' }));
app.use('/api/public', require('./routes/public'));
app.use('/api/auth', require('./routes/auth'));
for (const r of ['catalog', 'crm', 'students', 'finance', 'teachers', 'attendance', 'certificates', 'admin', 'academics', 'growth', 'ops', 'export']) app.use('/api', require(`./routes/${r}`));

app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  let status = err.status || 500;
  let message = err.status ? err.message : 'Something went wrong. Please try again.';
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid request body.'; }
  else if (err.type === 'entity.too.large') { status = 413; message = 'Request is too large.'; }
  else if (err.code === '23505') { status = 409; message = 'This record already exists.'; }
  else if (err.code === '23503') { status = 409; message = 'This record is linked to other data.'; }
  else if (err.code === '23514' || err.code === '22P02' || err.code === '22007' || err.code === '22003') { status = 400; message = 'Some of the values are not valid.'; }
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message, ...(err.code && err.status ? { code: err.code } : {}) });
});

module.exports = app;
