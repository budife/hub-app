const { getPublicUrl } = require('../services/uploads.service');

async function uploadImage(req, res) {
  if (!req.file) {
    return res.status(400).json({
      error: { code: 'NO_FILE', message: 'No image file provided. Use field name "image".' },
    });
  }

  const file = req.file;
  const url = getPublicUrl(file);

  res.status(201).json({
    data: {
      url,
      filename: file.filename,
      mimeType: file.mimetype,
      size: file.size,
    },
  });
}

module.exports = { uploadImage };