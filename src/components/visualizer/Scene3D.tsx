import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls, QuadraticBezierLine, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type {
  AnswerSpaceView,
  ArrayView,
  CallNode,
  CallState,
  DequeItem,
  DequeView,
  FlowNode,
  GraphView,
  GridCell,
  GridView,
  PrinterDocState,
  PrinterView,
  SegTreeView,
  Step,
  TableView,
} from '../../lib/visualizer/algorithms'

export type Theme = 'dark' | 'light'
export type CameraPreset = 'iso' | 'front' | 'top'

const FLOW_SX = 1.48
const FLOW_SY = 1.72
const AMBER = '#e8be74'
const SAGE = '#86c89d'
const BLUE = '#76ace3'
const CORAL = '#e89088'
const TONE_COLOR = { a: '#76ace3', b: '#e89088', c: AMBER } as const

function palette(theme: Theme) {
  return theme === 'dark'
    ? {
        bg: '#151817',
        floor: '#1d211f',
        gridMajor: '#343a37',
        gridMinor: '#262b28',
        idle: '#66736c',
        dim: '#49524d',
        wall: '#4d5752',
        edge: '#9aa49e',
        edgeOn: '#f5f3ed',
        text: '#fbfaf5',
        textOnBright: '#141614',
        textOnWall: '#f5f3ed',
        muted: '#dfddd4',
        chip: '#252a27',
        chipBorder: '#6e7872',
        halo: 'rgba(14, 17, 16, 0.94)',
        rail: '#86c89d',
        target: '#e8be74',
        inkAmber: '#f7d288',
        inkSage: '#9ce0b4',
        inkBlue: '#98c8fa',
        inkCoral: '#f7a8a0',
      }
    : {
        bg: '#f1f0ea',
        floor: '#e6e4db',
        gridMajor: '#c7c3b6',
        gridMinor: '#d8d5c9',
        idle: '#c2bdb0',
        dim: '#d4d0c4',
        wall: '#575b56',
        edge: '#706b5f',
        edgeOn: '#1d1e1a',
        text: '#161715',
        textOnBright: '#141513',
        textOnWall: '#fbfaf5',
        muted: '#383a34',
        chip: '#ffffff',
        chipBorder: '#9e9a8c',
        halo: 'rgba(252, 251, 247, 0.96)',
        rail: '#1f5e3f',
        target: '#7d520c',
        inkAmber: '#784c08',
        inkSage: '#1b5739',
        inkBlue: '#18487a',
        inkCoral: '#912e28',
      }
}

type Palette = ReturnType<typeof palette>

function toneInk(pal: Palette, tone: 'a' | 'b' | 'c') {
  return tone === 'a' ? pal.inkBlue : tone === 'b' ? pal.inkCoral : pal.inkAmber
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/* ---------- Text labels drawn as crisp camera-facing sprites ---------- */
const safeMin = (nums: number[], fallback = 0) => (nums.length > 0 ? Math.min(...nums) : fallback)
const safeMax = (nums: number[], fallback = 0) => (nums.length > 0 ? Math.max(...nums) : fallback)

let fontsLoadedFlag = false
let fontsLoadPromise: Promise<void> | null = null
const fontsListeners = new Set<() => void>()

function ensureFontsLoaded() {
  if (fontsLoadedFlag || fontsLoadPromise || typeof document === 'undefined' || !('fonts' in document)) return
  const fontSet = document.fonts
  if (!fontSet || typeof fontSet.load !== 'function') return
  fontsLoadPromise = Promise.all([
    fontSet.load('600 48px "IBM Plex Mono"'),
    fontSet.load('500 48px "IBM Plex Mono"'),
    fontSet.load('600 48px "Be Vietnam Pro"'),
  ])
    .then(() => undefined)
    .catch(() => {
      /* fallback font */
    })
    .finally(() => {
      fontsLoadedFlag = true
      fontsListeners.forEach((cb) => cb())
      fontsListeners.clear()
    })
}

function useFontsReady() {
  const [ready, setReady] = useState(() => (fontsLoadedFlag ? 1 : 0))
  useEffect(() => {
    if (fontsLoadedFlag) return
    const listener = () => setReady(1)
    fontsListeners.add(listener)
    ensureFontsLoaded()
    return () => {
      fontsListeners.delete(listener)
    }
  }, [])
  return fontsLoadedFlag ? 1 : ready
}

let sharedMeasureCtx: CanvasRenderingContext2D | null = null
function getMeasureCtx(): CanvasRenderingContext2D {
  if (!sharedMeasureCtx) {
    sharedMeasureCtx = document.createElement('canvas').getContext('2d')!
  }
  return sharedMeasureCtx
}

let cachedWebGLSupport: boolean | null = null
function hasWebGLSupport(): boolean {
  if (cachedWebGLSupport !== null) return cachedWebGLSupport
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    cachedWebGLSupport = Boolean(gl)
  } catch {
    cachedWebGLSupport = false
  }
  return cachedWebGLSupport
}

function Tag({
  position,
  text,
  color,
  size = 0.44,
  weight = 600,
  opacity = 1,
  chip,
  border,
  outline,
  depthTest = false,
  renderOrder = 12,
  sans = false,
}: {
  position: [number, number, number]
  text: string | number
  color: string
  size?: number
  weight?: number
  opacity?: number
  chip?: string
  border?: string
  outline?: string
  depthTest?: boolean
  renderOrder?: number
  sans?: boolean
}) {
  const fontsReady = useFontsReady()
  const label = String(text)
  const made = useMemo(() => {
    const px = 96
    const family = sans ? '"Be Vietnam Pro", system-ui, sans-serif' : '"IBM Plex Mono", ui-monospace, monospace'
    const font = `${weight} ${px}px ${family}`
    const measure = getMeasureCtx()
    measure.font = font
    const padX = chip ? 42 : 24
    const width = Math.max(76, Math.ceil(measure.measureText(label).width) + padX * 2)
    const height = Math.round(px * 1.54)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    if (chip) {
      ctx.fillStyle = chip
      ctx.beginPath()
      ctx.roundRect(6, 6, width - 12, height - 12, 30)
      ctx.fill()
      if (border) {
        ctx.strokeStyle = border
        ctx.lineWidth = 7
        ctx.stroke()
      }
    }
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (outline && !chip) {
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.lineWidth = 24
      ctx.strokeStyle = outline
      ctx.strokeText(label, width / 2, height / 2 + 2)
    }
    ctx.fillStyle = color
    ctx.fillText(label, width / 2, height / 2 + 2)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.anisotropy = 8
    return { texture, aspect: width / height }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, color, weight, chip, border, outline, sans, fontsReady])
  useEffect(() => () => made.texture.dispose(), [made])
  return (
    <sprite position={position} scale={[size * made.aspect, size, 1]} renderOrder={renderOrder}>
      <spriteMaterial
        map={made.texture}
        transparent
        depthTest={depthTest}
        depthWrite={false}
        toneMapped={false}
        opacity={opacity}
      />
    </sprite>
  )
}

function Bob({
  active,
  children,
  position,
  lift = 1.09,
  reduced = false,
}: {
  active: boolean
  children: React.ReactNode
  position: [number, number, number]
  lift?: number
  reduced?: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  const targetScale = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const group = ref.current
    if (!group) return
    const s = active ? lift : 1
    targetScale.set(s, s, s)
    const speed = reduced ? 1 : 0.2
    group.scale.lerp(targetScale, speed)
    const bob = active && !reduced ? Math.sin(clock.elapsedTime * 3.2) * 0.05 : 0
    group.position.x += (position[0] - group.position.x) * speed
    group.position.y += (position[1] + bob - group.position.y) * speed
    group.position.z += (position[2] - group.position.z) * speed
  })
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  )
}

function ArrowHead({ from, to, color }: { from: THREE.Vector3; to: THREE.Vector3; color: string }) {
  const { position, quaternion } = useMemo(() => {
    const dir = to.clone().sub(from).normalize()
    return {
      position: from.clone().lerp(to, 0.56),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
    }
  }, [from, to])
  return (
    <mesh position={position} quaternion={quaternion}>
      <coneGeometry args={[0.13, 0.34, 14]} />
      <meshStandardMaterial color={color} roughness={0.4} />
    </mesh>
  )
}

/* ---------- Animated signal bead traveling along an edge ---------- */
function EdgePacket({
  from,
  to,
  color,
  inkColor,
  triggerKey,
  label,
  pal,
  reduced,
}: {
  from: [number, number, number]
  to: [number, number, number]
  color: string
  inkColor?: string
  triggerKey: string
  label?: string
  pal: Palette
  reduced: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  const progress = useRef(0)
  const startV = useMemo(() => new THREE.Vector3(...from), [from])
  const endV = useMemo(() => new THREE.Vector3(...to), [to])
  const midV = useMemo(() => {
    const m = startV.clone().lerp(endV, 0.5)
    m.z += 0.45
    return m
  }, [startV, endV])

  const labelPos = useMemo<[number, number, number]>(() => {
    const dir = endV.clone().sub(startV)
    const len = Math.max(0.001, Math.hypot(dir.x, dir.y))
    let nx = -dir.y / len
    let ny = dir.x / len
    if (ny < 0) {
      nx = -nx
      ny = -ny
    }
    return [midV.x + nx * 0.72, midV.y + ny * 0.72 + 0.15, midV.z + 0.35]
  }, [startV, endV, midV])

  useEffect(() => {
    progress.current = reduced ? 1 : 0
  }, [triggerKey, reduced])

  useFrame((_, dt) => {
    const group = ref.current
    if (!group) return
    progress.current = Math.min(1, progress.current + dt * 1.9)
    const t = 1 - Math.pow(1 - progress.current, 3)
    const inv = 1 - t
    const x = inv * inv * startV.x + 2 * inv * t * midV.x + t * t * endV.x
    const y = inv * inv * startV.y + 2 * inv * t * midV.y + t * t * endV.y
    const z = inv * inv * startV.z + 2 * inv * t * midV.z + t * t * endV.z
    group.position.set(x, y, z)
  })

  const tagColor = inkColor ?? color

  return (
    <group>
      <group ref={ref} position={from}>
        <mesh>
          <sphereGeometry args={[0.17, 18, 16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.75} roughness={0.25} />
        </mesh>
      </group>
      {label && (
        <Tag
          position={labelPos}
          text={label}
          color={tagColor}
          weight={700}
          size={0.52}
          chip={pal.chip}
          border={tagColor}
          renderOrder={20}
        />
      )}
    </group>
  )
}

/* ---------- Flow chart ---------- */
function FlowGroup({
  nodes,
  edges,
  active,
  activeEdge,
  visited,
  pal,
  offset,
  stepIndex,
  reduced,
}: {
  nodes: FlowNode[]
  edges: [string, string, string?][]
  active?: string
  activeEdge?: [string, string]
  visited: Set<string>
  pal: Palette
  offset: [number, number]
  stepIndex: number
  reduced: boolean
}) {
  const byId = useMemo(
    () => new Map(nodes.map((n) => [n.id, { ...n, x: n.x * FLOW_SX, y: n.y * FLOW_SY }])),
    [nodes],
  )
  const nodeXs = nodes.map((n) => n.x)
  const nodeYs = nodes.map((n) => n.y)
  const cx = ((safeMin(nodeXs) + safeMax(nodeXs)) / 2) * FLOW_SX
  const cy = ((safeMin(nodeYs) + safeMax(nodeYs)) / 2) * FLOW_SY

  const activeFrom = activeEdge ? byId.get(activeEdge[0]) : undefined
  const activeTo = activeEdge ? byId.get(activeEdge[1]) : undefined

  return (
    <group position={[offset[0] - cx, offset[1] - cy, 0]}>
      {edges.map(([a, b, label]) => {
        const from = byId.get(a)
        const to = byId.get(b)
        if (!from || !to) return null
        const p1 = new THREE.Vector3(from.x, from.y, -0.22)
        const p2 = new THREE.Vector3(to.x, to.y, -0.22)
        const isCurrent = activeEdge?.[0] === a && activeEdge?.[1] === b
        const on = isCurrent || (visited.has(a) && visited.has(b))
        const color = isCurrent ? AMBER : on ? pal.edgeOn : pal.edge
        const mid = p1.clone().lerp(p2, 0.5)
        const dir = p2.clone().sub(p1)
        const len = Math.max(0.001, dir.length())
        const isVertical = Math.abs(dir.y) > Math.abs(dir.x) * 1.4
        let nx = -dir.y / len
        let ny = dir.x / len
        if (isVertical) {
          nx = -0.95
          ny = 0
        } else if (ny < -0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) {
          nx = -nx
          ny = -ny
        }
        return (
          <group key={`${a}-${b}`}>
            <Line points={[p1, p2]} color={color} lineWidth={isCurrent ? 3.6 : on ? 2.6 : 1.5} />
            <ArrowHead from={p1} to={p2} color={color} />
            {label && (
              <Tag
                position={[mid.x + nx * 0.78, mid.y + ny * 0.72, 0.45]}
                text={label}
                color={isCurrent ? pal.inkAmber : pal.text}
                weight={700}
                size={0.5}
                chip={pal.chip}
                border={isCurrent ? pal.inkAmber : pal.chipBorder}
                renderOrder={16}
                sans
              />
            )}
          </group>
        )
      })}

      {activeFrom && activeTo && (
        <EdgePacket
          from={[activeFrom.x, activeFrom.y, 0.15]}
          to={[activeTo.x, activeTo.y, 0.15]}
          color={AMBER}
          inkColor={pal.inkAmber}
          triggerKey={`flow-${stepIndex}-${activeFrom.id}-${activeTo.id}`}
          pal={pal}
          reduced={reduced}
        />
      )}

      {nodes.map((node) => {
        const pos = byId.get(node.id)!
        const isActive = active === node.id
        const isVisited = visited.has(node.id)
        const color = isActive ? AMBER : isVisited ? SAGE : pal.idle
        return (
          <Bob key={node.id} active={isActive} position={[pos.x, pos.y, 0]} lift={1.06} reduced={reduced}>
            {node.kind === 'decision' ? (
              <RoundedBox args={[1.56, 1.56, 0.56]} radius={0.14} smoothness={4} rotation={[0, 0, Math.PI / 4]} castShadow receiveShadow>
                <meshStandardMaterial
                  color={color}
                  roughness={0.44}
                  metalness={0.04}
                  emissive={isActive ? AMBER : '#000000'}
                  emissiveIntensity={isActive ? 0.34 : 0}
                />
              </RoundedBox>
            ) : (
              <RoundedBox
                args={node.kind === 'process' ? [2.95, 1.08, 0.56] : [2.75, 1.02, 0.56]}
                radius={node.kind === 'start' || node.kind === 'end' ? 0.4 : 0.18}
                smoothness={4}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={color}
                  roughness={0.44}
                  metalness={0.04}
                  emissive={isActive ? AMBER : '#000000'}
                  emissiveIntensity={isActive ? 0.34 : 0}
                />
              </RoundedBox>
            )}
            <Tag
              position={[0, 0, 0.52]}
              text={node.label}
              color={isActive || isVisited ? pal.textOnBright : pal.text}
              outline={isActive || isVisited ? undefined : pal.halo}
              weight={700}
              size={0.58}
              renderOrder={14}
              sans
            />
          </Bob>
        )
      })}
    </group>
  )
}

/* ---------- Smooth animated Array Bar ---------- */
function ArrayBar({
  index,
  value,
  targetX,
  targetH,
  color,
  emissive,
  inRange,
  active,
  swapPartnerX,
  swapArcDir,
  stepIndex,
  pal,
  reduced,
}: {
  index: number
  value: number
  targetX: number
  targetH: number
  color: string
  emissive: boolean
  inRange: boolean
  active: boolean
  swapPartnerX?: number
  swapArcDir?: number
  stepIndex: number
  pal: Palette
  reduced: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const boxRef = useRef<THREE.Mesh>(null)
  const valueTagRef = useRef<THREE.Group>(null)
  const currentH = useRef(targetH)
  const swapProgress = useRef(1)
  const swapFromX = useRef(targetX)

  useEffect(() => {
    if (swapPartnerX !== undefined && !reduced) {
      swapFromX.current = swapPartnerX
      swapProgress.current = 0
    } else {
      swapProgress.current = 1
    }
  }, [swapPartnerX, stepIndex, reduced])

  useFrame(({ clock }, dt) => {
    const g = groupRef.current
    const box = boxRef.current
    const valTag = valueTagRef.current
    if (!g || !box) return

    const lerpRate = reduced ? 1 : 0.2
    const effectiveH = inRange ? targetH : Math.max(0.32, targetH * 0.46)
    currentH.current += (effectiveH - currentH.current) * lerpRate
    const h = currentH.current

    box.scale.y = h
    box.position.y = h / 2
    if (valTag) valTag.position.y = h + 0.56

    if (swapProgress.current < 1) {
      swapProgress.current = Math.min(1, swapProgress.current + dt * 2.2)
      const ease = 1 - Math.pow(1 - swapProgress.current, 3)
      const x = THREE.MathUtils.lerp(swapFromX.current, targetX, ease)
      const arc = Math.sin(ease * Math.PI)
      const z = arc * 1.15 * (swapArcDir ?? 1)
      const y = arc * 0.45
      g.position.set(x, y, z)
    } else {
      const bob = active && !reduced ? Math.sin(clock.elapsedTime * 3.4) * 0.045 : 0
      g.position.x += (targetX - g.position.x) * lerpRate
      g.position.y += (bob - g.position.y) * lerpRate
      g.position.z += ((active ? 0.14 : 0) - g.position.z) * lerpRate
    }
  })

  return (
    <group ref={groupRef} position={[targetX, 0, 0]}>
      <RoundedBox ref={boxRef} args={[0.84, 1, 0.84]} radius={0.09} smoothness={3} position={[0, targetH / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          roughness={0.42}
          metalness={0.05}
          emissive={emissive ? color : '#000000'}
          emissiveIntensity={emissive ? 0.34 : 0}
          transparent={!inRange}
          opacity={inRange ? 1 : 0.62}
        />
      </RoundedBox>
      <group ref={valueTagRef} position={[0, targetH + 0.56, 0.2]}>
        <Tag
          position={[0, 0, 0]}
          text={value}
          color={pal.text}
          outline={pal.halo}
          weight={700}
          size={0.64}
          opacity={inRange ? 1 : 0.78}
          renderOrder={10}
        />
      </group>
      <Tag
        position={[0, -0.44, 0.58]}
        text={index}
        color={inRange ? pal.text : pal.muted}
        outline={pal.halo}
        weight={700}
        size={0.5}
        opacity={inRange ? 1 : 0.78}
        renderOrder={9}
      />
    </group>
  )
}

/* ---------- Smoothly sliding Pointer ---------- */
function SlidingPointer({
  name,
  targetX,
  y,
  color,
  inkColor,
  pal,
  reduced,
}: {
  name: string
  targetX: number
  y: number
  color: string
  inkColor: string
  pal: Palette
  reduced: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const speed = reduced ? 1 : 0.22
    g.position.x += (targetX - g.position.x) * speed
    g.position.y += (y - g.position.y) * speed
  })
  return (
    <group ref={ref} position={[targetX, y, 0.45]}>
      <mesh castShadow>
        <coneGeometry args={[0.21, 0.42, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.28} roughness={0.35} />
      </mesh>
      <Tag
        position={[0, -0.54, 0.08]}
        text={name}
        color={inkColor}
        weight={700}
        size={0.55}
        chip={pal.chip}
        border={inkColor}
        renderOrder={15}
      />
    </group>
  )
}

/* ---------- Array Group with Range Bracket, Target Plane, Compare Arch, Swap Arc ---------- */
/* ---------- Smooth Range Bracket & Target Plane Helpers ---------- */
function SmoothRangeBracket({
  centerX,
  width,
  pal,
  reduced,
}: {
  centerX: number
  width: number
  pal: Palette
  reduced: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const barRef = useRef<THREE.Mesh>(null)
  const leftCapRef = useRef<THREE.Mesh>(null)
  const rightCapRef = useRef<THREE.Mesh>(null)
  const curW = useRef(width)

  useFrame(() => {
    const g = groupRef.current
    const bar = barRef.current
    const lc = leftCapRef.current
    const rc = rightCapRef.current
    if (!g || !bar || !lc || !rc) return
    const rate = reduced ? 1 : 0.22
    g.position.x += (centerX - g.position.x) * rate
    curW.current += (width - curW.current) * rate
    const w = Math.max(0.2, curW.current)
    bar.scale.x = w
    lc.position.x = -w * 0.5
    rc.position.x = w * 0.5
  })

  return (
    <group ref={groupRef} position={[centerX, -0.01, 0.72]}>
      <mesh ref={barRef} scale={[Math.max(0.2, width), 1, 1]}>
        <boxGeometry args={[1, 0.08, 0.1]} />
        <meshStandardMaterial color={pal.rail} emissive={pal.rail} emissiveIntensity={0.35} />
      </mesh>
      <mesh ref={leftCapRef} position={[-width * 0.5, 0.16, 0]}>
        <boxGeometry args={[0.08, 0.36, 0.1]} />
        <meshStandardMaterial color={TONE_COLOR.a} emissive={TONE_COLOR.a} emissiveIntensity={0.35} />
      </mesh>
      <mesh ref={rightCapRef} position={[width * 0.5, 0.16, 0]}>
        <boxGeometry args={[0.08, 0.36, 0.1]} />
        <meshStandardMaterial color={TONE_COLOR.b} emissive={TONE_COLOR.b} emissiveIntensity={0.35} />
      </mesh>
    </group>
  )
}

function SmoothTargetPlane({
  targetY,
  arraySpan,
  label,
  pal,
  reduced,
}: {
  targetY: number
  arraySpan: number
  label: string
  pal: Palette
  reduced: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const rate = reduced ? 1 : 0.22
    g.position.y += (targetY - g.position.y) * rate
  })
  return (
    <group ref={ref} position={[0, targetY, 0]}>
      <mesh position={[0, 0, -0.05]}>
        <boxGeometry args={[arraySpan + 1.1, 0.03, 1.25]} />
        <meshStandardMaterial color={AMBER} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <Line
        points={[
          [-(arraySpan / 2) - 0.55, 0, 0.66],
          [arraySpan / 2 + 0.55, 0, 0.66],
        ]}
        color={pal.target}
        lineWidth={2.4}
        dashed
        dashSize={0.26}
        gapSize={0.14}
      />
      <Tag
        position={[arraySpan / 2 + 1.05, 0.3, 0.66]}
        text={label}
        color={pal.inkAmber}
        weight={700}
        size={0.52}
        chip={pal.chip}
        border={pal.inkAmber}
        renderOrder={16}
      />
    </group>
  )
}

function SmoothXGroup({
  targetX,
  y,
  z = 0,
  reduced,
  children,
}: {
  targetX: number
  y: number
  z?: number
  reduced: boolean
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const rate = reduced ? 1 : 0.22
    g.position.x += (targetX - g.position.x) * rate
  })
  return (
    <group ref={ref} position={[targetX, y, z]}>
      {children}
    </group>
  )
}

function SmoothRangeBeam({
  centerX,
  width,
  color,
  reduced,
}: {
  centerX: number
  width: number
  color: string
  reduced: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const meshRef = useRef<THREE.Mesh>(null)
  const curW = useRef(width)
  useFrame(() => {
    const g = groupRef.current
    const m = meshRef.current
    if (!g || !m) return
    const rate = reduced ? 1 : 0.22
    g.position.x += (centerX - g.position.x) * rate
    curW.current += (width - curW.current) * rate
    m.scale.x = Math.max(0.18, curW.current)
  })
  return (
    <group ref={groupRef} position={[centerX, 0.1, 0]}>
      <mesh ref={meshRef} scale={[Math.max(0.18, width), 1, 1]} castShadow>
        <boxGeometry args={[1, 0.16, 0.44]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.28} roughness={0.38} />
      </mesh>
    </group>
  )
}

function ArrayGroup({
  view,
  pal,
  offset,
  title,
  reserveTargetSpace = false,
  stepIndex,
  reduced,
}: {
  view: ArrayView
  pal: Palette
  offset: [number, number]
  title?: string
  reserveTargetSpace?: boolean
  stepIndex: number
  reduced: boolean
}) {
  const { values } = view
  const [minVal, maxVal] = useMemo(() => {
    const all = (view.targetValue !== undefined ? [...values, view.targetValue] : values).filter((v) =>
      Number.isFinite(v),
    )
    if (all.length === 0) return [0, 1] as const
    return [Math.min(...all), Math.max(...all)] as const
  }, [values, view.targetValue])

  const gap = 1.16
  const base = view.indexBase ?? 0
  const maxIdx = base + values.length - 1
  const toSlot = (idx: number) => idx - base
  const heightOf = (v: number) => {
    if (!Number.isFinite(v) || !Number.isFinite(minVal) || !Number.isFinite(maxVal)) return 0.62
    const norm = maxVal === minVal ? 0.5 : (v - minVal) / (maxVal - minVal)
    return 0.62 + Math.max(0, Math.min(1, norm)) * 2.35
  }
  const xOf = (idx: number) => (toSlot(idx) - (values.length - 1) / 2) * gap
  const arraySpan = Math.max(2.4, values.length * gap)
  const maxBarH = values.length > 0 ? safeMax(values.map((v) => heightOf(v)), 1.5) : 1.5

  const slots = new Map<number, number>()
  const validRange =
    view.range && view.range[0] <= view.range[1] && view.range[0] >= base && view.range[1] <= maxIdx
      ? view.range
      : undefined

  return (
    <group position={[offset[0] - (reserveTargetSpace ? 0.65 : 0), offset[1] - 1.62, 0]}>
      {title && (
        <Tag
          position={[-(arraySpan / 2) - 1.05, 1.9, 0.2]}
          text={title}
          color={pal.text}
          weight={700}
          size={0.54}
          chip={pal.chip}
          border={pal.chipBorder}
        />
      )}

      {/* Ground base strip */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[arraySpan + 0.9, 0.08, 1.55]} />
        <meshStandardMaterial color={pal.floor} roughness={0.85} />
      </mesh>

      {/* Active range bracket [lo..hi] */}
      {validRange && (
        <SmoothRangeBracket
          centerX={(xOf(validRange[0]) + xOf(validRange[1])) / 2}
          width={(validRange[1] - validRange[0]) * gap + 0.92}
          pal={pal}
          reduced={reduced}
        />
      )}

      {/* Target / Pivot Horizontal Reference Plane */}
      {view.targetValue !== undefined && (
        <SmoothTargetPlane
          targetY={heightOf(view.targetValue)}
          arraySpan={arraySpan}
          label={view.targetLabel ?? `x = ${view.targetValue}`}
          pal={pal}
          reduced={reduced}
        />
      )}

      {/* Bars */}
      {values.map((v, slot) => {
        const idx = slot + base
        const h = heightOf(v)
        const x = xOf(idx)
        const inRange = !view.range || (idx >= view.range[0] && idx <= view.range[1])
        const found = view.found?.includes(idx)
        const done = view.done?.includes(idx)
        const isPivot = view.pivot === idx
        const isCompared = view.compare?.indices.includes(idx)
        const isSwapped = view.swap && (view.swap.from === idx || view.swap.to === idx)
        const pointer = view.pointers.find((p) => p.index === idx)

        const color = isSwapped
          ? CORAL
          : found
            ? SAGE
            : isCompared
              ? AMBER
              : isPivot
                ? AMBER
                : pointer
                  ? TONE_COLOR[pointer.tone]
                  : done
                    ? SAGE
                    : inRange
                      ? pal.idle
                      : pal.dim

        const swapPartnerX =
          view.swap && view.swap.from === idx
            ? xOf(view.swap.to)
            : view.swap && view.swap.to === idx
              ? xOf(view.swap.from)
              : undefined
        const swapArcDir = view.swap && view.swap.from === idx ? 1 : -1

        return (
          <ArrayBar
            key={slot}
            index={idx}
            value={v}
            targetX={x}
            targetH={h}
            color={color}
            emissive={Boolean(found || isSwapped || isCompared)}
            inRange={inRange}
            active={Boolean(pointer || found || isCompared || isSwapped)}
            swapPartnerX={swapPartnerX}
            swapArcDir={swapArcDir}
            stepIndex={stepIndex}
            pal={pal}
            reduced={reduced}
          />
        )
      })}

      {/* 3D Comparison Arch (2 indices) or Target Beacon (1 index) */}
      {view.compare && view.compare.indices.length === 2 && (() => {
        const [i1, i2] = view.compare.indices
        if (i1 < base || i1 > maxIdx || i2 < base || i2 > maxIdx) return null
        const x1 = xOf(i1)
        const x2 = xOf(i2)
        const y1 = heightOf(values[toSlot(i1)]) + 0.72
        const y2 = heightOf(values[toSlot(i2)]) + 0.72
        const peakY = Math.max(y1, y2) + 0.56
        const archColor = view.compare.passed === true ? SAGE : AMBER
        const inkColor = view.compare.passed === true ? pal.inkSage : pal.inkAmber
        return (
          <group>
            <QuadraticBezierLine
              start={[x1, y1, 0.15]}
              mid={[(x1 + x2) / 2, peakY + 0.25, 0.35]}
              end={[x2, y2, 0.15]}
              color={archColor}
              lineWidth={3}
            />
            <Tag
              position={[(x1 + x2) / 2, peakY + 0.46, 0.45]}
              text={view.compare.label}
              color={inkColor}
              weight={700}
              size={0.56}
              chip={pal.chip}
              border={inkColor}
              renderOrder={20}
              sans
            />
          </group>
        )
      })()}

      {view.compare && view.compare.indices.length === 1 && (() => {
        const idx = view.compare.indices[0]
        if (idx < base || idx > maxIdx) return null
        const x = xOf(idx)
        const yTop = heightOf(values[toSlot(idx)])
        const targetY = view.targetValue !== undefined ? heightOf(view.targetValue) : yTop + 0.8
        const chipY = Math.max(yTop + 1.05, targetY + 0.9, maxBarH + 0.95)
        const color = view.compare.passed === true ? SAGE : AMBER
        const inkColor = view.compare.passed === true ? pal.inkSage : pal.inkAmber
        return (
          <group>
            <Line
              points={[
                [x, yTop + 0.08, 0.48],
                [x, chipY - 0.36, 0.48],
              ]}
              color={color}
              lineWidth={2.6}
            />
            <Tag
              position={[x, chipY, 0.55]}
              text={view.compare.label}
              color={inkColor}
              weight={700}
              size={0.56}
              chip={pal.chip}
              border={inkColor}
              renderOrder={20}
              sans
            />
          </group>
        )
      })()}

      {/* 3D Swap Bridge */}
      {view.swap && (() => {
        const { from, to, label } = view.swap
        if (from < base || from > maxIdx || to < base || to > maxIdx) return null
        const x1 = xOf(from)
        const x2 = xOf(to)
        const top = Math.max(heightOf(values[toSlot(from)]), heightOf(values[toSlot(to)])) + 0.95
        return (
          <group>
            <QuadraticBezierLine
              start={[x1, heightOf(values[toSlot(from)]) + 0.65, 0.25]}
              mid={[(x1 + x2) / 2, top + 0.28, 0.5]}
              end={[x2, heightOf(values[toSlot(to)]) + 0.65, 0.25]}
              color={CORAL}
              lineWidth={3.2}
            />
            <Tag
              position={[(x1 + x2) / 2, top + 0.52, 0.55]}
              text={label ? `swap: ${label}` : 'swap'}
              color={pal.inkCoral}
              weight={700}
              size={0.56}
              chip={pal.chip}
              border={pal.inkCoral}
              renderOrder={20}
            />
          </group>
        )
      })()}

      {/* Smoothly sliding pointers */}
      {view.pointers.map((p) => {
        const slot = slots.get(p.index) ?? 0
        slots.set(p.index, slot + 1)
        const x = xOf(p.index)
        const y = -1.16 - slot * 1.12
        return (
          <SlidingPointer
            key={p.name}
            name={p.name}
            targetX={x}
            y={y}
            color={TONE_COLOR[p.tone]}
            inkColor={toneInk(pal, p.tone)}
            pal={pal}
            reduced={reduced}
          />
        )
      })}
    </group>
  )
}

/* ---------- Recursion Tree & Call Stack ---------- */
function CallTreeGroup({
  nodes,
  state,
  pal,
  offset,
  stepIndex,
  reduced,
}: {
  nodes: CallNode[]
  state: CallState
  pal: Palette
  offset: [number, number]
  stepIndex: number
  reduced: boolean
}) {
  const callXs = nodes.map((n) => n.x)
  const callYs = nodes.map((n) => n.y)
  const minX = safeMin(callXs)
  const maxX = safeMax(callXs)
  const minY = safeMin(callYs)
  const maxY = safeMax(callYs)
  const stackX = minX - 3.35
  const totalCenterX = (stackX - 1.35 + (maxX + 1.0)) / 2
  const cy = (minY + maxY) / 2
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const entered = new Set(state.entered)
  const repeated = new Set(state.repeated ?? [])

  const flowFrom = state.flow ? byId.get(state.flow.from) : undefined
  const flowTo = state.flow ? byId.get(state.flow.to) : undefined

  return (
    <group position={[offset[0], offset[1], 0]}>
      <group position={[-totalCenterX, -cy, 0]}>
        {nodes.map((node) => {
          const parent = node.parent ? byId.get(node.parent) : undefined
          if (!parent) return null
          const on = entered.has(node.id)
          const isFlowEdge =
            (state.flow?.from === parent.id && state.flow?.to === node.id) ||
            (state.flow?.from === node.id && state.flow?.to === parent.id)
          const lineColor = isFlowEdge
            ? state.flow?.kind === 'return'
              ? SAGE
              : AMBER
            : on
              ? pal.edgeOn
              : pal.edge
          return (
            <Line
              key={`edge-${node.id}`}
              points={[
                [parent.x, parent.y, -0.05],
                [node.x, node.y, -0.05],
              ]}
              color={lineColor}
              lineWidth={isFlowEdge ? 3.5 : on ? 2.4 : 1.2}
              transparent
              opacity={on || isFlowEdge ? 1 : 0.45}
            />
          )
        })}

        {flowFrom && flowTo && state.flow && (
          <EdgePacket
            from={[flowFrom.x, flowFrom.y, 0.25]}
            to={[flowTo.x, flowTo.y, 0.25]}
            color={state.flow.kind === 'return' ? SAGE : AMBER}
            inkColor={state.flow.kind === 'return' ? pal.inkSage : pal.inkAmber}
            label={state.flow.label}
            triggerKey={`call-${stepIndex}-${flowFrom.id}-${flowTo.id}`}
            pal={pal}
            reduced={reduced}
          />
        )}

        {nodes.map((node) => {
          const isActive = state.active === node.id
          const isDone = node.id in state.done
          const isEntered = entered.has(node.id)
          const isRepeated = repeated.has(node.id)
          const color = isActive ? AMBER : isDone ? SAGE : isEntered ? BLUE : pal.dim
          return (
            <Bob key={node.id} active={isActive} position={[node.x, node.y, 0]} lift={1.12} reduced={reduced}>
              <mesh castShadow>
                <sphereGeometry args={[0.48, 28, 22]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.38}
                  metalness={0.05}
                  emissive={isActive ? AMBER : isDone ? SAGE : '#000000'}
                  emissiveIntensity={isActive ? 0.42 : isDone ? 0.14 : 0}
                />
              </mesh>
              {isRepeated && isEntered && (
                <mesh rotation={[0, 0, 0]}>
                  <torusGeometry args={[0.66, 0.045, 12, 32]} />
                  <meshStandardMaterial color={CORAL} emissive={CORAL} emissiveIntensity={0.45} />
                </mesh>
              )}
              <Tag
                position={[0, 0.94, 0.28]}
                text={node.label}
                color={isEntered ? pal.text : pal.muted}
                outline={pal.halo}
                weight={700}
                size={0.54}
                opacity={isEntered ? 1 : 0.85}
                renderOrder={14}
              />
              {isDone && (
                <Tag
                  position={[0, -0.94, 0.28]}
                  text={typeof state.done[node.id] === 'string' ? state.done[node.id] : `= ${state.done[node.id]}`}
                  color={pal.inkSage}
                  weight={700}
                  size={0.52}
                  chip={pal.chip}
                  border={pal.inkSage}
                  renderOrder={15}
                />
              )}
            </Bob>
          )
        })}

        {/* 3D Call Stack Tower */}
        <group position={[stackX, minY - 0.25, 0]}>
          {state.stack.map((item, idx) => {
            const isTop = idx === state.stack.length - 1
            return (
              <Bob key={`${item}-${idx}`} active={isTop} position={[0, idx * 0.86, 0]} lift={1.06} reduced={reduced}>
                <RoundedBox args={[2.55, 0.72, 0.68]} radius={0.1} smoothness={3} castShadow receiveShadow>
                  <meshStandardMaterial
                    color={isTop ? AMBER : BLUE}
                    roughness={0.4}
                    metalness={0.05}
                    emissive={isTop ? AMBER : '#000000'}
                    emissiveIntensity={isTop ? 0.28 : 0}
                  />
                </RoundedBox>
                <Tag position={[0, 0, 0.48]} text={item} color={pal.textOnBright} weight={700} size={0.52} renderOrder={14} />
              </Bob>
            )
          })}
          <RoundedBox args={[2.85, 0.14, 0.95]} radius={0.05} smoothness={2} position={[0, -0.48, 0]} receiveShadow>
            <meshStandardMaterial color={pal.idle} roughness={0.6} />
          </RoundedBox>
          <Tag
            position={[0, -1.08, 0.2]}
            text="Call Stack"
            color={pal.text}
            weight={700}
            size={0.5}
            chip={pal.chip}
            border={pal.chipBorder}
            renderOrder={14}
            sans
          />
        </group>
      </group>
    </group>
  )
}

/* ---------- Scalars (compact 3D register blocks) ---------- */
function ScalarGroup({
  scalars,
  pal,
  offset,
  reduced,
}: {
  scalars: NonNullable<Step['scalars']>
  pal: Palette
  offset: [number, number]
  reduced: boolean
}) {
  const gap = 2.05
  return (
    <group position={[offset[0], offset[1], 0]}>
      {scalars.map((item, i) => {
        const x = (i - (scalars.length - 1) / 2) * gap
        return (
          <Bob key={item.name} active={item.changed} position={[x, 0, 0]} lift={1.08} reduced={reduced}>
            <RoundedBox args={[1.9, 1.18, 0.72]} radius={0.14} smoothness={3} castShadow receiveShadow>
              <meshStandardMaterial
                color={item.changed ? AMBER : pal.idle}
                roughness={0.42}
                metalness={0.05}
                emissive={item.changed ? AMBER : '#000000'}
                emissiveIntensity={item.changed ? 0.35 : 0}
              />
            </RoundedBox>
            <Tag
              position={[0, 0, 0.5]}
              text={item.value}
              color={item.changed ? pal.textOnBright : pal.text}
              outline={item.changed ? undefined : pal.halo}
              weight={700}
              size={0.62}
              renderOrder={14}
            />
            <Tag
              position={[0, 1.08, 0.2]}
              text={item.name}
              color={pal.text}
              outline={pal.halo}
              weight={700}
              size={0.5}
              renderOrder={13}
            />
          </Bob>
        )
      })}
    </group>
  )
}

/* ---------- 3D Grid (BFS 2D, DFS 2D, Sieve of Eratosthenes) ---------- */
function GridTile({
  cell,
  x,
  z,
  color,
  emissive,
  textColor,
  halo,
  size = 0.52,
  reduced,
}: {
  cell: GridCell
  x: number
  z: number
  color: string
  emissive: boolean
  textColor: string
  halo: string
  size?: number
  reduced: boolean
}) {
  const boxRef = useRef<THREE.Mesh>(null)
  const tagRef = useRef<THREE.Group>(null)
  const targetH = cell.state === 'wall' ? Math.min(cell.height, 0.92) : cell.height
  const curH = useRef(targetH)

  useFrame(() => {
    const box = boxRef.current
    const tag = tagRef.current
    if (!box) return
    const speed = reduced ? 1 : 0.2
    curH.current += (targetH - curH.current) * speed
    box.scale.y = Math.max(0.12, curH.current)
    box.position.y = curH.current / 2
    if (tag) tag.position.y = curH.current + 0.38
  })

  return (
    <group position={[x, 0, z]}>
      <RoundedBox ref={boxRef} args={[1.02, 1, 1.02]} radius={0.08} smoothness={3} position={[0, targetH / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={color}
          roughness={cell.state === 'wall' ? 0.72 : 0.42}
          metalness={0.04}
          emissive={emissive ? color : '#000000'}
          emissiveIntensity={emissive ? 0.32 : 0}
          transparent={cell.state === 'composite'}
          opacity={cell.state === 'composite' ? 0.56 : 1}
        />
      </RoundedBox>
      {cell.label && (
        <group ref={tagRef} position={[0, targetH + 0.38, 0]}>
          <Tag
            position={[0, 0, 0]}
            text={cell.label}
            color={textColor}
            outline={halo}
            weight={700}
            size={size}
            depthTest
            renderOrder={3}
            opacity={cell.state === 'composite' ? 0.65 : 1}
          />
        </group>
      )}
    </group>
  )
}

function Grid3DGroup({ view, pal, reduced }: { view: GridView; pal: Palette; reduced: boolean }) {
  const gap = 1.2
  const xOf = (c: number) => (c - (view.cols - 1) / 2) * gap
  const zOf = (r: number) => (r - (view.rows - 1) / 2) * gap
  const boardW = view.cols * gap
  const boardD = view.rows * gap

  const colorFor = (state: GridCell['state']) => {
    switch (state) {
      case 'wall':
        return pal.wall
      case 'active':
        return AMBER
      case 'marked':
        return CORAL
      case 'path':
      case 'prime':
      case 'start':
        return SAGE
      case 'goal':
        return CORAL
      case 'queued':
        return BLUE
      case 'visited':
        return '#4e7966'
      case 'composite':
        return pal.dim
      default:
        return pal.idle
    }
  }

  return (
    <group position={[view.queueLabel ? -1.95 : 0, -0.65, 0]}>
      {view.title && (
        <Tag
          position={[0, 2.45, -(boardD / 2) - 1.0]}
          text={view.title}
          color={pal.text}
          weight={700}
          size={0.56}
          chip={pal.chip}
          border={pal.chipBorder}
          renderOrder={16}
          sans
        />
      )}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[boardW + 0.65, 0.1, boardD + 0.65]} />
        <meshStandardMaterial color={pal.floor} roughness={0.9} />
      </mesh>
      {view.cells.map((cell) => {
        const color = colorFor(cell.state)
        const emissive = cell.state === 'active' || cell.state === 'path' || cell.state === 'marked' || cell.state === 'goal'
        const textColor = cell.state === 'wall' ? pal.textOnWall : pal.text
        return (
          <GridTile
            key={`${cell.r}-${cell.c}`}
            cell={cell}
            x={xOf(cell.c)}
            z={zOf(cell.r)}
            color={color}
            emissive={emissive}
            textColor={textColor}
            halo={pal.halo}
            reduced={reduced}
          />
        )
      })}

      {/* Optional Queue / Stack side strip */}
      {view.queueLabel && (
        <group position={[boardW / 2 + 2.5, 0.2, 0]}>
          <Tag
            position={[0, 2.95, 0]}
            text={view.queueLabel}
            color={pal.inkBlue}
            weight={700}
            size={0.52}
            chip={pal.chip}
            border={pal.inkBlue}
            renderOrder={16}
            sans
          />
          {(view.queueItems ?? []).map((item, idx) => (
            <group key={`${item}-${idx}`} position={[0, 2.1 - idx * 0.78, 0]}>
              <RoundedBox args={[2.85, 0.56, 0.5]} radius={0.08} smoothness={2} castShadow>
                <meshStandardMaterial color={idx === 0 ? AMBER : BLUE} roughness={0.4} />
              </RoundedBox>
              <Tag position={[0, 0, 0.4]} text={item} color={pal.textOnBright} weight={700} size={0.44} renderOrder={14} />
            </group>
          ))}
          {(view.queueItems?.length ?? 0) === 0 && (
            <Tag position={[0, 1.8, 0]} text="(rỗng)" color={pal.muted} outline={pal.halo} size={0.46} sans />
          )}
        </group>
      )}
    </group>
  )
}

/* ---------- 3D Weighted Graph (Dijkstra) ---------- */
function Graph3DGroup({
  view,
  pal,
  offset = [0, 0],
  stepIndex,
  reduced,
}: {
  view: GraphView
  pal: Palette
  offset?: [number, number]
  stepIndex: number
  reduced: boolean
}) {
  const byId = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view.nodes])
  const flowFrom = view.flow ? byId.get(view.flow.from) : undefined
  const flowTo = view.flow ? byId.get(view.flow.to) : undefined

  return (
    <group position={[offset[0] + (view.pqLabel ? -1.85 : 0), offset[1], 0]}>
      {view.title && (
        <Tag
          position={[0, 3.6, 0]}
          text={view.title}
          color={pal.text}
          weight={700}
          size={0.54}
          chip={pal.chip}
          border={pal.chipBorder}
          renderOrder={16}
          sans
        />
      )}
      {view.edges.map((edge) => {
        const a = byId.get(edge.from)
        const b = byId.get(edge.to)
        if (!a || !b) return null
        const color =
          edge.state === 'relaxed'
            ? SAGE
            : edge.state === 'inspect'
              ? AMBER
              : edge.state === 'tree'
                ? SAGE
                : edge.state === 'rejected'
                  ? CORAL
                  : pal.edge
        const inkColor =
          edge.state === 'relaxed'
            ? pal.inkSage
            : edge.state === 'inspect'
              ? pal.inkAmber
              : edge.state === 'rejected'
                ? pal.inkCoral
                : pal.text
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        const isDirected = edge.directed ?? view.directed
        const vFrom = new THREE.Vector3(a.x, a.y, -0.1)
        const vTo = new THREE.Vector3(b.x, b.y, -0.1)
        const edgeDir = vTo.clone().sub(vFrom)
        const edgeLen = edgeDir.length()
        const arrowFrom = edgeLen > 1.3 ? vFrom.clone().lerp(vTo, 0.42) : vFrom
        const arrowTo = edgeLen > 1.3 ? vTo.clone().addScaledVector(edgeDir.normalize(), -0.62) : vTo
        return (
          <group key={`${edge.from}-${edge.to}`}>
            <Line
              points={[
                [a.x, a.y, -0.1],
                [b.x, b.y, -0.1],
              ]}
              color={color}
              lineWidth={
                edge.state === 'relaxed' || edge.state === 'inspect' || edge.state === 'rejected'
                  ? 4
                  : edge.state === 'tree'
                    ? 3
                    : 1.8
              }
            />
            {isDirected && edgeLen > 0.2 && <ArrowHead from={arrowFrom} to={arrowTo} color={color} />}
            {edge.weight !== undefined && (
              <Tag
                position={[mx, my + 0.14, 0.25]}
                text={edge.weight}
                color={inkColor}
                weight={700}
                size={0.48}
                chip={pal.chip}
                border={
                  edge.state === 'relaxed'
                    ? pal.inkSage
                    : edge.state === 'inspect'
                      ? pal.inkAmber
                      : edge.state === 'rejected'
                        ? pal.inkCoral
                        : pal.chipBorder
                }
                renderOrder={13}
              />
            )}
          </group>
        )
      })}

      {flowFrom && flowTo && view.flow && (
        <EdgePacket
          from={[flowFrom.x, flowFrom.y, 0.25]}
          to={[flowTo.x, flowTo.y, 0.25]}
          color={view.flow.good ? SAGE : AMBER}
          inkColor={view.flow.good ? pal.inkSage : pal.inkAmber}
          label={view.flow.label}
          triggerKey={`graph-${stepIndex}-${flowFrom.id}-${flowTo.id}`}
          pal={pal}
          reduced={reduced}
        />
      )}

      {view.nodes.map((node) => {
        const isActive = node.state === 'active'
        const isBright = isActive || node.state === 'settled' || node.state === 'path' || node.state === 'frontier'
        const color =
          isActive
            ? AMBER
            : node.state === 'settled' || node.state === 'path'
              ? SAGE
              : node.state === 'frontier'
                ? BLUE
                : pal.idle
        const distY = node.y < 0 ? -0.96 : 0.96
        return (
          <Bob key={node.id} active={isActive} position={[node.x, node.y, 0]} lift={1.12} reduced={reduced}>
            <mesh castShadow>
              <sphereGeometry args={[0.56, 28, 22]} />
              <meshStandardMaterial
                color={color}
                roughness={0.38}
                metalness={0.05}
                emissive={isActive ? AMBER : node.state === 'settled' ? SAGE : '#000000'}
                emissiveIntensity={isActive ? 0.42 : node.state === 'settled' ? 0.14 : 0}
              />
            </mesh>
            <Tag
              position={[0, 0, 0.64]}
              text={node.label}
              color={isBright ? pal.textOnBright : pal.text}
              outline={isBright ? undefined : pal.halo}
              weight={700}
              size={0.64}
              renderOrder={15}
            />
            {(node.badge !== undefined || node.dist !== undefined) && (
              <Tag
                position={[0, distY, 0.22]}
                text={node.badge ?? `d=${node.dist}`}
                color={node.state === 'settled' ? pal.inkSage : isActive ? pal.inkAmber : pal.text}
                weight={700}
                size={0.5}
                chip={pal.chip}
                border={node.state === 'settled' ? pal.inkSage : isActive ? pal.inkAmber : pal.chipBorder}
                renderOrder={16}
              />
            )}
          </Bob>
        )
      })}

      {view.pqLabel && (
        <group position={[6.3, 0, 0]}>
          <Tag
            position={[0, 2.75, 0]}
            text={view.pqLabel}
            color={pal.inkAmber}
            weight={700}
            size={0.48}
            chip={pal.chip}
            border={pal.inkAmber}
            renderOrder={16}
            sans
          />
          {(view.pqItems ?? []).map((item, idx) => (
            <group key={`${item}-${idx}`} position={[0, 1.92 - idx * 0.76, 0]}>
              <RoundedBox args={[3.15, 0.58, 0.5]} radius={0.08} smoothness={2} castShadow>
                <meshStandardMaterial color={idx === 0 ? AMBER : BLUE} roughness={0.4} />
              </RoundedBox>
              <Tag position={[0, 0, 0.4]} text={item} color={pal.textOnBright} weight={700} size={0.44} renderOrder={14} sans />
            </group>
          ))}
        </group>
      )}
    </group>
  )
}

/* ---------- 3D DP 2D Table (0/1 Knapsack, LCS) ---------- */
function Table3DGroup({ view, pal, reduced }: { view: TableView; pal: Palette; reduced: boolean }) {
  const rows = view.rowHeaders.length
  const cols = view.colHeaders.length
  const gap = 1.34
  const xOf = (c: number) => (c - (cols - 1) / 2) * gap
  const zOf = (r: number) => (r - (rows - 1) / 2) * gap

  const maxV = useMemo(() => {
    let m = 1
    view.values.forEach((row) =>
      row.forEach((v) => {
        if (v !== null && v > m) m = v
      }),
    )
    return m
  }, [view.values])

  const hOf = (v: number | null) => (v === null ? 0.14 : 0.32 + (v / maxV) * 1.75)
  const pathSet = useMemo(() => new Set((view.path ?? []).map(([r, c]) => `${r},${c}`)), [view.path])
  const depSet = useMemo(() => new Set((view.deps ?? []).map((d) => `${d.from[0]},${d.from[1]}`)), [view.deps])

  return (
    <group position={[1.15, -0.75, 0]}>
      {view.title && (
        <Tag
          position={[0, 3.15, -(rows * gap) / 2 - 1.55]}
          text={view.title}
          color={pal.text}
          weight={700}
          size={0.56}
          chip={pal.chip}
          border={pal.chipBorder}
          renderOrder={16}
          sans
        />
      )}

      {/* Column headers */}
      {view.colHeaders.map((hdr, c) => (
        <Tag
          key={`ch-${c}`}
          position={[xOf(c), 0.48, zOf(0) - 1.24]}
          text={hdr}
          color={pal.text}
          weight={700}
          size={0.48}
          chip={pal.chip}
          border={pal.chipBorder}
          renderOrder={11}
        />
      ))}

      {/* Row headers */}
      {view.rowHeaders.map((hdr, r) => (
        <Tag
          key={`rh-${r}`}
          position={[xOf(0) - 2.35, 0.38, zOf(r)]}
          text={hdr}
          color={pal.text}
          weight={700}
          size={0.46}
          chip={pal.chip}
          border={pal.chipBorder}
          renderOrder={11}
          sans
        />
      ))}

      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[cols * gap + 0.7, 0.1, rows * gap + 0.7]} />
        <meshStandardMaterial color={pal.floor} roughness={0.9} />
      </mesh>

      {view.values.map((row, r) =>
        row.map((val, c) => {
          const key = `${r},${c}`
          const isActive = view.active?.[0] === r && view.active?.[1] === c
          const isPath = pathSet.has(key)
          const isDep = depSet.has(key)
          const color = isActive
            ? AMBER
            : isPath
              ? SAGE
              : isDep
                ? BLUE
                : val === null
                  ? pal.dim
                  : pal.idle
          return (
            <GridTile
              key={key}
              cell={{
                r,
                c,
                label: val === null ? '' : String(val),
                height: hOf(val),
                state: val === null ? 'composite' : isActive ? 'active' : isPath ? 'path' : 'idle',
              }}
              x={xOf(c)}
              z={zOf(r)}
              color={color}
              emissive={isActive || isPath || isDep}
              textColor={pal.text}
              halo={pal.halo}
              size={0.56}
              reduced={reduced}
            />
          )
        }),
      )}

      {/* Curved 3D dependency arrows into active cell */}
      {view.active &&
        (view.deps ?? []).map((dep, idx) => {
          const [fr, fc] = dep.from
          const [tr, tc] = view.active!
          const start: [number, number, number] = [xOf(fc), hOf(view.values[fr]?.[fc] ?? 0) + 0.56, zOf(fr) - 0.12]
          const end: [number, number, number] = [xOf(tc), hOf(view.values[tr]?.[tc] ?? 0) + 0.72, zOf(tr) - 0.24]
          const peakY = Math.max(start[1], end[1]) + 1.12 + idx * 0.48
          const mid: [number, number, number] = [(start[0] + end[0]) / 2, peakY, (start[2] + end[2]) / 2]
          const arrowColor = dep.chosen ? SAGE : BLUE
          const inkColor = dep.chosen ? pal.inkSage : pal.inkBlue
          return (
            <group key={`dep-${idx}`}>
              <QuadraticBezierLine start={start} mid={mid} end={end} color={arrowColor} lineWidth={dep.chosen ? 3.5 : 2.2} />
              {dep.label && (
                <Tag
                  position={[mid[0], mid[1] + 0.38, mid[2]]}
                  text={dep.label}
                  color={inkColor}
                  weight={700}
                  size={0.5}
                  chip={pal.chip}
                  border={inkColor}
                  renderOrder={20}
                  sans
                />
              )}
            </group>
          )
        })}
    </group>
  )
}

/* ---------- 3D Segment Tree ---------- */
function SegTree3DGroup({ view, pal, reduced }: { view: SegTreeView; pal: Palette; reduced: boolean }) {
  const segXs = view.nodes.map((n) => n.x)
  const segYs = view.nodes.map((n) => n.y)
  const minX = safeMin(segXs)
  const maxX = safeMax(segXs)
  const minY = safeMin(segYs)
  const maxY = safeMax(segYs)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const byId = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view.nodes])

  return (
    <group position={[-cx, -cy, 0]}>
      {view.title && (
        <Tag
          position={[cx, maxY + 1.48, 0.2]}
          text={view.title}
          color={pal.inkAmber}
          weight={700}
          size={0.56}
          chip={pal.chip}
          border={pal.inkAmber}
          renderOrder={18}
          sans
        />
      )}

      {view.nodes.map((nd) => {
        const parent = nd.parent ? byId.get(nd.parent) : undefined
        if (!parent) return null
        const activeEdge = nd.state !== 'idle'
        const edgeColor =
          nd.state === 'covered'
            ? SAGE
            : nd.state === 'updated'
              ? CORAL
              : nd.state === 'partial'
                ? BLUE
                : pal.edge
        return (
          <Line
            key={`segedge-${nd.id}`}
            points={[
              [parent.x, parent.y, -0.1],
              [nd.x, nd.y, -0.1],
            ]}
            color={edgeColor}
            lineWidth={activeEdge ? 3.2 : 1.5}
            transparent
            opacity={activeEdge ? 1 : 0.52}
          />
        )
      })}

      {view.nodes.map((nd) => {
        const isActive = nd.state === 'covered' || nd.state === 'updated' || nd.state === 'active'
        const isBright = isActive || nd.state === 'partial'
        const color =
          nd.state === 'covered'
            ? SAGE
            : nd.state === 'updated'
              ? CORAL
              : nd.state === 'partial'
                ? BLUE
                : nd.state === 'active'
                  ? AMBER
                  : pal.idle
        return (
          <Bob key={nd.id} active={isActive} position={[nd.x, nd.y, 0]} lift={1.08} reduced={reduced}>
            <RoundedBox args={[1.76, 1.08, 0.56]} radius={0.14} smoothness={3} castShadow receiveShadow>
              <meshStandardMaterial
                color={color}
                roughness={0.42}
                metalness={0.04}
                emissive={isActive ? color : '#000000'}
                emissiveIntensity={isActive ? 0.34 : 0}
              />
            </RoundedBox>
            <Tag
              position={[0, 0.06, 0.46]}
              text={nd.value}
              color={isBright ? pal.textOnBright : pal.text}
              outline={isBright ? undefined : pal.halo}
              weight={700}
              size={0.64}
              renderOrder={15}
            />
            <Tag
              position={[0, -0.88, 0.28]}
              text={`[${nd.l}..${nd.r}]`}
              color={nd.state === 'covered' ? pal.inkSage : pal.text}
              weight={700}
              size={0.46}
              chip={pal.chip}
              border={nd.state === 'covered' ? pal.inkSage : pal.chipBorder}
              renderOrder={14}
            />
          </Bob>
        )
      })}
    </group>
  )
}

/* ---------- 3D Monotonic Deque Channel + Window Answer Strip ---------- */
function DequeBlock({
  item,
  targetX,
  targetH,
  color,
  emissive,
  pal,
  reduced,
}: {
  item: DequeItem
  targetX: number
  targetH: number
  color: string
  emissive: boolean
  pal: Palette
  reduced: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const boxRef = useRef<THREE.Mesh>(null)
  const valueTagRef = useRef<THREE.Group>(null)
  const currentH = useRef(targetH)
  const isPopFront = item.state === 'pop-front'
  const isPopBack = item.state === 'pop-back'
  const isActive = item.state !== undefined && item.state !== 'idle'

  useFrame(({ clock }) => {
    const g = groupRef.current
    const box = boxRef.current
    const valTag = valueTagRef.current
    if (!g || !box) return

    const lerpRate = reduced ? 1 : 0.22
    currentH.current += (targetH - currentH.current) * lerpRate
    const h = currentH.current

    box.scale.y = h
    box.position.y = h / 2
    if (valTag) valTag.position.y = h + 0.44

    const shiftX = isPopFront ? -0.32 : isPopBack ? 0.32 : 0
    const liftY = isPopFront || isPopBack ? 0.22 : isActive && !reduced ? Math.sin(clock.elapsedTime * 3.2) * 0.04 : 0
    const shiftZ = isActive ? 0.14 : 0

    g.position.x += (targetX + shiftX - g.position.x) * lerpRate
    g.position.y += (liftY - g.position.y) * lerpRate
    g.position.z += (shiftZ - g.position.z) * lerpRate
  })

  return (
    <group ref={groupRef} position={[targetX, 0, 0]}>
      <RoundedBox
        ref={boxRef}
        args={[0.88, 1, 0.84]}
        radius={0.09}
        smoothness={3}
        position={[0, targetH / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={color}
          roughness={0.4}
          metalness={0.06}
          emissive={emissive ? color : '#000000'}
          emissiveIntensity={emissive ? 0.36 : 0}
        />
      </RoundedBox>
      <group ref={valueTagRef} position={[0, targetH + 0.44, 0.2]}>
        <Tag
          position={[0, 0, 0]}
          text={item.value}
          color={pal.text}
          outline={pal.halo}
          weight={700}
          size={0.58}
          renderOrder={12}
        />
      </group>
      <Tag
        position={[0, -0.42, 0.58]}
        text={`#${item.index}`}
        color={isPopFront || isPopBack ? pal.inkCoral : item.state === 'answer' ? pal.inkSage : pal.inkBlue}
        weight={700}
        size={0.44}
        chip={pal.chip}
        border={isPopFront || isPopBack ? pal.inkCoral : item.state === 'answer' ? pal.inkSage : pal.chipBorder}
        renderOrder={11}
      />
    </group>
  )
}

function Deque3DGroup({
  view,
  pal,
  offset,
  reduced,
}: {
  view: DequeView
  pal: Palette
  offset: [number, number]
  reduced: boolean
}) {
  const gap = 1.24
  const slotCount = Math.max(view.capacity ?? 4, view.items.length, 3)
  const trackW = slotCount * gap + 0.9
  const heightOf = (v: number) =>
    0.52 + (view.maxVal === view.minVal ? 0.5 : (v - view.minVal) / (view.maxVal - view.minVal)) * 1.48

  const itemX = (pos: number) => {
    const count = view.items.length
    return (pos - (count - 1) / 2) * gap
  }

  const colorFor = (state: DequeItem['state']) => {
    switch (state) {
      case 'answer':
        return SAGE
      case 'front':
        return BLUE
      case 'push-back':
      case 'back':
        return AMBER
      case 'pop-front':
      case 'pop-back':
        return CORAL
      default:
        return pal.idle
    }
  }

  const hasAnswers = (view.answers?.length ?? 0) > 0
  const baseY = hasAnswers ? offset[1] - 0.65 : offset[1] - 1.25

  return (
    <group position={[offset[0], baseY, 0]}>
      {/* Combined title & monotonic order badge positioned cleanly left of the channel */}
      <Tag
        position={[-(trackW / 2) - 1.55, 2.02, 0.25]}
        text={view.orderLabel ? `${view.title} · ${view.orderLabel}` : view.title}
        color={pal.inkBlue}
        weight={700}
        size={0.46}
        chip={pal.chip}
        border={pal.inkBlue}
        renderOrder={15}
        sans
      />

      {/* Open-ended 3D Deque Channel Floor & Parallel Guide Rails */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[trackW + 0.4, 0.1, 1.5]} />
        <meshStandardMaterial color={pal.floor} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.08, 0.72]}>
        <boxGeometry args={[trackW + 0.4, 0.14, 0.09]} />
        <meshStandardMaterial color={pal.rail} emissive={pal.rail} emissiveIntensity={0.22} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.08, -0.72]}>
        <boxGeometry args={[trackW + 0.4, 0.14, 0.09]} />
        <meshStandardMaterial color={pal.rail} emissive={pal.rail} emissiveIntensity={0.22} roughness={0.45} />
      </mesh>

      {/* Left Gate: FRONT (pop_front / min-max answer) */}
      <group position={[-(trackW / 2) - 0.26, 0, 0]}>
        <mesh position={[0, 0.36, 0.72]}>
          <boxGeometry args={[0.1, 0.68, 0.12]} />
          <meshStandardMaterial
            color={view.frontOp ? CORAL : BLUE}
            emissive={view.frontOp ? CORAL : BLUE}
            emissiveIntensity={0.35}
          />
        </mesh>
        <mesh position={[0, 0.36, -0.72]}>
          <boxGeometry args={[0.1, 0.68, 0.12]} />
          <meshStandardMaterial
            color={view.frontOp ? CORAL : BLUE}
            emissive={view.frontOp ? CORAL : BLUE}
            emissiveIntensity={0.35}
          />
        </mesh>
        <Tag
          position={[-0.98, 0.3, 0.35]}
          text="FRONT"
          color={view.frontOp ? pal.inkCoral : pal.inkBlue}
          weight={700}
          size={0.44}
          chip={pal.chip}
          border={view.frontOp ? pal.inkCoral : pal.inkBlue}
          renderOrder={15}
        />
        {view.frontOp && (
          <Tag
            position={[-1.65, 1.12, 0.45]}
            text={view.frontOp}
            color={pal.inkCoral}
            weight={700}
            size={0.44}
            chip={pal.chip}
            border={pal.inkCoral}
            renderOrder={18}
            sans
          />
        )}
      </group>

      {/* Right Gate: BACK (push_back / pop_back) */}
      <group position={[trackW / 2 + 0.26, 0, 0]}>
        <mesh position={[0, 0.36, 0.72]}>
          <boxGeometry args={[0.1, 0.68, 0.12]} />
          <meshStandardMaterial
            color={view.backOp?.includes('pop') ? CORAL : AMBER}
            emissive={view.backOp?.includes('pop') ? CORAL : AMBER}
            emissiveIntensity={0.35}
          />
        </mesh>
        <mesh position={[0, 0.36, -0.72]}>
          <boxGeometry args={[0.1, 0.68, 0.12]} />
          <meshStandardMaterial
            color={view.backOp?.includes('pop') ? CORAL : AMBER}
            emissive={view.backOp?.includes('pop') ? CORAL : AMBER}
            emissiveIntensity={0.35}
          />
        </mesh>
        <Tag
          position={[0.98, 0.3, 0.35]}
          text="BACK"
          color={view.backOp?.includes('pop') ? pal.inkCoral : pal.inkAmber}
          weight={700}
          size={0.44}
          chip={pal.chip}
          border={view.backOp?.includes('pop') ? pal.inkCoral : pal.inkAmber}
          renderOrder={15}
        />
        {view.backOp && (
          <Tag
            position={[1.65, 1.12, 0.45]}
            text={view.backOp}
            color={view.backOp.includes('pop') ? pal.inkCoral : pal.inkAmber}
            weight={700}
            size={0.44}
            chip={pal.chip}
            border={view.backOp.includes('pop') ? pal.inkCoral : pal.inkAmber}
            renderOrder={18}
            sans
          />
        )}
      </group>

      {/* Deque Blocks (keyed by original array index so surviving blocks slide smoothly left!) */}
      {view.items.map((item, pos) => {
        const color = colorFor(item.state)
        const emissive = item.state !== undefined && item.state !== 'idle'
        return (
          <DequeBlock
            key={item.index}
            item={item}
            targetX={itemX(pos)}
            targetH={heightOf(item.value)}
            color={color}
            emissive={emissive}
            pal={pal}
            reduced={reduced}
          />
        )
      })}

      {view.items.length === 0 && (
        <Tag
          position={[0, 0.72, 0.25]}
          text="deque rỗng"
          color={pal.muted}
          outline={pal.halo}
          weight={600}
          size={0.48}
          renderOrder={12}
          sans
        />
      )}

      {/* Window Answers Strip ans[] */}
      {view.answers && view.answers.length > 0 && (() => {
        const ansGap = 1.26
        const ansSpan = view.answers.length * ansGap
        return (
          <group position={[0, -2.02, 0.15]}>
            <Tag
              position={[-(ansSpan / 2) - 1.35, 0.24, 0.2]}
              text={view.answerLabel ?? 'ans[]'}
              color={pal.inkSage}
              weight={700}
              size={0.46}
              chip={pal.chip}
              border={pal.inkSage}
              renderOrder={14}
              sans
            />
            <mesh position={[0, -0.06, 0]} receiveShadow>
              <boxGeometry args={[ansSpan + 0.5, 0.08, 1.05]} />
              <meshStandardMaterial color={pal.floor} roughness={0.88} />
            </mesh>
            {view.answers.map((ans, idx) => {
              const x = (idx - (view.answers!.length - 1) / 2) * ansGap
              const filled = ans.value !== null
              const isAct = Boolean(ans.active)
              const tileColor = isAct ? SAGE : filled ? pal.idle : pal.dim
              return (
                <group key={ans.window} position={[x, 0, 0]}>
                  <RoundedBox
                    args={[1.04, isAct ? 0.64 : 0.48, 0.74]}
                    radius={0.08}
                    smoothness={2}
                    position={[0, isAct ? 0.32 : 0.24, 0]}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial
                      color={tileColor}
                      roughness={0.42}
                      metalness={0.05}
                      emissive={isAct ? SAGE : '#000000'}
                      emissiveIntensity={isAct ? 0.34 : 0}
                      transparent={!filled}
                      opacity={filled ? 1 : 0.48}
                    />
                  </RoundedBox>
                  <Tag
                    position={[0, isAct ? 0.36 : 0.28, 0.45]}
                    text={filled ? ans.value! : '·'}
                    color={isAct ? pal.textOnBright : filled ? pal.text : pal.muted}
                    outline={isAct ? undefined : pal.halo}
                    weight={700}
                    size={0.5}
                    renderOrder={13}
                  />
                  <Tag
                    position={[0, -0.36, 0.42]}
                    text={ans.window}
                    color={isAct ? pal.inkSage : pal.muted}
                    outline={pal.halo}
                    weight={600}
                    size={0.36}
                    renderOrder={12}
                  />
                </group>
              )
            })}
          </group>
        )
      })()}
    </group>
  )
}

/* ---------- 3D Monotonic Answer Space Ruler (Binary Search on Answer) ---------- */
function RulerMarker({
  targetX,
  y,
  color,
  emissive,
  reduced,
  children,
}: {
  targetX: number
  y: number
  color: string
  emissive?: boolean
  reduced: boolean
  children?: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const rate = reduced ? 1 : 0.22
    g.position.x += (targetX - g.position.x) * rate
  })
  return (
    <group ref={ref} position={[targetX, y, 0]}>
      <mesh castShadow>
        <octahedronGeometry args={[0.24, 0]} />
        <meshStandardMaterial
          color={color}
          roughness={0.35}
          metalness={0.08}
          emissive={emissive ? color : '#000000'}
          emissiveIntensity={emissive ? 0.42 : 0}
        />
      </mesh>
      {children}
    </group>
  )
}

function AnswerSpace3DGroup({
  view,
  pal,
  offset,
  reduced,
}: {
  view: AnswerSpaceView
  pal: Palette
  offset: [number, number]
  reduced: boolean
}) {
  const span = 10.6
  const denom = Math.max(1, view.max - view.min)
  const xOf = (v: number) => {
    const clamped = Math.min(view.max, Math.max(view.min, v))
    return ((clamped - view.min) / denom - 0.5) * span
  }

  const hasRange = view.l <= view.r
  const xL = xOf(view.l)
  const xR = xOf(view.r)
  const rangeW = hasRange ? Math.max(0.28, xR - xL) : 0
  const rangeMidX = (xL + xR) / 2

  // Prevent l and r chips from colliding when the interval narrows
  const minSep = 1.65
  const sep = xR - xL
  const lLabelX = hasRange && sep < minSep ? rangeMidX - minSep / 2 : xL
  const rLabelX = hasRange && sep < minSep ? rangeMidX + minSep / 2 : xR

  const midColor =
    view.status === 'ok' || view.status === 'done'
      ? SAGE
      : view.status === 'fail'
        ? CORAL
        : AMBER
  const midInk =
    view.status === 'ok' || view.status === 'done'
      ? pal.inkSage
      : view.status === 'fail'
        ? pal.inkCoral
        : pal.inkAmber

  return (
    <group position={[offset[0], offset[1] - 0.35, 0]}>
      {/* Header row above ruler: Title (left) & Best Answer (right) */}
      <Tag
        position={[-span / 2 + 1.4, 1.9, 0.25]}
        text={view.title}
        color={pal.inkBlue}
        weight={700}
        size={0.46}
        chip={pal.chip}
        border={pal.inkBlue}
        renderOrder={15}
        sans
      />
      {view.ans !== undefined && (
        <Tag
          position={[span / 2 - 1.15, 1.9, 0.25]}
          text={`ans = ${view.ans}`}
          color={pal.inkSage}
          weight={700}
          size={0.48}
          chip={pal.chip}
          border={pal.inkSage}
          renderOrder={15}
        />
      )}

      {/* Base Ruler Platform */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[span + 0.5, 0.16, 0.56]} />
        <meshStandardMaterial color={pal.dim} roughness={0.78} />
      </mesh>

      {/* Endpoint posts & numeric bounds (min / max) */}
      <mesh position={[-span / 2, 0.14, 0]}>
        <boxGeometry args={[0.09, 0.42, 0.42]} />
        <meshStandardMaterial color={pal.edge} roughness={0.6} />
      </mesh>
      <mesh position={[span / 2, 0.14, 0]}>
        <boxGeometry args={[0.09, 0.42, 0.42]} />
        <meshStandardMaterial color={pal.edge} roughness={0.6} />
      </mesh>
      <Tag
        position={[-span / 2 - 0.68, 0.04, 0.2]}
        text={view.min}
        color={pal.muted}
        outline={pal.halo}
        weight={700}
        size={0.44}
        renderOrder={11}
      />
      <Tag
        position={[span / 2 + 0.72, 0.04, 0.2]}
        text={view.max}
        color={pal.muted}
        outline={pal.halo}
        weight={700}
        size={0.44}
        renderOrder={11}
      />

      {/* Active Search Interval Beam [l..r] */}
      {hasRange && (
        <SmoothRangeBeam centerX={rangeMidX} width={rangeW + 0.18} color={BLUE} reduced={reduced} />
      )}

      {/* History Probe Pins (Monotonic ✓ / ✗ Boundary) */}
      {view.probes.map((probe) => {
        const px = xOf(probe.value)
        const pColor = probe.ok ? SAGE : CORAL
        return (
          <group key={probe.value} position={[px, 0.28, -0.18]}>
            <mesh castShadow>
              <sphereGeometry args={[0.13, 14, 14]} />
              <meshStandardMaterial
                color={pColor}
                emissive={pColor}
                emissiveIntensity={0.35}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[0, -0.14, 0]}>
              <boxGeometry args={[0.04, 0.24, 0.04]} />
              <meshStandardMaterial color={pColor} />
            </mesh>
          </group>
        )
      })}

      {/* Best Answer Pin on Ruler */}
      {view.ans !== undefined && (
        <SmoothXGroup targetX={xOf(view.ans)} y={0.36} z={0.22} reduced={reduced}>
          <mesh castShadow>
            <coneGeometry args={[0.15, 0.3, 4]} />
            <meshStandardMaterial color={SAGE} emissive={SAGE} emissiveIntensity={0.4} roughness={0.3} />
          </mesh>
        </SmoothXGroup>
      )}

      {/* Active Mid Cursor */}
      {view.mid !== undefined && (
        <RulerMarker targetX={xOf(view.mid)} y={0.56} color={midColor} emissive reduced={reduced}>
          <Tag
            position={[0, 0.62, 0.35]}
            text={view.statusLabel ? `mid=${view.mid} · ${view.statusLabel}` : `mid = ${view.mid}`}
            color={midInk}
            weight={700}
            size={0.48}
            chip={pal.chip}
            border={midInk}
            renderOrder={19}
            sans
          />
        </RulerMarker>
      )}

      {/* Lower Bound (l) & Upper Bound (r) Sliding Pointers */}
      {hasRange && (
        <>
          <SmoothXGroup targetX={xL} y={-0.22} z={0.28} reduced={reduced}>
            <mesh rotation={[0, 0, 0]}>
              <coneGeometry args={[0.13, 0.24, 4]} />
              <meshStandardMaterial color={TONE_COLOR.a} emissive={TONE_COLOR.a} emissiveIntensity={0.3} />
            </mesh>
          </SmoothXGroup>
          <SmoothXGroup targetX={lLabelX} y={-0.78} z={0.35} reduced={reduced}>
            <Tag
              position={[0, 0, 0]}
              text={`l=${view.l}`}
              color={pal.inkBlue}
              weight={700}
              size={0.46}
              chip={pal.chip}
              border={pal.inkBlue}
              renderOrder={16}
            />
          </SmoothXGroup>

          <SmoothXGroup targetX={xR} y={-0.22} z={0.28} reduced={reduced}>
            <mesh rotation={[0, 0, 0]}>
              <coneGeometry args={[0.13, 0.24, 4]} />
              <meshStandardMaterial color={TONE_COLOR.b} emissive={TONE_COLOR.b} emissiveIntensity={0.3} />
            </mesh>
          </SmoothXGroup>
          <SmoothXGroup targetX={rLabelX} y={-0.78} z={0.35} reduced={reduced}>
            <Tag
              position={[0, 0, 0]}
              text={`r=${view.r}`}
              color={pal.inkCoral}
              weight={700}
              size={0.46}
              chip={pal.chip}
              border={pal.inkCoral}
              renderOrder={16}
            />
          </SmoothXGroup>
        </>
      )}
    </group>
  )
}

/* ---------- Workbench Floor Grid ---------- */
function WorkbenchFloor({ y, span, pal }: { y: number; span: number; pal: Palette }) {
  const size = Math.max(18, Math.ceil(span * 1.8))
  return (
    <group position={[0, y, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[size * 1.4, size * 1.4]} />
        <meshStandardMaterial color={pal.floor} roughness={0.95} metalness={0} />
      </mesh>
      <gridHelper args={[size, Math.min(28, size), pal.gridMajor, pal.gridMinor]} position={[0, 0, 0]} />
    </group>
  )
}

/* ---------- Bespoke 3D Priority Printer (Circular Ring + Pointer + Vertical Stack / Output Tray) ---------- */
function docAngle(idx1: number, n: number): number {
  // Position doc 1 just clockwise from 12 o'clock so cur=0 sits cleanly at 12 o'clock
  return Math.PI / 2 - (idx1 / n) * Math.PI * 2
}

function docColorFor(state: PrinterDocState, pal: Palette): string {
  switch (state) {
    case 'selected':
    case 'counted':
      return SAGE
    case 'active':
      return AMBER
    case 'group':
      return BLUE
    case 'skipped':
      return CORAL
    case 'printed':
      return pal.dim
    default:
      return pal.idle
  }
}

function PrinterCurNeedle({
  cur,
  n,
  radius,
  reduced,
}: {
  cur: number
  n: number
  radius: number
  reduced: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  const targetAngle = cur <= 0 ? Math.PI / 2 : docAngle(cur, n)

  useFrame((_, dt) => {
    if (!ref.current) return
    const curZ = ref.current.rotation.z
    const diff = ((targetAngle - curZ + Math.PI * 3) % (Math.PI * 2)) - Math.PI
    if (reduced || Math.abs(diff) < 0.004) {
      ref.current.rotation.z = targetAngle
    } else {
      const k = Math.min(1, dt * 8.5)
      ref.current.rotation.z = curZ + diff * k
    }
  })

  const len = Math.max(1.1, radius - 0.92)
  return (
    <group ref={ref} position={[0, 0, 0.24]}>
      <mesh position={[len / 2, 0, 0]} castShadow>
        <boxGeometry args={[len, 0.14, 0.14]} />
        <meshStandardMaterial color={BLUE} emissive={BLUE} emissiveIntensity={0.45} roughness={0.3} />
      </mesh>
      <mesh position={[len + 0.18, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <coneGeometry args={[0.24, 0.44, 16]} />
        <meshStandardMaterial color={AMBER} emissive={AMBER} emissiveIntensity={0.5} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Printer3DGroup({
  view,
  pal,
  offset,
  reduced,
}: {
  view: PrinterView
  pal: Palette
  offset: [number, number]
  reduced: boolean
}) {
  const n = Math.max(1, view.docs.length)
  const radius = Math.max(3.35, Math.min(4.45, n * 0.48))
  const docPs = view.docs.map((d) => d.p)
  const maxP = safeMax(docPs, 1)
  const minP = safeMin(docPs, 0)
  const spanP = Math.max(1, maxP - minP)

  const heightOf = (p: number, state: PrinterDocState) => {
    if (state === 'printed') return 0.34
    const norm = maxP === minP ? 0.65 : (p - minP) / spanP
    return 0.8 + norm * 1.9
  }

  const ringPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    const seg = 64
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      pts.push([Math.cos(a) * radius, 0, Math.sin(a) * radius])
    }
    return pts
  }, [radius])

  const arcPoints = useMemo(() => {
    if (view.arcFrom === undefined || view.arcTo === undefined) return null
    const pts: [number, number, number][] = []
    const r = radius + 0.58
    const startA = view.arcFrom <= 0 ? Math.PI / 2 : docAngle(view.arcFrom, n)
    const endA = view.arcTo <= 0 ? Math.PI / 2 : docAngle(view.arcTo, n)
    let sweep = startA - endA
    if (sweep <= 0) sweep += Math.PI * 2
    const steps = Math.max(16, Math.round((sweep / (Math.PI * 2)) * 56))
    for (let i = 0; i <= steps; i++) {
      const a = startA - (i / steps) * sweep
      pts.push([Math.cos(a) * r, 0, -Math.sin(a) * r])
    }
    return pts
  }, [view.arcFrom, view.arcTo, n, radius])

  const ringCenterX = -2.35
  const sideX = radius + 1.55

  return (
    <group position={[offset[0], offset[1] - 0.1, 0]}>
      <Tag
        position={[ringCenterX, 3.65, 0]}
        text={view.title}
        color={pal.inkBlue}
        weight={700}
        size={0.5}
        chip={pal.chip}
        border={pal.inkBlue}
        renderOrder={16}
        sans
      />

      {/* Circular Printer Turntable */}
      <group position={[ringCenterX, -0.5, 0]}>
        <mesh position={[0, -0.14, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[radius + 0.78, radius + 0.92, 0.24, 48]} />
          <meshStandardMaterial color={pal.floor} roughness={0.86} metalness={0.08} />
        </mesh>

        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius - 0.42, radius + 0.42, 48]} />
          <meshStandardMaterial color={pal.gridMinor} roughness={0.75} transparent opacity={0.65} />
        </mesh>

        <group position={[0, 0.04, 0]}>
          <Line points={ringPoints} color={pal.rail} lineWidth={2.2} transparent opacity={0.65} />
        </group>

        {/* Clockwise Sweep Arc from cur */}
        {arcPoints && (
          <group position={[0, 0.16, 0]}>
            <Line
              points={arcPoints}
              color={view.arcHighlight ? SAGE : AMBER}
              lineWidth={4.2}
              transparent
              opacity={0.95}
            />
          </group>
        )}

        {/* Center Hub & Readout */}
        <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.08, 1.2, 0.26, 32]} />
          <meshStandardMaterial color={pal.chip} roughness={0.45} metalness={0.12} />
        </mesh>
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <PrinterCurNeedle cur={view.cur} n={n} radius={radius} reduced={reduced} />
        </group>
        <Tag
          position={[0, 0.72, 0.1]}
          text={`ans = ${view.ans}`}
          color={pal.inkSage}
          weight={700}
          size={0.5}
          chip={pal.chip}
          border={pal.inkSage}
          renderOrder={18}
        />
        <Tag
          position={[0, 0.26, 0.45]}
          text={view.cur === 0 ? 'cur = 0' : `cur = #${view.cur}`}
          color={pal.inkBlue}
          weight={600}
          size={0.4}
          outline={pal.halo}
          renderOrder={18}
        />

        {/* Marker for cur=0 (12 o'clock start gate) */}
        <group position={[0, 0.05, -(radius + 0.56)]}>
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[0.14, 0.44, 0.14]} />
            <meshStandardMaterial
              color={view.cur === 0 ? AMBER : pal.edge}
              emissive={view.cur === 0 ? AMBER : '#000000'}
              emissiveIntensity={view.cur === 0 ? 0.5 : 0}
            />
          </mesh>
          <Tag
            position={[0, 0.66, 0]}
            text="START"
            color={view.cur === 0 ? pal.inkAmber : pal.muted}
            size={0.34}
            weight={700}
            outline={pal.halo}
            renderOrder={14}
          />
        </group>

        {/* Upright Document Slabs arranged clockwise */}
        {view.docs.map((doc) => {
          const angle = docAngle(doc.idx, n)
          const x = Math.cos(angle) * radius
          const z = -Math.sin(angle) * radius
          const h = heightOf(doc.p, doc.state)
          const isPrinted = doc.state === 'printed'
          const isFocus = doc.state === 'active' || doc.state === 'selected' || doc.state === 'counted'
          const baseColor = docColorFor(doc.state, pal)
          const labelColor = isPrinted
            ? pal.muted
            : doc.state === 'active'
              ? pal.inkAmber
              : doc.state === 'selected' || doc.state === 'counted'
                ? pal.inkSage
                : doc.state === 'group'
                  ? pal.inkBlue
                  : doc.state === 'skipped'
                    ? pal.inkCoral
                    : pal.text

          return (
            <group key={doc.idx} position={[x, 0, z]}>
              <RoundedBox
                args={[0.88, h, 0.64]}
                radius={0.1}
                smoothness={2}
                position={[0, h / 2, 0]}
                castShadow={!isPrinted}
                receiveShadow
              >
                <meshStandardMaterial
                  color={baseColor}
                  roughness={isPrinted ? 0.8 : 0.36}
                  metalness={isFocus ? 0.14 : 0.05}
                  emissive={isFocus || doc.isTarget ? (doc.isTarget && !isFocus ? CORAL : baseColor) : '#000000'}
                  emissiveIntensity={isFocus ? 0.36 : doc.isTarget ? 0.2 : 0}
                  transparent={isPrinted}
                  opacity={isPrinted ? 0.36 : 1}
                />
              </RoundedBox>

              {doc.isTarget && (
                <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.58, 0.72, 24]} />
                  <meshStandardMaterial color={CORAL} emissive={CORAL} emissiveIntensity={0.65} />
                </mesh>
              )}

              <Tag
                position={[0, h + 0.42, 0]}
                text={isPrinted && doc.printOrder ? `#${doc.printOrder}` : `${doc.p}`}
                color={labelColor}
                size={isFocus || doc.isTarget ? 0.5 : 0.42}
                weight={700}
                outline={pal.halo}
                renderOrder={isFocus ? 20 : 14}
              />

              <Tag
                position={[Math.cos(angle) * 0.76, 0.24, -Math.sin(angle) * 0.76]}
                text={doc.isTarget ? `m=#${doc.idx}` : `#${doc.idx}`}
                color={doc.isTarget ? pal.inkCoral : pal.muted}
                size={doc.isTarget ? 0.42 : 0.34}
                weight={doc.isTarget ? 700 : 600}
                chip={doc.isTarget ? pal.chip : undefined}
                border={doc.isTarget ? pal.inkCoral : undefined}
                renderOrder={doc.isTarget ? 21 : 13}
              />
            </group>
          )
        })}
      </group>

      {/* Right Panel: Vertical 3D Stack Tower (optimal) OR Print Output Slot (queue) */}
      <group position={[ringCenterX + sideX + 1.35, -0.5, 0]}>
        {view.mode === 'optimal' && (
          <>
            <Tag
              position={[0, 3.85, 0]}
              text={view.stackLabel ?? 'stack<int> st'}
              color={pal.inkAmber}
              weight={700}
              size={0.44}
              chip={pal.chip}
              border={pal.inkAmber}
              renderOrder={16}
              sans
            />
            <mesh position={[0, -0.08, 0]} receiveShadow castShadow>
              <boxGeometry args={[2.55, 0.16, 1.55]} />
              <meshStandardMaterial color={pal.floor} roughness={0.85} />
            </mesh>
            <mesh position={[-1.18, 1.6, 0]}>
              <boxGeometry args={[0.08, 3.2, 0.08]} />
              <meshStandardMaterial color={pal.rail} transparent opacity={0.45} />
            </mesh>
            <mesh position={[1.18, 1.6, 0]}>
              <boxGeometry args={[0.08, 3.2, 0.08]} />
              <meshStandardMaterial color={pal.rail} transparent opacity={0.45} />
            </mesh>

            {(view.stack ?? []).map((item, level) => {
              const y = 0.32 + level * 0.66
              const c =
                item.state === 'match'
                  ? SAGE
                  : item.state === 'pop'
                    ? CORAL
                    : item.state === 'push'
                      ? AMBER
                      : item.state === 'top'
                        ? BLUE
                        : pal.idle
              const ink =
                item.state === 'match'
                  ? pal.inkSage
                  : item.state === 'pop'
                    ? pal.inkCoral
                    : item.state === 'push'
                      ? pal.inkAmber
                      : item.state === 'top'
                        ? pal.inkBlue
                        : pal.text
              const isBrightBlock = item.state !== 'idle'
              return (
                <group key={`${item.idx}-${level}`} position={[0, y, 0]}>
                  <RoundedBox args={[2.0, 0.54, 1.1]} radius={0.08} smoothness={2} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={c}
                      roughness={0.35}
                      emissive={isBrightBlock ? c : '#000000'}
                      emissiveIntensity={isBrightBlock ? 0.3 : 0}
                    />
                  </RoundedBox>
                  <Tag
                    position={[0, 0, 0.62]}
                    text={item.label ? `#${item.idx}  ${item.label}` : `vị trí #${item.idx}`}
                    color={isBrightBlock ? pal.textOnBright : ink}
                    size={0.4}
                    weight={700}
                    outline={isBrightBlock ? undefined : pal.halo}
                    renderOrder={19}
                  />
                </group>
              )
            })}

            {(view.stack ?? []).length === 0 && (
              <Tag
                position={[0, 0.72, 0]}
                text="st rỗng"
                color={pal.muted}
                size={0.44}
                weight={600}
                outline={pal.halo}
                renderOrder={15}
                sans
              />
            )}
          </>
        )}

        {view.mode === 'queue' && (
          <>
            <Tag
              position={[0, 3.85, 0]}
              text="Khay đã in (Output)"
              color={pal.inkSage}
              weight={700}
              size={0.44}
              chip={pal.chip}
              border={pal.inkSage}
              renderOrder={16}
              sans
            />
            <mesh position={[0, -0.08, 0]} receiveShadow castShadow>
              <boxGeometry args={[2.65, 0.16, 1.55]} />
              <meshStandardMaterial color={pal.floor} roughness={0.85} />
            </mesh>
            {(view.printLog ?? []).slice(-6).map((entry, level) => {
              const y = 0.32 + level * 0.58
              const c = entry.isTarget ? CORAL : SAGE
              return (
                <group key={`${entry.idx}-${entry.order}`} position={[0, y, 0]}>
                  <RoundedBox args={[2.1, 0.48, 1.05]} radius={0.08} smoothness={2} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={c}
                      roughness={0.38}
                      emissive={entry.isTarget ? CORAL : SAGE}
                      emissiveIntensity={entry.isTarget ? 0.38 : 0.14}
                    />
                  </RoundedBox>
                  <Tag
                    position={[0, 0, 0.58]}
                    text={`Lượt ${entry.order}: #${entry.idx}${entry.isTarget ? ' (m)' : ''}`}
                    color={pal.textOnBright}
                    size={0.38}
                    weight={700}
                    renderOrder={19}
                  />
                </group>
              )
            })}
            {(view.printLog ?? []).length === 0 && (
              <Tag
                position={[0, 0.72, 0]}
                text="Chưa in tài liệu"
                color={pal.muted}
                size={0.42}
                weight={600}
                outline={pal.halo}
                renderOrder={15}
                sans
              />
            )}
          </>
        )}
      </group>

      {/* Bottom Priority Groups Strip (optimal mode) */}
      {view.groups && view.groups.length > 0 && (
        <group position={[ringCenterX + 1.15, -2.55, 1.2]}>
          {view.groups.map((g, gi) => {
            const gapX = 2.45
            const gx = (gi - (view.groups!.length - 1) / 2) * gapX
            const bg =
              g.state === 'active'
                ? BLUE
                : g.state === 'target'
                  ? AMBER
                  : g.state === 'done'
                    ? SAGE
                    : pal.dim
            const ink =
              g.state === 'active'
                ? pal.inkBlue
                : g.state === 'target'
                  ? pal.inkAmber
                  : g.state === 'done'
                    ? pal.inkSage
                    : pal.muted
            const isBrightGroup = g.state !== 'pending'
            return (
              <group key={g.p} position={[gx, 0, 0]}>
                <RoundedBox args={[2.18, 0.58, 0.88]} radius={0.08} smoothness={2} receiveShadow>
                  <meshStandardMaterial
                    color={bg}
                    roughness={0.46}
                    emissive={g.state === 'active' || g.state === 'target' ? bg : '#000000'}
                    emissiveIntensity={g.state === 'active' || g.state === 'target' ? 0.28 : 0}
                    transparent={g.state === 'pending'}
                    opacity={g.state === 'pending' ? 0.55 : 1}
                  />
                </RoundedBox>
                <Tag
                  position={[0, 0.08, 0.52]}
                  text={`p=${g.p}  [${g.indices.join(',')}]`}
                  color={isBrightGroup ? pal.textOnBright : ink}
                  size={0.36}
                  weight={700}
                  outline={isBrightGroup ? undefined : pal.halo}
                  renderOrder={17}
                />
              </group>
            )
          })}
        </group>
      )}
    </group>
  )
}

/* ---------- Smooth Aspect-Aware Camera Controller ---------- */
function CameraRig({
  totalW,
  totalH,
  preset,
  resetTick,
  sceneKey,
  reduced,
  isBoard,
}: {
  totalW: number
  totalH: number
  preset: CameraPreset
  resetTick: number
  sceneKey: string
  reduced: boolean
  isBoard: boolean
}) {
  const { camera, size } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)

  const dist = useMemo(() => {
    const aspect = Math.max(0.75, size.width / Math.max(1, size.height))
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(44 / 2))
    if (isBoard) {
      const distH = (totalH * 0.88 + 2.4) / (visH * 0.84)
      const distW = totalW / (visH * aspect * 0.88)
      return Math.max(8.5, distH, distW)
    }
    const distH = totalH / (visH * 0.84)
    const distW = totalW / (visH * aspect * 0.88)
    return Math.max(6.8, distH, distW)
  }, [totalW, totalH, isBoard, size.width, size.height])

  const targetPos = useRef(new THREE.Vector3(0, dist * 0.2, dist))
  const targetLook = useRef(new THREE.Vector3(0, 0, 0))
  const animating = useRef(false)
  const latestDist = useRef(dist)
  const latestBoard = useRef(isBoard)
  const initialized = useRef(false)

  // Keep latest framing metrics in refs without re-triggering camera resets on canvas resize/step changes
  useEffect(() => {
    latestDist.current = dist
    latestBoard.current = isBoard
  }, [dist, isBoard])

  // Only re-frame the camera on initial mount, switching algorithms (sceneKey), changing camera preset, or explicit Reset (R)
  useEffect(() => {
    const d = latestDist.current
    const board = latestBoard.current
    if (board) {
      if (preset === 'front') {
        targetPos.current.set(0, d * 0.56, d * 0.84)
      } else if (preset === 'top') {
        targetPos.current.set(0, d * 1.15, d * 0.14)
      } else {
        targetPos.current.set(d * 0.18, d * 0.82, d * 0.68)
      }
    } else if (preset === 'front') {
      targetPos.current.set(0, d * 0.06, d * 1.0)
    } else if (preset === 'top') {
      targetPos.current.set(0, d * 0.82, d * 0.62)
    } else {
      targetPos.current.set(d * 0.12, d * 0.22, d * 0.98)
    }
    targetLook.current.set(0, board ? -0.15 : 0.08, 0)
    if (!initialized.current) {
      initialized.current = true
      camera.position.copy(targetPos.current)
      if (controlsRef.current) {
        controlsRef.current.target.copy(targetLook.current)
        controlsRef.current.update()
      }
      animating.current = false
    } else {
      animating.current = true
    }
  }, [camera, preset, resetTick, sceneKey])

  useFrame(() => {
    if (!animating.current) return
    const speed = reduced ? 1 : 0.14
    camera.position.lerp(targetPos.current, speed)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(targetLook.current, speed)
      controlsRef.current.update()
    }
    const posClose = camera.position.distanceTo(targetPos.current) < 0.04
    const targetClose = !controlsRef.current || controlsRef.current.target.distanceTo(targetLook.current) < 0.04
    if (posClose && targetClose) {
      animating.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan
      panSpeed={0.65}
      minDistance={2.5}
      maxDistance={Math.max(40, dist * 2.5)}
      maxPolarAngle={Math.PI * 0.66}
      minPolarAngle={Math.PI * 0.12}
      onStart={() => {
        animating.current = false
      }}
    />
  )
}

/* ---------- Scene ---------- */
export type Scene3DProps = {
  sceneKey: string
  stepIndex: number
  flow?: { nodes: FlowNode[]; edges: [string, string, string?][] }
  callNodes?: CallNode[]
  steps: Step[]
  step: Step
  visited: Set<string>
  theme: Theme
  cameraPreset: CameraPreset
  cameraResetTick: number
  isActive?: boolean
}

type Section = { key: string; h: number; w: number }

export default function Scene3D({
  sceneKey,
  stepIndex,
  flow,
  callNodes,
  steps,
  step,
  visited,
  theme,
  cameraPreset,
  cameraResetTick,
  isActive = true,
}: Scene3DProps) {
  const pal = useMemo(() => palette(theme), [theme])
  const reduced = useReducedMotion()
  const [webglAvailable] = useState(() => hasWebGLSupport())
  const [contextLost, setContextLost] = useState(false)
  const canvasCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      canvasCleanupRef.current?.()
      canvasCleanupRef.current = null
    }
  }, [])

  const layout = useMemo(() => {
    const sections: Section[] = []
    if (flow) {
      const fxs = flow.nodes.map((n) => n.x)
      const fys = flow.nodes.map((n) => n.y)
      const h = (safeMax(fys) - safeMin(fys)) * FLOW_SY + 2.4
      const w = (safeMax(fxs) - safeMin(fxs)) * FLOW_SX + 4.4
      sections.push({ key: 'flow', h, w })
    }
    const slots = Math.max(0, ...steps.map((s) => (s.arrays ? s.arrays.length : s.array ? 1 : 0)))
    const maxScalars = Math.max(0, ...steps.map((s) => s.scalars?.length ?? 0))
    // Keep scalars visible in 3D when there are no arrays/tree, or show compact top row for custom code
    const showScalars = maxScalars > 0 && slots <= 1 && !callNodes
    if (showScalars) sections.push({ key: 'scalars', h: 2.8, w: maxScalars * 2.15 + 1.0 })
    const arrayHasTarget: boolean[] = []
    for (let slot = 0; slot < slots; slot++) {
      const len = Math.max(
        ...steps.map((s) => (s.arrays ? s.arrays[slot]?.view.values.length : slot === 0 ? s.array?.values.length : 0) ?? 0),
      )
      const hasTarget = steps.some((s) =>
        s.arrays ? s.arrays[slot]?.view.targetValue !== undefined : slot === 0 && s.array?.targetValue !== undefined,
      )
      arrayHasTarget.push(hasTarget)
      sections.push({ key: `array-${slot}`, h: 6.4, w: len * 1.16 + (hasTarget ? 5.6 : 3.4) })
    }
    if (callNodes) {
      const xs = callNodes.map((n) => n.x)
      const ys = callNodes.map((n) => n.y)
      sections.push({
        key: 'tree',
        h: safeMax(ys) - safeMin(ys) + 4.8,
        w: safeMax(xs) - safeMin(xs) + 10.6,
      })
    }
    const sampleGrid = steps.find((s) => s.grid)?.grid
    if (sampleGrid) {
      sections.push({
        key: 'grid',
        h: sampleGrid.rows * 1.2 + 3.2,
        w: sampleGrid.cols * 1.2 + (sampleGrid.queueLabel ? 8.2 : 3.2),
      })
    }
    const sampleGraph = steps.find((s) => s.graph)?.graph
    if (sampleGraph) {
      sections.push({
        key: 'graph',
        h: sampleGraph.title ? 8.2 : 7.4,
        w: sampleGraph.pqLabel ? 18.8 : 13.8,
      })
    }
    const sampleTable = steps.find((s) => s.table)?.table
    if (sampleTable) {
      sections.push({
        key: 'table',
        h: sampleTable.rowHeaders.length * 1.34 + 3.8,
        w: sampleTable.colHeaders.length * 1.34 + 6.4,
      })
    }
    const sampleSeg = steps.find((s) => s.segTree)?.segTree
    if (sampleSeg) {
      const xs = sampleSeg.nodes.map((n) => n.x)
      const ys = sampleSeg.nodes.map((n) => n.y)
      sections.push({
        key: 'segTree',
        h: safeMax(ys) - safeMin(ys) + 5.0,
        w: safeMax(xs) - safeMin(xs) + 5.6,
      })
    }
    const sampleDeque = steps.find((s) => s.deque)?.deque
    if (sampleDeque) {
      const maxItems = Math.max(3, sampleDeque.capacity ?? 4, ...steps.map((s) => s.deque?.items.length ?? 0))
      const ansCount = Math.max(0, ...steps.map((s) => s.deque?.answers?.length ?? 0))
      sections.push({
        key: 'deque',
        h: ansCount > 0 ? 7.2 : 5.2,
        w: Math.max(maxItems * 1.24 + 7.4, ansCount * 1.26 + 4.6),
      })
    }
    const sampleAnswerSpace = steps.find((s) => s.answerSpace)?.answerSpace
    if (sampleAnswerSpace) {
      sections.push({ key: 'answerSpace', h: 4.6, w: 13.8 })
    }
    const samplePrinter = steps.find((s) => s.printer)?.printer
    if (samplePrinter) {
      const r = Math.max(3.35, Math.min(4.45, samplePrinter.docs.length * 0.48))
      sections.push({ key: 'printer', h: 8.8, w: r * 2 + 7.8 })
    }
    const isBoard = Boolean(sampleGrid || sampleTable || samplePrinter)
    const pos: Record<string, [number, number]> = {}
    let totalH = 0
    let totalW = 6.5

    // Place flowchart side-by-side with its companion array/scalars so landscape stages stay tightly zoomed
    const flowSec = sections.find((s) => s.key === 'flow')
    const companion = sections.length === 2 && flowSec ? sections.find((s) => s.key !== 'flow') : undefined
    if (flowSec && companion && flowSec.w + companion.w <= 22) {
      const gapX = 1.6
      totalW = flowSec.w + companion.w + gapX
      totalH = Math.max(flowSec.h, companion.h)
      pos[flowSec.key] = [-(totalW / 2) + flowSec.w / 2, 0]
      pos[companion.key] = [totalW / 2 - companion.w / 2, -0.35]
    } else {
      totalH = sections.reduce((sum, s) => sum + s.h, 0)
      totalW = Math.max(6.5, ...sections.map((s) => s.w))
      let cursor = totalH / 2
      sections.forEach((s) => {
        pos[s.key] = [0, cursor - s.h / 2]
        cursor -= s.h
      })
    }

    const initDist = isBoard ? Math.max(10.5, totalW * 0.96, totalH * 1.1) : Math.max(8.5, totalW * 0.82, totalH * 1.42)
    return {
      pos,
      arrayHasTarget,
      isBoard,
      showScalars,
      floorY: isBoard ? -0.82 : -totalH / 2 - 1.25,
      totalW,
      totalH,
      initDist,
    }
  }, [flow, callNodes, steps])

  const arrays = step.arrays ?? (step.array ? [{ name: '', view: step.array }] : [])

  if (!webglAvailable || contextLost) {
    return (
      <div className="viz-stage-loading" role="alert">
        {contextLost
          ? 'Ngữ cảnh đồ họa 3D (WebGL) tạm thời bị mất. Đang chờ khôi phục…'
          : 'Trình duyệt hoặc thiết bị này không hỗ trợ WebGL để hiển thị sân khấu 3D.'}
      </div>
    )
  }

  return (
    <Canvas
      frameloop={isActive ? 'always' : 'demand'}
      shadows
      camera={{ position: [layout.initDist * 0.12, layout.initDist * 0.22, layout.initDist * 0.98], fov: 44 }}
      dpr={[1, 2]}
      onCreated={({ gl }) => {
        canvasCleanupRef.current?.()
        const dom = gl.domElement
        const onLost = (event: Event) => {
          event.preventDefault()
          setContextLost(true)
        }
        const onRestored = () => {
          setContextLost(false)
        }
        dom.addEventListener('webglcontextlost', onLost, false)
        dom.addEventListener('webglcontextrestored', onRestored, false)
        canvasCleanupRef.current = () => {
          dom.removeEventListener('webglcontextlost', onLost, false)
          dom.removeEventListener('webglcontextrestored', onRestored, false)
        }
      }}
    >
      <color attach="background" args={[pal.bg]} />
      <ambientLight intensity={theme === 'dark' ? 0.52 : 0.42} />
      <hemisphereLight args={[theme === 'dark' ? '#eef3ee' : '#ffffff', pal.floor, theme === 'dark' ? 0.95 : 1.05]} />
      <directionalLight
        position={[7, 12, 11]}
        intensity={theme === 'dark' ? 1.65 : 1.35}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      <pointLight position={[-9, 4, 9]} intensity={theme === 'dark' ? 0.8 : 0.45} />

      <WorkbenchFloor y={layout.floorY} span={layout.totalW} pal={pal} />

      {flow && (
        <FlowGroup
          nodes={flow.nodes}
          edges={flow.edges}
          active={step.node}
          activeEdge={step.edge}
          visited={visited}
          pal={pal}
          offset={layout.pos.flow}
          stepIndex={stepIndex}
          reduced={reduced}
        />
      )}

      {layout.showScalars && step.scalars && step.scalars.length > 0 && (
        <ScalarGroup scalars={step.scalars} pal={pal} offset={layout.pos.scalars} reduced={reduced} />
      )}

      {arrays.map((item, slot) => (
        <ArrayGroup
          key={slot}
          view={item.view}
          title={item.name || undefined}
          reserveTargetSpace={Boolean(layout.arrayHasTarget[slot])}
          pal={pal}
          offset={layout.pos[`array-${slot}`]}
          stepIndex={stepIndex}
          reduced={reduced}
        />
      ))}

      {callNodes && step.calls && (
        <CallTreeGroup
          nodes={callNodes}
          state={step.calls}
          pal={pal}
          offset={layout.pos.tree}
          stepIndex={stepIndex}
          reduced={reduced}
        />
      )}

      {step.grid && <Grid3DGroup view={step.grid} pal={pal} reduced={reduced} />}
      {step.graph && (
        <Graph3DGroup
          view={step.graph}
          pal={pal}
          offset={layout.pos.graph}
          stepIndex={stepIndex}
          reduced={reduced}
        />
      )}
      {step.table && <Table3DGroup view={step.table} pal={pal} reduced={reduced} />}
      {step.segTree && <SegTree3DGroup view={step.segTree} pal={pal} reduced={reduced} />}
      {step.deque && <Deque3DGroup view={step.deque} pal={pal} offset={layout.pos.deque ?? [0, -3.2]} reduced={reduced} />}
      {step.answerSpace && (
        <AnswerSpace3DGroup
          view={step.answerSpace}
          pal={pal}
          offset={layout.pos.answerSpace ?? [0, -3.2]}
          reduced={reduced}
        />
      )}
      {step.printer && (
        <Printer3DGroup
          view={step.printer}
          pal={pal}
          offset={layout.pos.printer ?? [0, 0]}
          reduced={reduced}
        />
      )}

      <CameraRig
        totalW={layout.totalW}
        totalH={layout.totalH}
        preset={cameraPreset}
        resetTick={cameraResetTick}
        sceneKey={sceneKey}
        reduced={reduced}
        isBoard={layout.isBoard}
      />
    </Canvas>
  )
}
