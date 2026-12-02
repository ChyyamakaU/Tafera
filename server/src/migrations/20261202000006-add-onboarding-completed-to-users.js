'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'onboarding_completed', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    })

    // Backfill all existing accounts so current members are never interrupted
    // by first-time onboarding after deployment.
    await queryInterface.sequelize.query(
      'UPDATE users SET onboarding_completed = true',
    )
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('users', 'onboarding_completed')
  },
}
