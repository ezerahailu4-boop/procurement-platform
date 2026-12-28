"use client"

import { useEffect, useRef, useState } from 'react'
import type * as ThreeNS from 'three'

const TW = 1400
const TH = 1660
const SW = 2.42
const SH = SW * (TH / TW)

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawTafPaperCard(
  ctx: CanvasRenderingContext2D,
  isDark: boolean,
  logoImg: HTMLImageElement | null
) {
  ctx.clearRect(0, 0, TW, TH)

  ctx.save()
  rr(ctx, 18, 18, TW - 36, TH - 36, 48)
  ctx.clip()

  // Card surface (translucent paper-glass feel matched to site theme)
  const bgGrad = ctx.createLinearGradient(0, 0, TW, TH)
  if (isDark) {
    bgGrad.addColorStop(0, 'rgba(28, 24, 21, 0.96)')
    bgGrad.addColorStop(0.55, 'rgba(22, 19, 17, 0.95)')
    bgGrad.addColorStop(1, 'rgba(18, 15, 13, 0.97)')
  } else {
    bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.97)')
    bgGrad.addColorStop(0.55, 'rgba(253, 251, 248, 0.96)')
    bgGrad.addColorStop(1, 'rgba(249, 245, 239, 0.97)')
  }
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, TW, TH)

  // Subtle paper sheen highlight
  const sheen = ctx.createRadialGradient(TW * 0.25, TH * 0.14, 40, TW * 0.25, TH * 0.14, TW * 0.9)
  sheen.addColorStop(0, isDark ? 'rgba(230,90,14,0.08)' : 'rgba(255,255,255,0.65)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, TW, TH)

  const ink = isDark ? '#f5f2ed' : '#1f1b18'
  const muted = isDark ? '#a8a098' : '#6c635b'
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(31,27,24,0.10)'
  const softBg = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(245,241,235,0.72)'
  const orange = '#e65a0e'
  const green = '#15803d'
  const fontDisplay = '"Plus Jakarta Sans", "Inter", system-ui, sans-serif'
  const fontBody = '"Inter", system-ui, sans-serif'

  // Signature TAF tricolor bar
  const stripeSegs: [number, string][] = [
    [0.24, '#15803d'],
    [0.24, '#d99e08'],
    [0.22, '#b91c1c'],
    [0.30, '#e65a0e'],
  ]
  let sx = 18
  for (const [frac, color] of stripeSegs) {
    const sw = (TW - 36) * frac
    ctx.fillStyle = color
    ctx.fillRect(sx, 18, sw + 1, 14)
    sx += sw
  }

  // Header
  const padX = 88
  if (logoImg) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(padX + 58, 178, 58, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(230,90,14,0.28)'
    ctx.stroke()
    ctx.clip()
    ctx.drawImage(logoImg, padX + 4, 124, 108, 108)
    ctx.restore()
  } else {
    ctx.fillStyle = orange
    ctx.beginPath()
    ctx.arc(padX + 54, 178, 52, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 36px ${fontDisplay}`
    ctx.fillText('TAF', padX + 20, 191)
  }

  ctx.fillStyle = ink
  ctx.font = `800 48px ${fontDisplay}`
  ctx.fillText('TAF', padX + 142, 168)
  const tafW = ctx.measureText('TAF ').width
  ctx.fillStyle = orange
  ctx.fillText('Procurement', padX + 142 + tafW, 168)

  ctx.fillStyle = muted
  ctx.font = `600 24px ${fontBody}`
  ctx.fillText('VERIFIED WORKSPACE', padX + 144, 206)

  // ACTIVE pill
  const pillW = 228
  const pillH = 66
  const pillX = TW - padX - pillW
  const pillY = 144
  rr(ctx, pillX, pillY, pillW, pillH, 16)
  ctx.fillStyle = isDark ? 'rgba(21,128,61,0.18)' : 'rgba(21,128,61,0.10)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(21,128,61,0.35)'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(pillX + 42, pillY + pillH / 2, 10, 0, Math.PI * 2)
  ctx.fillStyle = green
  ctx.fill()
  ctx.fillStyle = isDark ? '#4ade80' : green
  ctx.font = `700 26px ${fontBody}`
  ctx.fillText('ACTIVE', pillX + 68, pillY + 42)

  // Divider
  ctx.strokeStyle = border
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(18, 290)
  ctx.lineTo(TW - 18, 290)
  ctx.stroke()

  // Approval chain header + rail
  ctx.fillStyle = muted
  ctx.font = `700 26px ${fontBody}`
  ctx.fillText('APPROVAL CHAIN', padX, 378)
  ctx.fillStyle = orange
  ctx.textAlign = 'right'
  ctx.fillText('LIVE WORKFLOW', TW - padX, 378)
  ctx.textAlign = 'left'

  rr(ctx, padX, 412, TW - padX * 2, 5, 3)
  ctx.fillStyle = border
  ctx.fill()
  const railGrad = ctx.createLinearGradient(padX, 0, padX + 520, 0)
  railGrad.addColorStop(0, 'rgba(230,90,14,0)')
  railGrad.addColorStop(0.5, orange)
  railGrad.addColorStop(1, 'rgba(230,90,14,0)')
  ctx.fillStyle = railGrad
  ctx.fillRect(padX + 260, 412, 520, 5)

  // 3 step cards
  const gap = 28
  const cardW = (TW - padX * 2 - gap * 2) / 3
  const stepRoles = [
    { step: 'STEP 01', role: 'Purchaser', active: false },
    { step: 'STEP 02', role: 'Signer', active: true },
    { step: 'STEP 03', role: 'Selector', active: false },
  ]
  stepRoles.forEach((item, idx) => {
    const cx = padX + idx * (cardW + gap)
    const cy = 456
    const ch = 152
    rr(ctx, cx, cy, cardW, ch, 22)
    ctx.fillStyle = item.active
      ? isDark
        ? 'rgba(230,90,14,0.12)'
        : 'rgba(230,90,14,0.06)'
      : softBg
    ctx.fill()
    ctx.strokeStyle = item.active ? 'rgba(230,90,14,0.45)' : border
    ctx.lineWidth = item.active ? 3 : 2
    ctx.stroke()

    ctx.fillStyle = orange
    ctx.font = `700 22px ${fontBody}`
    ctx.fillText(item.step, cx + 34, cy + 58)
    ctx.fillStyle = ink
    ctx.font = `700 34px ${fontDisplay}`
    ctx.fillText(item.role, cx + 34, cy + 108)
  })

  // Compliance checklist
  ctx.strokeStyle = border
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(padX, 682)
  ctx.lineTo(TW - padX, 682)
  ctx.stroke()

  ctx.fillStyle = muted
  ctx.font = `700 26px ${fontBody}`
  ctx.fillText('COMPLIANCE CHECKLIST', padX, 764)

  const checks = [
    'Trade licence reviewed & approved',
    'Tax ID (TIN) checked against company record',
    'Personal signatures & PINs encrypted',
  ]
  checks.forEach((line, idx) => {
    const ly = 846 + idx * 96
    // Soft circle
    ctx.beginPath()
    ctx.arc(padX + 24, ly - 10, 24, 0, Math.PI * 2)
    ctx.fillStyle = isDark ? 'rgba(21,128,61,0.22)' : 'rgba(21,128,61,0.14)'
    ctx.fill()
    // Crisp checkmark
    ctx.strokeStyle = isDark ? '#4ade80' : green
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(padX + 14, ly - 10)
    ctx.lineTo(padX + 22, ly - 2)
    ctx.lineTo(padX + 35, ly - 18)
    ctx.stroke()

    ctx.fillStyle = isDark ? 'rgba(245,242,237,0.92)' : 'rgba(31,27,24,0.88)'
    ctx.font = `500 32px ${fontBody}`
    ctx.fillText(line, padX + 74, ly)
  })

  // KPI divider + 3 metrics
  ctx.strokeStyle = border
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(padX, 1146)
  ctx.lineTo(TW - padX, 1146)
  ctx.stroke()

  const metrics = [
    { num: '3', label: 'SIGNING ROLES', color: ink },
    { num: '6', label: 'DIGIT PIN LOCK', color: ink },
    { num: '60', label: 'DAY AUDIT LOG', color: orange },
  ]
  metrics.forEach((m, idx) => {
    const mx = padX + idx * ((TW - padX * 2) / 3)
    ctx.fillStyle = m.color
    ctx.font = `800 58px ${fontDisplay}`
    ctx.fillText(m.num, mx, 1252)
    ctx.fillStyle = muted
    ctx.font = `600 22px ${fontBody}`
    ctx.fillText(m.label, mx, 1296)
  })

  // Deep obsidian Telegram footer strip
  const footY = TH - 210
  const footGrad = ctx.createLinearGradient(0, footY, TW, TH)
  footGrad.addColorStop(0, '#17120e')
  footGrad.addColorStop(0.55, '#1f1610')
  footGrad.addColorStop(1, '#2b180d')
  ctx.fillStyle = footGrad
  ctx.fillRect(18, footY, TW - 36, 210 - 18)

  ctx.fillStyle = '#fdba74'
  ctx.font = `700 24px ${fontBody}`
  ctx.fillText('TELEGRAM BOT CONNECTED', padX, footY + 76)
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 40px ${fontDisplay}`
  ctx.fillText('@tafprocurementbot', padX, footY + 132)

  // Paper-plane icon
  const ix = TW - padX - 46
  const iy = footY + 96
  ctx.strokeStyle = '#fdba74'
  ctx.lineWidth = 4.5
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(ix + 24, iy - 22)
  ctx.lineTo(ix - 24, iy - 2)
  ctx.lineTo(ix - 2, iy + 6)
  ctx.lineTo(ix + 8, iy + 26)
  ctx.closePath()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(ix + 24, iy - 22)
  ctx.lineTo(ix - 2, iy + 6)
  ctx.stroke()

  ctx.restore()

  // Crisp outer edge hairline
  ctx.save()
  rr(ctx, 18, 18, TW - 36, TH - 36, 48)
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(31,27,24,0.14)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()
}

const WAVE_GLSL = `
uniform float uTime, uAmp, uFlutter, uPhase, uFreq, uTwist;
uniform vec2  uSize;

float sAmp(float u, float v){ return uAmp*(0.10 + pow(u,1.35))*(0.50 + 0.64*v); }
float sAmpV(float u){        return uAmp*(0.10 + pow(u,1.35))*0.64; }

float sTheta(float u, float v){
  float a  = sAmp(u,v);
  float ph = uFreq*u + uTwist*v + uTime*0.40 + uPhase;
  return a*sin(ph) + uFlutter*a*0.60*sin(ph*2.35 + uTime*2.0);
}
float sThetaV(float u, float v){
  float a  = sAmp(u,v), da = sAmpV(u);
  float ph = uFreq*u + uTwist*v + uTime*0.40 + uPhase;
  float f  = ph*2.35 + uTime*2.0;
  return da*sin(ph) + a*cos(ph)*uTwist
       + uFlutter*0.60*(da*sin(f) + a*cos(f)*uTwist*2.35);
}
float sYoff(float u, float v){
  float w = 1.0 - 0.55*v;
  return 0.015*uSize.y*sin(2.05*u + uTime*0.47 + uPhase)
       + 0.009*uSize.y*sin(3.35*u - 1.55*v + uTime*0.63 + uPhase)*w;
}
float sYdU(float u, float v){
  float w = 1.0 - 0.55*v;
  return 0.0308*uSize.y*cos(2.05*u + uTime*0.47 + uPhase)
       + 0.0302*uSize.y*cos(3.35*u - 1.55*v + uTime*0.63 + uPhase)*w;
}
float sYdV(float u, float v){
  float ph = 3.35*u - 1.55*v + uTime*0.63 + uPhase;
  return 0.009*uSize.y*(-1.55*cos(ph)*(1.0-0.55*v) - 0.55*sin(ph));
}

void sheetPoint(vec2 q, out vec3 P, out vec3 NN){
  float u = q.x, v = q.y;
  float x=0.0, z=0.0, xe=0.0, ze=0.0, dxv=0.0, dzv=0.0, dxe=0.0, dze=0.0;
  const int NS = 20;
  float h = 1.0/float(NS);
  for(int i=0;i<NS;i++){
    float uu = (float(i)+0.5)*h;
    float w  = clamp((u-(uu-0.5*h))/h, 0.0, 1.0);
    float th = sTheta(uu,v);
    float dt = sThetaV(uu,v);
    float c = cos(th), sn = sin(th);
    xe += c*h;          ze += sn*h;
    dxe += -sn*dt*h;    dze +=  c*dt*h;
    x   += c*h*w;       z   += sn*h*w;
    dxv += -sn*dt*h*w;  dzv +=  c*dt*h*w;
  }
  float W = uSize.x, H = uSize.y;
  float th0 = sTheta(u,v);
  P = vec3((x - xe*0.5)*W, (v-0.5)*H + sYoff(u,v), (z - ze*0.5)*W);
  vec3 Tu = vec3(W*cos(th0), sYdU(u,v), W*sin(th0));
  vec3 Tv = vec3((dxv - dxe*0.5)*W, H + sYdV(u,v), (dzv - dze*0.5)*W);
  NN = normalize(cross(Tu, Tv));
}`

function createEnvTexture(THREE: typeof ThreeNS, isDark: boolean): ThreeNS.CanvasTexture {
  const w = 1024
  const h = 512
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, h)
  if (isDark) {
    g.addColorStop(0, '#3a3531')
    g.addColorStop(0.46, '#1a1715')
    g.addColorStop(1, '#0b0908')
  } else {
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.5, '#f2ede6')
    g.addColorStop(1, '#dfd6cb')
  }
  x.fillStyle = g
  x.fillRect(0, 0, w, h)

  const blob = (cx: number, cy: number, rx: number, ry: number, col: string, a: string) => {
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry))
    rg.addColorStop(0, col.replace('A', a))
    rg.addColorStop(1, col.replace('A', '0'))
    x.save()
    x.translate(cx, cy)
    x.scale(1, ry / rx)
    x.translate(-cx, -cy)
    x.fillStyle = rg
    x.beginPath()
    x.arc(cx, cy, rx, 0, 7)
    x.fill()
    x.restore()
  }
  blob(w * 0.28, h * 0.24, 330, 240, 'rgba(255,250,244,A)', '0.95')
  blob(w * 0.74, h * 0.34, 240, 200, 'rgba(255,190,145,A)', '0.32')
  const t = new THREE.CanvasTexture(c)
  t.mapping = THREE.EquirectangularReflectionMapping
  t.encoding = THREE.sRGBEncoding
  return t
}

export function TafThreeDPaper({ fallback }: { fallback: React.ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [webglReady, setWebglReady] = useState(false)
  const [hintUsed, setHintUsed] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const isDesktop = window.matchMedia?.('(min-width: 1024px)').matches ?? true
    if (reduced || !isDesktop) return

    let cancelled = false
    let cleanup: (() => void) | null = null

    // Lazy-load Three.js only when the desktop 3D scene is actually drawn
    import('three')
      .then((THREE) => {
        if (cancelled) return

    let renderer: ThreeNS.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }

    let disposed = false
    let rafId = 0
    let isVisible = true
    let isDocVisible = !document.hidden

    renderer.outputEncoding = THREE.sRGBEncoding
    renderer.toneMapping = THREE.NoToneMapping

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100)
    camera.position.set(0, 0, 7.6)

    const isDarkNow = () => document.documentElement.classList.contains('dark')
    let currentDark = isDarkNow()

    const pmrem = new THREE.PMREMGenerator(renderer)
    pmrem.compileEquirectangularShader()
    let envRT = pmrem.fromEquirectangular(createEnvTexture(THREE, currentDark))
    scene.environment = envRT.texture

    const key = new THREE.DirectionalLight(0xfff6ec, currentDark ? 1.25 : 0.92)
    key.position.set(-3.2, 2.2, 2.4)
    const fill = new THREE.DirectionalLight(0xffd9be, currentDark ? 0.25 : 0.35)
    fill.position.set(3.4, -1.6, 1.8)
    const rim = new THREE.DirectionalLight(0xffffff, 0.22)
    rim.position.set(1.4, 1.2, -2.5)
    const ambient = new THREE.AmbientLight(0xffffff, currentDark ? 0.42 : 0.72)
    scene.add(key, fill, rim, ambient)

    const touchLight = new THREE.PointLight(0xffe7d6, 0, 7.5, 1.35)
    touchLight.position.set(0, 0, 1.9)
    scene.add(touchLight)

    const certCanvas = document.createElement('canvas')
    certCanvas.width = TW
    certCanvas.height = TH
    const certCtx = certCanvas.getContext('2d')!
    const certTex = new THREE.CanvasTexture(certCanvas)
    certTex.encoding = THREE.sRGBEncoding
    certTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

    let loadedLogo: HTMLImageElement | null = null
    const repaint = () => {
      drawTafPaperCard(certCtx, currentDark, loadedLogo)
      certTex.needsUpdate = true
    }
    repaint()

    const logo = new Image()
    logo.crossOrigin = 'anonymous'
    logo.onload = () => {
      if (disposed) return
      loadedLogo = logo
      repaint()
    }
    logo.src = '/taf-mark.png'

    if (document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (!disposed) repaint()
        })
        .catch(() => {})
    }

    // Subtle arc-length-conserving paper bend (exact ThreeDPaper GLSL math, gentle amplitude for readability)
    const uni = {
      uTime: { value: 0 },
      uAmp: { value: 0.28 },
      uFreq: { value: 4.1 },
      uTwist: { value: 0.95 },
      uSize: { value: new THREE.Vector2(SW, SH) },
      uFlutter: { value: 0.08 },
      uPhase: { value: 0 },
      uRim: { value: currentDark ? 0.48 : 0.20 },
      uRimA: { value: 0.65 },
      uSpecA: { value: 0.08 },
      uRimCol: { value: new THREE.Color(currentDark ? 0xffdfc8 : 0xffffff) },
    }

    const geo = new THREE.PlaneGeometry(SW, SH, 64, 80)
    const mat = new THREE.MeshPhysicalMaterial({
      map: certTex,
      color: new THREE.Color(0xffffff),
      side: THREE.DoubleSide,
      metalness: 0.0,
      roughness: 0.14,
      clearcoat: 0.95,
      clearcoatRoughness: 0.05,
      iridescence: 0.09,
      iridescenceIOR: 1.35,
      iridescenceThicknessRange: [120, 420],
      envMapIntensity: currentDark ? 0.95 : 0.55,
      specularIntensity: 0.85,
      ior: 1.5,
      transparent: true,
      alphaTest: 0.02,
      opacity: 1,
    } as ThreeNS.MeshPhysicalMaterialParameters)

    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + WAVE_GLSL)
        .replace(
          '#include <beginnormal_vertex>',
          `
          vec3 sheetP; vec3 objectNormal;
          sheetPoint(uv, sheetP, objectNormal);
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3( tangent.xyz );
          #endif
        `
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = sheetP;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uRim, uRimA, uSpecA;\nuniform vec3 uRimCol;'
        )
        .replace(
          '#include <alphatest_fragment>',
          'if ( diffuseColor.a / max(opacity,1e-4) < alphaTest ) discard;'
        )
        .replace(
          '#include <output_fragment>',
          `
          float fres = pow(1.0 - clamp(abs(dot(geometry.normal, geometry.viewDir)),0.0,1.0), 3.2);
          outgoingLight += fres * uRim * uRimCol;
          float baseA = diffuseColor.a / max(opacity, 1e-4);
          float outA  = clamp(baseA + fres*uRimA
                            + uSpecA*dot(outgoingLight, vec3(0.3333)), 0.0, 1.0) * opacity;
          gl_FragColor = vec4( outgoingLight, outA );
        `
        )
    }

    const mesh = new THREE.Mesh(geo, mat)
    const group = new THREE.Group()
    group.add(mesh)
    scene.add(group)

    // Soft depth shadow halo behind the sheet
    const haloCanvas = document.createElement('canvas')
    haloCanvas.width = 256
    haloCanvas.height = 256
    const hx = haloCanvas.getContext('2d')!
    const hg = hx.createRadialGradient(128, 128, 10, 128, 128, 128)
    hg.addColorStop(0, currentDark ? 'rgba(230,90,14,0.22)' : 'rgba(31,27,24,0.20)')
    hg.addColorStop(0.55, currentDark ? 'rgba(0,0,0,0.28)' : 'rgba(31,27,24,0.08)')
    hg.addColorStop(1, 'rgba(0,0,0,0)')
    hx.fillStyle = hg
    hx.fillRect(0, 0, 256, 256)
    const haloTex = new THREE.CanvasTexture(haloCanvas)
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.9),
      new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, opacity: 0.65 })
    )
    halo.position.set(0.05, -0.08, -0.58)
    group.add(halo)

    // Sync light/dark theme live
    const themeObserver = new MutationObserver(() => {
      const nextDark = isDarkNow()
      if (nextDark === currentDark || disposed) return
      currentDark = nextDark
      envRT.dispose()
      envRT = pmrem.fromEquirectangular(createEnvTexture(THREE, currentDark))
      scene.environment = envRT.texture
      key.intensity = currentDark ? 1.25 : 0.92
      ambient.intensity = currentDark ? 0.42 : 0.72
      mat.envMapIntensity = currentDark ? 0.95 : 0.55
      uni.uRim.value = currentDark ? 0.48 : 0.20
      uni.uRimCol.value.set(currentDark ? 0xffdfc8 : 0xffffff)
      repaint()
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    // Pointer interaction — drag to spin with momentum, hover to light
    let dragging = false
    let dragYaw = 0
    let dragPitch = 0
    let velYaw = 0
    let velPitch = 0
    let prevYaw = 0
    let prevPitch = 0
    let release = 0
    let lastPX = 0
    let lastPY = 0
    let moved = 0
    let hover = 0
    let hoverTarget = 0
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 }

    const onMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect()
      mouse.tx = clamp(((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1, -1, 1)
      mouse.ty = clamp(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1, -1, 1)
      if (dragging) {
        const dx = e.clientX - lastPX
        const dy = e.clientY - lastPY
        lastPX = e.clientX
        lastPY = e.clientY
        moved += Math.abs(dx) + Math.abs(dy)
        dragYaw += dx * 0.0065
        dragPitch = clamp(dragPitch - dy * 0.0045, -0.52, 0.52)
        if (moved > 28) setHintUsed(true)
      }
    }
    const onDown = (e: PointerEvent) => {
      dragging = true
      moved = 0
      lastPX = e.clientX
      lastPY = e.clientY
      velYaw = 0
      velPitch = 0
      prevYaw = dragYaw
      prevPitch = dragPitch
      hoverTarget = 1
      host.setPointerCapture?.(e.pointerId)
    }
    const onUp = () => {
      if (dragging) {
        dragging = false
        release = 0.65
      }
    }
    const onEnter = () => {
      hoverTarget = 1
    }
    const onLeave = () => {
      hoverTarget = 0
      mouse.tx = 0
      mouse.ty = 0
    }

    host.addEventListener('pointermove', onMove, { passive: true })
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    host.addEventListener('pointerenter', onEnter)
    host.addEventListener('pointerleave', onLeave)

    const resize = () => {
      const w = host.clientWidth || 440
      const h = host.clientHeight || 560
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
      const visW = visH * camera.aspect
      group.scale.setScalar(Math.min((visH * 0.88) / SH, (visW * 0.9) / SW))
    }
    resize()
    const resizeObs = new ResizeObserver(resize)
    resizeObs.observe(host)

    const visObs = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry?.isIntersecting ?? true
      },
      { rootMargin: '80px' }
    )
    visObs.observe(host)

    const onVisChange = () => {
      isDocVisible = !document.hidden
    }
    document.addEventListener('visibilitychange', onVisChange)

    const clock = new THREE.Clock()
    const lightPos = new THREE.Vector3()
    let intro = 0

    // Compile and mark ready after first rendered frame
    renderer.compile(scene, camera)
    renderer.render(scene, camera)
    setWebglReady(true)

    const tick = () => {
      if (disposed) return
      rafId = requestAnimationFrame(tick)
      if (!isVisible || !isDocVisible) return

      const dt = Math.min(clock.getDelta(), 0.05)
      const t = clock.elapsedTime
      uni.uTime.value = t

      intro += (1 - intro) * Math.min(1, dt * 2.2)

      if (dragging) {
        const k = Math.min(1, dt * 14)
        velYaw += ((dragYaw - prevYaw) / Math.max(dt, 1e-3) - velYaw) * k
        velPitch += ((dragPitch - prevPitch) / Math.max(dt, 1e-3) - velPitch) * k
        velYaw = clamp(velYaw, -6.5, 6.5)
        velPitch = clamp(velPitch, -3.5, 3.5)
      } else {
        dragYaw += velYaw * dt
        dragPitch = clamp(dragPitch + velPitch * dt, -0.52, 0.52)
        const decay = Math.pow(0.02, dt)
        velYaw *= decay
        velPitch *= decay
        release = Math.max(0, release - dt)
        if (release <= 0) {
          const home = Math.round(dragYaw / (Math.PI * 2)) * Math.PI * 2
          const k = Math.min(1, dt * 0.65)
          dragYaw += (home - dragYaw) * k
          dragPitch -= dragPitch * k
        }
      }
      prevYaw = dragYaw
      prevPitch = dragPitch

      mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 3.2)
      mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 3.2)

      const rise = 1 - intro
      group.rotation.y = dragYaw + mouse.x * 0.14 + Math.sin(t * 0.25) * 0.04
      group.rotation.x = dragPitch - mouse.y * 0.09 + Math.sin(t * 0.21) * 0.022 + rise * 0.2
      group.rotation.z = Math.sin(t * 0.28) * 0.015
      group.position.y = Math.sin(t * 0.42) * 0.045 - rise * 0.35
      group.position.x = Math.sin(t * 0.22) * 0.03 + mouse.x * 0.06
      group.updateMatrixWorld()

      hover += (hoverTarget - hover) * Math.min(1, dt * 4.5)
      touchLight.intensity = hover * (currentDark ? 2.2 : 1.1) * intro
      if (hover > 0.002) {
        lightPos.set(mouse.tx, -mouse.ty, 0.5).unproject(camera).sub(camera.position).normalize()
        touchLight.position
          .copy(camera.position)
          .addScaledVector(lightPos, (1.85 - camera.position.z) / lightPos.z)
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(tick)

    cleanup = () => {
      disposed = true
      cancelAnimationFrame(rafId)
      themeObserver.disconnect()
      resizeObs.disconnect()
      visObs.disconnect()
      document.removeEventListener('visibilitychange', onVisChange)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('pointerenter', onEnter)
      host.removeEventListener('pointerleave', onLeave)
      geo.dispose()
      mat.dispose()
      certTex.dispose()
      haloTex.dispose()
      envRT.dispose()
      pmrem.dispose()
      renderer.dispose()
    }
      })
      .catch(() => {})

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [])

  return (
    <div
      ref={hostRef}
      className="relative w-full lg:min-h-[560px] select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D TAF Verified Workspace certificate"
    >
      {/* Suspended subtle giant wordmark behind the 3D paper sheet (desktop) */}
      <div
        className={`hidden lg:flex pointer-events-none absolute inset-0 items-center justify-center overflow-hidden transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden
      >
        <span className="font-display text-[170px] font-black tracking-[-0.06em] text-foreground/[0.045] dark:text-white/[0.055] leading-none">
          TAF
        </span>
      </div>

      {/* Interactive WebGL 3D Paper Canvas (desktop) */}
      <canvas
        ref={canvasRef}
        className={`hidden lg:block absolute inset-0 h-full w-full transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Drag cue */}
      <div
        className={`hidden lg:block pointer-events-none absolute inset-x-0 bottom-2 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground/75 transition-opacity duration-500 ${
          webglReady && !hintUsed ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Drag to rotate 360°
      </div>

      {/* Crisp SSR / mobile / reduced-motion fallback */}
      <div className={webglReady ? 'lg:opacity-0 lg:pointer-events-none lg:invisible' : ''}>
        {fallback}
      </div>
    </div>
  )
}
