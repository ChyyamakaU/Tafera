const router = require('express').Router()
const sequelize = require('../config/db')
const { client } = require('../config/redis')
const authRouter = require('./auth')
const usersRouter = require('./users')
const identityVerificationRouter = require('./identityVerification')
const settingsRouter = require('./settings')
const destinationsRouter = require('./destinations')
const tripsRouter = require('./trips')
const groupTripsRouter = require('./groupTrips')
const tourGuidesRouter = require('./tourGuides')
const guidesRouter = require('./guides')
const safetyAlertsRouter = require('./safetyAlerts')
const scrapbooksRouter = require('./scrapbooks')
const postsRouter = require('./posts')
const storiesRouter = require('./stories')
const notificationsRouter = require('./notifications')
const messagesRouter = require('./messages')
const searchRouter = require('./search')
const blocksRouter = require('./blocks')
const reportsRouter = require('./reports')
const feedbackRouter = require('./feedback')
const adminRouter = require('./admin')
const wishlistsRouter = require('./wishlists')

const CHECK_TIMEOUT_MS = 2000

const checkWithTimeout = async (probe) => {
  let timer

  try {
    await Promise.race([
      Promise.resolve().then(probe),
      new Promise((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('Readiness check timed out')),
          CHECK_TIMEOUT_MS,
        )
      }),
    ])
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/profile', identityVerificationRouter)
router.use('/settings', settingsRouter)
router.use('/destinations', destinationsRouter)
router.use('/trips', tripsRouter)
router.use('/group-trips', groupTripsRouter)
router.use('/tour-guides', tourGuidesRouter)
router.use('/guides', guidesRouter)
router.use('/safety-alerts', safetyAlertsRouter)
router.use('/scrapbooks', scrapbooksRouter)
router.use('/posts', postsRouter)
router.use('/stories', storiesRouter)
router.use('/notifications', notificationsRouter)
router.use('/messages', messagesRouter)
router.use('/search', searchRouter)
router.use('/blocks', blocksRouter)
router.use('/reports', reportsRouter)
router.use('/feedback', feedbackRouter)
router.use('/admin', adminRouter)
router.use('/wishlists', wishlistsRouter)

// Liveness: the process is up. This must not depend on PostgreSQL or Redis.
router.get('/health', (req, res) => {
  res.set('Cache-Control', 'no-store').status(200).json({
    status: 'ok',
    service: 'tafera-api',
  })
})

// Readiness: both dependencies must be reachable before accepting traffic.
router.get('/ready', async (req, res) => {
  const [databaseReady, redisReady] = await Promise.all([
    checkWithTimeout(() => sequelize.authenticate()),
    checkWithTimeout(() => client.ping()),
  ])

  const ready = databaseReady && redisReady

  res
    .set('Cache-Control', 'no-store')
    .status(ready ? 200 : 503)
    .json({
      status: ready ? 'ready' : 'not_ready',
      checks: {
        database: databaseReady ? 'ok' : 'unavailable',
        redis: redisReady ? 'ok' : 'unavailable',
      },
    })
})

module.exports = router
