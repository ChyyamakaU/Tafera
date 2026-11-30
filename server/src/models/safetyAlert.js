'use strict'

const { toPublicSafetyAlert } = require('../utils/safeSafetyAlert')

module.exports = (sequelize, DataTypes) => {
  const SafetyAlert = sequelize.define(
    'SafetyAlert',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      authorId: {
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
      corridorOrLandmark: {
        type: DataTypes.STRING(180),
        allowNull: false,
      },
      category: {
        type: DataTypes.ENUM(
          'road_closure',
          'weather_flooding',
          'curfew_restriction',
          'transit_issue',
          'scam_advisory',
          'general_safety',
        ),
        allowNull: false,
      },
      severity: {
        type: DataTypes.ENUM('advisory', 'caution', 'high_alert'),
        allowNull: false,
        defaultValue: 'advisory',
      },
      title: {
        type: DataTypes.STRING(160),
        allowNull: false,
      },
      summary: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM('active', 'resolved', 'expired', 'removed'),
        allowNull: false,
        defaultValue: 'active',
      },
      isAdminVerified: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      hideReporterIdentity: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      confirmCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      resolvedVoteCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      flagCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      resolvedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'safety_alerts',
      underscored: true,
      timestamps: true,
    },
  )

  SafetyAlert.prototype.toJSON = function toJSON() {
    return toPublicSafetyAlert(this)
  }

  SafetyAlert.associate = (models) => {
    SafetyAlert.belongsTo(models.User, {
      foreignKey: 'authorId',
      as: 'author',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    if (models.SafetyAlertVote) {
      SafetyAlert.hasMany(models.SafetyAlertVote, {
        foreignKey: 'alertId',
        as: 'votes',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }
  }

  return SafetyAlert
}
