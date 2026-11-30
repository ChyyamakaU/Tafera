'use strict'

const { toPublicTourGuide } = require('../utils/safeTourGuide')

module.exports = (sequelize, DataTypes) => {
  const TourGuideProfile = sequelize.define(
    'TourGuideProfile',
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
        unique: true,
      },
      city: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      state: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      bio: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      specialties: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      languages: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      dailyRate: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      yearsExperience: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      verificationStatus: {
        type: DataTypes.ENUM('pending', 'verified', 'rejected'),
        allowNull: false,
        defaultValue: 'pending',
      },
      rejectionReason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      ninLast4: {
        type: DataTypes.STRING(4),
        allowNull: false,
      },
      ninHash: {
        type: DataTypes.STRING(128),
        allowNull: false,
      },
      selfieImageUrl: {
        type: DataTypes.STRING(500),
        allowNull: false,
      },
      selfiePublicId: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      verifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      verifiedBy: {
        type: DataTypes.UUID,
        allowNull: true,
      },
    },
    {
      tableName: 'tour_guide_profiles',
      underscored: true,
      timestamps: true,
      defaultScope: {
        attributes: {
          exclude: ['ninHash'],
        },
      },
      scopes: {
        withVerificationHash: {
          attributes: {
            include: ['ninHash'],
          },
        },
      },
    },
  )

  // Defense in depth: never leak NIN hash, selfie URL, or unverified profiles via raw JSON serialization.
  TourGuideProfile.prototype.toJSON = function toJSON() {
    return toPublicTourGuide(this)
  }

  TourGuideProfile.associate = (models) => {
    TourGuideProfile.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    TourGuideProfile.belongsTo(models.User, {
      foreignKey: 'verifiedBy',
      as: 'verifier',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    TourGuideProfile.hasMany(models.TourGuideRequest, {
      foreignKey: 'guideProfileId',
      as: 'requests',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return TourGuideProfile
}
