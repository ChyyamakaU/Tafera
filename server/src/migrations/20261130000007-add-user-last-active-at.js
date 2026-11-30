'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'last_active_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    })

    await queryInterface.addIndex('users', ['last_active_at'], {
      name: 'users_last_active_at_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('users', 'users_last_active_at_idx')
    await queryInterface.removeColumn('users', 'last_active_at')
  },
}
