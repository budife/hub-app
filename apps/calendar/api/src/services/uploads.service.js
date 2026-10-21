const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const config = require('../config/env');

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

// Ensure storage root exists
function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

// Generate random filename preserving extension
function generateFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const randomName = crypto.randomBytes(16).toString('hex');
  return `${randomName}${ext}`;
}

// Multer storage engine
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const uploadDir = path.resolve(config.storageRoot, 'images', String(year), month);
    ensureDir(uploadDir);
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const filename = generateFilename(file.originalname);
    cb(null, filename);
  },
});

function fileFilter(req, file, cb) {
  if (ALLOWED_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} is not allowed. Allowed: ${ALLOWED_MIMES.join(', ')}`));
  }
}

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

function singleUpload(fieldName) {
  return upload.single(fieldName);
}

function getPublicUrl(file) {
  // Remove the storage root prefix to get the relative path
  const fullPath = path.resolve(file.path);
  const storageRoot = path.resolve(config.storageRoot);
  const relative = path.relative(storageRoot, fullPath).replace(/\\/g, '/');
  return `/uploads/${relative}`;
}

module.exports = { singleUpload, getPublicUrl };