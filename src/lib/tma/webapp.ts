/**
 * Telegram Web Apps SDK helpers
 * Uses runtime getters so values are always read after the Telegram script loads.
 */

export interface TelegramUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  language_code?: string
  is_premium?: boolean
  photo_url?: string
  allows_write_to_pm?: boolean
}

export interface TelegramWebApp {
  initData: string
  initDataUnsafe: {
    query_id?: string
    user?: TelegramUser
    start_param?: string
  }
  version: string
  platform: string
  colorScheme: 'light' | 'dark'
  themeParams: {
    bg_color?: string
    secondary_bg_color?: string
    text_color?: string
    hint_color?: string
    link_color?: string
    button_color?: string
    button_text_color?: string
    header_bg_color?: string
  }
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void
    selectionChanged: () => void
  }
  expand: () => void
  ready: () => void
  close: () => void
  openLink: (url: string) => void
  setHeaderColor?: (color: string) => void
  setBackgroundColor?: (color: string) => void
  onEvent: (eventType: string, eventHandler: () => void) => void
  offEvent: (eventType: string, eventHandler: () => void) => void
}

declare global {
  interface Window {
    Telegram?: {
      WebApp: TelegramWebApp
    }
  }
}

export function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined
  return window.Telegram?.WebApp
}

export function getInitData(): string {
  return getWebApp()?.initData || ''
}

export function getTelegramUser(): TelegramUser | undefined {
  return getWebApp()?.initDataUnsafe?.user
}

export function isTelegramWebApp(): boolean {
  return !!getWebApp()?.initData
}

export function hapticTap() {
  try {
    getWebApp()?.HapticFeedback?.impactOccurred('light')
  } catch {
    // Unsupported in older clients
  }
}

export function hapticNotify(type: 'success' | 'error' | 'warning') {
  try {
    getWebApp()?.HapticFeedback?.notificationOccurred(type)
  } catch {
    // Unsupported in older clients
  }
}

export function getThemeColors() {
  const wa = getWebApp()
  return {
    bg: wa?.themeParams?.bg_color || '#ffffff',
    secondaryBg: wa?.themeParams?.secondary_bg_color || '#f4f4f5',
    text: wa?.themeParams?.text_color || '#111827',
    hint: wa?.themeParams?.hint_color || '#6b7280',
    link: wa?.themeParams?.link_color || '#2563eb',
    button: wa?.themeParams?.button_color || '#2563eb',
    buttonText: wa?.themeParams?.button_text_color || '#ffffff',
  }
}
