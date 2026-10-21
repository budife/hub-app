const { Router } = require('express');
const { asyncHandler } = require('../utils/async-handler');
const invitesController = require('../controllers/invites.controller');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = Router();

router.use(authenticate);
router.use(authorize('admin'));

router.post('/', asyncHandler(invitesController.createInvite));
router.get('/', asyncHandler(invitesController.listInvites));
router.post('/:id/revoke', asyncHandler(invitesController.revokeInvite));

module.exports = router;