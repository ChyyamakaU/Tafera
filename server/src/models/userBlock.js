'use strict'

module.exports = (sequelize, DataTypes) => {
  const UserBlock = sequelize.define(
    'UserBlock',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      blockerId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      blockedId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
    },
    {
      tableName: 'user_blocks',
      underscored: true,
      timestamps: true,
    },
  )

  UserBlock.associate = (models) => {
    UserBlock.belongsTo(models.User, {
      foreignKey: 'blockerId',
      as: 'blocker',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    UserBlock.belongsTo(models.User, {
      foreignKey: 'blockedId',
      as: 'blockedUser',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return UserBlock
}
