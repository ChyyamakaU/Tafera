'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('conversations', 'status', {
      type: Sequelize.ENUM('pending', 'accepted', 'declined'),
      allowNull: false,
      defaultValue: 'accepted',
    })

    await queryInterface.addColumn('conversations', 'requested_by_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    })

    await queryInterface.addColumn('conversations', 'responded_at', {
      type: Sequelize.DATE,
      allowNull: true,
    })

    await queryInterface.addIndex('conversations', ['status'], {
      name: 'conversations_status_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('conversations', 'conversations_status_idx')
    await queryInterface.removeColumn('conversations', 'responded_at')
    await queryInterface.removeColumn('conversations', 'requested_by_id')
    await queryInterface.removeColumn('conversations', 'status')
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_conversations_status";',
    )
  },
}
