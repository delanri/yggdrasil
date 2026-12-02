import * as THREE from 'three'

/**
 * 蓝晒剪影遮罩 Shader（支持手画光栅扫描切口贴图 uCutMap）
 * - uMask.a 决定树形轮廓
 * - uCutMap.r = 手画外伸深蓝光栅细条；uCutMap.g = 手画向内啃边白缝
 * - 内部代码沿树干中轴与树冠核心缓缓向上流动
 * - 偶发水平信号跳帧切片（约每 2~4 秒一次）
 */
export function createSilhouetteMaterial({ maskTex, codeTex, cutTex, palette, cfg }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMask: { value: maskTex },
      uCode: { value: codeTex },
      uCutMap: { value: cutTex },
      uTime: { value: 0 },
      uColorBottom: { value: new THREE.Color(palette.treeDeep) },
      uColorTop: { value: new THREE.Color(palette.treeTop) },
      uCodeColor: { value: new THREE.Color(palette.codeFlow) },
      uCodeOpacity: { value: cfg.codeOpacity },
      uCodeSpeed: { value: cfg.codeSpeed },
      uCodeRepeat: { value: new THREE.Vector2(1, 1) },
      uCutStrength: { value: cfg.cutStrength },
      uGlitchAmount: { value: cfg.glitchAmount }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      uniform sampler2D uCode;
      uniform sampler2D uCutMap;
      uniform float uTime;
      uniform vec3 uColorBottom;
      uniform vec3 uColorTop;
      uniform vec3 uCodeColor;
      uniform float uCodeOpacity;
      uniform float uCodeSpeed;
      uniform vec2 uCodeRepeat;
      uniform float uCutStrength;
      uniform float uGlitchAmount;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float maskAt(vec2 uv) {
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
        return texture2D(uMask, uv).a;
      }

      void main() {
        vec2 uv = vUv;

        // 1. 信号跳帧：每隔约 2~4 秒来一次，持续约 0.22s，错开两三条横带
        float tq = floor(uTime * 12.0);
        float win = floor(uTime / 2.6);
        float burstAt = hash(vec2(win, 1.3)) * 2.6;
        float inBurst = step(burstAt, mod(uTime, 2.6)) * step(mod(uTime, 2.6), burstAt + 0.22);
        float burst = inBurst * step(0.25, uGlitchAmount);
        float band = floor(vUv.y * 18.0);
        float bandHit = step(0.82, hash(vec2(band, tq))) * burst;
        uv.x += (hash(vec2(band * 1.7, tq + 5.0)) - 0.5) * 0.045 * uGlitchAmount * bandHit;

        float m = maskAt(uv);

        // 2. 手画极细光栅扫描切口（R = 向外拉细深蓝条，G = 向内啃白缝）
        if (uCutStrength > 0.01 && uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
          vec2 cutRG = texture2D(uCutMap, uv).rg;
          float strength = clamp(uCutStrength, 0.0, 1.5);
          m = max(m, clamp(cutRG.r * strength, 0.0, 1.0));
          m = min(m, 1.0 - clamp(cutRG.g * strength, 0.0, 1.0));
        }

        if (m < 0.015) discard;

        // 3. 蓝晒底色：深普鲁士蓝垂直微渐变
        vec3 col = mix(uColorBottom, uColorTop, smoothstep(0.05, 0.92, vUv.y));

        // 4. 内部流动代码：树干中轴与树冠中心清晰，外缘纯深蓝
        vec2 cuv = vec2(vUv.x * uCodeRepeat.x, vUv.y * uCodeRepeat.y - uTime * uCodeSpeed);
        float code = texture2D(uCode, cuv).a;
        float column = (1.0 - smoothstep(0.035, 0.07, abs(vUv.x - 0.52)))
          * smoothstep(0.06, 0.14, vUv.y) * (1.0 - smoothstep(0.50, 0.58, vUv.y));
        float block = (1.0 - smoothstep(0.07, 0.11, abs(vUv.x - 0.47)))
          * smoothstep(0.58, 0.64, vUv.y) * (1.0 - smoothstep(0.86, 0.92, vUv.y));
        float codeMask = max(column, block);
        col = mix(col, uCodeColor, code * uCodeOpacity * codeMask);

        // 5. 极细观测底片扫描线纹理
        float scan = step(0.5, fract(gl_FragCoord.y / 2.5));
        col = mix(col, col * 1.06, scan * 0.38);

        gl_FragColor = vec4(col, m);
        #include <colorspace_fragment>
      }
    `
  })
}
