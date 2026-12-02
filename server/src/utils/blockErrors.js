'use strict'

class BlockError extends Error {
  constructor(message, { status = 400, code = 'BLOCK_ERROR' } = {}) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code
    this.expose = true
  }
}

class CannotBlockSelfError extends BlockError {
  constructor() {
    super('You cannot block yourself.', {
      status: 400,
      code: 'CANNOT_BLOCK_SELF',
    })
  }
}

class CannotBlockSystemAccountError extends BlockError {
  constructor() {
    super('Official Tafera system accounts cannot be blocked.', {
      status: 403,
      code: 'CANNOT_BLOCK_SYSTEM_ACCOUNT',
    })
  }
}

module.exports = {
  BlockError,
  CannotBlockSelfError,
  CannotBlockSystemAccountError,
}
