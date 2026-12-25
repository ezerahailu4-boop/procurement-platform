"use client"

import { useEffect, useState } from 'react'
import { BorderBeam, type BorderBeamProps } from 'border-beam'

export function BorderBeamFrame({
  children,
  colorVariant = 'sunset',
  size = 'md',
  duration = 6,
  strength = 0.85,
  className,
  borderRadius,
}: Omit<BorderBeamProps, 'theme'>) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const sync = () => {
      setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light')
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [])

  return (
    <BorderBeam
      colorVariant={colorVariant}
      size={size}
      duration={duration}
      strength={strength}
      theme={theme}
      borderRadius={borderRadius}
      className={className}
    >
      {children}
    </BorderBeam>
  )
}
