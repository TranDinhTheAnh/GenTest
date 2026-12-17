import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { ArrayView, CallNode, CallState, FlowNode, Step } from '../../lib/visualizer/algorithms'

type Theme = 'dark' | 'light'

const FLOW_SX = 1.2
const FLOW_SY = 1.35
const AMBER = '#e1b66d'
const SAGE = '#7fbe95'
const BLUE = '#6fa3d9'
const TONE_COLOR = { a: '#6fa3d9', b: '#d98a6f', c: AMBER } as const

function palette(theme: Theme) {
  return theme === 'dark'
    ? { idle: '#5d645f', dim: '#2b2e2c', edge: '#8a928d', edgeOn: '#e8e6dd', text: '#f3f1eb', muted: '#b9b8b0', chip: '#262726' }
    : { idle: '#b9b3a1', dim: '#dedacd', edge: '#8a8576', edgeOn: '#2d2e2a', text: '#1d1e1a', muted: '#565852', chip: '#e7e6df' }
}

type Palette = ReturnType<typeof palette>

/* ---------- Text labels drawn as camera-facing sprites ---------- */
function useFontsReady() {
  const [ready, setReady] = useState(0)
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        await Promise.all([
          document.fonts.load('600 48px "IBM Plex Mono"'),
          document.fonts.load('500 48px "IBM Plex Mono"'),
        ])
      } catch {
        /* fall back to system font */
      }
      if (alive) setReady(1)
    }
    void load()
    return () => {
      alive = false
    }
  }, [])
  return ready
}

function Tag({ position, text, color, size = 0.42, weight = 500, opacity = 1, chip }: {
  position: [number, number, number]
  text: string | number
  color: string
  size?: number
  weight?: number
  opacity?: number
  chip?: string
}) {
  const fontsReady = useFontsReady()
  const label = String(text)
  const made = useMemo(() => {
    const px = 64
    const font = `${weight} ${px}px "IBM Plex Mono", ui-monospace, monospace`
    const measure = document.createElement('canvas').getContext('2d')!
    measure.font = font
    const padX = chip ? 26 : 14
    const width = Math.ceil(measure.measureText(label).width) + padX * 2
    const height = Math.round(px * 1.5)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    if (chip) {
      ctx.fillStyle = chip
      ctx.beginPath()
      ctx.roundRect(2, 2, width - 4, height - 4, 18)
      ctx.fill()
    }
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, width / 2, height / 2 + 3)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return { texture, aspect: width / height }
    // fontsReady forces a redraw once the web font is available
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, color, weight, chip, fontsReady])
  useEffect(() => () => made.texture.dispose(), [made])
  return (
    <sprite position={position} scale={[size * made.aspect, size, 1]} renderOrder={10}>
      <spriteMaterial map={made.texture} transparent depthTest={false} depthWrite={false} opacity={opacity} />
    </sprite>
  )
}

function Bob({ active, children, position, lift = 1.14 }: { active: boolean; children: React.ReactNode; position: [number, number, number]; lift?: number }) {
  const ref = useRef<THREE.Group>(null)
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const group = ref.current
    if (!group) return
    const s = active ? lift : 1
    target.set(s, s, s)
    group.scale.lerp(target, 0.18)
    const bob = active ? Math.sin(clock.elapsedTime * 3) * 0.06 : 0
    group.position.y += (position[1] + bob - group.position.y) * 0.25
  })
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  )
}

function Arrow({ from, to, color }: { from: THREE.Vector3; to: THREE.Vector3; color: string }) {
  const { position, quaternion } = useMemo(() => {
    const dir = to.clone().sub(from).normalize()
    return {
      position: from.clone().lerp(to, 0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
    }
  }, [from, to])
  return (
    <mesh position={position} quaternion={quaternion}>
      <coneGeometry args={[0.13, 0.32, 12]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

/* ---------- Flow chart ---------- */
function FlowGroup({ nodes, edges, active, visited, pal, offset }: {
  nodes: FlowNode[]
  edges: [string, string, string?][]
  active?: string
  visited: Set<string>
  pal: Palette
  offset: [number, number]
}) {
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, { ...n, x: n.x * FLOW_SX, y: n.y * FLOW_SY }])), [nodes])
  const cx = ((Math.min(...nodes.map((n) => n.x)) + Math.max(...nodes.map((n) => n.x))) / 2) * FLOW_SX
  const cy = ((Math.min(...nodes.map((n) => n.y)) + Math.max(...nodes.map((n) => n.y))) / 2) * FLOW_SY
  return (
    <group position={[offset[0] - cx, offset[1] - cy, 0]}>
      {edges.map(([a, b, label]) => {
        const from = byId.get(a)
        const to = byId.get(b)
        if (!from || !to) return null
        const p1 = new THREE.Vector3(from.x, from.y, -0.2)
        const p2 = new THREE.Vector3(to.x, to.y, -0.2)
        const on = visited.has(a) && visited.has(b)
        const color = on ? pal.edgeOn : pal.edge
        const mid = p1.clone().lerp(p2, 0.5)
        const dir = p2.clone().sub(p1)
        const len = dir.length()
        // Offset the label to the side of the edge so it never sits on the line
        let nx = -dir.y / len
        let ny = dir.x / len
        if (ny < -0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) {
          nx = -nx
          ny = -ny
        }
        return (
          <group key={`${a}-${b}`}>
            <Line points={[p1, p2]} color={color} lineWidth={on ? 3 : 1.6} />
            <Arrow from={p1} to={p2} color={color} />
            {label && <Tag position={[mid.x + nx * 0.6, mid.y + ny * 0.6, 0.3]} text={label} color={pal.muted} size={0.34} chip={pal.chip} />}
          </group>
        )
      })}
      {nodes.map((node) => {
        const isActive = active === node.id
        const isVisited = visited.has(node.id)
        const color = isActive ? AMBER : isVisited ? SAGE : pal.idle
        return (
          <Bob key={node.id} active={isActive} position={[byId.get(node.id)!.x, byId.get(node.id)!.y, 0]} lift={1.05}>
            {node.kind === 'decision' ? (
              <mesh rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[1.5, 1.5, 0.5]} />
                <meshStandardMaterial color={color} emissive={isActive ? AMBER : '#000000'} emissiveIntensity={isActive ? 0.45 : 0} />
              </mesh>
            ) : (
              <mesh>
                <boxGeometry args={node.kind === 'process' ? [2.4, 0.9, 0.5] : [2.2, 0.8, 0.5]} />
                <meshStandardMaterial color={color} emissive={isActive ? AMBER : '#000000'} emissiveIntensity={isActive ? 0.45 : 0} />
              </mesh>
            )}
            <Tag position={[0, 0, 0.4]} text={node.label} color="#1a1b19" weight={600} size={0.4} />
          </Bob>
        )
      })}
    </group>
  )
}

/* ---------- Array ---------- */
function ArrayGroup({ view, pal, offset, title }: { view: ArrayView; pal: Palette; offset: [number, number]; title?: string }) {
  const { values } = view
  const min = Math.min(...values)
  const max = Math.max(...values)
  const gap = 1.1
  const heightOf = (v: number) => 0.6 + (max === min ? 0.5 : (v - min) / (max - min)) * 2.4
  const slots = new Map<number, number>()
  return (
    <group position={[offset[0], offset[1] - 1.2, 0]}>
      {title && <Tag position={[0, 4.15, 0.2]} text={title} color={pal.muted} weight={600} size={0.4} />}
      {values.map((v, i) => {
        const h = heightOf(v)
        const x = (i - (values.length - 1) / 2) * gap
        const inRange = !view.range || (i >= view.range[0] && i <= view.range[1])
        const found = view.found?.includes(i)
        const done = view.done?.includes(i)
        const pointer = view.pointers.find((p) => p.index === i)
        const color = found ? SAGE : pointer ? TONE_COLOR[pointer.tone] : done ? SAGE : inRange ? pal.idle : pal.dim
        return (
          <Bob key={i} active={Boolean(pointer) || Boolean(found)} position={[x, 0, 0]}>
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[0.85, h, 0.85]} />
              <meshStandardMaterial
                color={color}
                emissive={found ? SAGE : '#000000'}
                emissiveIntensity={found ? 0.5 : 0}
                transparent={!inRange}
                opacity={inRange ? 1 : 0.55}
              />
            </mesh>
            <Tag position={[0, h + 0.45, 0.2]} text={v} color={pal.text} weight={600} opacity={inRange ? 1 : 0.45} />
            <Tag position={[0, -0.4, 0.5]} text={i} color={pal.muted} size={0.34} />
          </Bob>
        )
      })}
      {view.pointers.map((p) => {
        const slot = slots.get(p.index) ?? 0
        slots.set(p.index, slot + 1)
        const x = (p.index - (values.length - 1) / 2) * gap
        const y = -1.05 - slot * 0.95
        return (
          <group key={p.name} position={[x, y, 0.4]}>
            <mesh>
              <coneGeometry args={[0.2, 0.42, 16]} />
              <meshStandardMaterial color={TONE_COLOR[p.tone]} emissive={TONE_COLOR[p.tone]} emissiveIntensity={0.3} />
            </mesh>
            <Tag position={[0, -0.45, 0]} text={p.name} color={TONE_COLOR[p.tone]} weight={600} size={0.38} chip={pal.chip} />
          </group>
        )
      })}
    </group>
  )
}

/* ---------- Recursion tree ---------- */
function CallTreeGroup({ nodes, state, pal, offset }: { nodes: CallNode[]; state: CallState; pal: Palette; offset: [number, number] }) {
  const minX = Math.min(...nodes.map((n) => n.x))
  const maxX = Math.max(...nodes.map((n) => n.x))
  const minY = Math.min(...nodes.map((n) => n.y))
  const maxY = Math.max(...nodes.map((n) => n.y))
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const entered = new Set(state.entered)
  const stackX = minX - cx - 3.4
  return (
    <group position={[offset[0], offset[1], 0]}>
      <group position={[-cx, -cy, 0]}>
        {nodes.map((node) => {
          const parent = node.parent ? byId.get(node.parent) : undefined
          if (!parent) return null
          const on = entered.has(node.id)
          return (
            <Line
              key={`edge-${node.id}`}
              points={[[parent.x, parent.y, 0], [node.x, node.y, 0]]}
              color={on ? pal.edgeOn : pal.edge}
              lineWidth={on ? 2.6 : 1}
              transparent
              opacity={on ? 1 : 0.35}
            />
          )
        })}
        {nodes.map((node) => {
          const isActive = state.active === node.id
          const isDone = node.id in state.done
          const isEntered = entered.has(node.id)
          const color = isActive ? AMBER : isDone ? SAGE : isEntered ? BLUE : pal.dim
          return (
            <Bob key={node.id} active={isActive} position={[node.x, node.y, 0]}>
              <mesh>
                <sphereGeometry args={[0.48, 28, 20]} />
                <meshStandardMaterial color={color} emissive={isActive ? AMBER : '#000000'} emissiveIntensity={isActive ? 0.5 : 0} />
              </mesh>
              <Tag position={[0, 0.9, 0.2]} text={node.label} color={pal.text} weight={600} size={0.4} opacity={isEntered ? 1 : 0.45} />
              {isDone && <Tag position={[0, -0.9, 0.2]} text={`= ${state.done[node.id]}`} color={SAGE} weight={600} size={0.4} />}
            </Bob>
          )
        })}
        <group position={[stackX, minY - 0.4, 0]}>
          {state.stack.map((item, index) => (
            <Bob key={`${item}-${index}`} active={index === state.stack.length - 1} position={[0, index * 0.75, 0]}>
              <mesh>
                <boxGeometry args={[1.9, 0.6, 0.6]} />
                <meshStandardMaterial color={index === state.stack.length - 1 ? AMBER : BLUE} />
              </mesh>
              <Tag position={[0, 0, 0.4]} text={item} color="#1a1b19" weight={600} size={0.36} />
            </Bob>
          ))}
          <mesh position={[0, -0.42, 0]}>
            <boxGeometry args={[2.3, 0.1, 0.8]} />
            <meshStandardMaterial color={pal.idle} />
          </mesh>
          <Tag position={[0, -0.95, 0.2]} text="Stack" color={pal.muted} size={0.36} />
        </group>
      </group>
    </group>
  )
}


/* ---------- Scalars (variable boxes) ---------- */
function ScalarGroup({ scalars, pal, offset }: { scalars: NonNullable<Step['scalars']>; pal: Palette; offset: [number, number] }) {
  const gap = 2.1
  return (
    <group position={[offset[0], offset[1], 0]}>
      {scalars.map((item, i) => {
        const x = (i - (scalars.length - 1) / 2) * gap
        return (
          <Bob key={item.name} active={item.changed} position={[x, 0, 0]} lift={1.1}>
            <mesh>
              <boxGeometry args={[1.7, 1.1, 0.8]} />
              <meshStandardMaterial color={item.changed ? AMBER : pal.idle} emissive={item.changed ? AMBER : '#000000'} emissiveIntensity={item.changed ? 0.4 : 0} />
            </mesh>
            <Tag position={[0, 0, 0.5]} text={item.value} color="#1a1b19" weight={600} size={0.42} />
            <Tag position={[0, 1.0, 0.2]} text={item.name} color={pal.muted} weight={600} size={0.36} />
          </Bob>
        )
      })}
    </group>
  )
}

/* ---------- Scene ---------- */
export type Scene3DProps = {
  sceneKey: string
  flow?: { nodes: FlowNode[]; edges: [string, string, string?][] }
  callNodes?: CallNode[]
  steps: Step[]
  step: Step
  visited: Set<string>
  theme: Theme
}

type Section = { key: string; h: number; w: number }

export default function Scene3D({ sceneKey, flow, callNodes, steps, step, visited, theme }: Scene3DProps) {
  const pal = palette(theme)

  // Reserve space for everything that appears in any step so the camera never jumps.
  const layout = useMemo(() => {
    const sections: Section[] = []
    if (flow) {
      const h = (Math.max(...flow.nodes.map((n) => n.y)) - Math.min(...flow.nodes.map((n) => n.y))) * FLOW_SY + 2
      const w = (Math.max(...flow.nodes.map((n) => n.x)) - Math.min(...flow.nodes.map((n) => n.x))) * FLOW_SX + 3.5
      sections.push({ key: 'flow', h, w })
    }
    const maxScalars = Math.max(0, ...steps.map((s) => s.scalars?.length ?? 0))
    if (maxScalars) sections.push({ key: 'scalars', h: 2.6, w: maxScalars * 2.1 + 0.5 })
    const slots = Math.max(0, ...steps.map((s) => (s.arrays ? s.arrays.length : s.array ? 1 : 0)))
    for (let slot = 0; slot < slots; slot++) {
      const len = Math.max(...steps.map((s) => (s.arrays ? s.arrays[slot]?.view.values.length : slot === 0 ? s.array?.values.length : 0) ?? 0))
      sections.push({ key: `array-${slot}`, h: 6.2, w: len * 1.1 + 1.5 })
    }
    if (callNodes) {
      const xs = callNodes.map((n) => n.x)
      const ys = callNodes.map((n) => n.y)
      sections.push({ key: 'tree', h: Math.max(...ys) - Math.min(...ys) + 5, w: Math.max(...xs) - Math.min(...xs) + 9 })
    }
    const totalH = sections.reduce((sum, s) => sum + s.h, 0)
    const totalW = Math.max(0, ...sections.map((s) => s.w))
    let cursor = totalH / 2
    const y: Record<string, number> = {}
    sections.forEach((s) => {
      y[s.key] = cursor - s.h / 2
      cursor -= s.h
    })
    return { y, dist: Math.max(9, totalW * 0.95, totalH * 1.9) }
  }, [flow, callNodes, steps])

  const arrays = step.arrays ?? (step.array ? [{ name: '', view: step.array }] : [])

  return (
    <Canvas key={`${sceneKey}-${Math.round(layout.dist)}`} camera={{ position: [0, layout.dist * 0.18, layout.dist], fov: 45 }} dpr={[1, 2]}>
      <ambientLight intensity={theme === 'dark' ? 0.75 : 1.05} />
      <directionalLight position={[5, 8, 8]} intensity={1.6} />
      <pointLight position={[-6, -2, 6]} intensity={0.8} />
      {flow && <FlowGroup nodes={flow.nodes} edges={flow.edges} active={step.node} visited={visited} pal={pal} offset={[0, layout.y.flow]} />}
      {step.scalars && step.scalars.length > 0 && <ScalarGroup scalars={step.scalars} pal={pal} offset={[0, layout.y.scalars]} />}
      {arrays.map((item, slot) => (
        <ArrayGroup key={slot} view={item.view} title={item.name || undefined} pal={pal} offset={[0, layout.y[`array-${slot}`]]} />
      ))}
      {callNodes && step.calls && <CallTreeGroup nodes={callNodes} state={step.calls} pal={pal} offset={[0, layout.y.tree]} />}
      <OrbitControls enablePan={false} minDistance={4} maxDistance={layout.dist * 2} maxPolarAngle={Math.PI * 0.62} minPolarAngle={Math.PI * 0.25} />
    </Canvas>
  )
}
