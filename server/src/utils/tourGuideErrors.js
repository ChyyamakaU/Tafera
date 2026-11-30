'use strict'

class TourGuideError extends Error {
  constructor(message, { status = 400, code = 'TOUR_GUIDE_ERROR', details } = {}) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code
    this.expose = status < 500
    if (details !== undefined) {
      this.details = details
    }
  }
}

class TourGuideValidationError extends TourGuideError {
  constructor(message = 'Invalid tour guide input.', details) {
    super(message, { status: 400, code: 'TOUR_GUIDE_VALIDATION_ERROR', details })
  }
}

class InvalidSelfieImageError extends TourGuideError {
  constructor(
    message = 'Please upload a valid JPEG, PNG, or WebP selfie photo (max 5 MB).',
  ) {
    super(message, { status: 400, code: 'INVALID_SELFIE_IMAGE' })
  }
}

class TourGuideNotFoundError extends TourGuideError {
  constructor(message = 'Tour guide not found.') {
    super(message, { status: 404, code: 'TOUR_GUIDE_NOT_FOUND' })
  }
}

class TourGuideRequestNotFoundError extends TourGuideError {
  constructor(message = 'Tour guide request not found.') {
    super(message, { status: 404, code: 'TOUR_GUIDE_REQUEST_NOT_FOUND' })
  }
}

class TourGuideForbiddenError extends TourGuideError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, { status: 403, code: 'TOUR_GUIDE_FORBIDDEN' })
  }
}

class TourGuideConflictError extends TourGuideError {
  constructor(message = 'This action conflicts with the current state.') {
    super(message, { status: 409, code: 'TOUR_GUIDE_CONFLICT' })
  }
}

class TourGuideUploadError extends TourGuideError {
  constructor(message = 'Unable to upload verification selfie right now. Please try again.') {
    super(message, { status: 502, code: 'TOUR_GUIDE_UPLOAD_ERROR' })
  }
}

module.exports = {
  TourGuideError,
  TourGuideValidationError,
  InvalidSelfieImageError,
  TourGuideNotFoundError,
  TourGuideRequestNotFoundError,
  TourGuideForbiddenError,
  TourGuideConflictError,
  TourGuideUploadError,
}
