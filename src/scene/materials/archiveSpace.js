import * as THREE from 'three'

/**
 * 冷灰白观测底纸：铺满屏幕的底色 + 边缘极淡冷灰暗角（屏幕空间，不随镜头变）
 */
export function createBackdrop(palette) {
  const geometry = new THREE.PlaneGeometry(2, 2)
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPaper: { value: new THREE.Color(palette.paper) },
      uVignette: { value: new THREE.Color(palette.paperVignette) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPaper;
      uniform vec3 uVignette;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * vec2(1.0, 0.85));
        gl_FragColor = vec4(mix(uPaper, uVignette, smoothstep(0.35, 0.75, d)), 1.0);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  return {
    mesh,
    dispose() {
      geometry.dispose()
      material.dispose()
    }
  }
}

function createFogMaterial(color, opacity, seed) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSeed: { value: seed }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSeed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float n = fbm(vec2(vUv.x * 3.0 + uTime * 0.02 + uSeed, vUv.y * 2.0 - uTime * 0.01));
        float body = 1.0 - smoothstep(0.0, 0.85, vUv.y);
        float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        float a = body * body * (0.55 + 0.6 * n) * edge * uOpacity;
        gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
        #include <colorspace_fragment>
      }
    `
  })
}

/**
 * 从树根底部漫起的冷白薄雾：树后一层、树前一层，柔化盘根末端并托出前后纵深
 */
export function createGroundFog(palette, cfg, { bottomY, width }) {
  const FOG_H = 4.5
  const geometry = new THREE.PlaneGeometry(width * 1.6, FOG_H)
  const backMat = createFogMaterial(palette.fog, cfg.opacity, 0.0)
  const frontMat = createFogMaterial(palette.fog, cfg.opacity * 0.8, 7.3)
  const back = new THREE.Mesh(geometry, backMat)
  const front = new THREE.Mesh(geometry, frontMat)
  back.renderOrder = 5
  front.renderOrder = 30

  function setHeight(h) {
    const y = bottomY - 0.6 + FOG_H / 2 + h
    back.position.set(0, y, -0.8)
    front.position.set(0, y - 0.3, 0.9)
  }
  setHeight(cfg.height)

  return {
    back,
    front,
    setHeight,
    setOpacity(v) {
      backMat.uniforms.uOpacity.value = v
      frontMat.uniforms.uOpacity.value = v * 0.8
    },
    update(t) {
      backMat.uniforms.uTime.value = t
      frontMat.uniforms.uTime.value = t
    },
    dispose() {
      geometry.dispose()
      backMat.dispose()
      frontMat.dispose()
    }
  }
}
