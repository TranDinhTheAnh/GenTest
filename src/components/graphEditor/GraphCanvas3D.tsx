import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Line, OrbitControls, QuadraticBezierLine } from '@react-three/drei'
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

function palette3D(theme: 'dark' | 'light') {
  return theme === 'dark'
    ? {
        bg: '#0f141c',
        gridMain: '#334155',
        gridSub: '#1e293b',
        node: '#1e293b',
        edge: '#64748b',
        labelBg: 'rgba(15, 20, 28, 0.9)',
        labelText: '#f1f5f9',
        active: '#3b82f6',
        visited: '#10b981',
        frontier: '#f59e0b',
        rejected: '#ef4444',
        selected: '#60a5fa',
      }
    : {
        bg: '#f4f6f9',
        gridMain: '#cbd5e1',
        gridSub: '#e2e8f0',
        node: '#ffffff',
        edge: '#64748b',
        labelBg: 'rgba(255, 255, 255, 0.92)',
        labelText: '#0f172a',
        active: '#1d4ed8',
        visited: '#059669',
        frontier: '#d97706',
        rejected: '#dc2626',
        selected: '#1d4ed8',
      }
}

function TextSprite({
  text,
  position,
  color,
  bg,
  scale = 0.9,
}: {
  text: string
  position: [number, number, number]
  color: string
  bg: string
  scale?: number
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    const fontSize = 44
    ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`
    const metrics = ctx.measureText(text)
    const padX = 24
    const padY = 14
    canvas.width = Math.max(88, Math.ceil(metrics.width + padX * 2))
    canvas.height = fontSize + padY * 2

    ctx.fillStyle = bg
    const r = 14
    ctx.beginPath()
    ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, r)
    ctx.fill()

    ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2)

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }, [text, color, bg])

  useEffect(() => () => texture.dispose(), [texture])

  const aspect = texture.image ? texture.image.width / Math.max(1, texture.image.height) : 1.5
  return (
    <sprite position={position} scale={[scale * aspect * 0.45, scale * 0.45, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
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
      iso: [7.5, 6.2, 10.5],
      front: [0, 0.8, 13.5],
      top: [0, 14.5, 0.1],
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
      dampingFactor={0.08}
      minDistance={3}
      maxDistance={28}
    />
  )
}

function nodePos3D(node: GraphNode): [number, number, number] {
  return [node.x * SCALE, -node.y * SCALE, node.z * SCALE]
}

function ArrowCone({
  from,
  to,
  color,
}: {
  from: THREE.Vector3
  to: THREE.Vector3
  color: string
}) {
  const dir = new THREE.Vector3().subVectors(to, from)
  const len = dir.length()
  if (len < 0.01) return null
  dir.normalize()
  const pos = to.clone().addScaledVector(dir, -0.58)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)

  return (
    <mesh position={pos} quaternion={quat}>
      <coneGeometry args={[0.13, 0.34, 12]} />
      <meshStandardMaterial color={color} />
    </mesh>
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
  color,
  labelBg,
  labelText,
  onSelect,
}: {
  edge: GraphEdge
  src: GraphNode
  dst: GraphNode
  directed: boolean
  weighted: boolean
  offsetIndex: number
  groupSize: number
  color: string
  labelBg: string
  labelText: string
  onSelect: () => void
}) {
  const p1 = useMemo(() => new THREE.Vector3(...nodePos3D(src)), [src])
  const p2 = useMemo(() => new THREE.Vector3(...nodePos3D(dst)), [dst])
  const isSelfLoop = edge.source === edge.target

  const weightText =
    edge.label || (weighted || edge.weight !== undefined ? String(edge.weight ?? 1) : '')

  if (isSelfLoop) {
    const h = 1.2 + offsetIndex * 0.55
    const start: [number, number, number] = [p1.x - 0.18, p1.y + 0.32, p1.z]
    const end: [number, number, number] = [p1.x + 0.18, p1.y + 0.32, p1.z]
    const mid: [number, number, number] = [p1.x, p1.y + h + 0.7, p1.z + 0.25]
    return (
      <group onClick={(e) => { e.stopPropagation(); onSelect() }}>
        <QuadraticBezierLine start={start} end={end} mid={mid} color={color} lineWidth={2.2} />
        {weightText && (
          <TextSprite
            text={weightText}
            position={[p1.x, p1.y + h + 0.35, p1.z + 0.25]}
            color={labelText}
            bg={labelBg}
            scale={0.72}
          />
        )}
      </group>
    )
  }

  const diff = new THREE.Vector3().subVectors(p2, p1)
  const dir = diff.clone().normalize()
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(dir, up).normalize()
  const curveOffset = groupSize > 1 ? (offsetIndex - (groupSize - 1) / 2) * 0.85 : 0
  const mid = p1.clone().add(p2).multiplyScalar(0.5).addScaledVector(side, curveOffset)

  return (
    <group onClick={(e) => { e.stopPropagation(); onSelect() }}>
      {Math.abs(curveOffset) < 0.05 ? (
        <Line points={[p1, p2]} color={color} lineWidth={2.2} />
      ) : (
        <QuadraticBezierLine start={p1} end={p2} mid={mid} color={color} lineWidth={2.2} />
      )}
      {directed && (
        <ArrowCone
          from={Math.abs(curveOffset) < 0.05 ? p1 : mid}
          to={p2}
          color={color}
        />
      )}
      {weightText && (
        <TextSprite
          text={weightText}
          position={[mid.x, mid.y + 0.22, mid.z]}
          color={labelText}
          bg={labelBg}
          scale={0.7}
        />
      )}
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
  const nodeMap = useMemo(() => new Map(state.nodes.map((n) => [n.id, n])), [state.nodes])
  const activeNodeSet = useMemo(() => new Set(algoStep?.activeNodes ?? []), [algoStep])
  const visitedNodeSet = useMemo(() => new Set(algoStep?.visitedNodes ?? []), [algoStep])
  const frontierNodeSet = useMemo(() => new Set(algoStep?.frontierNodes ?? []), [algoStep])
  const activeEdgeSet = useMemo(() => new Set(algoStep?.activeEdges ?? []), [algoStep])
  const treeEdgeSet = useMemo(() => new Set(algoStep?.treeEdges ?? []), [algoStep])
  const rejectedEdgeSet = useMemo(() => new Set(algoStep?.rejectedEdges ?? []), [algoStep])

  const edgeGroups = useMemo(() => {
    const map = new Map<string, GraphEdge[]>()
    for (const e of state.edges) {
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
    return state.edges.map((e) => {
      const key =
        e.source === e.target
          ? `loop:${e.source}`
          : state.config.directed
            ? `${e.source}->${e.target}`
            : [e.source, e.target].sort().join('--')
      const arr = map.get(key) ?? [e]
      return { edge: e, offsetIndex: arr.indexOf(e), groupSize: arr.length }
    })
  }, [state.edges, state.config.directed])

  return (
    <div className="ge-canvas-3d" style={{ background: pal.bg }}>
      <Canvas
        camera={{ position: [7.5, 6.2, 10.5], fov: 42 }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={[pal.bg]} />
        <ambientLight intensity={theme === 'dark' ? 0.72 : 0.92} />
        <directionalLight position={[10, 14, 8]} intensity={0.85} />
        <directionalLight position={[-8, -6, -10]} intensity={0.3} />

        <gridHelper args={[20, 20, pal.gridMain, pal.gridSub]} position={[0, -4.6, 0]} />

        <CameraRig preset={cameraPreset} fitTick={fitTick} />

        {/* Edges */}
        {edgeGroups.map(({ edge, offsetIndex, groupSize }) => {
          const src = nodeMap.get(edge.source)
          const dst = nodeMap.get(edge.target)
          if (!src || !dst) return null
          const isSelected = selected?.kind === 'edge' && selected.id === edge.id
          const color = activeEdgeSet.has(edge.id)
            ? pal.active
            : treeEdgeSet.has(edge.id)
              ? pal.visited
              : rejectedEdgeSet.has(edge.id)
                ? pal.rejected
                : isSelected
                  ? pal.selected
                  : edge.color || pal.edge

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
              color={color}
              labelBg={pal.labelBg}
              labelText={pal.labelText}
              onSelect={() => onSelect({ kind: 'edge', id: edge.id })}
            />
          )
        })}

        {/* Nodes */}
        {state.nodes.map((node) => {
          const pos = nodePos3D(node)
          const isSelected = selected?.kind === 'node' && selected.id === node.id
          const color = activeNodeSet.has(node.id)
            ? pal.active
            : visitedNodeSet.has(node.id)
              ? pal.visited
              : frontierNodeSet.has(node.id)
                ? pal.frontier
                : node.color || pal.node
          const distVal = algoStep?.distances?.[node.id]
          const radius = isSelected || activeNodeSet.has(node.id) ? 0.48 : 0.42

          return (
            <group
              key={node.id}
              position={pos}
              onClick={(e) => {
                e.stopPropagation()
                onSelect({ kind: 'node', id: node.id })
              }}
            >
              <mesh>
                <sphereGeometry args={[radius, 28, 28]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.35}
                  metalness={0.12}
                  emissive={isSelected ? pal.selected : '#000000'}
                  emissiveIntensity={isSelected ? 0.28 : 0}
                />
              </mesh>
              <TextSprite
                text={distVal !== undefined ? `${node.label} (d=${distVal})` : node.label}
                position={[0, radius + 0.34, 0]}
                color={pal.labelText}
                bg={pal.labelBg}
                scale={0.85}
              />
            </group>
          )
        })}
      </Canvas>
    </div>
  )
}
