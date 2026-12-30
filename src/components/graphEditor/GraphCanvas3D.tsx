import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Billboard,
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  RoundedBox,
  Text,
} from '@react-three/drei'
import * as THREE from 'three'
import type { AlgoStep, GraphEdge, GraphNode, GraphState } from '../../lib/graphEditor/types'
import type { SelectedItem } from './GraphCanvas2D'

export type GraphCameraPreset = 'iso' | 'front' | 'top'

interface GraphCanvas3DProps {
  state: GraphState
  theme: 'dark' | 'light'
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  cameraPreset: GraphCameraPreset
  fitTick: number
  onSelect: (item: SelectedItem | null) => void
}

const SCALE = 0.028
const NODE_RADIUS = 0.44
const NODE_RADIUS_ACTIVE = 0.52

function palette3D(theme: 'dark' | 'light') {
  return theme === 'dark'
    ? {
        bg: '#0c1118',
        fog: '#0c1118',
        gridMain: '#283548',
        gridSub: '#17202e',
        node: '#1e293b',
        nodeRim: '#334155',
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
        nodeRim: '#94a3b8',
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

function CameraRig({
  preset,
  fitTick,
}: {
  preset: GraphCameraPreset
  fitTick: number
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
      enableDamping
      dampingFactor={0.07}
      minDistance={3.2}
      maxDistance={30}
    />
  )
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
    const backT = len > 0.01 ? Math.max(0.15, Math.min(0.95, 1 - (targetRadius + 0.16) / len)) : 0.7
    const point = curve.getPointAt(backT)
    const tangent = curve.getTangentAt(backT).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
    return { pos: point, quat: q }
  }, [curve, targetRadius])

  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <coneGeometry args={[0.13, 0.36, 18]} />
      <meshPhysicalMaterial
        color={color}
        roughness={0.28}
        metalness={0.22}
        clearcoat={0.4}
      />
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
  onSelect,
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
  onSelect: () => void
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
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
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
  isHovered,
  isActive,
  pal,
  distVal,
  onSelect,
  onHover,
}: {
  node: GraphNode
  color: string
  isSelected: boolean
  isHovered: boolean
  isActive: boolean
  pal: Palette
  distVal?: number | string
  onSelect: () => void
  onHover: (hovered: boolean) => void
}) {
  const pos = nodePos3D(node)
  const ringRef = useRef<THREE.Mesh | null>(null)
  const radius = isSelected || isActive ? NODE_RADIUS_ACTIVE : isHovered ? 0.48 : NODE_RADIUS
  const label = distVal !== undefined ? `${node.label} (d=${distVal})` : node.label

  useFrame((_, delta) => {
    if (ringRef.current && (isSelected || isHovered)) {
      ringRef.current.rotation.z += delta * 1.1
    }
  })

  return (
    <group
      position={pos}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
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
          emissive={isSelected || isHovered ? pal.selected : isActive ? color : '#000000'}
          emissiveIntensity={isSelected ? 0.24 : isHovered ? 0.14 : isActive ? 0.18 : 0}
        />
      </mesh>

      {(isSelected || isHovered) && (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[radius + 0.12, 0.025, 12, 48]} />
          <meshStandardMaterial
            color={pal.selected}
            emissive={pal.selected}
            emissiveIntensity={0.45}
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

export default function GraphCanvas3D({
  state,
  theme,
  selected,
  algoStep,
  cameraPreset,
  fitTick,
  onSelect,
}: GraphCanvas3DProps) {
  const pal = palette3D(theme)
  const reducedMotion = usePrefersReducedMotion()
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)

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

  return (
    <div
      className="ge-canvas-3d"
      style={{
        background: pal.bg,
        cursor: hoveredNodeId || hoveredEdgeId ? 'pointer' : 'grab',
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [8.2, 6.2, 10.6], fov: 40 }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={[pal.bg]} />
        <fog attach="fog" args={[pal.fog, 19, 36]} />

        {/* Studio lighting via procedural Lightformers (no external HDR requests) */}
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

        <gridHelper args={[28, 28, pal.gridMain, pal.gridSub]} position={[0, -4.6, 0]} />
        <ContactShadows
          position={[0, -4.58, 0]}
          opacity={theme === 'dark' ? 0.45 : 0.28}
          scale={20}
          blur={2.4}
          far={12}
          color={pal.shadowColor}
        />

        <CameraRig preset={cameraPreset} fitTick={fitTick} />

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
              onSelect={() => onSelect({ kind: 'edge', id: edge.id })}
              onHover={(h) => setHoveredEdgeId(h ? edge.id : (id) => (id === edge.id ? null : id))}
            />
          )
        })}

        {/* Nodes */}
        {state.nodes.map((node) => {
          const isSelected = selected?.kind === 'node' && selected.id === node.id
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
              isHovered={isHovered}
              isActive={isActive}
              pal={pal}
              distVal={algoStep?.distances?.[node.id]}
              onSelect={() => onSelect({ kind: 'node', id: node.id })}
              onHover={(h) => setHoveredNodeId(h ? node.id : (id) => (id === node.id ? null : id))}
            />
          )
        })}
      </Canvas>
    </div>
  )
}
