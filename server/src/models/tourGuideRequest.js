'use strict'

module.exports = (sequelize, DataTypes) => {
  const TourGuideRequest = sequelize.define(
    'TourGuideRequest',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      guideProfileId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      requesterId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      city: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      state: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      startDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      endDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      groupSize: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('pending', 'accepted', 'declined', 'cancelled', 'completed'),
        allowNull: false,
        defaultValue: 'pending',
      },
    },
    {
      tableName: 'tour_guide_requests',
      underscored: true,
      timestamps: true,
    },
  )

  TourGuideRequest.associate = (models) => {
    TourGuideRequest.belongsTo(models.TourGuideProfile, {
      foreignKey: 'guideProfileId',
      as: 'guideProfile',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    TourGuideRequest.belongsTo(models.User, {
      foreignKey: 'requesterId',
      as: 'requester',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return TourGuideRequest
}
