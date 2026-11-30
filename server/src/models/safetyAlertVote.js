'use strict'

module.exports = (sequelize, DataTypes) => {
  const SafetyAlertVote = sequelize.define(
    'SafetyAlertVote',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      alertId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      voteType: {
        type: DataTypes.ENUM('confirm', 'resolved', 'flag'),
        allowNull: false,
      },
    },
    {
      tableName: 'safety_alert_votes',
      underscored: true,
      timestamps: true,
    },
  )

  SafetyAlertVote.associate = (models) => {
    SafetyAlertVote.belongsTo(models.SafetyAlert, {
      foreignKey: 'alertId',
      as: 'alert',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    SafetyAlertVote.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'voter',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })
  }

  return SafetyAlertVote
}
