import { Router } from 'express';
import { asyncHandler } from '../utils/async-handler';
import postsController from '../controllers/posts.controller';
import authenticate from '../middleware/authenticate';
import optionalAuthenticate from '../middleware/optional-authenticate';

const router = Router();

// Public read endpoints - optional auth (public only if no token, public+members if authenticated)
router.get('/', optionalAuthenticate, asyncHandler(postsController.list));
router.get('/:id', optionalAuthenticate, asyncHandler(postsController.getById));

// Write endpoints - require authentication
router.post('/', authenticate, asyncHandler(postsController.create));
router.patch('/:id', authenticate, asyncHandler(postsController.update));
router.delete('/:id', authenticate, asyncHandler(postsController.remove));

export default router;
