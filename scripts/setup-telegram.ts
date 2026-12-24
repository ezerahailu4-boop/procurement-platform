import { getBot } from '@/lib/telegram'

async function main() {
  const bot = getBot()
  const token = process.env.TELEGRAM_BOT_TOKEN
  const webhookUrl = process.env.TELEGRAM_WEBHOOK_URL
  const secret = process.env.TELEGRAM_BOT_SECRET
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'

  if (!token) {
    console.error('❌ TELEGRAM_BOT_TOKEN not set')
    process.exit(1)
  }

  if (!webhookUrl) {
    console.error('❌ TELEGRAM_WEBHOOK_URL not set')
    process.exit(1)
  }

  try {
    // Set bot commands
    await bot.telegram.setMyCommands([
      { command: 'start', description: 'Start the bot and open Mini App' },
      { command: 'link', description: 'Link your Telegram to your account' },
      { command: 'status', description: 'Check your linking status' },
      { command: 'unlink', description: 'Disconnect your Telegram account' },
      { command: 'help', description: 'Show help message' },
      { command: 'app', description: 'Open Procurement Mini App' },
    ])
    console.log('✅ Bot commands set')

    // Set menu button to open Mini App
    await bot.telegram.setChatMenuButton({
      menuButton: {
        type: 'web_app',
        text: 'Procurement App',
        web_app: { url: `${appUrl}/tma` },
      },
    })
    console.log('✅ Menu button set to open Mini App')

    // Delete any existing webhook
    await bot.telegram.deleteWebhook()
    console.log('✅ Old webhook deleted')

    // Set the new webhook
    await bot.telegram.setWebhook(webhookUrl, {
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
    })
    console.log(`✅ Webhook set: ${webhookUrl}`)

    // Get webhook info to verify
    const info = await bot.telegram.getWebhookInfo()
    console.log(`✅ Webhook info: ${info.url} | pending: ${info.pending_update_count}`)

    // Get bot info
    const me = await bot.telegram.getMe()
    console.log(`✅ Bot: @${me.username} (${me.first_name})`)

    console.log('\n🎉 Telegram bot setup complete!')
    console.log(`📱 Mini App URL: ${appUrl}/tma`)
    console.log(`🤖 Bot: @${me.username}`)
    process.exit(0)
  } catch (error) {
    console.error('❌ Setup failed:', error)
    process.exit(1)
  }
}

main()
