"use client"

import Script from 'next/script'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { WebApp, user, initData, isTelegram, getThemeColors, TelegramUser } from '@/lib/tma/webapp'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  Mail,
  Phone,
  Bell,
  LogOut,
  ArrowRight,
  User as UserIcon,
  LogIn,
} from 'lucide-react'

const THEME = getThemeColors()

export default function TMAPage() {
  const router = useRouter()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [isReady, setIsReady] = useState(false)
  const [userData, setUserData] = useState<TelegramUser | null>(null)
  const [platformUser, setPlatformUser] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (WebApp) {
      WebApp.ready()
      WebApp.expand()
      setTheme(WebApp.colorScheme === 'dark' ? 'dark' : 'light')
      setUserData(user || null)
      setIsReady(true)

      WebApp.onEvent('themeChanged', () => {
        if (WebApp) setTheme(WebApp.colorScheme === 'dark' ? 'dark' : 'light')
      })
    } else {
      setIsReady(true)
    }
  }, [])

  useEffect(() => {
    if (!isReady) return
    checkPlatformUser()
  }, [isReady])

  const checkPlatformUser = async () => {
    if (!userData) return
    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': initData,
          'X-Telegram-User-Id': String(userData.id),
        },
      })
      if (res.ok) {
        const data = await res.json()
        setPlatformUser(data.user)
      }
    } catch {
      // User not linked yet
    }
  }

  const handleLogin = async () => {
    if (!isReady || !WebApp) return
    WebApp.openLink(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/auth/login`)
  }

  const handleRegister = async () => {
    if (!isReady || !WebApp) return
    WebApp.openLink(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/auth/register`)
  }

  const handleLinkTelegram = async () => {
    if (!isReady || !WebApp) return
    WebApp.openLink(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/telegram-link`)
  }

  const handleLogout = async () => {
    setLoading(true)
    try {
      await fetch('/api/auth/login', { method: 'DELETE' })
      setPlatformUser(null)
      router.push('/tma')
    } catch {
      setLoading(false)
    }
  }

  const handleBack = () => {
    if (WebApp) WebApp.close()
  }

  if (!isReady) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#ffffff]">
        <div className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  const isDark = theme === 'dark'
  const bgColor = isDark ? '#0f172a' : '#ffffff'
  const textColor = isDark ? '#f8fafc' : '#111827'
  const mutedColor = isDark ? '#94a3b8' : '#6b7280'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'

  return (
    <div
      style={{
        backgroundColor: bgColor,
        color: textColor,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        height: '100vh',
        width: '100%',
        margin: 0,
        padding: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />

      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
          backgroundColor: bgColor,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 32,
              height: 32,
              background: THEME.button || '#2563eb',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={16} color="#ffffff" />
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: textColor }}>
            Procurement
          </div>
        </div>
        <button
          onClick={handleBack}
          style={{
            background: 'transparent',
            border: 'none',
            color: mutedColor,
            cursor: 'pointer',
            padding: 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowRight size={18} style={{ transform: 'rotate(180deg)' }}/>
        </button>
      </div>

      {/* Content */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 16,
        }}
      >
        {!platformUser ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Welcome Card */}
            <Card
              style={{
                backgroundColor: cardBg,
                border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
                borderRadius: 12,
                padding: 16,
              }}
            >
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    background: isDark ? '#1e293b' : '#f1f5f9',
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px',
                  }}
                >
                  <Phone size={24} color={THEME.button || '#2563eb'} />
                </div>
                <h1
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: textColor,
                    margin: '0 0 8px 0',
                  }}
                >
                  Welcome to Procurement
                </h1>
                <p
                  style={{
                    fontSize: 14,
                    color: mutedColor,
                    margin: '0',
                    lineHeight: 1.5,
                  }}
                >
                  Connect your Telegram to your company account and manage procurement on the go.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {userData ? (
                  <>
                    <button
                      onClick={handleLinkTelegram}
                      style={{
                        width: '100%',
                        padding: 12,
                        background: THEME.button || '#2563eb',
                        color: THEME.buttonText || '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <Phone size={16} />
                      Link Telegram Account
                    </button>
                    <p
                      style={{
                        fontSize: 12,
                        color: mutedColor,
                        textAlign: 'center',
                        margin: '0',
                      }}
                    >
                      Your Telegram ID: {userData.id}
                    </p>
                  </>
                ) : (
                  <>
                    <button
                      onClick={handleLogin}
                      style={{
                        width: '100%',
                        padding: 12,
                        background: THEME.button || '#2563eb',
                        color: THEME.buttonText || '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <LogIn size={16} />
                      Sign In
                    </button>
                    <Separator
                      style={{
                        margin: '8px 0',
                        borderColor: isDark ? '#334155' : '#e5e7eb',
                      }}
                    />
                    <button
                      onClick={handleRegister}
                      style={{
                        width: '100%',
                        padding: 12,
                        background: 'transparent',
                        color: THEME.button || '#2563eb',
                        border: `1px solid ${THEME.button || '#2563eb'}`,
                        borderRadius: 8,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <UserIcon size={16} />
                      Register Company
                    </button>
                  </>
                )}
              </div>
            </Card>

            {/* Quick Info */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
              }}
            >
              <InfoCard
                title="Total Users"
                value="—"
                icon={<Users size={20} color={mutedColor} />}
              />
              <InfoCard
                title="Companies"
                value="—"
                icon={<Building2 size={20} color={mutedColor} />}
              />
            </div>

            {/* Features */}
            <div style={{ marginTop: 20 }}>
              <h3
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: textColor,
                  marginBottom: 12,
                }}
              >
                Features
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <FeatureItem
                  icon={<ShieldCheck size={16} color={THEME.button || '#2563eb'} />}
                  title="Company Verification"
                  desc="Register and verify your company"
                />
                <FeatureItem
                  icon={<Users size={16} color={THEME.button || '#2563eb'} />}
                  title="User Management"
                  desc="Invite and manage team members"
                />
                <FeatureItem
                  icon={<Mail size={16} color={THEME.button || '#2563eb'} />}
                  title="Telegram Notifications"
                  desc="Receive alerts via Telegram bot"
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* User Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: 16,
                backgroundColor: cardBg,
                borderRadius: 12,
                border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  background: THEME.button || '#2563eb',
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <UserIcon size={20} color="#ffffff" />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: textColor,
                  }}
                >
                  {platformUser.fullName || userData?.first_name || 'User'}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: mutedColor,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      background: isDark ? '#1e293b' : '#f1f5f9',
                      color: textColor,
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 500,
                    }}
                  >
                    {platformUser.role || 'Member'}
                  </span>
                  {platformUser.telegramLinked && (
                    <span
                      style={{
                        color: '#10b981',
                        fontSize: 11,
                      }}
                    >
                      ✓ Telegram Linked
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={handleLogout}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: mutedColor,
                  cursor: 'pointer',
                  padding: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LogOut size={18} />
              </button>
            </div>

            {/* Stats */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
              }}
            >
              <StatCard
                title="Active Users"
                value={platformUser.activeUsers || 0}
                icon={<Users size={18} color={THEME.button || '#2563eb'} />}
              />
              <StatCard
                title="Telegram"
                value={platformUser.telegramLinked ? 'Linked' : 'Not Linked'}
                icon={
                  <Phone
                    size={18}
                    color={platformUser.telegramLinked ? '#10b981' : '#94a3b8'}
                  />
                }
              />
            </div>

            {/* Menu */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <MenuItem
                icon={<LayoutDashboard size={18} color={THEME.button || '#2563eb'} />}
                title="Dashboard"
                onClick={() => router.push('/dashboard')}
              />
              <MenuItem
                icon={<Users size={18} color={THEME.button || '#2563eb'} />}
                title="Team Members"
                onClick={() => router.push('/users')}
              />
              <MenuItem
                icon={<Building2 size={18} color={THEME.button || '#2563eb'} />}
                title="Company Info"
                onClick={() => router.push('/companies')}
              />
              {platformUser.companyId && (
                <MenuItem
                  icon={<ShieldCheck size={18} color={THEME.button || '#2563eb'} />}
                  title="Supplier Profile"
                  onClick={() => router.push('/supplier')}
                />
              )}
              <MenuItem
                icon={<Bell size={18} color={THEME.button || '#2563eb'} />}
                title="Notifications"
                onClick={() => router.push('/notifications')}
              />
              <MenuItem
                icon={<Phone size={18} color={THEME.button || '#2563eb'} />}
                title="Link Telegram"
                onClick={handleLinkTelegram}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom hint */}
      <div
        style={{
          padding: '12px 16px',
          borderTop: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
          backgroundColor: bgColor,
          fontSize: 11,
          color: mutedColor,
          textAlign: 'center',
        }}
      >
        Procurement Platform • Telegram Mini App
      </div>
    </div>
  )
}

function InfoCard({
  title,
  value,
  icon,
}: {
  title: string
  value: string | number
  icon: React.ReactNode
}) {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  const textColor = isDark ? '#f8fafc' : '#111827'
  const mutedColor = isDark ? '#94a3b8' : '#6b7280'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'

  return (
    <div
      style={{
        backgroundColor: cardBg,
        border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
        borderRadius: 10,
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div
        style={{
          width: 32,
          height: 32,
          background: isDark ? '#334155' : '#e5e7eb',
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <div
        style={{
          fontSize: 16,
          fontWeight: 700,
          color: textColor,
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: 11,
          color: mutedColor,
          fontWeight: 500,
        }}
      >
        {title}
      </div>
    </div>
  )
}

function FeatureItem({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode
  title: string
  desc: string
}) {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  const textColor = isDark ? '#f8fafc' : '#111827'
  const mutedColor = isDark ? '#94a3b8' : '#6b7280'

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 8,
        cursor: 'pointer',
      }}
    >
      {icon}
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: textColor,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 11,
            color: mutedColor,
            marginTop: 2,
          }}
        >
          {desc}
        </div>
      </div>
      <ArrowRight size={14} color={mutedColor} />
    </div>
  )
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string
  value: string | number
  icon: React.ReactNode
}) {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  const textColor = isDark ? '#f8fafc' : '#111827'
  const mutedColor = isDark ? '#94a3b8' : '#6b7280'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'

  return (
    <div
      style={{
        backgroundColor: cardBg,
        border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
        borderRadius: 10,
        padding: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          background: isDark ? '#334155' : '#e5e7eb',
          borderRadius: 9,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <div>
        <div
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: textColor,
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 11,
            color: mutedColor,
            fontWeight: 500,
          }}
        >
          {title}
        </div>
      </div>
    </div>
  )
}

function MenuItem({
  icon,
  title,
  onClick,
}: {
  icon: React.ReactNode
  title: string
  onClick: () => void
}) {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  const textColor = isDark ? '#f8fafc' : '#111827'
  const mutedColor = isDark ? '#94a3b8' : '#6b7280'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'

  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        padding: 12,
        backgroundColor: cardBg,
        border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
        borderRadius: 10,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <div
        style={{
          width: 32,
          height: 32,
          background: isDark ? '#334155' : '#e5e7eb',
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <div
        style={{
          fontSize: 14,
          fontWeight: 500,
          color: textColor,
        }}
      >
        {title}
      </div>
      <ArrowRight size={14} color={mutedColor} />
    </button>
  )
}
