import * as THREE from 'three'

/**
 * 蓝晒剪影遮罩 Shader（对齐方向 A 观测底片质感）
 * - 遮罩图 alpha 决定锐利树形轮廓
 * - 内部裁入集中在中轴主干与树冠核心的真实代码行（向上缓慢流动）
 * - 树冠左右肩部：成簇极细光栅扫描切口（往里啃）与外伸细密数据条（往外拉）
 * - 肉眼清晰可见的周期性水平信号跳帧切片与微弱冷蓝边缘错位
 */
export function createSilhouetteMaterial({ maskTex, codeTex, palette, cfg }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMask: { value: maskTex },
      uCode: { value: codeTex },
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

        // 1. 周期性水平信号跳帧切片（清晰的观测带信号错位）
        float tq = floor(uTime * 10.0);
        float burst = step(1.0 - 0.52 * uGlitchAmount, hash(vec2(tq, 3.7)));
        float fineBand = floor(vUv.y * 72.0);
        float wideBand = floor(vUv.y * 22.0);
        float fineHit = step(0.87, hash(vec2(fineBand, tq * 1.13)));
        float wideHit = step(0.94, hash(vec2(wideBand, tq * 0.71)));
        float bandHit = max(fineHit, wideHit) * burst;

        float shiftDir = (hash(vec2(fineBand * 1.7 + wideBand, tq + 5.0)) - 0.5) * 2.0;
        float shiftAmp = (0.012 + 0.042 * hash(vec2(fineBand, tq + 9.0))) * uGlitchAmount;
        float glitchDx = shiftDir * shiftAmp * bandHit;
        uv.x += glitchDx;

        float m = maskAt(uv);

        // 2. 方向 A 风格：成簇、极细、疏密渐变的光栅扫描条纹束（树冠区）
        float canopy = smoothstep(0.40, 0.54, vUv.y);
        float clusterId = floor(vUv.y * 24.0);
        float clusterActive = step(0.48, hash(vec2(clusterId, 11.3)));
        float clusterSide = hash(vec2(clusterId, 19.7)) > 0.5 ? 1.0 : -1.0;

        // 极细条纹（约 1~2px 高度），同一簇内成排密集出现
        float fineRow = floor(vUv.y * 460.0);
        float rowRand = hash(vec2(fineRow, 17.1));
        float rowLenRand = hash(vec2(fineRow, 41.9));
        // 微微随时间缓慢呼吸脉动，让扫描切边活着
        float pulse = 0.85 + 0.15 * sin(uTime * 1.4 + clusterId * 2.3 + fineRow * 0.13);

        // 向内啃出极细水平白缝（只咬树冠边缘）
        float inMask = clusterActive * step(1.0 - 0.42 * uCutStrength * canopy, rowRand);
        float cutLen = inMask * (0.014 + 0.068 * pow(rowLenRand, 1.4)) * pulse;
        if (cutLen > 0.001) {
          float sampleIn = maskAt(uv + vec2(clusterSide * cutLen, 0.0));
          m = min(m, sampleIn);
        }

        // 向外拉出极细水平深蓝数据丝（形成光栅拖尾）
        float outRand = hash(vec2(fineRow, 53.3));
        float outMask = clusterActive * step(1.0 - 0.28 * uCutStrength * canopy, outRand);
        float outLen = outMask * (0.018 + 0.105 * pow(hash(vec2(fineRow, 71.7)), 1.6)) * pulse;
        if (outLen > 0.001) {
          float sampleOut = maskAt(uv - vec2(clusterSide * outLen, 0.0));
          m = max(m, sampleOut * 0.92);
        }

        // 额外零星单条极长细扫描丝（压出精密感）
        float needleRow = floor(vUv.y * 320.0);
        float needleHit = step(1.0 - 0.032 * uCutStrength * canopy, hash(vec2(needleRow, 83.1)));
        float needleDir = hash(vec2(needleRow, 97.3)) > 0.5 ? 1.0 : -1.0;
        if (needleHit > 0.5) {
          float nLen = 0.05 + 0.12 * hash(vec2(needleRow, 101.7));
          m = max(m, maskAt(uv + vec2(needleDir * nLen, 0.0)) * 0.85);
        }

        if (m < 0.015) discard;

        // 3. 蓝晒底色：深普鲁士蓝垂直微渐变
        vec3 col = mix(uColorBottom, uColorTop, smoothstep(0.05, 0.92, vUv.y));

        // 4. 内部真实流动代码：集中在树干中轴与树冠中心，清清楚楚
        vec2 cuv = vec2(vUv.x * uCodeRepeat.x, vUv.y * uCodeRepeat.y - uTime * uCodeSpeed);
        float code = texture2D(uCode, cuv).a;
        // 中轴垂直权重（树干到树冠中区最清晰，左右叶尖自然渐淡）
        float spineX = 1.0 - smoothstep(0.06, 0.30, abs(vUv.x - 0.49));
        float spineY = smoothstep(0.06, 0.22, vUv.y) * (1.0 - smoothstep(0.76, 0.96, vUv.y));
        float codeMask = clamp(0.18 + 0.82 * spineX * spineY, 0.0, 1.0);
        col = mix(col, uCodeColor, code * uCodeOpacity * codeMask);

        // 5. 跳帧切片时附带一丝冰蓝信号亮边
        if (bandHit > 0.5) {
          float ghostEdge = abs(m - maskAt(uv - vec2(glitchDx * 0.65, 0.0)));
          col = mix(col, uCodeColor, clamp(ghostEdge * 0.85 + 0.12, 0.0, 0.55));
        }

        // 6. 极细观测底片扫描线纹理
        float scan = step(0.5, fract(gl_FragCoord.y / 2.5));
        col = mix(col, col * 1.06, scan * 0.38);

        gl_FragColor = vec4(col, m);
        #include <colorspace_fragment>
      }
    `
  })
}
