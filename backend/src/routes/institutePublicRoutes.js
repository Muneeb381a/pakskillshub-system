const express   = require('express');
const rateLimit = require('express-rate-limit');
const asyncHandler = require('../utils/asyncHandler');
const { docUpload } = require('../middleware/upload');
const c = require('../controllers/institutePublicController');

const router = express.Router({ mergeParams: true });

const readLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please slow down.' },
});
// Anything that writes data or uploads a file is public, so keep it tight per IP.
const writeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many submissions from this network. Please try again later.' },
});

// All routes live under /api/public/institute/:code
router.use('/:code', c.withTenant);

router.get ('/:code',                           readLimiter,  asyncHandler(c.getInstitute));
router.get ('/:code/applications/:tracking',    readLimiter,  asyncHandler(c.trackApplication));
router.post('/:code/inquiries',                 writeLimiter, asyncHandler(c.createInquiry));
router.post('/:code/upload-proof',              writeLimiter, docUpload.single('file'), asyncHandler(c.uploadProof));
router.post('/:code/applications',              writeLimiter, asyncHandler(c.createApplication));

module.exports = router;
