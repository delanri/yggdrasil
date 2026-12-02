import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'

/**
 * 纯净静谧蓝虚幻时空背景（全向球形天幕）：
 * - 严格按设计书色板：高空深蓝 -> 中空静谧蓝 -> 地平淡蓝雾光 + 柔和流动雾带
 * - 支持实时调节地平线过渡柔和度（uSoftness），彻底消除生硬的水平切线
 */
export function createUnrealSpace(fogConfig = {}) {
  const group = new THREE.Group()

  const skyGeo = new THREE.SphereGeometry(120, 44, 32)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(fogConfig.zenithColor || PALETTE.spaceZenith) },
      uMid: { value: new THREE.Color(fogConfig.midSkyColor || PALETTE.spaceMid) },
      uHorizon: { value: new THREE.Color(fogConfig.horizonColor || PALETTE.spaceFogHorizon) },
      uMistOpacity: { value: fogConfig.opacity ?? 0.84 },
      uSoftness: { value: fogConfig.softness ?? 0.45 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform float uMistOpacity;
      uniform float uSoftness;

      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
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
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        float azimuth = atan(dir.z, dir.x);

        // 用低频起伏打散地平线高度，让蓝雾上下边缘高低错落、绝不拉成死直线
        float wave = (fbm(vec2(azimuth * 2.2 + uTime * 0.008, 1.3)) - 0.5) * 0.14 * (0.4 + uSoftness);
        float softSpan = mix(0.14, 0.48, clamp(uSoftness, 0.0, 1.0));

        float lowerToMid = smoothstep(-0.18 + wave, softSpan + wave, h);
        float midToZenith = smoothstep(0.14 + wave * 0.5, 0.72, h);
        vec3 col = mix(uHorizon, uMid, lowerToMid);
        col = mix(col, uZenith, midToZenith);

        // 下方虚空柔和过渡，不产生突然的色带断层
        float abyssMask = smoothstep(-0.04 + wave, -0.52, h);
        col = mix(col, mix(uHorizon, uMid, 0.58), abyssMask * 0.65);

        // 缓慢流动的虚幻雾带
        vec2 mistUv = vec2(azimuth * 1.6 + uTime * 0.012, h * 3.0);
        float mist1 = fbm(mistUv);
        float mist2 = fbm(mistUv * 1.9 - vec2(uTime * 0.018, 0.0));
        float mistMask = smoothstep(0.32, 0.80, mist1 * 0.62 + mist2 * 0.38);
        float horizonBand = exp(-abs(h - wave * 0.6) * mix(6.0, 2.8, clamp(uSoftness, 0.0, 1.0)));
        col = mix(col, uHorizon, mistMask * (0.14 + horizonBand * 0.44) * uMistOpacity);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
  const skyMesh = new THREE.Mesh(skyGeo, skyMat)
  group.add(skyMesh)

  return {
    group,
    uniforms: skyMat.uniforms,
    dispose() {
      skyGeo.dispose()
      skyMat.dispose()
    }
  }
}
