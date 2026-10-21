const { Router } = require('express');
const { asyncHandler } = require('../utils/async-handler');
const calendarController = require('../controllers/calendar.controller');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = Router();

router.get('/holidays', asyncHandler(calendarController.listHolidays));
router.post('/holidays', authenticate, authorize('admin'), asyncHandler(calendarController.saveHoliday));
router.delete('/holidays/:id', authenticate, authorize('admin'), asyncHandler(calendarController.removeHoliday));

router.get('/special-days', authenticate, asyncHandler(calendarController.listSpecialDays));
router.post('/special-days', authenticate, asyncHandler(calendarController.createSpecialDay));
router.delete('/special-days/:id', authenticate, asyncHandler(calendarController.removeSpecialDay));

module.exports = router;
