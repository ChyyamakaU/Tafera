'use strict'

module.exports = (sequelize, DataTypes) => {
  const Feedback = sequelize.define(
    'Feedback',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: true,
        defaultValue: null,
      },
      category: {
        type: DataTypes.ENUM('bug', 'feature_request', 'ux_polish', 'other'),
        allowNull: false,
        defaultValue: 'bug',
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      pageUrl: {
        type: DataTypes.STRING(300),
        allowNull: true,
        defaultValue: null,
      },
      userAgent: {
        type: DataTypes.STRING(300),
        allowNull: true,
        defaultValue: null,
      },
      status: {
        type: DataTypes.ENUM('open', 'reviewed', 'resolved'),
        allowNull: false,
        defaultValue: 'open',
      },
      adminNote: {
        type: DataTypes.TEXT,
        allowNull: true,
        defaultValue: null,
      },
      reviewedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        defaultValue: null,
      },
      reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      tableName: 'beta_feedback',
      underscored: true,
      timestamps: true,
    },
  )

  Feedback.associate = (models) => {
    Feedback.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'submitter',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    Feedback.belongsTo(models.User, {
      foreignKey: 'reviewedBy',
      as: 'reviewer',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })
  }

  return Feedback
}
