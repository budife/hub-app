import { Router } from 'express';
import { asyncHandler } from '../utils/async-handler';
import authController from '../controllers/auth.controller';
import authenticate from '../middleware/authenticate';

const router = Router();

router.post('/register', asyncHandler(authController.register));
router.post('/login', asyncHandler(authController.login));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', asyncHandler(authController.logout));
router.post('/change-password', authenticate, asyncHandler(authController.changePassword));
router.get('/me', authenticate, asyncHandler(authController.me));

export default router;
