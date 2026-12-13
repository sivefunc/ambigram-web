import * as T from 'three'
import type { Model } from './model'

// A low-resolution occupancy texture for soft occlusion in the preview only.
// Rasterize vertical intersections, then fill between crossings by parity.
export function lightVolume({ size, positions: v, indices: f }: Model) {
  const pitch = Math.max(...size.map((x) => x / 208), size[2] / 88)
  const [w, h, d] = size.map((x) => Math.ceil(x / pitch) + 16)
  const data = new Uint8Array(w * h * d)
  const p = new Float32Array(v.length)
  for (let i = 0; i < v.length; i += 3) {
    p[i] = v[i] / pitch + w / 2 - 0.4998
    p[i + 1] = v[i + 1] / pitch + h / 2 - 0.4996
    p[i + 2] = v[i + 2] / pitch + 7.5
  }
  for (let i = 0; i < f.length; i += 3) {
    const a = 3 * f[i],
      b = 3 * f[i + 1],
      c = 3 * f[i + 2]
    const x = p[a],
      y = p[a + 1],
      ux = p[b] - x,
      uy = p[b + 1] - y,
      vx = p[c] - x,
      vy = p[c + 1] - y
    const det = ux * vy - uy * vx
    if (Math.abs(det) < 0.00001) continue
    const x0 = Math.ceil(Math.min(x, p[b], p[c])),
      x1 = Math.max(x, p[b], p[c])
    const y0 = Math.ceil(Math.min(y, p[b + 1], p[c + 1])),
      y1 = Math.max(y, p[b + 1], p[c + 1])
    for (let j = y0; j <= y1; j++)
      for (let k = x0; k <= x1; k++) {
        const u = ((k - x) * vy - (j - y) * vx) / det,
          r = ((j - y) * ux - (k - x) * uy) / det
        if (u >= 0 && r >= 0 && u + r <= 1) {
          const z = Math.ceil(p[a + 2] + u * (p[b + 2] - p[a + 2]) + r * (p[c + 2] - p[a + 2]))
          data[(z * h + j) * w + k] ^= 255
        }
      }
  }
  for (let i = w * h; i < data.length; i++) data[i] ^= data[i - w * h]
  const volume = new T.Data3DTexture(data, w, h, d)
  volume.format = T.RedFormat
  volume.generateMipmaps = true
  volume.minFilter = T.LinearMipmapLinearFilter
  volume.magFilter = T.LinearFilter
  volume.needsUpdate = true
  return { volume, pitch }
}
export function occlusion(material: T.MeshStandardMaterial) {
  const texture = { value: null as T.Data3DTexture | null },
    spacing = { value: 1 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.volumeMap = texture
    shader.uniforms.pitch = spacing
    shader.vertexShader =
      'varying vec3 worldPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldPos=position;',
      )
    shader.fragmentShader =
      `
      varying vec3 worldPos;
      uniform highp sampler3D volumeMap;
      uniform float pitch;
      float shadeAt(vec3 p,vec3 n,vec3 s,float lod){
        float dist=exp2(lod);
        vec3 u=normalize(cross(n,abs(n.z)<0.85?vec3(0,0,1):vec3(0,1,0)));
        vec3 v=cross(n,u);
        vec3 q=p+1.04*dist*n;
        return textureLod(volumeMap,(q+dist*u)/s,lod).r+
               textureLod(volumeMap,(q-dist*u)/s,lod).r+
               textureLod(volumeMap,(q+dist*v)/s,lod).r+
               textureLod(volumeMap,(q-dist*v)/s,lod).r;
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 dims=vec3(textureSize(volumeMap,0));
      vec3 p=worldPos/pitch+vec3(dims.xy*.5,8.);
      vec3 n=normalize(normal*mat3(viewMatrix));
      float ao=shadeAt(p,n,dims,1.35)*.27+shadeAt(p,n,dims,2.4)*.26+shadeAt(p,n,dims,3.3)*.17;
      outgoingLight*=exp(-ao);
      #include <opaque_fragment>`,
      )
  }
  return {
    update(m: Model) {
      texture.value?.dispose()
      const { volume, pitch } = lightVolume(m)
      texture.value = volume
      spacing.value = pitch
    },
    dispose() {
      texture.value?.dispose()
    },
  }
}
