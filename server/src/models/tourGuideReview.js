'use strict'

module.exports = (sequelize, DataTypes) => {
  const TourGuideReview = sequelize.define(
    'TourGuideReview',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      guideUserId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      reviewerId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      rating: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: true,
          min: 1,
          max: 5,
        },
      },
      tripLocation: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: null,
      },
      comment: {
        type: DataTypes.TEXT,
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      tableName: 'tour_guide_reviews',
      underscored: true,
      timestamps: true,
    },
  )

  TourGuideReview.associate = (models) => {
    TourGuideReview.belongsTo(models.User, {
      foreignKey: 'guideUserId',
      as: 'guide',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    TourGuideReview.belongsTo(models.User, {
      foreignKey: 'reviewerId',
      as: 'reviewer',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return TourGuideReview
}
