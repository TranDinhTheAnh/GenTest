import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import {
  Billboard,
  ContactShadows,
  Environment,
  Lightformer,
  Line,
  OrbitControls,
  RoundedBox,
  Text,
} from '@react-three/drei'
import * as THREE from 'three'
import type {
  AlgoStep,
  CanvasTool,
  GraphEdge,
  GraphNode,
  GraphState,
} from '../../lib/graphEditor/types'
import type { SelectedItem } from './GraphCanvas2D'

export type GraphCameraPreset = 'iso' | 'front' | 'top'

interface GraphCanvas3DProps {
  state: GraphState
  theme: 'dark' | 'light'
  tool: CanvasTool
  physics: boolean
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  cameraPreset: GraphCameraPreset
  fitTick: number
  onSelect: (item: SelectedItem | null) => void
  onMoveNode: (id: string, x: number, y: number, z?: number) => void
  onApplyPositions: (positions: Record<string, { x: number; y: number; z?: number }>) => void
  onAddNode: (x: number, y: number, z?: number) => void
  onAddEdge: (source: string, target: string) => string | void
  onDeleteNode: (id: string) => void
  onDeleteEdge: (id: string) => void
  onRenameNode: (id: string, label: string) => void
  onUpdateEdgeWeight: (id: string, weight: number | undefined) => void
}

const SCALE = 0.028
const NODE_RADIUS = 0.44
const NODE_RADIUS_ACTIVE = 0.52

type InlineEditState =
  | { kind: 'node'; id: string; value: string; x: number; y: number }
  | { kind: 'edge'; id: string; value: string; x: number; y: number }

function palette3D(theme: 'dark' | 'light') {
  return theme === 'dark'
    ? {
        bg: '#0c1118',
        fog: '#0c1118',
        gridMain: '#283548',
        gridSub: '#17202e',
        node: '#1e293b',
        edge: '#586980',
        edgeHover: '#93c5fd',
        edgePulse: '#bfdbfe',
        labelText: '#f8fafc',
        labelOutline: '#0c1118',
        weightText: '#e2e8f0',
        weightBg: '#16202e',
        active: '#3b82f6',
        visited: '#10b981',
        frontier: '#f59e0b',
        rejected: '#ef4444',
        selected: '#60a5fa',
        pin: '#f59e0b',
        shadowColor: '#000000',
      }
    : {
        bg: '#eef2f6',
        fog: '#eef2f6',
        gridMain: '#c2cddb',
        gridSub: '#dbe2eb',
        node: '#f8fafc',
        edge: '#64748b',
        edgeHover: '#1d4ed8',
        edgePulse: '#3b82f6',
        labelText: '#0f172a',
        labelOutline: '#ffffff',
        weightText: '#1e293b',
        weightBg: '#ffffff',
        active: '#1d4ed8',
        visited: '#059669',
        frontier: '#d97706',
        rejected: '#dc2626',
        selected: '#1d4ed8',
        pin: '#d97706',
        shadowColor: '#334155',
      }
}

type Palette = ReturnType<typeof palette3D>

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

function nodePos3D(node: GraphNode): [number, number, number] {
  return [node.x * SCALE, -node.y * SCALE, node.z * SCALE]
}

function worldToGraph(v: THREE.Vector3): { x: number; y: number; z: number } {
  return {
    x: Math.round((v.x / SCALE) * 10) / 10,
    y: Math.round((-v.y / SCALE) * 10) / 10,
    z: Math.round((v.z / SCALE) * 10) / 10,
  }
}

function projectToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  size: { width: number; height: number },
): { x: number; y: number } {
  const p = worldPos.clone().project(camera)
  return {
    x: (p.x * 0.5 + 0.5) * size.width,
    y: (-p.y * 0.5 + 0.5) * size.height,
  }
}

function CameraRig({
  preset,
  fitTick,
  controlsEnabled,
}: {
  preset: GraphCameraPreset
  fitTick: number
  controlsEnabled: boolean
}) {
  const { camera } = useThree()
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null)

  useEffect(() => {
    const targets: Record<GraphCameraPreset, [number, number, number]> = {
      iso: [8.2, 6.2, 10.6],
      front: [0, 0.8, 13.8],
      top: [0, 14.8, 0.1],
    }
    const [x, y, z] = targets[preset]
    camera.position.set(x, y, z)
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0)
      controlsRef.current.update()
    }
  }, [preset, fitTick, camera])

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={controlsEnabled}
      enableDamping
      dampingFactor={0.07}
      minDistance={3.2}
      maxDistance={30}
    />
  )
}

function Physics3DSim({
  state,
  physics,
  draggingNodeId,
  onApplyPositions,
}: {
  state: GraphState
  physics: boolean
  draggingNodeId: string | null
  onApplyPositions: (positions: Record<string, { x: number; y: number; z?: number }>) => void
}) {
  const stateRef = useRef(state)
  const dragRef = useRef(draggingNodeId)
  const applyRef = useRef(onApplyPositions)
  const velRef = useRef<Map<string, { vx: number; vy: number; vz: number }>>(new Map())
  const wakeRef = useRef(0)
  const lastWakeRef = useRef(-1)
  const idleRef = useRef(0)

  useEffect(() => {
    stateRef.current = state
    wakeRef.current++
  }, [state])

  useEffect(() => {
    dragRef.current = draggingNodeId
    if (draggingNodeId) wakeRef.current++
  }, [draggingNodeId])

  useEffect(() => {
    applyRef.current = onApplyPositions
  }, [onApplyPositions])

  useFrame(() => {
    if (!physics) return
    const current = stateRef.current
    const nodes = current.nodes
    const edges = current.edges
    const n = nodes.length
    if (n <= 1) return

    if (lastWakeRef.current !== wakeRef.current) {
      lastWakeRef.current = wakeRef.current
      idleRef.current = 0
    }
    if (idleRef.current > 45 && !dragRef.current) return

    const vels = velRef.current
    const idxMap = new Map<string, number>()
    nodes.forEach((node, i) => {
      idxMap.set(node.id, i)
      if (!vels.has(node.id)) vels.set(node.id, { vx: 0, vy: 0, vz: 0 })
    })

    const forces = nodes.map(() => ({ fx: 0, fy: 0, fz: 0 }))
    const repulsion = 6200
    const springLen = 120
    const springK = 0.042
    const gravity = 0.014

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = nodes[i].x - nodes[j].x
        const dy = nodes[i].y - nodes[j].y
        const dz = nodes[i].z - nodes[j].z
        const distSq = Math.max(500, dx * dx + dy * dy + dz * dz)
        const dist = Math.sqrt(distSq)
        const f = repulsion / distSq
        const fx = (dx / dist) * f
        const fy = (dy / dist) * f
        const fz = (dz / dist) * f
        forces[i].fx += fx
        forces[i].fy += fy
        forces[i].fz += fz
        forces[j].fx -= fx
        forces[j].fy -= fy
        forces[j].fz -= fz
      }
    }

    for (const e of edges) {
      if (e.source === e.target) continue
      const u = idxMap.get(e.source)
      const v = idxMap.get(e.target)
      if (u === undefined || v === undefined) continue
      const dx = nodes[v].x - nodes[u].x
      const dy = nodes[v].y - nodes[u].y
      const dz = nodes[v].z - nodes[u].z
      const dist = Math.hypot(dx, dy, dz) || 1
      const f = (dist - springLen) * springK
      const fx = (dx / dist) * f
      const fy = (dy / dist) * f
      const fz = (dz / dist) * f
      forces[u].fx += fx
      forces[u].fy += fy
      forces[u].fz += fz
      forces[v].fx -= fx
      forces[v].fy -= fy
      forces[v].fz -= fz
    }

    for (let i = 0; i < n; i++) {
      forces[i].fx -= nodes[i].x * gravity
      forces[i].fy -= nodes[i].y * gravity
      forces[i].fz -= nodes[i].z * gravity
    }

    const draggedId = dragRef.current
    let maxMove = 0
    const nextPos: Record<string, { x: number; y: number; z?: number }> = {}

    for (let i = 0; i < n; i++) {
      const node = nodes[i]
      const v = vels.get(node.id)!
      if (node.pinned || node.id === draggedId) {
        v.vx = 0
        v.vy = 0
        v.vz = 0
        continue
      }
      v.vx = (v.vx + forces[i].fx) * 0.78
      v.vy = (v.vy + forces[i].fy) * 0.78
      v.vz = (v.vz + forces[i].fz) * 0.78
      const speed = Math.hypot(v.vx, v.vy, v.vz)
      const maxStep = 14
      if (speed > maxStep) {
        const s = maxStep / speed
        v.vx *= s
        v.vy *= s
        v.vz *= s
      }
      const moved = Math.hypot(v.vx, v.vy, v.vz)
      if (moved > maxMove) maxMove = moved
      if (moved > 0.14) {
        nextPos[node.id] = {
          x: Math.round((node.x + v.vx) * 10) / 10,
          y: Math.round((node.y + v.vy) * 10) / 10,
          z: Math.round((node.z + v.vz) * 10) / 10,
        }
      }
    }

    if (Object.keys(nextPos).length > 0) {
      applyRef.current(nextPos)
    }

    if (maxMove < 0.35) idleRef.current++
    else idleRef.current = 0
  })

  return null
}

function FlowPulse({
  curve,
  color,
  phase,
}: {
  curve: THREE.Curve<THREE.Vector3>
  color: string
  phase: number
}) {
  const meshRef = useRef<THREE.Mesh | null>(null)
  const tmpVec = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }) => {
    if (!meshRef.current) return
    const t = (clock.getElapsedTime() * 0.28 + phase) % 1
    curve.getPointAt(t, tmpVec)
    meshRef.current.position.copy(tmpVec)
  })

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[0.075, 12, 12]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.8}
        roughness={0.2}
      />
    </mesh>
  )
}

function ArrowHead3D({
  curve,
  color,
  targetRadius,
}: {
  curve: THREE.Curve<THREE.Vector3>
  color: string
  targetRadius: number
}) {
  const { pos, quat } = useMemo(() => {
    const len = curve.getLength()
    const backT =
      len > 0.01 ? Math.max(0.15, Math.min(0.95, 1 - (targetRadius + 0.16) / len)) : 0.7
    const point = curve.getPointAt(backT)
    const tangent = curve.getTangentAt(backT).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
    return { pos: point, quat: q }
  }, [curve, targetRadius])

  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <coneGeometry args={[0.13, 0.36, 18]} />
      <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.22} clearcoat={0.4} />
    </mesh>
  )
}

function WeightBadge3D({
  text,
  position,
  pal,
  borderColor,
}: {
  text: string
  position: THREE.Vector3
  pal: Palette
  borderColor: string
}) {
  const width = Math.max(0.56, text.length * 0.19 + 0.26)
  return (
    <Billboard position={[position.x, position.y + 0.22, position.z]}>
      <RoundedBox args={[width, 0.38, 0.04]} radius={0.1} smoothness={3}>
        <meshStandardMaterial color={pal.weightBg} roughness={0.5} metalness={0.05} />
      </RoundedBox>
      <RoundedBox
        args={[width + 0.035, 0.415, 0.025]}
        radius={0.11}
        smoothness={3}
        position={[0, 0, -0.015]}
      >
        <meshBasicMaterial color={borderColor} />
      </RoundedBox>
      <Text
        position={[0, 0, 0.032]}
        fontSize={0.22}
        color={pal.weightText}
        anchorX="center"
        anchorY="middle"
        fontWeight={600}
      >
        {text}
      </Text>
    </Billboard>
  )
}

function GraphEdge3D({
  edge,
  src,
  dst,
  directed,
  weighted,
  offsetIndex,
  groupSize,
  hasReverse,
  color,
  isHighlighted,
  pal,
  phase,
  reducedMotion,
  targetRadius,
  onPointerDown,
  onDoubleClick,
  onHover,
}: {
  edge: GraphEdge
  src: GraphNode
  dst: GraphNode
  directed: boolean
  weighted: boolean
  offsetIndex: number
  groupSize: number
  hasReverse: boolean
  color: string
  isHighlighted: boolean
  pal: Palette
  phase: number
  reducedMotion: boolean
  targetRadius: number
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onDoubleClick: (e: ThreeEvent<MouseEvent>, midPoint: THREE.Vector3) => void
  onHover: (hovered: boolean) => void
}) {
  const isSelfLoop = edge.source === edge.target

  const { curve, tubeGeo, midPoint } = useMemo(() => {
    const p1 = new THREE.Vector3(...nodePos3D(src))
    const p2 = new THREE.Vector3(...nodePos3D(dst))
    const radius = isHighlighted ? 0.068 : 0.045

    let builtCurve: THREE.Curve<THREE.Vector3>
    if (isSelfLoop) {
      const h = 1.4 + offsetIndex * 0.65
      const start = new THREE.Vector3(p1.x - 0.16, p1.y + 0.34, p1.z)
      const end = new THREE.Vector3(p1.x + 0.16, p1.y + 0.34, p1.z)
      const ctrl = new THREE.Vector3(p1.x, p1.y + h + 0.75, p1.z + 0.32)
      builtCurve = new THREE.QuadraticBezierCurve3(start, ctrl, end)
    } else {
      const diff = new THREE.Vector3().subVectors(p2, p1)
      const len = diff.length()
      const dir = len > 0.001 ? diff.clone().divideScalar(len) : new THREE.Vector3(1, 0, 0)
      const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
      const side = new THREE.Vector3().crossVectors(dir, up).normalize()

      let curveOffset = 0
      if (groupSize > 1) {
        if (directed && hasReverse && offsetIndex === 0 && groupSize === 2) {
          curveOffset = 0.68
        } else {
          curveOffset = (offsetIndex - (groupSize - 1) / 2) * 0.92
        }
      }

      if (Math.abs(curveOffset) < 0.04) {
        builtCurve = new THREE.LineCurve3(p1, p2)
      } else {
        const ctrl = p1.clone().add(p2).multiplyScalar(0.5).addScaledVector(side, curveOffset * 1.4)
        builtCurve = new THREE.QuadraticBezierCurve3(p1, ctrl, p2)
      }
    }

    const segments = isSelfLoop ? 36 : groupSize > 1 ? 28 : 12
    const geo = new THREE.TubeGeometry(builtCurve, segments, radius, 12, false)
    const mid = builtCurve.getPointAt(0.5)
    return { curve: builtCurve, tubeGeo: geo, midPoint: mid }
  }, [src, dst, isSelfLoop, offsetIndex, groupSize, directed, hasReverse, isHighlighted])

  useEffect(() => () => tubeGeo.dispose(), [tubeGeo])

  const weightText =
    edge.label || (weighted || edge.weight !== undefined ? String(edge.weight ?? 1) : '')

  return (
    <group
      onPointerDown={onPointerDown}
      onDoubleClick={(e) => onDoubleClick(e, midPoint)}
      onPointerOver={(e) => {
        e.stopPropagation()
        onHover(true)
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        onHover(false)
      }}
    >
      <mesh geometry={tubeGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={color}
          roughness={isHighlighted ? 0.2 : 0.36}
          metalness={isHighlighted ? 0.28 : 0.14}
          clearcoat={0.35}
          emissive={isHighlighted ? color : '#000000'}
          emissiveIntensity={isHighlighted ? 0.22 : 0}
        />
      </mesh>

      {directed && !isSelfLoop && (
        <ArrowHead3D curve={curve} color={color} targetRadius={targetRadius} />
      )}

      {directed && !reducedMotion && (
        <FlowPulse curve={curve} color={isHighlighted ? color : pal.edgePulse} phase={phase} />
      )}

      {weightText && (
        <WeightBadge3D text={weightText} position={midPoint} pal={pal} borderColor={color} />
      )}
    </group>
  )
}

function GraphNode3D({
  node,
  color,
  isSelected,
  isPending,
  isHovered,
  isActive,
  pal,
  distVal,
  onPointerDown,
  onDoubleClick,
  onHover,
}: {
  node: GraphNode
  color: string
  isSelected: boolean
  isPending: boolean
  isHovered: boolean
  isActive: boolean
  pal: Palette
  distVal?: number | string
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onDoubleClick: (e: ThreeEvent<MouseEvent>) => void
  onHover: (hovered: boolean) => void
}) {
  const pos = nodePos3D(node)
  const ringRef = useRef<THREE.Mesh | null>(null)
  const radius = isSelected || isActive || isPending ? NODE_RADIUS_ACTIVE : isHovered ? 0.48 : NODE_RADIUS
  const label = distVal !== undefined ? `${node.label} (d=${distVal})` : node.label

  useFrame((_, delta) => {
    if (ringRef.current && (isSelected || isHovered || isPending)) {
      ringRef.current.rotation.z += delta * (isPending ? 2.4 : 1.1)
    }
  })

  return (
    <group
      position={pos}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onPointerOver={(e) => {
        e.stopPropagation()
        onHover(true)
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        onHover(false)
      }}
    >
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[radius, 36, 36]} />
        <meshPhysicalMaterial
          color={color}
          roughness={0.22}
          metalness={0.08}
          clearcoat={0.65}
          clearcoatRoughness={0.2}
          emissive={isPending || isSelected || isHovered ? pal.selected : isActive ? color : '#000000'}
          emissiveIntensity={isPending ? 0.32 : isSelected ? 0.24 : isHovered ? 0.14 : isActive ? 0.18 : 0}
        />
      </mesh>

      {(isSelected || isHovered || isPending) && (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[radius + 0.12, isPending ? 0.036 : 0.025, 12, 48]} />
          <meshStandardMaterial
            color={pal.selected}
            emissive={pal.selected}
            emissiveIntensity={isPending ? 0.7 : 0.45}
            roughness={0.25}
          />
        </mesh>
      )}

      {node.pinned && (
        <mesh position={[radius * 0.72, radius * 0.72, 0]}>
          <sphereGeometry args={[0.09, 14, 14]} />
          <meshStandardMaterial color={pal.pin} emissive={pal.pin} emissiveIntensity={0.35} />
        </mesh>
      )}

      <Billboard position={[0, radius + 0.34, 0]}>
        <Text
          fontSize={0.34}
          color={pal.labelText}
          outlineWidth={0.045}
          outlineColor={pal.labelOutline}
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          {label}
        </Text>
      </Billboard>
    </group>
  )
}

function SceneContent({
  state,
  theme,
  tool,
  physics,
  selected,
  algoStep,
  cameraPreset,
  fitTick,
  pendingSourceId,
  setPendingSourceId,
  onSelect,
  onMoveNode,
  onApplyPositions,
  onAddNode,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
  onOpenInlineEdit,
  onHoverChange,
}: {
  state: GraphState
  theme: 'dark' | 'light'
  tool: CanvasTool
  physics: boolean
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  cameraPreset: GraphCameraPreset
  fitTick: number
  pendingSourceId: string | null
  setPendingSourceId: (id: string | null) => void
  onSelect: (item: SelectedItem | null) => void
  onMoveNode: (id: string, x: number, y: number, z?: number) => void
  onApplyPositions: (positions: Record<string, { x: number; y: number; z?: number }>) => void
  onAddNode: (x: number, y: number, z?: number) => void
  onAddEdge: (source: string, target: string) => string | void
  onDeleteNode: (id: string) => void
  onDeleteEdge: (id: string) => void
  onOpenInlineEdit: (edit: InlineEditState) => void
  onHoverChange: (hovering: boolean) => void
}) {
  const pal = palette3D(theme)
  const reducedMotion = usePrefersReducedMotion()
  const { camera, size, gl } = useThree()

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null)
  const [cursorWorld, setCursorWorld] = useState<THREE.Vector3 | null>(null)

  const dragPlaneRef = useRef<THREE.Plane>(new THREE.Plane())
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster())
  const ndcRef = useRef<THREE.Vector2>(new THREE.Vector2())
  const hitVecRef = useRef<THREE.Vector3>(new THREE.Vector3())

  useEffect(() => {
    onHoverChange(Boolean(hoveredNodeId || hoveredEdgeId))
  }, [hoveredNodeId, hoveredEdgeId, onHoverChange])

  const nodeMap = useMemo(() => new Map(state.nodes.map((n) => [n.id, n])), [state.nodes])
  const activeNodeSet = useMemo(() => new Set(algoStep?.activeNodes ?? []), [algoStep])
  const visitedNodeSet = useMemo(() => new Set(algoStep?.visitedNodes ?? []), [algoStep])
  const frontierNodeSet = useMemo(() => new Set(algoStep?.frontierNodes ?? []), [algoStep])
  const activeEdgeSet = useMemo(() => new Set(algoStep?.activeEdges ?? []), [algoStep])
  const treeEdgeSet = useMemo(() => new Set(algoStep?.treeEdges ?? []), [algoStep])
  const rejectedEdgeSet = useMemo(() => new Set(algoStep?.rejectedEdges ?? []), [algoStep])

  const edgeGroups = useMemo(() => {
    const map = new Map<string, GraphEdge[]>()
    const pairSet = new Set<string>()
    for (const e of state.edges) {
      if (e.source !== e.target) pairSet.add(`${e.source}->${e.target}`)
      const key =
        e.source === e.target
          ? `loop:${e.source}`
          : state.config.directed
            ? `${e.source}->${e.target}`
            : [e.source, e.target].sort().join('--')
      const arr = map.get(key) ?? []
      arr.push(e)
      map.set(key, arr)
    }
    return state.edges.map((e, idx) => {
      const key =
        e.source === e.target
          ? `loop:${e.source}`
          : state.config.directed
            ? `${e.source}->${e.target}`
            : [e.source, e.target].sort().join('--')
      const arr = map.get(key) ?? [e]
      const hasReverse =
        state.config.directed && e.source !== e.target && pairSet.has(`${e.target}->${e.source}`)
      return {
        edge: e,
        offsetIndex: arr.indexOf(e),
        groupSize: hasReverse && arr.length === 1 ? 2 : arr.length,
        hasReverse,
        phase: (idx * 0.27) % 1,
      }
    })
  }, [state.edges, state.config.directed])

  const projectClientToPlane = useCallback(
    (clientX: number, clientY: number, plane: THREE.Plane): THREE.Vector3 | null => {
      const rect = gl.domElement.getBoundingClientRect()
      ndcRef.current.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndcRef.current.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycasterRef.current.setFromCamera(ndcRef.current, camera)
      const hit = raycasterRef.current.ray.intersectPlane(plane, hitVecRef.current)
      return hit ? hit.clone() : null
    },
    [camera, gl],
  )

  // Handle dragging a 3D node on camera-facing plane & rubber-band cursor preview
  useEffect(() => {
    const dom = gl.domElement
    const onMove = (e: PointerEvent) => {
      if (draggingNodeId) {
        const hit = projectClientToPlane(e.clientX, e.clientY, dragPlaneRef.current)
        if (hit) {
          const g = worldToGraph(hit)
          onMoveNode(draggingNodeId, g.x, g.y, g.z)
        }
      } else if (tool === 'add-edge' && pendingSourceId) {
        const src = nodeMap.get(pendingSourceId)
        if (src) {
          const srcVec = new THREE.Vector3(...nodePos3D(src))
          const normal = new THREE.Vector3()
          camera.getWorldDirection(normal).negate()
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, srcVec)
          const hit = projectClientToPlane(e.clientX, e.clientY, plane)
          if (hit) setCursorWorld(hit)
        }
      }
    }
    const onUp = () => {
      if (draggingNodeId) setDraggingNodeId(null)
    }
    dom.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      dom.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [draggingNodeId, tool, pendingSourceId, nodeMap, camera, gl, projectClientToPlane, onMoveNode])

  const openEdgeWeightEditor = useCallback(
    (edgeId: string, sourceId: string, targetId: string) => {
      if (!state.config.weighted) return
      const src = nodeMap.get(sourceId)
      const dst = nodeMap.get(targetId)
      if (!src || !dst) return
      const mid =
        sourceId === targetId
          ? new THREE.Vector3(...nodePos3D(src)).add(new THREE.Vector3(0, 1.5, 0))
          : new THREE.Vector3(...nodePos3D(src))
              .add(new THREE.Vector3(...nodePos3D(dst)))
              .multiplyScalar(0.5)
      const screen = projectToScreen(mid, camera, size)
      onOpenInlineEdit({
        kind: 'edge',
        id: edgeId,
        value: '1',
        x: screen.x,
        y: screen.y,
      })
    },
    [state.config.weighted, nodeMap, camera, size, onOpenInlineEdit],
  )

  const handleBackgroundClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(null)
    if (tool === 'add-edge') {
      if (pendingSourceId) {
        setPendingSourceId(null)
        return
      }
      const normal = new THREE.Vector3()
      camera.getWorldDirection(normal).negate()
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        normal,
        new THREE.Vector3(0, 0, 0),
      )
      const hit = projectClientToPlane(e.clientX, e.clientY, plane)
      if (hit) {
        const g = worldToGraph(hit)
        onAddNode(g.x, g.y, g.z)
      }
    }
  }

  const handleNodePointerDown = (e: ThreeEvent<PointerEvent>, node: GraphNode) => {
    if (e.button !== 0) return
    e.stopPropagation()

    if (tool === 'delete') {
      onDeleteNode(node.id)
      return
    }

    onSelect({ kind: 'node', id: node.id })

    if (tool === 'add-edge') {
      if (pendingSourceId) {
        const srcId = pendingSourceId
        const newEdgeId = onAddEdge(srcId, node.id)
        setPendingSourceId(null)
        setCursorWorld(null)
        if (newEdgeId && state.config.weighted) {
          openEdgeWeightEditor(newEdgeId, srcId, node.id)
        }
      } else {
        setPendingSourceId(node.id)
        setCursorWorld(new THREE.Vector3(...nodePos3D(node)))
      }
      return
    }

    // Select mode: drag node on camera-facing plane through the node
    const nodePos = new THREE.Vector3(...nodePos3D(node))
    const normal = new THREE.Vector3()
    camera.getWorldDirection(normal).negate()
    dragPlaneRef.current.setFromNormalAndCoplanarPoint(normal, nodePos)
    setDraggingNodeId(node.id)
  }

  const pendingNode = pendingSourceId ? nodeMap.get(pendingSourceId) : undefined

  return (
    <>
      <color attach="background" args={[pal.bg]} />
      <fog attach="fog" args={[pal.fog, 19, 36]} />

      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={theme === 'dark' ? 1.8 : 2.1}
          position={[0, 10, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 18, 1]}
          color="#f8fafc"
        />
        <Lightformer
          form="circle"
          intensity={theme === 'dark' ? 2.2 : 1.5}
          position={[10, 6, 8]}
          scale={6}
          color="#bfdbfe"
        />
        <Lightformer
          form="circle"
          intensity={theme === 'dark' ? 1.2 : 0.9}
          position={[-10, 3, -8]}
          scale={8}
          color="#cbd5e1"
        />
      </Environment>

      <ambientLight intensity={theme === 'dark' ? 0.35 : 0.55} />
      <directionalLight
        position={[9, 13, 8]}
        intensity={theme === 'dark' ? 1.2 : 1.05}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-8, -4, -9]} intensity={0.28} color="#93c5fd" />

      {/* Invisible click plane for Draw mode creating nodes in empty 3D space */}
      <mesh
        position={[0, 0, 0]}
        onClick={handleBackgroundClick}
        visible={false}
      >
        <planeGeometry args={[120, 120]} />
        <meshBasicMaterial />
      </mesh>

      <gridHelper args={[28, 28, pal.gridMain, pal.gridSub]} position={[0, -4.6, 0]} />
      <ContactShadows
        position={[0, -4.58, 0]}
        opacity={theme === 'dark' ? 0.45 : 0.28}
        scale={20}
        blur={2.4}
        far={12}
        color={pal.shadowColor}
      />

      <CameraRig preset={cameraPreset} fitTick={fitTick} controlsEnabled={!draggingNodeId} />
      <Physics3DSim
        state={state}
        physics={physics}
        draggingNodeId={draggingNodeId}
        onApplyPositions={onApplyPositions}
      />

      {/* Rubber-band preview line in 3D Draw mode */}
      {tool === 'add-edge' && pendingNode && cursorWorld && (
        <Line
          points={[nodePos3D(pendingNode), [cursorWorld.x, cursorWorld.y, cursorWorld.z]]}
          color={pal.active}
          lineWidth={2.5}
          dashed
          dashSize={0.25}
          gapSize={0.18}
        />
      )}

      {/* Edges */}
      {edgeGroups.map(({ edge, offsetIndex, groupSize, hasReverse, phase }) => {
        const src = nodeMap.get(edge.source)
        const dst = nodeMap.get(edge.target)
        if (!src || !dst) return null
        const isSelected = selected?.kind === 'edge' && selected.id === edge.id
        const isHover =
          hoveredEdgeId === edge.id ||
          hoveredNodeId === edge.source ||
          hoveredNodeId === edge.target
        const isHighlighted =
          activeEdgeSet.has(edge.id) ||
          treeEdgeSet.has(edge.id) ||
          isSelected ||
          isHover
        const color = activeEdgeSet.has(edge.id)
          ? pal.active
          : treeEdgeSet.has(edge.id)
            ? pal.visited
            : rejectedEdgeSet.has(edge.id)
              ? pal.rejected
              : isSelected
                ? pal.selected
                : isHover
                  ? pal.edgeHover
                  : edge.color || pal.edge
        const dstSelected = selected?.kind === 'node' && selected.id === dst.id
        const targetRadius =
          dstSelected || activeNodeSet.has(dst.id)
            ? NODE_RADIUS_ACTIVE
            : hoveredNodeId === dst.id
              ? 0.48
              : NODE_RADIUS

        return (
          <GraphEdge3D
            key={edge.id}
            edge={edge}
            src={src}
            dst={dst}
            directed={state.config.directed}
            weighted={state.config.weighted}
            offsetIndex={offsetIndex}
            groupSize={groupSize}
            hasReverse={hasReverse}
            color={color}
            isHighlighted={isHighlighted}
            pal={pal}
            phase={phase}
            reducedMotion={reducedMotion}
            targetRadius={targetRadius}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              if (tool === 'delete') {
                onDeleteEdge(edge.id)
              } else {
                onSelect({ kind: 'edge', id: edge.id })
              }
            }}
            onDoubleClick={(e, mid) => {
              e.stopPropagation()
              const screen = projectToScreen(mid, camera, size)
              onOpenInlineEdit({
                kind: 'edge',
                id: edge.id,
                value: edge.weight !== undefined ? String(edge.weight) : '1',
                x: screen.x,
                y: screen.y,
              })
            }}
            onHover={(h) => setHoveredEdgeId(h ? edge.id : (id) => (id === edge.id ? null : id))}
          />
        )
      })}

      {/* Nodes */}
      {state.nodes.map((node) => {
        const isSelected = selected?.kind === 'node' && selected.id === node.id
        const isPending = pendingSourceId === node.id
        const isHovered = hoveredNodeId === node.id
        const isActive = activeNodeSet.has(node.id)
        const color = isActive
          ? pal.active
          : visitedNodeSet.has(node.id)
            ? pal.visited
            : frontierNodeSet.has(node.id)
              ? pal.frontier
              : node.color || pal.node

        return (
          <GraphNode3D
            key={node.id}
            node={node}
            color={color}
            isSelected={isSelected}
            isPending={isPending}
            isHovered={isHovered}
            isActive={isActive}
            pal={pal}
            distVal={algoStep?.distances?.[node.id]}
            onPointerDown={(e) => handleNodePointerDown(e, node)}
            onDoubleClick={(e) => {
              e.stopPropagation()
              const screen = projectToScreen(
                new THREE.Vector3(...nodePos3D(node)),
                camera,
                size,
              )
              onOpenInlineEdit({
                kind: 'node',
                id: node.id,
                value: node.label,
                x: screen.x,
                y: screen.y,
              })
            }}
            onHover={(h) => setHoveredNodeId(h ? node.id : (id) => (id === node.id ? null : id))}
          />
        )
      })}
    </>
  )
}

export default function GraphCanvas3D(props: GraphCanvas3DProps) {
  const pal = palette3D(props.theme)
  const [hovering, setHovering] = useState(false)
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null)
  const [inlineEdit, setInlineEdit] = useState<InlineEditState | null>(null)
  const inlineInputRef = useRef<HTMLInputElement | null>(null)

  const [prevTool, setPrevTool] = useState(props.tool)
  if (props.tool !== prevTool) {
    setPrevTool(props.tool)
    setPendingSourceId(null)
  }

  useEffect(() => {
    if (!inlineEdit) return
    const raf = window.requestAnimationFrame(() => {
      inlineInputRef.current?.focus()
      inlineInputRef.current?.select()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [inlineEdit])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingSourceId(null)
        setInlineEdit(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const commitInlineEdit = () => {
    if (!inlineEdit) return
    if (inlineEdit.kind === 'node') {
      const trimmed = inlineEdit.value.trim()
      if (trimmed) props.onRenameNode(inlineEdit.id, trimmed)
    } else {
      const trimmed = inlineEdit.value.trim()
      if (trimmed === '') {
        props.onUpdateEdgeWeight(inlineEdit.id, undefined)
      } else {
        const num = Number(trimmed)
        if (Number.isFinite(num)) {
          props.onUpdateEdgeWeight(inlineEdit.id, num)
        }
      }
    }
    setInlineEdit(null)
  }

  const cursor =
    props.tool === 'delete' && hovering
      ? 'not-allowed'
      : props.tool === 'add-edge'
        ? 'crosshair'
        : hovering
          ? 'pointer'
          : 'grab'

  return (
    <div className="ge-canvas-wrap ge-canvas-3d" style={{ background: pal.bg, cursor }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.8, 13.8], fov: 40 }}
        onPointerMissed={() => {
          if (props.tool === 'add-edge' && pendingSourceId) {
            setPendingSourceId(null)
          } else {
            props.onSelect(null)
          }
        }}
      >
        <SceneContent
          state={props.state}
          theme={props.theme}
          tool={props.tool}
          physics={props.physics}
          selected={props.selected}
          algoStep={props.algoStep}
          cameraPreset={props.cameraPreset}
          fitTick={props.fitTick}
          pendingSourceId={pendingSourceId}
          setPendingSourceId={setPendingSourceId}
          onSelect={props.onSelect}
          onMoveNode={props.onMoveNode}
          onApplyPositions={props.onApplyPositions}
          onAddNode={props.onAddNode}
          onAddEdge={props.onAddEdge}
          onDeleteNode={props.onDeleteNode}
          onDeleteEdge={props.onDeleteEdge}
          onOpenInlineEdit={setInlineEdit}
          onHoverChange={setHovering}
        />
      </Canvas>

      {inlineEdit && (
        <input
          ref={inlineInputRef}
          className="ge-inline-editor"
          style={{ left: inlineEdit.x, top: inlineEdit.y }}
          value={inlineEdit.value}
          onChange={(e) => setInlineEdit({ ...inlineEdit, value: e.target.value })}
          onBlur={commitInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitInlineEdit()
            } else if (e.key === 'Escape') {
              setInlineEdit(null)
            }
          }}
          aria-label={inlineEdit.kind === 'node' ? 'Sửa nhãn đỉnh' : 'Sửa trọng số cạnh'}
        />
      )}

      {props.tool === 'add-edge' && (
        <div className="ge-mode-hint">
          {pendingSourceId
            ? `Đang nối từ "${pendingSourceId}" — nhấp đỉnh đích (Esc để hủy)`
            : 'Nhấp vùng trống tạo đỉnh · Nhấp 2 đỉnh để nối cạnh trong 3D'}
        </div>
      )}
    </div>
  )
}
