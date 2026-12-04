'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'terms_accepted_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    })

    await queryInterface.addColumn('users', 'terms_version', {
      type: Sequelize.STRING(32),
      allowNull: true,
      defaultValue: null,
    })
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('users', 'terms_version')
    await queryInterface.removeColumn('users', 'terms_accepted_at')
  },
}
