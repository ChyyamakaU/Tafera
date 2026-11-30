'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('safety_alerts', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      author_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      city: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      state: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      corridor_or_landmark: {
        type: Sequelize.STRING(180),
        allowNull: false,
      },
      category: {
        type: Sequelize.ENUM(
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
        type: Sequelize.ENUM('advisory', 'caution', 'high_alert'),
        allowNull: false,
        defaultValue: 'advisory',
      },
      title: {
        type: Sequelize.STRING(160),
        allowNull: false,
      },
      summary: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM('active', 'resolved', 'expired', 'removed'),
        allowNull: false,
        defaultValue: 'active',
      },
      is_admin_verified: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      hide_reporter_identity: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      confirm_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      resolved_vote_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      flag_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    })

    await queryInterface.addIndex('safety_alerts', ['status', 'state', 'city'], {
      name: 'safety_alerts_status_state_city_idx',
    })
    await queryInterface.addIndex('safety_alerts', ['category'], {
      name: 'safety_alerts_category_idx',
    })
    await queryInterface.addIndex('safety_alerts', ['severity'], {
      name: 'safety_alerts_severity_idx',
    })
    await queryInterface.addIndex('safety_alerts', ['expires_at'], {
      name: 'safety_alerts_expires_at_idx',
    })
    await queryInterface.addIndex('safety_alerts', ['author_id'], {
      name: 'safety_alerts_author_id_idx',
    })

    await queryInterface.createTable('safety_alert_votes', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      alert_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'safety_alerts',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      vote_type: {
        type: Sequelize.ENUM('confirm', 'resolved', 'flag'),
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    })

    await queryInterface.addIndex('safety_alert_votes', ['alert_id', 'user_id', 'vote_type'], {
      name: 'safety_alert_votes_unique_user_vote_idx',
      unique: true,
    })
  },

  async down(queryInterface) {
    await queryInterface.dropTable('safety_alert_votes')
    await queryInterface.dropTable('safety_alerts')
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_safety_alert_votes_vote_type";',
    )
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_safety_alerts_status";',
    )
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_safety_alerts_severity";',
    )
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_safety_alerts_category";',
    )
  },
}
