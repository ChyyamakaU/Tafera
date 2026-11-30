'use strict'

const multer = require('multer')
const { InvalidSelfieImageError } = require('../utils/tourGuideErrors')
const { MAX_SELFIE_FILE_SIZE, SUPPORTED_SELFIE_TYPES } = require('../validators/tourGuide')

const MAGIC_BYTES = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
}

const WEBP_SIGNATURE_OFFSET = 8
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50]

const matchesMagicBytes = (buffer, mimeType) => {
  const expected = MAGIC_BYTES[mimeType]
  if (!expected || !Buffer.isBuffer(buffer) || buffer.length < expected.length) {
    return false
  }
  for (let i = 0; i < expected.length; i += 1) {
    if (buffer[i] !== expected[i]) return false
  }
  if (mimeType === 'image/webp') {
    if (buffer.length < WEBP_SIGNATURE_OFFSET + WEBP_SIGNATURE.length) return false
    for (let i = 0; i < WEBP_SIGNATURE.length; i += 1) {
      if (buffer[WEBP_SIGNATURE_OFFSET + i] !== WEBP_SIGNATURE[i]) return false
    }
  }
  return true
}

const validateSelfieFile = (file) => {
  if (!file || !SUPPORTED_SELFIE_TYPES.includes(file.mimetype)) {
    throw new InvalidSelfieImageError()
  }
  if (!matchesMagicBytes(file.buffer, file.mimetype)) {
    throw new InvalidSelfieImageError()
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SELFIE_FILE_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== 'selfie') {
      cb(new InvalidSelfieImageError())
      return
    }
    cb(null, true)
  },
})

const tourGuideSelfieUpload = (req, res, next) => {
  upload.single('selfie')(req, res, (error) => {
    if (error) {
      if (
        error instanceof multer.MulterError &&
        (error.code === 'LIMIT_FILE_SIZE' ||
          error.code === 'LIMIT_FILE_COUNT' ||
          error.code === 'LIMIT_UNEXPECTED_FILE')
      ) {
        next(new InvalidSelfieImageError())
        return
      }
      next(error)
      return
    }

    if (!req.file) {
      next(new InvalidSelfieImageError('A selfie verification photo is required.'))
      return
    }

    try {
      validateSelfieFile(req.file)
    } catch (validationError) {
      next(validationError)
      return
    }

    next()
  })
}

module.exports = {
  tourGuideSelfieUpload,
  validateSelfieFile,
}
