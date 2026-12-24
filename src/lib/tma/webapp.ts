/**
 * Telegram Web Apps SDK integration
 * Provides type-safe access to Telegram's Web App API
 */

// Telegram Web App types
export interface TelegramUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  language_code?: string
  is_premium?: boolean
  allows_write_to_pm?: boolean
}

export interface TelegramWebApp {
  initData: string
  initDataUnsafe: {
    query_id?: string
    user?: TelegramUser
    chat?: {
      id: number
      type: string
      title?: string
      username?: string
      first_name?: string
      last_name?: string
    }
    start_param?: string
    can_send_after?: boolean
  }
  version: string
  platform: string
  colorScheme: 'light' | 'dark'
  themeParams: {
    bg_color?: string
    text_color?: string
    hint_color?: string
    link_color?: string
    button_color?: string
    button_text_color?: string
  }
  isExpanded: boolean
  isClosingConfirmationEnabled: boolean

  // Methods
  expand: () => void
  collapse: () => void
  ready: () => void
  close: () => void
  sendData: (data: string) => void
  switchInlineQuery: (query: string, choose_chat_types?: string[]) => void
  openLink: (url: string) => void
  openTelegramLink: (url: string) => void
  showAlert: (message: string) => void
  showConfirm: (message: string, callback?: (confirmed: boolean) => void) => void
  showPopup: (params: {
    title?: string
    message?: string
    buttons?: Array<{
      type?: 'default' | 'ok' | 'close' | 'cancel' | 'destructive'
      text?: string
      data?: string
    }>
  }, callback?: (button_id: string) => void) => void
  showScanQrPopup: (params: {
    text?: string
    type?: 'text' | 'qr'
  }, callback?: (data: string | null) => void) => void
  closeScanQrPopup: () => void
  enableClosingConfirmation: () => void
  disableClosingConfirmation: () => void
  adjustMainButton: () => void
  setHeaderColor: (color: string) => void
  setBackgroundColor: (color: string) => void
  showBackButton: () => void
  hideBackButton: () => void

  // Main Button
  MainButton: {
    text: string
    color: string
    textColor: string
    isVisible: boolean
    isActive: boolean
    isProgressVisible: boolean
    setText: (text: string) => void
    setColor: (color: string) => void
    setTextColor: (color: string) => void
    show: () => void
    hide: () => void
    enable: () => void
    disable: () => void
    showProgress: (leaveText?: boolean) => void
    hideProgress: (leaveText?: boolean) => void
    onClick: (fn: () => void) => void
    offClick: (fn: () => void) => void
  }

  // Back Button
  BackButton: {
    isVisible: boolean
    show: () => void
    hide: () => void
    onClick: (fn: () => void) => void
    offClick: (fn: () => void) => void
  }

  // Settings Button
  SettingsButton: {
    isVisible: boolean
    show: () => void
    hide: () => void
    onClick: (fn: () => void) => void
    offClick: (fn: () => void) => void
  }

  onEvent: (eventType: string, eventHandler: Function) => void
  offEvent: (eventType: string, eventHandler: Function) => void
}

// Global WebApp reference
declare global {
  interface Window {
    Telegram?: {
      WebApp: TelegramWebApp
    }
    tg?: TelegramWebApp
  }
}

export const WebApp: TelegramWebApp | undefined =
  typeof window !== 'undefined' ? (window as any).Telegram?.WebApp : undefined

export const initData: string = WebApp?.initData || ''
export const initDataUnsafe: TelegramWebApp['initDataUnsafe'] =
  WebApp?.initDataUnsafe || {}
export const user: TelegramUser | undefined = initDataUnsafe.user

export const isTelegram = typeof window !== 'undefined' && !!window.Telegram?.WebApp

export function getThemeColor(key: keyof TelegramWebApp['themeParams'], fallback: string): string {
  return WebApp?.themeParams?.[key] || fallback
}

export function getThemeColors() {
  if (!WebApp) {
    return {
      bg: '#ffffff',
      text: '#111827',
      hint: '#6b7280',
      link: '#2563eb',
      button: '#2563eb',
      buttonText: '#ffffff',
    }
  }
  return {
    bg: WebApp.themeParams.bg_color || '#ffffff',
    text: WebApp.themeParams.text_color || '#111827',
    hint: WebApp.themeParams.hint_color || '#6b7280',
    link: WebApp.themeParams.link_color || '#2563eb',
    button: WebApp.themeParams.button_color || '#2563eb',
    buttonText: WebApp.themeParams.button_text_color || '#ffffff',
  }
}
