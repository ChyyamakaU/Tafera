'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'identity_verification_status', {
      type: Sequelize.ENUM('unverified', 'pending', 'verified', 'rejected'),
      allowNull: false,
      defaultValue: 'unverified',
    })

    await queryInterface.addColumn('users', 'identity_nin_last4', {
      type: Sequelize.STRING(4),
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_nin_hash', {
      type: Sequelize.STRING(128),
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_selfie_url', {
      type: Sequelize.STRING(500),
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_selfie_public_id', {
      type: Sequelize.STRING(255),
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_rejection_reason', {
      type: Sequelize.TEXT,
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_verified_at', {
      type: Sequelize.DATE,
      allowNull: true,
    })

    await queryInterface.addColumn('users', 'identity_verified_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    })

    await queryInterface.addIndex('users', ['identity_verification_status'], {
      name: 'users_identity_verification_status_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('users', 'users_identity_verification_status_idx')
    await queryInterface.removeColumn('users', 'identity_verified_by')
    await queryInterface.removeColumn('users', 'identity_verified_at')
    await queryInterface.removeColumn('users', 'identity_rejection_reason')
    await queryInterface.removeColumn('users', 'identity_selfie_public_id')
    await queryInterface.removeColumn('users', 'identity_selfie_url')
    await queryInterface.removeColumn('users', 'identity_nin_hash')
    await queryInterface.removeColumn('users', 'identity_nin_last4')
    await queryInterface.removeColumn('users', 'identity_verification_status')
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_users_identity_verification_status";',
    )
  },
}
