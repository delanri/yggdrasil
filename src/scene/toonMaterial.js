import * as THREE from 'three'

const sharedLightDir = new THREE.Vector3(0.55, 0.85, 0.65).normalize()

/**
 * 术力口日系三渲二赛璐璐材质：
 * - 三阶硬切色块（亮部 / 中间调 / 冷色阴影）
 * - 阴影区屏幕空间漫画网点（Halftone）
 * - 锐利硬边 Rim Light 边缘高光
 */
export function createCelMaterial({
  baseColor = '#00D4FF',
  midColor = null,
  shadowColor = '#1E2A5E',
  rimColor = '#FFFFFF',
  rimStrength = 0.85,
  rimThreshold = 0.58,
  halftoneStrength = 0.24,
  emissive = 0.0
} = {}) {
  const base = new THREE.Color(baseColor)
  const mid = midColor
    ? new THREE.Color(midColor)
    : base.clone().lerp(new THREE.Color(shadowColor), 0.36)
  const shadow = new THREE.Color(shadowColor)
  const rim = new THREE.Color(rimColor)

  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: base },
      uMidColor: { value: mid },
      uShadowColor: { value: shadow },
      uRimColor: { value: rim },
      uLightDir: { value: sharedLightDir },
      uRimStrength: { value: rimStrength },
      uRimThreshold: { value: rimThreshold },
      uHalftoneStrength: { value: halftoneStrength },
      uEmissive: { value: emissive }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uMidColor;
      uniform vec3 uShadowColor;
      uniform vec3 uRimColor;
      uniform vec3 uLightDir;
      uniform float uRimStrength;
      uniform float uRimThreshold;
      uniform float uHalftoneStrength;
      uniform float uEmissive;

      varying vec3 vNormalWorld;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(uLightDir);

        float ndotl = dot(N, L);

        // 三阶锐利赛璐璐硬切
        float bandHigh = smoothstep(0.22, 0.27, ndotl);
        float bandMid = smoothstep(-0.18, -0.13, ndotl);

        vec3 col = mix(uShadowColor, uMidColor, bandMid);
        col = mix(col, uBaseColor, bandHigh);

        // 暗部漫画网点（屏幕空间旋转 45 度）
        vec2 sc = gl_FragCoord.xy * 0.22;
        mat2 rot = mat2(0.7071, -0.7071, 0.7071, 0.7071);
        vec2 cell = fract(rot * sc) - 0.5;
        float dotMask = step(length(cell), 0.26);
        float shadowRegion = 1.0 - bandMid;
        col = mix(col, col * 0.74, dotMask * shadowRegion * uHalftoneStrength);

        // 锐利边缘高光（Rim Light）
        float fresnel = 1.0 - clamp(dot(N, V), 0.0, 1.0);
        float rimBand = smoothstep(uRimThreshold, uRimThreshold + 0.05, fresnel) * smoothstep(-0.2, 0.2, ndotl + 0.35);
        col = mix(col, uRimColor, rimBand * uRimStrength);

        // 轻微自发光提升高饱和度通透感
        col += uBaseColor * uEmissive;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}

/**
 * Inverted Hull 法线外扩粗墨线描边
 */
export function createOutlineMesh(geometry, thickness = 0.045, color = '#121526') {
  const outlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(color) }
    },
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec3 extruded = position + normalize(normal) * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `
  })

  const mesh = new THREE.Mesh(geometry, outlineMat)
  mesh.renderOrder = -1
  return mesh
}

/**
 * 给任意几何体一键打包：赛璐璐本体 + 粗墨线描边
 */
export function createToonObject(geometry, celOptions, outlineThickness = 0.045, outlineColor = '#121526') {
  const group = new THREE.Group()
  const mainMesh = new THREE.Mesh(geometry, createCelMaterial(celOptions))
  const outlineMesh = createOutlineMesh(geometry, outlineThickness, outlineColor)
  group.add(mainMesh)
  group.add(outlineMesh)
  group.userData.mainMesh = mainMesh
  return group
}

/**
 * 彩虹桥 Bifröst 赛璐璐色带流动 Shader
 */
export function createBifrostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        // 横向 5 条硬切赛璐璐彩虹带
        float lane = floor(vUv.y * 5.0);
        vec3 c0 = vec3(1.0, 0.165, 0.427);   // 品红
        vec3 c1 = vec3(1.0, 0.902, 0.0);     // 柠檬黄
        vec3 c2 = vec3(0.118, 0.949, 0.722); // 薄荷青
        vec3 c3 = vec3(0.0, 0.831, 1.0);     // 电光青
        vec3 c4 = vec3(0.247, 0.369, 1.0);   // 钴蓝

        vec3 col = c0;
        if (lane >= 1.0) col = c1;
        if (lane >= 2.0) col = c2;
        if (lane >= 3.0) col = c3;
        if (lane >= 4.0) col = c4;

        // 流动的斜切高光脉冲
        float pulse = step(0.86, fract(vUv.x * 3.5 - uTime * 0.55 + vUv.y * 0.4));
        col = mix(col, vec3(1.0), pulse * 0.85);

        // 边缘粗黑描边线
        float border = step(vUv.y, 0.055) + step(0.945, vUv.y);
        col = mix(col, vec3(0.07, 0.082, 0.15), clamp(border, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
}
