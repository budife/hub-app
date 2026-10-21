const { Router } = require('express');
const { asyncHandler } = require('../utils/async-handler');
const uploadsController = require('../controllers/uploads.controller');
const authenticate = require('../middleware/authenticate');
const { singleUpload } = require('../services/uploads.service');

const router = Router();

router.post(
  '/images',
  authenticate,
  (req, res, next) => {
    singleUpload('image')(req, res, (err) => {
      if (err) {
        const message = err.message || 'Upload failed';
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({
          error: { code: 'UPLOAD_ERROR', message },
        });
      }
      next();
    });
  },
  asyncHandler(uploadsController.uploadImage)
);

module.exports = router;