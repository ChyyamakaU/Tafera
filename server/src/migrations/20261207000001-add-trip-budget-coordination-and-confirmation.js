'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('trips', 'estimated_budget', {
      type: Sequelize.INTEGER,
      allowNull: true,
    })

    await queryInterface.addColumn('trips', 'budget_currency', {
      type: Sequelize.STRING(10),
      allowNull: false,
      defaultValue: 'NGN',
    })

    await queryInterface.addColumn('trips', 'inclusions', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    })

    await queryInterface.addColumn('trips', 'whatsapp_group_link', {
      type: Sequelize.TEXT,
      allowNull: true,
    })

    await queryInterface.addColumn('trips', 'meeting_point', {
      type: Sequelize.TEXT,
      allowNull: true,
    })

    await queryInterface.addColumn('trip_participants', 'confirmed_at', {
      type: Sequelize.DATE,
      allowNull: true,
    })
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('trip_participants', 'confirmed_at')
    await queryInterface.removeColumn('trips', 'meeting_point')
    await queryInterface.removeColumn('trips', 'whatsapp_group_link')
    await queryInterface.removeColumn('trips', 'inclusions')
    await queryInterface.removeColumn('trips', 'budget_currency')
    await queryInterface.removeColumn('trips', 'estimated_budget')
  },
}
