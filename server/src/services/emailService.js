'use strict'

const env = require('../config/env')
const EMAIL_VERIFICATION = require('../config/emailVerification')
const { EmailDeliveryUnavailableError } = require('../utils/emailErrors')
const { createBrevoTransport } = require('./brevoTransport')

const MESSAGE_PREVIEW_MAX_LENGTH = 140

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const truncateMessagePreview = (value, maxLength = MESSAGE_PREVIEW_MAX_LENGTH) => {
  const collapsed = String(value ?? '').replace(/\s+/g, ' ').trim()
  if (!collapsed) return ''
  if (collapsed.length <= maxLength) return collapsed
  return `${collapsed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`
}

const buildVerificationUrl = ({
  token,
  clientUrl = env.CLIENT_URL,
  path = EMAIL_VERIFICATION.frontendPath,
}) => {
  const base = clientUrl.replace(/\/+$/, '')
  return `${base}${path}?token=${encodeURIComponent(token)}`
}

const buildInboxUrl = ({ conversationId = null, clientUrl = env.CLIENT_URL } = {}) => {
  const base = String(clientUrl || env.CLIENT_URL).replace(/\/+$/, '')
  if (!conversationId) return `${base}/inbox`
  return `${base}/inbox?conversation=${encodeURIComponent(conversationId)}`
}

const buildSettingsNotificationsUrl = ({ clientUrl = env.CLIENT_URL } = {}) => {
  const base = String(clientUrl || env.CLIENT_URL).replace(/\/+$/, '')
  return `${base}/settings#notifications`
}

// Delivery is deliberately provider-independent. A transport is any object
// with an async send({ to, subject, text, html }) method. When both
// BREVO_API_KEY and EMAIL_FROM are configured, a Brevo transport is used.
// Otherwise the default transport is absent and email delivery is reported
// as unconfigured rather than silently pretending to deliver mail.
let brevoTransport = null
if (env.BREVO_API_KEY && env.EMAIL_FROM) {
  try {
    brevoTransport = createBrevoTransport({
      apiKey: env.BREVO_API_KEY,
      from: env.EMAIL_FROM,
    })
  } catch {
    // Brevo could not be initialised; stay unconfigured rather than
    // failing to start.
    brevoTransport = null
  }
}

const createEmailService = ({
  transport = brevoTransport,
  clientUrl = env.CLIENT_URL,
} = {}) => {
  const isConfigured = () =>
    Boolean(transport) && typeof transport.send === 'function'

  const sendVerificationEmail = async ({ user, token }) => {
    if (!isConfigured()) {
      throw new EmailDeliveryUnavailableError()
    }

    const verificationUrl = buildVerificationUrl({ token, clientUrl })

    try {
      await transport.send({
        to: user.email,
        subject: 'Verify your Tafera email address',
        text: [
          'Verify your Tafera email address by opening this link:',
          '',
          verificationUrl,
          '',
          'If you did not create a Tafera account, you can ignore this email.',
        ].join('\n'),
        html: [
          '<p>Verify your Tafera email address by opening this link:</p>',
          `<p><a href="${verificationUrl}">Verify email</a></p>`,
          '<p>If you did not create a Tafera account, you can ignore this email.</p>',
        ].join(''),
      })
    } catch {
      // Provider errors can contain addresses, URLs or credentials. Replace
      // them with an opaque, safe error.
      throw new EmailDeliveryUnavailableError()
    }
  }

  const sendMessageAlertEmail = async ({
    recipient,
    sender,
    preview,
    conversationId = null,
    kind = 'reply',
  }) => {
    if (!isConfigured() || !recipient?.email) {
      return { sent: false, reason: 'unconfigured' }
    }

    const senderName = String(sender?.fullName || 'A Tafera traveller').trim() || 'A Tafera traveller'
    const recipientFirstName =
      String(recipient?.fullName || '').trim().split(/\s+/)[0] || 'Traveller'
    const isRequest = kind === 'request'
    const safeSnippet = truncateMessagePreview(preview, MESSAGE_PREVIEW_MAX_LENGTH)
    const inboxUrl = buildInboxUrl({ conversationId, clientUrl })
    const settingsUrl = buildSettingsNotificationsUrl({ clientUrl })

    const subject = isRequest
      ? `${senderName} sent you a message request on Tafera`
      : `New message from ${senderName} on Tafera`

    const heading = isRequest
      ? `${senderName} sent you a message request`
      : `New message from ${senderName}`

    const intro = isRequest
      ? `Hi ${recipientFirstName}, ${senderName} wants to connect with you on Tafera.`
      : `Hi ${recipientFirstName}, you have an unread reply from ${senderName} on Tafera.`

    const ctaLabel = isRequest ? 'Review message request' : 'Open Inbox'

    const text = [
      intro,
      '',
      safeSnippet ? `"${safeSnippet}"` : '',
      '',
      `${ctaLabel}: ${inboxUrl}`,
      '',
      `You can turn off offline message email alerts anytime in Settings: ${settingsUrl}`,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n')

    const escapedHeading = escapeHtml(heading)
    const escapedIntro = escapeHtml(intro)
    const escapedSnippet = escapeHtml(safeSnippet)
    const escapedInboxUrl = escapeHtml(inboxUrl)
    const escapedSettingsUrl = escapeHtml(settingsUrl)
    const escapedCta = escapeHtml(ctaLabel)

    const html = [
      '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #1c1917; line-height: 1.6;">',
      '<p style="font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f766e; margin-bottom: 8px;">Tafera</p>',
      `<h2 style="font-size: 20px; margin: 0 0 12px 0; color: #1c1917;">${escapedHeading}</h2>`,
      `<p style="margin: 0 0 16px 0; color: #44403c;">${escapedIntro}</p>`,
      escapedSnippet
        ? `<blockquote style="margin: 0 0 20px 0; padding: 12px 16px; border-left: 3px solid #0f766e; background: #f5f5f4; color: #292524; border-radius: 0 8px 8px 0;">&ldquo;${escapedSnippet}&rdquo;</blockquote>`
        : '',
      `<p style="margin: 0 0 24px 0;"><a href="${escapedInboxUrl}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; padding: 10px 18px; border-radius: 8px;">${escapedCta}</a></p>`,
      `<p style="font-size: 12px; color: #78716c; border-top: 1px solid #e7e5e4; padding-top: 14px; margin: 0;">You received this email because you were away from Tafera. You can turn off offline message alerts anytime in <a href="${escapedSettingsUrl}" style="color: #0f766e;">Settings</a>.</p>`,
      '</div>',
    ].join('')

    await transport.send({
      to: recipient.email,
      subject,
      text,
      html,
    })

    return { sent: true }
  }

  return {
    isConfigured,
    sendVerificationEmail,
    sendMessageAlertEmail,
  }
}

const emailService = createEmailService()

module.exports = {
  MESSAGE_PREVIEW_MAX_LENGTH,
  buildInboxUrl,
  buildSettingsNotificationsUrl,
  buildVerificationUrl,
  createEmailService,
  emailService,
  escapeHtml,
  truncateMessagePreview,
}
