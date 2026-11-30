'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('tour_guide_profiles', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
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
      bio: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      specialties: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      languages: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      daily_rate: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      years_experience: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      verification_status: {
        type: Sequelize.ENUM('pending', 'verified', 'rejected'),
        allowNull: false,
        defaultValue: 'pending',
      },
      rejection_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      nin_last4: {
        type: Sequelize.STRING(4),
        allowNull: false,
      },
      nin_hash: {
        type: Sequelize.STRING(128),
        allowNull: false,
      },
      selfie_image_url: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      selfie_public_id: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      verified_by: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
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

    await queryInterface.addIndex('tour_guide_profiles', ['verification_status'], {
      name: 'tour_guide_profiles_verification_status_idx',
    })
    await queryInterface.addIndex('tour_guide_profiles', ['state', 'city'], {
      name: 'tour_guide_profiles_state_city_idx',
    })

    await queryInterface.createTable('tour_guide_requests', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      guide_profile_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'tour_guide_profiles',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      requester_id: {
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
      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      group_size: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      status: {
        type: Sequelize.ENUM('pending', 'accepted', 'declined', 'cancelled', 'completed'),
        allowNull: false,
        defaultValue: 'pending',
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

    await queryInterface.addIndex('tour_guide_requests', ['guide_profile_id'], {
      name: 'tour_guide_requests_guide_profile_id_idx',
    })
    await queryInterface.addIndex('tour_guide_requests', ['requester_id'], {
      name: 'tour_guide_requests_requester_id_idx',
    })
    await queryInterface.addIndex('tour_guide_requests', ['status'], {
      name: 'tour_guide_requests_status_idx',
    })
  },

  async down(queryInterface) {
    await queryInterface.dropTable('tour_guide_requests')
    await queryInterface.dropTable('tour_guide_profiles')
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_tour_guide_requests_status";',
    )
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_tour_guide_profiles_verification_status";',
    )
  },
}
