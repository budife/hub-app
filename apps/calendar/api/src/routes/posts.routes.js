const { Router } = require('express');
const { asyncHandler } = require('../utils/async-handler');
const postsController = require('../controllers/posts.controller');
const authenticate = require('../middleware/authenticate');
const optionalAuthenticate = require('../middleware/optional-authenticate');

const router = Router();

// Public read endpoints - optional auth (public only if no token, public+members if authenticated)
router.get('/', optionalAuthenticate, asyncHandler(postsController.list));
router.get('/:id', optionalAuthenticate, asyncHandler(postsController.getById));

// Write endpoints - require authentication
router.post('/', authenticate, asyncHandler(postsController.create));
router.patch('/:id', authenticate, asyncHandler(postsController.update));
router.delete('/:id', authenticate, asyncHandler(postsController.remove));

module.exports = router;