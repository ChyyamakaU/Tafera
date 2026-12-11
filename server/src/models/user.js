'use strict'

const { toSafeUser } = require('../utils/safeUser')

module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      fullName: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      username: {
        type: DataTypes.STRING(30),
        allowNull: true,
        unique: true,
      },
      city: { type: DataTypes.STRING(100), allowNull: true },
      state: { type: DataTypes.STRING(100), allowNull: true },
      websiteUrl: { type: DataTypes.STRING(500), allowNull: true },
      instagramUrl: { type: DataTypes.STRING(500), allowNull: true },
      tiktokUrl: { type: DataTypes.STRING(500), allowNull: true },
      youtubeUrl: { type: DataTypes.STRING(500), allowNull: true },
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        set(value) {
          if (typeof value === 'string') {
            this.setDataValue('email', value.trim().toLowerCase())
            return
          }

          // Let validation reject non-string values rather than coercing them
          // into a valid-looking address.
          this.setDataValue('email', value)
        },
        validate: {
          notEmpty: true,
          isEmail: true,
        },
      },
      passwordHash: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: null,
      },
      supabaseUserId: {
        type: DataTypes.STRING(128),
        allowNull: true,
        defaultValue: null,
        unique: true,
      },
      profileImage: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      profileImagePublicId: { type: DataTypes.STRING, allowNull: true },
      bio: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      role: {
        type: DataTypes.ENUM('user', 'admin'),
        allowNull: false,
        defaultValue: 'user',
      },
      status: {
        type: DataTypes.ENUM('active', 'suspended'),
        allowNull: false,
        defaultValue: 'active',
      },
      authVersion: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      emailVerifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
      identityVerificationStatus: {
        type: DataTypes.ENUM('unverified', 'pending', 'verified', 'rejected'),
        allowNull: false,
        defaultValue: 'unverified',
      },
      identityNinLast4: {
        type: DataTypes.STRING(4),
        allowNull: true,
        defaultValue: null,
      },
      identityNinHash: {
        type: DataTypes.STRING(128),
        allowNull: true,
        defaultValue: null,
      },
      identitySelfieUrl: {
        type: DataTypes.STRING(500),
        allowNull: true,
        defaultValue: null,
      },
      identitySelfiePublicId: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: null,
      },
      identityRejectionReason: {
        type: DataTypes.TEXT,
        allowNull: true,
        defaultValue: null,
      },
      identityVerifiedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
      identityVerifiedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        defaultValue: null,
      },
      preferences: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
      },
      lastActiveAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
      onboardingCompleted: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      termsAcceptedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
      termsVersion: {
        type: DataTypes.STRING(32),
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      tableName: 'users',
      underscored: true,
      timestamps: true,
      // Ordinary queries never load passwordHash or identityNinHash.
      defaultScope: {
        attributes: {
          exclude: ['passwordHash', 'identityNinHash'],
        },
      },
      scopes: {
        withPassword: {
          attributes: {
            include: ['passwordHash'],
          },
        },
      },
    },
  )

  // Defence in depth: even an instance loaded through the authentication
  // scope cannot leak the hash through JSON serialisation.
  User.prototype.toJSON = function toJSON() {
    return toSafeUser(this)
  }

  User.associate = (models) => {
    User.hasMany(models.Destination, {
      foreignKey: 'createdBy',
      as: 'destinations',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Trip, {
      foreignKey: 'userId',
      as: 'trips',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.TripParticipant, {
      foreignKey: 'userId',
      as: 'tripParticipation',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Post, {
      foreignKey: 'userId',
      as: 'posts',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Comment, {
      foreignKey: 'userId',
      as: 'comments',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Follow, {
      foreignKey: 'followerId',
      as: 'following',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Follow, {
      foreignKey: 'followingId',
      as: 'followers',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.PostLike, {
      foreignKey: 'userId',
      as: 'postLikes',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.SavedPost, {
      foreignKey: 'userId',
      as: 'savedPosts',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.SavedDestination, {
      foreignKey: 'userId',
      as: 'savedDestinations',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.UserWishlist, {
      foreignKey: 'userId',
      as: 'wishlists',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.DestinationImage, {
      foreignKey: 'userId',
      as: 'destinationImages',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.EmailVerificationToken, {
      foreignKey: 'userId',
      as: 'emailVerificationTokens',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Notification, {
      foreignKey: 'userId',
      as: 'notifications',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Notification, {
      foreignKey: 'actorId',
      as: 'triggeredNotifications',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Report, {
      foreignKey: 'reporterId',
      as: 'submittedReports',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.Report, {
      foreignKey: 'reviewedBy',
      as: 'reviewedReports',
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    })

    User.hasMany(models.ScrapbookJournal, {
      foreignKey: 'userId',
      as: 'scrapbooks',
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    })

    if (models.TourGuideProfile) {
      User.hasOne(models.TourGuideProfile, {
        foreignKey: 'userId',
        as: 'tourGuideProfile',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.TourGuideRequest) {
      User.hasMany(models.TourGuideRequest, {
        foreignKey: 'requesterId',
        as: 'tourGuideRequests',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.SafetyAlert) {
      User.hasMany(models.SafetyAlert, {
        foreignKey: 'authorId',
        as: 'safetyAlerts',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.SafetyAlertVote) {
      User.hasMany(models.SafetyAlertVote, {
        foreignKey: 'userId',
        as: 'safetyAlertVotes',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.Conversation) {
      User.hasMany(models.Conversation, {
        foreignKey: 'participantOneId',
        as: 'conversationsAsOne',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
      User.hasMany(models.Conversation, {
        foreignKey: 'participantTwoId',
        as: 'conversationsAsTwo',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.DirectMessage) {
      User.hasMany(models.DirectMessage, {
        foreignKey: 'senderId',
        as: 'sentMessages',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.UserBlock) {
      User.hasMany(models.UserBlock, {
        foreignKey: 'blockerId',
        as: 'blockedUsers',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
      User.hasMany(models.UserBlock, {
        foreignKey: 'blockedId',
        as: 'blockedByUsers',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.TourGuideReview) {
      User.hasMany(models.TourGuideReview, {
        foreignKey: 'guideUserId',
        as: 'receivedGuideReviews',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
      User.hasMany(models.TourGuideReview, {
        foreignKey: 'reviewerId',
        as: 'writtenGuideReviews',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      })
    }

    if (models.Feedback) {
      User.hasMany(models.Feedback, {
        foreignKey: 'userId',
        as: 'submittedFeedback',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      })
      User.hasMany(models.Feedback, {
        foreignKey: 'reviewedBy',
        as: 'reviewedFeedback',
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      })
    }
  }

  return User
}
