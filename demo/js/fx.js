// CCTV look, applied to each feed as it is drawn into its tile.
import * as THREE from 'three';

export function makePost() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uSat: { value: 0 },
      uExposure: { value: 1 },
      uGlitch: { value: 0 },
      uLost: { value: 0 },
      uDim: { value: 1 },
      uSeed: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime, uSat, uExposure, uGlitch, uLost, uDim, uSeed;
      uniform vec2 uRes;
      varying vec2 vUv;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 tap(vec2 uv){ return texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb; }
      void main(){
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 uv = 0.5 + c * (0.94 + 0.12 * r2);          // wide-lens barrel

        float row = floor(uv.y * uRes.y / 3.0);
        float jit = hash(vec2(row, floor(uTime * 24.0) + uSeed)) - 0.5;
        float tear = step(0.992 - uGlitch * 0.25, hash(vec2(floor(uTime * 12.0) + uSeed, floor(uv.y * 18.0))));
        uv.x += jit * 0.0014 + tear * jit * (0.02 + 0.08 * uGlitch);

        float ca = 0.0010 + 0.004 * r2 + uGlitch * 0.006;
        vec3 col = vec3(tap(uv + vec2(ca, 0.0)).r, tap(uv).g, tap(uv - vec2(ca, 0.0)).b);
        col = aces(col * uExposure);
        col = pow(col, vec3(1.0 / 2.2));

        float l = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 mono = vec3(l) * vec3(0.92, 1.0, 0.95);
        col = mix(mono, col, uSat);

        float band = 1.0 - smoothstep(0.0, 0.06, abs(fract(vUv.y - uTime * 0.045 + uSeed) - 0.5));
        col += band * 0.035;
        col *= 0.92 + 0.08 * sin(gl_FragCoord.y * 1.5708);
        float n = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 917.0);
        col += (n - 0.5) * (0.06 + 0.05 * (1.0 - uSat));
        col *= 1.0 - smoothstep(0.32, 0.9, length(c * vec2(1.0, 0.92)) * 1.2);
        col = mix(col, vec3(n * 0.8), uLost);
        col *= uDim;
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return { scene, cam, mat };
}
