'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('posts', 'location', {
      type: Sequelize.STRING(100),
      allowNull: true,
      defaultValue: null,
    })

    await queryInterface.addIndex('posts', ['location'], {
      name: 'posts_location_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('posts', 'posts_location_idx')
    await queryInterface.removeColumn('posts', 'location')
  },
}
