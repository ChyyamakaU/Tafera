'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('destinations', 'budget_tier', {
      type: Sequelize.STRING(20),
      allowNull: true,
    })

    await queryInterface.addColumn('destinations', 'best_season', {
      type: Sequelize.STRING(120),
      allowNull: true,
    })

    await queryInterface.addColumn('destinations', 'road_access', {
      type: Sequelize.STRING(40),
      allowNull: true,
    })

    await queryInterface.addColumn('destinations', 'local_guide_recommended', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    })

    await queryInterface.createTable('user_wishlists', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      item_type: {
        type: Sequelize.STRING(20),
        allowNull: false,
      },
      item_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    })

    await queryInterface.addConstraint('user_wishlists', {
      fields: ['user_id', 'item_type', 'item_id'],
      type: 'unique',
      name: 'user_wishlists_user_item_unique',
    })

    await queryInterface.addIndex('user_wishlists', ['user_id', 'item_type'], {
      name: 'user_wishlists_user_id_item_type_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.dropTable('user_wishlists')
    await queryInterface.removeColumn('destinations', 'local_guide_recommended')
    await queryInterface.removeColumn('destinations', 'road_access')
    await queryInterface.removeColumn('destinations', 'best_season')
    await queryInterface.removeColumn('destinations', 'budget_tier')
  },
}
