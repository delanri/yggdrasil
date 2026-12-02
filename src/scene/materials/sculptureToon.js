import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'

function getLightDirFromConfig(lightCfg = {}) {
  const v = new THREE.Vector3(
    lightCfg.x ?? -0.4,
    lightCfg.y ?? 1.5,
    lightCfg.z ?? -0.7
  )
  return v.lengthSq() > 0.0001 ? v.normalize() : new THREE.Vector3(0, 1, 0)
}

/**
 * 灰白三渲二雕塑树干、盘根与垂枝材质：
 * - 支持 2 阶 / 3 阶切换（uSteps）与独立明暗边缘软硬（uSoftness）
 */
export function createSculptureBarkMaterial(originalMat, options = {}) {
  const barkMap = originalMat?.map || null
  const groundY = options.groundY ?? -4.0
  const lightCfg = options.light || {}
  const toonCfg = options.toon || {}
  const styleCfg = options.style || {}
  const fogCfg = options.fog || {}

  return new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: getLightDirFromConfig(lightCfg) },
      uLightIntensity: { value: lightCfg.intensity ?? 1.42 },
      uMidThreshold: { value: toonCfg.midThreshold ?? -0.17 },
      uHighThreshold: { value: toonCfg.highThreshold ?? 0.25 },
      uSoftness: { value: styleCfg.trunkSoftness ?? 0.02 },
      uSteps: { value: styleCfg.steps ?? 3 },
      uHighlight: { value: new THREE.Color(toonCfg.highlightColor || PALETTE.treeHighlight) },
      uMid: { value: new THREE.Color(toonCfg.midColor || PALETTE.treeMid) },
      uShadow: { value: new THREE.Color(toonCfg.shadowColor || PALETTE.treeShadow) },
      uOutline: { value: new THREE.Color(styleCfg.outlineColor || PALETTE.treeOutline) },
      uMistColor: { value: new THREE.Color(fogCfg.color || '#86B8E8') },
      uMistOpacity: { value: fogCfg.opacity ?? 0.84 },
      uGroundY: { value: groundY },
      uMap: { value: barkMap },
      uHasMap: { value: barkMap ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalWorld;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform float uLightIntensity;
      uniform float uMidThreshold;
      uniform float uHighThreshold;
      uniform float uSoftness;
      uniform float uSteps;
      uniform vec3 uHighlight;
      uniform vec3 uMid;
      uniform vec3 uShadow;
      uniform vec3 uOutline;
      uniform vec3 uMistColor;
      uniform float uMistOpacity;
      uniform float uGroundY;
      uniform sampler2D uMap;
      uniform float uHasMap;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalWorld;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 L = normalize(uLightDir);

        float barkRelief = 0.0;
        if (uHasMap > 0.5) {
          vec3 tex = texture2D(uMap, vUv).rgb;
          float lum = dot(tex, vec3(0.299, 0.587, 0.114));
          barkRelief = (lum - 0.45) * 0.24;
        }

        float ndotl = dot(N, L) * uLightIntensity + barkRelief;
        float skyLift = (N.y * 0.5 + 0.5) * 0.16;
        float lightVal = ndotl + skyLift;

        float s = max(uSoftness, 0.002);
        vec3 col;
        if (uSteps < 2.5) {
          float midCut = (uMidThreshold + uHighThreshold) * 0.5;
          float band = smoothstep(midCut - s, midCut + s, lightVal);
          col = mix(uShadow, uHighlight, band);
        } else {
          float bandMid = smoothstep(uMidThreshold - s, uMidThreshold + s, lightVal);
          float bandHigh = smoothstep(uHighThreshold - s, uHighThreshold + s, lightVal);
          col = mix(uShadow, uMid, bandMid);
          col = mix(col, uHighlight, bandHigh);
        }

        float crevice = clamp(-barkRelief * 1.1, 0.0, 0.25);
        col = mix(col, uOutline, crevice * 0.35);

        float radialDist = length(vWorldPos.xz);
        float nearGround = smoothstep(uGroundY + 0.28, uGroundY - 0.06, vWorldPos.y);
        float outerFade = smoothstep(1.9, 4.4, radialDist) * nearGround;
        float sunkFade = smoothstep(uGroundY - 0.04, uGroundY - 0.26, vWorldPos.y);
        float mistFactor = clamp(max(outerFade, sunkFade) * uMistOpacity * 1.35, 0.0, 0.96);
        col = mix(col, uMistColor, mistFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

/**
 * 主干与大枝的背面外扩描边材质（Inverted Hull）
 */
export function createSculptureOutlineMaterial(options = {}) {
  const styleCfg = options.style || {}
  const fogCfg = options.fog || {}
  const groundY = options.groundY ?? -4.0

  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uOutlineTrunk: { value: styleCfg.outlineTrunk ? 1.0 : 0.0 },
      uOutlineBranches: { value: styleCfg.outlineBranches ? 1.0 : 0.0 },
      uOutlineWidth: { value: styleCfg.outlineWidth ?? 1.0 },
      uOutlineColor: { value: new THREE.Color(styleCfg.outlineColor || PALETTE.treeOutline) },
      uMistColor: { value: new THREE.Color(fogCfg.color || '#86B8E8') },
      uMistOpacity: { value: fogCfg.opacity ?? 0.84 },
      uGroundY: { value: groundY }
    },
    vertexShader: /* glsl */ `
      attribute float aIsTrunk;

      uniform float uOutlineTrunk;
      uniform float uOutlineBranches;
      uniform float uOutlineWidth;

      varying float vEnabled;
      varying vec3 vWorldPos;

      void main() {
        float enabled = mix(uOutlineBranches, uOutlineTrunk, step(0.5, aIsTrunk));
        vEnabled = enabled;

        if (enabled < 0.5 || uOutlineWidth <= 0.001) {
          vWorldPos = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * normal);
        float dist = length(cameraPosition - wp.xyz);
        float worldOffset = uOutlineWidth * 0.0022 * dist * mix(0.65, 1.0, step(0.5, aIsTrunk));
        wp.xyz += worldNormal * worldOffset;

        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uOutlineColor;
      uniform vec3 uMistColor;
      uniform float uMistOpacity;
      uniform float uGroundY;

      varying float vEnabled;
      varying vec3 vWorldPos;

      void main() {
        if (vEnabled < 0.5) discard;

        float radialDist = length(vWorldPos.xz);
        float nearGround = smoothstep(uGroundY + 0.28, uGroundY - 0.06, vWorldPos.y);
        float outerFade = smoothstep(1.9, 4.4, radialDist) * nearGround;
        float sunkFade = smoothstep(uGroundY - 0.04, uGroundY - 0.26, vWorldPos.y);
        float mistFactor = clamp(max(outerFade, sunkFade) * uMistOpacity * 1.35, 0.0, 0.96);

        vec3 col = mix(uOutlineColor, uMistColor, mistFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

/**
 * 灰白三渲二雕塑树叶材质（保留橡树叶 alpha 镂空裁剪）
 */
export function createSculptureLeavesMaterial(originalMat, canopyCenter = new THREE.Vector3(0, 1.5, 0), options = {}) {
  const leafMap = originalMat?.map || null
  const alphaTest = typeof originalMat?.alphaTest === 'number' && originalMat.alphaTest > 0
    ? originalMat.alphaTest
    : 0.68
  const lightCfg = options.light || {}
  const toonCfg = options.toon || {}
  const styleCfg = options.style || {}

  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uLightDir: { value: getLightDirFromConfig(lightCfg) },
      uLightIntensity: { value: lightCfg.intensity ?? 1.42 },
      uMidThreshold: { value: toonCfg.midThreshold ?? -0.17 },
      uHighThreshold: { value: toonCfg.highThreshold ?? 0.25 },
      uSoftness: { value: styleCfg.leavesSoftness ?? 0.06 },
      uSteps: { value: styleCfg.steps ?? 3 },
      uOutlineLeaves: { value: styleCfg.outlineLeaves ? 1.0 : 0.0 },
      uOutlineWidth: { value: styleCfg.outlineWidth ?? 1.0 },
      uOutlineColor: { value: new THREE.Color(styleCfg.outlineColor || PALETTE.treeOutline) },
      uCanopyCenter: { value: canopyCenter.clone() },
      uHighlight: { value: new THREE.Color(toonCfg.highlightColor || PALETTE.treeHighlight) },
      uMid: { value: new THREE.Color(toonCfg.midColor || PALETTE.treeMid) },
      uShadow: { value: new THREE.Color(toonCfg.shadowColor || PALETTE.treeShadow) },
      uMap: { value: leafMap },
      uHasMap: { value: leafMap ? 1.0 : 0.0 },
      uAlphaTest: { value: alphaTest }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalWorld;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform float uLightIntensity;
      uniform float uMidThreshold;
      uniform float uHighThreshold;
      uniform float uSoftness;
      uniform float uSteps;
      uniform float uOutlineLeaves;
      uniform float uOutlineWidth;
      uniform vec3 uOutlineColor;
      uniform vec3 uCanopyCenter;
      uniform vec3 uHighlight;
      uniform vec3 uMid;
      uniform vec3 uShadow;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uAlphaTest;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalWorld;

      void main() {
        float leafTone = 0.0;
        float isLeafEdge = 0.0;

        if (uHasMap > 0.5) {
          vec4 texel = texture2D(uMap, vUv);
          if (texel.a < uAlphaTest) discard;
          float lum = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
          leafTone = (lum - 0.44) * 0.16;

          if (uOutlineLeaves > 0.5 && uOutlineWidth > 0.001) {
            float stepUv = uOutlineWidth * 0.0085;
            float aL = texture2D(uMap, vUv + vec2(-stepUv, 0.0)).a;
            float aR = texture2D(uMap, vUv + vec2(stepUv, 0.0)).a;
            float aU = texture2D(uMap, vUv + vec2(0.0, stepUv)).a;
            float aD = texture2D(uMap, vUv + vec2(0.0, -stepUv)).a;
            float minA = min(min(aL, aR), min(aU, aD));
            isLeafEdge = 1.0 - smoothstep(uAlphaTest - 0.18, uAlphaTest + 0.02, minA);
          }
        }

        vec3 offset = vWorldPos - uCanopyCenter;
        vec3 radial = normalize(offset + vec3(0.0001));
        vec3 N = normalize(vNormalWorld);
        vec3 shadedN = normalize(mix(N, radial, 0.44));
        vec3 L = normalize(uLightDir);

        float coreLift = smoothstep(0.8, 4.8, length(offset)) * 0.16;
        float topLight = (shadedN.y * 0.5 + 0.5) * 0.22;
        float lightVal = dot(shadedN, L) * uLightIntensity * 0.85 + topLight + coreLift + leafTone;

        float s = max(uSoftness, 0.002);
        vec3 col;
        if (uSteps < 2.5) {
          float midCut = (uMidThreshold + uHighThreshold) * 0.5;
          float band = smoothstep(midCut - s, midCut + s, lightVal);
          col = mix(uShadow, uHighlight, band);
        } else {
          float bandMid = smoothstep(uMidThreshold - s, uMidThreshold + s, lightVal);
          float bandHigh = smoothstep(uHighThreshold - s, uHighThreshold + s, lightVal);
          col = mix(uShadow, uMid, bandMid);
          col = mix(col, uHighlight, bandHigh);
        }

        col = mix(col, uOutlineColor, isLeafEdge * 0.82);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

/**
 * 剪影遮罩材质（用于「整棵树最外层外轮廓描边」通道）：
 * - 树叶模式严格按 alphaTest 裁剪透明区域，绝不描出方形贴图框
 */
export function createSilhouetteMaskMaterial({ map = null, alphaTest = 0.68, doubleSide = false } = {}) {
  return new THREE.ShaderMaterial({
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uAlphaTest: { value: alphaTest }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uAlphaTest;
      varying vec2 vUv;

      void main() {
        if (uHasMap > 0.5) {
          if (texture2D(uMap, vUv).a < uAlphaTest) discard;
        }
        gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      }
    `
  })
}

/**
 * 全屏最外层轮廓外扩合成材质：
 * - 只在树剪影外部扩出一圈描边，树内部像素直接 discard 保持绝对干净
 */
export function createOuterOutlineOverlayMaterial(maskTexture, styleCfg = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uMask: { value: maskTexture },
      uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uWidth: { value: styleCfg.outerOutlineWidth ?? 2.0 },
      uColor: { value: new THREE.Color(styleCfg.outerOutlineColor || PALETTE.treeOutline) },
      uOpacity: { value: styleCfg.outerOutlineOpacity ?? 0.85 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      uniform vec2 uTexelSize;
      uniform float uWidth;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;

      void main() {
        float center = texture2D(uMask, vUv).r;
        // 树内部绝对不描，只描最外层外扩轮廓
        if (center > 0.5 || uWidth <= 0.05 || uOpacity <= 0.001) discard;

        float maxMask = 0.0;
        // 16 方向双环采样，外扩平滑圆润、大粗细也不中空
        for (int i = 0; i < 16; i++) {
          float ang = float(i) * 0.39269908;
          vec2 dir = vec2(cos(ang), sin(ang)) * uTexelSize;
          maxMask = max(maxMask, texture2D(uMask, vUv + dir * uWidth).r);
          maxMask = max(maxMask, texture2D(uMask, vUv + dir * (uWidth * 0.5)).r);
        }

        if (maxMask < 0.5) discard;
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `
  })
}
