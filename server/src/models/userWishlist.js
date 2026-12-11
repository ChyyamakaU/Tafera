'use strict'

module.exports = (sequelize, DataTypes) => {
  const UserWishlist = sequelize.define(
    'UserWishlist',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      itemType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: {
          isIn: [['destination', 'trip']],
        },
      },
      itemId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
    },
    {
      tableName: 'user_wishlists',
      underscored: true,
      timestamps: true,
    },
  )

  UserWishlist.associate = (models) => {
    UserWishlist.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return UserWishlist
}
