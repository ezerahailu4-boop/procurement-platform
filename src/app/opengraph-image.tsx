import { ImageResponse } from 'next/og'

export const alt = 'TAF Procurement Platform — Verified B2B Procurement'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #14100d 0%, #1d1510 55%, #2b180d 100%)',
          color: '#f5f2ed',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          position: 'relative',
        }}
      >
        {/* Top TAF Tricolor Stripe */}
        <div style={{ display: 'flex', width: '100%', height: 10 }}>
          <div style={{ flex: 24, background: '#15803d' }} />
          <div style={{ flex: 24, background: '#d99e08' }} />
          <div style={{ flex: 22, background: '#b91c1c' }} />
          <div style={{ flex: 30, background: '#e65a0e' }} />
        </div>

        {/* Main Content */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: '56px 76px',
            gap: 24,
            flex: 1,
            justifyContent: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 60,
                height: 60,
                borderRadius: 16,
                background: '#e65a0e',
                color: '#ffffff',
                fontSize: 26,
                fontWeight: 800,
              }}
            >
              TAF
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>
                <span style={{ color: '#ffffff' }}>TAF</span>
                <span style={{ color: '#f97316', marginLeft: 8 }}>Procurement</span>
              </div>
              <div style={{ fontSize: 15, color: '#a8a098', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
                Verified B2B Trade Platform
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 60,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              maxWidth: 960,
            }}
          >
            <span>Procurement built for</span>
            <span style={{ color: '#f97316' }}>real trade teams.</span>
          </div>

          <div style={{ fontSize: 24, color: '#d6d0c9', maxWidth: 860, lineHeight: 1.4 }}>
            Verified buyers &amp; suppliers · Product catalogs · PIN-signed RFQs · Sealed quotations &amp; Telegram alerts
          </div>
        </div>

        {/* Footer Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '24px 76px',
            borderTop: '1px solid rgba(255,255,255,0.12)',
            fontSize: 18,
            color: '#a8a098',
          }}
        >
          <span>TIN &amp; Trade Licence Verified</span>
          <span style={{ color: '#fdba74', fontWeight: 700 }}>@tafprocurementbot</span>
        </div>
      </div>
    ),
    { ...size }
  )
}
