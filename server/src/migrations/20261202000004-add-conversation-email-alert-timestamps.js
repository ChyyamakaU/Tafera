'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('conversations', 'participant_one_last_email_alert_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    })

    await queryInterface.addColumn('conversations', 'participant_two_last_email_alert_at', {
      type: Sequelize.DATE,
      allowNull: true,
      defaultValue: null,
    })
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('conversations', 'participant_two_last_email_alert_at')
    await queryInterface.removeColumn('conversations', 'participant_one_last_email_alert_at')
  },
}
