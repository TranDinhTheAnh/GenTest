import * as Optics from 'react'

// Adapted from Fragma UI's Optic primitive (MIT).
// Generates a signed-distance bevel displacement map for rounded glass surfaces.
const lensMaps = new Map<string, string>()

function lensMap(w: number, h: number, r: number) {
  const key = [w, h, r].join('/')
  const cached = lensMaps.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return ''
  const image = ctx.createImageData(w, h)
  const bevel = Math.min(15, r * 0.72, w / 3, h / 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x + 0.5 - w / 2
      const v = y + 0.5 - h / 2
      const a = Math.max(0, Math.abs(u) - w / 2 + r)
      const b = Math.max(0, Math.abs(v) - h / 2 + r)
      const d = Math.sqrt(a * a + b * b)
      const f = Math.max(0, Math.min(1, (r - d) / bevel))
      const gain = (124 * Math.pow(1 - f, 2)) / Math.max(0.01, d)
      const i = 4 * (y * w + x)
      image.data[i] = 128 - Math.sign(u) * a * gain
      image.data[i + 1] = 128 - Math.sign(v) * b * gain
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  const url = canvas.toDataURL()
  if (lensMaps.size >= 12) {
    const oldest = lensMaps.keys().next().value
    if (oldest !== undefined) lensMaps.delete(oldest)
  }
  lensMaps.set(key, url)
  return url
}

export interface GlassOpticProps {
  tone?: 'dark' | 'light'
  tint?: string
  liquid?: boolean
  blur?: number
  power?: number
}

// Place inside a positioned parent with `isolation: isolate` and a border-radius.
export function GlassOptic({
  tone = 'dark',
  tint,
  liquid = false,
  blur = 18,
  power = 0,
}: GlassOpticProps) {
  const id = 'optic' + Optics.useId().replace(/[^a-z0-9]/gi, '')
  const ref = Optics.useRef<HTMLSpanElement>(null)
  const ripple = Optics.useRef<HTMLSpanElement>(null)
  const [map, setMap] = Optics.useState('')
  const isChrome = typeof window !== 'undefined' && 'chrome' in window

  Optics.useEffect(() => {
    const node = ref.current
    const host = node?.parentElement
    if (!node || !host) return

    let timer = 0
    let rafId = 0
    let lastClientX = 0
    let hostRect = { left: 0, width: 0 }
    let view: IntersectionObserver | undefined
    let resizeLens: (() => void) | undefined

    const updateHostRect = () => {
      const rect = host.getBoundingClientRect()
      hostRect = { left: rect.left, width: rect.width }
    }

    if (power > 0 && isChrome) {
      let lastSize = ''
      let visible = false

      resizeLens = () => {
        window.clearTimeout(timer)
        if (!visible) return
        timer = window.setTimeout(() => {
          const w = node.offsetWidth
          const h = node.offsetHeight
          if (w < 4 || h < 4 || w * h > 400000) return
          const r = Math.min(
            w / 2,
            h / 2,
            parseFloat(getComputedStyle(host).borderTopLeftRadius) || 20,
          )
          const size = [w, h, r].join('/')
          if (size === lastSize) return
          lastSize = size
          setMap(lensMap(w, h, r))
        }, 65)
      }

      view = new IntersectionObserver(([entry]) => {
        visible = Boolean(entry?.isIntersecting)
        resizeLens?.()
      })
      view.observe(node)
    }

    const measure = new ResizeObserver(() => {
      updateHostRect()
      resizeLens?.()
    })
    measure.observe(host)
    updateHostRect()

    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const shine = (e: PointerEvent) => {
      lastClientX = e.clientX
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        if (hostRect.width <= 0) return
        node.style.setProperty(
          '--glint',
          `${(100 * (lastClientX - hostRect.left)) / hostRect.width}%`,
        )
      })
    }

    let wave: Animation | undefined
    const refract = (e: MouseEvent) => {
      const light = ripple.current
      if (!light || !light.animate) return
      if (!(e.target instanceof Element) || !e.target.closest('button,input')) {
        return
      }
      const rect = host.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const target = e.target.getBoundingClientRect()
      const x = e.detail ? e.clientX : target.left + target.width / 2
      const y = e.detail ? e.clientY : target.top + target.height / 2
      wave?.cancel()
      light.style.left = `${((x - rect.left) / rect.width) * 100}%`
      light.style.top = `${((y - rect.top) / rect.height) * 100}%`
      const rate =
        Number(getComputedStyle(host).getPropertyValue('--fg-rate')) || 1
      wave = light.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.08)', opacity: 0.72 },
          { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 0 },
        ],
        { duration: 530 / rate, easing: 'cubic-bezier(.16,.67,.32,1)' },
      )
    }

    let motionAttached = false
    const syncMotion = () => {
      if (reduce.matches) {
        if (!motionAttached) return
        motionAttached = false
        wave?.cancel()
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        host.removeEventListener('pointerenter', updateHostRect)
        host.removeEventListener('pointermove', shine)
        if (liquid) host.removeEventListener('click', refract)
        return
      }
      if (motionAttached) return
      motionAttached = true
      host.addEventListener('pointerenter', updateHostRect)
      host.addEventListener('pointermove', shine)
      if (liquid) host.addEventListener('click', refract)
    }

    syncMotion()
    reduce.addEventListener('change', syncMotion)
    return () => {
      reduce.removeEventListener('change', syncMotion)
      wave?.cancel()
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (motionAttached) {
        host.removeEventListener('pointerenter', updateHostRect)
        host.removeEventListener('pointermove', shine)
        if (liquid) host.removeEventListener('click', refract)
      }
      window.clearTimeout(timer)
      measure.disconnect()
      view?.disconnect()
    }
  }, [isChrome, liquid, power])

  const isLight = tone === 'light'
  const resolvedTint =
    tint ?? (isLight ? 'rgb(255 255 255 / 52%)' : 'rgb(15 26 48 / 46%)')
  const baseFilter = isLight
    ? `blur(${blur}px) saturate(165%)`
    : `blur(${blur}px) saturate(155%)`
  const bend = Boolean(map) && power > 0 && isChrome

  const background = isLight
    ? `radial-gradient(ellipse 52% 52% at var(--glint, 26%) -18%, rgb(255 255 255 / 88%), transparent), linear-gradient(155deg, rgb(255 255 255 / 56%), transparent 46%, rgb(224 242 254 / 22%)), ${resolvedTint}`
    : `radial-gradient(ellipse 48% 50% at var(--glint, 28%) -15%, rgb(224 242 254 / 18%), transparent), linear-gradient(152deg, rgb(255 255 255 / 9%), transparent 44%, rgb(56 189 248 / 5%)), ${resolvedTint}`

  const boxShadow = isLight
    ? 'inset 1px 1.3px 1px rgb(255 255 255 / 92%), inset -1px -1px 1px rgb(255 255 255 / 55%), inset 0 1px 0 rgb(255 255 255 / 70%), 0 2px 6px rgb(15 23 42 / 5%), 0 12px 28px -8px rgb(15 35 72 / 14%)'
    : 'inset 1px 1.2px 0 rgb(255 255 255 / 22%), inset -1px -1px 0 rgb(148 197 255 / 12%), inset 0 -4px 12px rgb(14 165 233 / 6%), 0 4px 10px rgb(2 6 23 / 28%), 0 16px 36px -10px rgb(2 8 28 / 58%)'

  const causticBackground = isLight
    ? 'radial-gradient(closest-side, rgb(255 255 255 / 28%) 20%, transparent 54%, rgb(186 230 253 / 58%) 66%, rgb(255 255 255 / 20%) 69%, transparent 79%)'
    : 'radial-gradient(closest-side, rgb(255 255 255 / 12%) 20%, transparent 54%, rgb(125 211 252 / 42%) 66%, rgb(255 255 255 / 8%) 69%, transparent 79%)'

  return (
    <span
      ref={ref}
      className="glass-optic-layer"
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        borderRadius: 'inherit',
        zIndex: -1,
        background,
        boxShadow,
        WebkitBackdropFilter: baseFilter,
        backdropFilter: bend ? `${baseFilter} url(#${id})` : baseFilter,
      }}
    >
      {liquid && (
        <span
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            borderRadius: 'inherit',
          }}
        >
          <span
            ref={ripple}
            style={{
              position: 'absolute',
              opacity: 0,
              width: '145%',
              aspectRatio: '1',
              background: causticBackground,
            }}
          />
        </span>
      )}
      {bend && (
        <svg style={{ position: 'absolute', width: 0, height: 0 }}>
          <defs>
            <filter
              id={id}
              x="0"
              y="0"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={map}
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="map"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={power}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}
    </span>
  )
}
