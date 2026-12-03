'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('beta_feedback', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      category: {
        type: Sequelize.ENUM('bug', 'feature_request', 'ux_polish', 'other'),
        allowNull: false,
        defaultValue: 'bug',
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      page_url: {
        type: Sequelize.STRING(300),
        allowNull: true,
        defaultValue: null,
      },
      user_agent: {
        type: Sequelize.STRING(300),
        allowNull: true,
        defaultValue: null,
      },
      status: {
        type: Sequelize.ENUM('open', 'reviewed', 'resolved'),
        allowNull: false,
        defaultValue: 'open',
      },
      admin_note: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: null,
      },
      reviewed_by: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      reviewed_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: null,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    })

    await queryInterface.addIndex('beta_feedback', ['status', 'created_at'], {
      name: 'beta_feedback_status_created_at_idx',
    })

    await queryInterface.addIndex('beta_feedback', ['user_id', 'created_at'], {
      name: 'beta_feedback_user_created_at_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.dropTable('beta_feedback')
    const dialect = queryInterface.sequelize.getDialect()
    if (dialect === 'postgres') {
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_beta_feedback_category";',
      )
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_beta_feedback_status";',
      )
    }
  },
}
