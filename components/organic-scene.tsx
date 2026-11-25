"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial, Sphere } from "@react-three/drei";
import { useRef } from "react";
import type { Mesh } from "three";

function GlowForm() {
  const form = useRef<Mesh>(null);
  useFrame((state, delta) => {
    if (!form.current) return;
    form.current.rotation.y += delta * 0.12;
    form.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.2) * 0.08;
  });

  return (
    <Float speed={1.15} rotationIntensity={0.16} floatIntensity={0.38}>
      <Sphere ref={form} args={[1.42, 80, 80]} scale={[1, 0.92, 0.83]}>
        <MeshDistortMaterial
          color="#74aaff"
          roughness={0.18}
          metalness={0.06}
          distort={0.26}
          speed={1.4}
          clearcoat={0.9}
          clearcoatRoughness={0.12}
          emissive="#2372db"
          emissiveIntensity={0.16}
        />
      </Sphere>
      <Sphere args={[0.38, 48, 48]} position={[1.03, 0.88, 0.45]}>
        <meshPhysicalMaterial color="#d9faff" roughness={0.1} metalness={0.05} clearcoat={1} />
      </Sphere>
      <Sphere args={[0.22, 40, 40]} position={[-1.28, -0.5, 0.3]}>
        <meshPhysicalMaterial color="#bdc6ff" roughness={0.14} clearcoat={1} />
      </Sphere>
    </Float>
  );
}

export default function OrganicScene() {
  return (
    <div className="organic-scene" aria-hidden="true">
      <Canvas camera={{ position: [0, 0, 4.7], fov: 42 }} dpr={[1, 1.5]}>
        <ambientLight intensity={1.15} />
        <directionalLight position={[3, 4, 4]} intensity={3.1} color="#ffffff" />
        <pointLight position={[-3, -1, 2]} intensity={2.2} color="#57d9ff" />
        <pointLight position={[1, 2, -3]} intensity={2.6} color="#526dff" />
        <GlowForm />
      </Canvas>
    </div>
  );
}