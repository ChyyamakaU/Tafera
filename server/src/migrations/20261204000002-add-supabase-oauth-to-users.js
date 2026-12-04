'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'supabase_user_id', {
      type: Sequelize.STRING(128),
      allowNull: true,
      defaultValue: null,
      unique: true,
    })

    // Allow Google/OAuth-only accounts to exist without a local password hash.
    // Existing email/password users retain their password_hash values unchanged.
    await queryInterface.changeColumn('users', 'password_hash', {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: null,
    })
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('users', 'supabase_user_id')

    await queryInterface.changeColumn('users', 'password_hash', {
      type: Sequelize.STRING,
      allowNull: false,
    })
  },
}
