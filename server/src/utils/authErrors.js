'use strict'

// Authentication failures use explicit, non-sensitive messages. Error details
// are always safe to return to the client and never include database values,
// password material or internal identifiers.
class AuthError extends Error {
  constructor({
    message = 'Authentication is required.',
    code = 'AUTH_REQUIRED',
    status = 401,
    details,
  } = {}) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.status = status
    this.expose = true

    if (details !== undefined) {
      this.details = details
    }
  }
}

class AuthenticationRequiredError extends AuthError {
  constructor(message = 'Authentication is required.') {
    super({ message, code: 'AUTH_REQUIRED', status: 401 })
    this.name = 'AuthenticationRequiredError'
  }
}

class SessionInvalidError extends AuthError {
  constructor(
    message = 'Your session is no longer valid. Please sign in again.',
  ) {
    super({ message, code: 'SESSION_INVALID', status: 401 })
    this.name = 'SessionInvalidError'
  }
}

class InvalidCredentialsError extends AuthError {
  constructor() {
    super({
      message: 'Invalid email or password.',
      code: 'INVALID_CREDENTIALS',
      status: 401,
    })
    this.name = 'InvalidCredentialsError'
  }
}

class AccountInactiveError extends AuthError {
  constructor() {
    super({
      message: 'This account is not eligible to sign in.',
      code: 'ACCOUNT_INACTIVE',
      status: 403,
    })
    this.name = 'AccountInactiveError'
  }
}

class EmailInUseError extends AuthError {
  constructor() {
    super({
      message: 'An account with this email already exists.',
      code: 'EMAIL_IN_USE',
      status: 409,
    })
    this.name = 'EmailInUseError'
  }
}

class CsrfError extends AuthError {
  constructor() {
    super({
      message: 'Invalid or missing CSRF token.',
      code: 'CSRF_TOKEN_INVALID',
      status: 403,
    })
    this.name = 'CsrfError'
  }
}

class ValidationError extends AuthError {
  constructor(details) {
    super({
      message: 'The request could not be validated.',
      code: 'VALIDATION_ERROR',
      status: 400,
      details,
    })
    this.name = 'ValidationError'
  }
}

class EmailVerificationRequiredError extends AuthError {
  constructor() {
    super({
      message:
        'Please verify your email address before performing this action.',
      code: 'EMAIL_VERIFICATION_REQUIRED',
      status: 403,
    })
    this.name = 'EmailVerificationRequiredError'
  }
}

class VerificationTokenInvalidError extends AuthError {
  constructor() {
    super({
      message: 'This verification link is invalid or has expired.',
      code: 'VERIFICATION_TOKEN_INVALID',
      status: 400,
    })
    this.name = 'VerificationTokenInvalidError'
  }
}

class VerificationResendRateLimitedError extends AuthError {
  constructor(retryAfterSeconds) {
    super({
      message: 'Please wait before requesting another verification email.',
      code: 'EMAIL_VERIFICATION_RATE_LIMITED',
      status: 429,
    })
    this.name = 'VerificationResendRateLimitedError'
    this.retryAfterSeconds = retryAfterSeconds
  }
}

class InvalidOAuthTokenError extends AuthError {
  constructor(
    message = 'Invalid or expired Google authentication token. Please try signing in again.',
  ) {
    super({
      message,
      code: 'INVALID_OAUTH_TOKEN',
      status: 401,
    })
    this.name = 'InvalidOAuthTokenError'
  }
}

class OAuthEmailUnverifiedError extends AuthError {
  constructor(
    message = 'A verified Google email address is required to sign in.',
  ) {
    super({
      message,
      code: 'OAUTH_EMAIL_UNVERIFIED',
      status: 401,
    })
    this.name = 'OAuthEmailUnverifiedError'
  }
}

class SupabaseAuthUnavailableError extends AuthError {
  constructor(
    message = 'Google sign-in is temporarily unavailable. Please try again later.',
  ) {
    super({
      message,
      code: 'SUPABASE_AUTH_UNAVAILABLE',
      status: 503,
    })
    this.name = 'SupabaseAuthUnavailableError'
  }
}

module.exports = {
  AuthError,
  AuthenticationRequiredError,
  SessionInvalidError,
  InvalidCredentialsError,
  AccountInactiveError,
  EmailInUseError,
  CsrfError,
  ValidationError,
  EmailVerificationRequiredError,
  VerificationTokenInvalidError,
  VerificationResendRateLimitedError,
  InvalidOAuthTokenError,
  OAuthEmailUnverifiedError,
  SupabaseAuthUnavailableError,
}
