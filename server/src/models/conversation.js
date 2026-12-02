'use strict'

module.exports = (sequelize, DataTypes) => {
  const Conversation = sequelize.define(
    'Conversation',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      participantOneId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      participantTwoId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      isSystemConversation: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: DataTypes.ENUM('pending', 'accepted', 'declined'),
        allowNull: false,
        defaultValue: 'accepted',
      },
      requestedById: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      respondedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastMessageAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastMessagePreview: {
        type: DataTypes.STRING(240),
        allowNull: true,
      },
      participantOneLastEmailAlertAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
      participantTwoLastEmailAlertAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      tableName: 'conversations',
      underscored: true,
      timestamps: true,
    },
  )

  Conversation.associate = (models) => {
    Conversation.belongsTo(models.User, {
      foreignKey: 'participantOneId',
      as: 'participantOne',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    Conversation.belongsTo(models.User, {
      foreignKey: 'participantTwoId',
      as: 'participantTwo',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    Conversation.belongsTo(models.User, {
      foreignKey: 'requestedById',
      as: 'requestedBy',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    if (models.DirectMessage) {
      Conversation.hasMany(models.DirectMessage, {
        foreignKey: 'conversationId',
        as: 'messages',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }
  }

  return Conversation
}
