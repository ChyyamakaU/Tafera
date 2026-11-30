'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('conversations', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      participant_one_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      participant_two_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      is_system_conversation: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      last_message_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      last_message_preview: {
        type: Sequelize.STRING(240),
        allowNull: true,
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

    await queryInterface.addIndex(
      'conversations',
      ['participant_one_id', 'participant_two_id'],
      {
        name: 'conversations_participants_unique_idx',
        unique: true,
      },
    )
    await queryInterface.addIndex('conversations', ['participant_one_id'], {
      name: 'conversations_participant_one_idx',
    })
    await queryInterface.addIndex('conversations', ['participant_two_id'], {
      name: 'conversations_participant_two_idx',
    })
    await queryInterface.addIndex('conversations', ['last_message_at'], {
      name: 'conversations_last_message_at_idx',
    })

    await queryInterface.createTable('direct_messages', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      conversation_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'conversations',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      sender_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      body: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      read_at: {
        type: Sequelize.DATE,
        allowNull: true,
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

    await queryInterface.addIndex(
      'direct_messages',
      ['conversation_id', 'created_at'],
      {
        name: 'direct_messages_conversation_created_idx',
      },
    )
    await queryInterface.addIndex(
      'direct_messages',
      ['conversation_id', 'sender_id', 'read_at'],
      {
        name: 'direct_messages_unread_lookup_idx',
      },
    )
  },

  async down(queryInterface) {
    await queryInterface.dropTable('direct_messages')
    await queryInterface.dropTable('conversations')
  },
}
