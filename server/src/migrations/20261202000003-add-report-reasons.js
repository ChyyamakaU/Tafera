'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize
    const dialect = typeof sequelize.getDialect === 'function' ? sequelize.getDialect() : 'postgres'
    if (dialect !== 'postgres') return

    await sequelize.query(
      `ALTER TYPE "enum_reports_reason" ADD VALUE IF NOT EXISTS 'hate_speech'`,
    )
    await sequelize.query(
      `ALTER TYPE "enum_reports_reason" ADD VALUE IF NOT EXISTS 'scam_fraud'`,
    )
  },

  async down() {
    // PostgreSQL ENUM values cannot be dropped without recreating the type;
    // keep down a safe no-op to protect existing report rows.
  },
}
