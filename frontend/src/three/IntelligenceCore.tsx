import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export interface CoreProps { signals: number; buyers: number; companies: number; active: boolean }

const MAX_NODES = 60

function ring(count: number, radius: number, tilt: number, seed: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / Math.max(count, 1)) * Math.PI * 2 + seed
    const wobble = Math.sin(i * 12.9898 + seed) * 0.18
    const v = new THREE.Vector3(Math.cos(a) * (radius + wobble), Math.sin(i * 3.1 + seed) * 0.25, Math.sin(a) * (radius + wobble))
    v.applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt)
    pts.push(v)
  }
  return pts
}

function Nodes({ points, color, size }: { points: THREE.Vector3[]; color: string; size: number }) {
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points])
  return (
    <points geometry={geo}>
      <pointsMaterial color={color} size={size} sizeAttenuation transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

function Links({ from, to, color }: { from: THREE.Vector3[]; to: THREE.Vector3[]; color: string }) {
  const geo = useMemo(() => {
    const arr: number[] = []
    if (!to.length) return new THREE.BufferGeometry()
    from.forEach((p, i) => { const q = to[(i * 7) % to.length]; arr.push(p.x, p.y, p.z, q.x, q.y, q.z) })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    return g
  }, [from, to])
  return <lineSegments geometry={geo}><lineBasicMaterial color={color} transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} /></lineSegments>
}

function Dust() {
  const geo = useMemo(() => {
    const arr = new Float32Array(900)
    for (let i = 0; i < 300; i++) {
      const r = 3.2 + Math.random() * 3, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1)
      arr.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p) * 0.6, r * Math.sin(p) * Math.sin(t)], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [])
  return <points geometry={geo}><pointsMaterial color="#6f7b9b" size={0.02} transparent opacity={0.6} /></points>
}

function Scene({ signals, buyers, companies, active }: CoreProps) {
  const group = useRef<THREE.Group>(null)
  const core = useRef<THREE.Mesh>(null)
  const shell = useRef<THREE.Mesh>(null)
  const sig = useMemo(() => ring(Math.min(signals, MAX_NODES), 2.1, 0.35, 0.3), [signals])
  const buy = useMemo(() => ring(Math.min(buyers, MAX_NODES), 1.55, -0.5, 1.7), [buyers])
  const comp = useMemo(() => ring(Math.min(companies, 24), 2.7, 0.05, 2.4), [companies])
  useFrame((state, dt) => {
    const speed = active ? 0.55 : 0.12
    if (group.current) group.current.rotation.y += dt * speed
    const t = state.clock.elapsedTime
    if (core.current) { core.current.rotation.x += dt * 0.25; core.current.rotation.z += dt * 0.15; const s = 1 + Math.sin(t * (active ? 4 : 1.4)) * 0.04; core.current.scale.setScalar(s) }
    if (shell.current) shell.current.rotation.y -= dt * 0.2
    state.camera.position.x = Math.sin(t * 0.08) * 0.4
    state.camera.lookAt(0, 0, 0)
  })
  return (
    <group ref={group}>
      <mesh ref={core}><icosahedronGeometry args={[0.72, 1]} /><meshStandardMaterial color="#ff6b4a" emissive="#ff6b4a" emissiveIntensity={0.9} wireframe /></mesh>
      <mesh><sphereGeometry args={[0.45, 32, 32]} /><meshBasicMaterial color="#ff8f76" transparent opacity={0.35} /></mesh>
      <mesh ref={shell}><icosahedronGeometry args={[1.05, 2]} /><meshBasicMaterial color="#8b5cf6" wireframe transparent opacity={0.12} /></mesh>
      <mesh rotation={[Math.PI / 2 + 0.35, 0, 0]}><torusGeometry args={[2.1, 0.004, 8, 160]} /><meshBasicMaterial color="#22d3ee" transparent opacity={0.35} /></mesh>
      <mesh rotation={[Math.PI / 2 - 0.5, 0, 0]}><torusGeometry args={[1.55, 0.004, 8, 160]} /><meshBasicMaterial color="#ff6b4a" transparent opacity={0.3} /></mesh>
      <Nodes points={sig} color="#22d3ee" size={0.11} />
      <Nodes points={buy} color="#ff8f76" size={0.12} />
      <Nodes points={comp} color="#a78bfa" size={0.14} />
      <Links from={buy} to={sig} color="#67e8f9" />
      <Dust />
    </group>
  )
}

export default function IntelligenceCore(props: CoreProps) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 1.2, 5.6], fov: 45 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} aria-hidden>
      <ambientLight intensity={0.5} />
      <pointLight position={[3, 3, 3]} intensity={30} color="#22d3ee" />
      <pointLight position={[-3, -2, 2]} intensity={20} color="#ff6b4a" />
      <Scene {...props} />
    </Canvas>
  )
}
