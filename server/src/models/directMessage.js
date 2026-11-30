'use strict'

module.exports = (sequelize, DataTypes) => {
  const DirectMessage = sequelize.define(
    'DirectMessage',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      conversationId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      senderId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      body: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      readAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'direct_messages',
      underscored: true,
      timestamps: true,
    },
  )

  DirectMessage.associate = (models) => {
    DirectMessage.belongsTo(models.Conversation, {
      foreignKey: 'conversationId',
      as: 'conversation',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    DirectMessage.belongsTo(models.User, {
      foreignKey: 'senderId',
      as: 'sender',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return DirectMessage
}
