const express = require('express');
const router  = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const { requireRole } = require('../middleware/authMiddleware');
const c = require('../controllers/instituteController');

const admin = requireRole('admin');

router.get('/overview', admin, asyncHandler(c.getOverview));

router.get   ('/courses',     admin, asyncHandler(c.getCourses));
router.post  ('/courses',     admin, asyncHandler(c.createCourse));
router.put   ('/courses/:id', admin, asyncHandler(c.updateCourse));
router.delete('/courses/:id', admin, asyncHandler(c.deleteCourse));

router.get   ('/batches',     admin, asyncHandler(c.getBatches));
router.post  ('/batches',     admin, asyncHandler(c.createBatch));
router.put   ('/batches/:id', admin, asyncHandler(c.updateBatch));
router.delete('/batches/:id', admin, asyncHandler(c.deleteBatch));

router.get   ('/inquiries',            admin, asyncHandler(c.getInquiries));
router.post  ('/inquiries',            admin, asyncHandler(c.createInquiry));
router.patch ('/inquiries/:id',        admin, asyncHandler(c.updateInquiry));
router.delete('/inquiries/:id',        admin, asyncHandler(c.deleteInquiry));
router.get   ('/inquiries/:id/notes',  admin, asyncHandler(c.getInquiryNotes));
router.post  ('/inquiries/:id/notes',  admin, asyncHandler(c.addInquiryNote));

router.get ('/applications',              admin, asyncHandler(c.getApplications));
router.post('/applications',              admin, asyncHandler(c.createApplication));
router.post('/applications/:id/approve',  admin, asyncHandler(c.approveApplication));
router.post('/applications/:id/reject',   admin, asyncHandler(c.rejectApplication));

router.get('/settings', admin, asyncHandler(c.getSettings));
router.put('/settings', admin, asyncHandler(c.updateSettings));

module.exports = router;
