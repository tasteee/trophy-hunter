<script lang="ts">
  import { T } from '@threlte/core'
  import type { Vector3Tuple } from 'three'

  let { position, size, color, glow = false }: {
    position: Vector3Tuple
    size: Vector3Tuple
    color: string
    glow?: boolean
  } = $props()
</script>

<T.Mesh {position}>
  <T.BoxGeometry args={size} />
  <T.MeshStandardMaterial {color} roughness={0.95} emissive={glow ? color : '#000000'} emissiveIntensity={0.7} />
</T.Mesh>
