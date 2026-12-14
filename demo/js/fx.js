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
      uBloom: { value: 0 },
      uClean: { value: 0 },
      uQuant: { value: 0 },
      uVig: { value: 1 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime, uSat, uExposure, uGlitch, uLost, uDim, uSeed, uBloom, uClean, uQuant, uVig;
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

        float ca = (0.0010 + 0.004 * r2) * (1.0 - uClean * 0.8) + uGlitch * 0.006;
        vec3 col = vec3(tap(uv + vec2(ca, 0.0)).r, tap(uv).g, tap(uv - vec2(ca, 0.0)).b);
        if (uBloom > 0.0) {                               // soft optical halation without discrete dot ghosts
          vec3 b = vec3(0.0);
          float wSum = 0.0;
          // Interleaved gradient noise rotates the spiral per pixel so small bright sources blend smoothly
          float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
          vec2 rad = vec2(0.018, 0.028);
          for (int i = 0; i < 24; i++) {
            float a = float(i) * 2.3999632 + rot;
            float rr = sqrt((float(i) + 0.5) / 24.0);
            float w = exp(-3.4 * rr * rr);
            vec2 o = vec2(cos(a), sin(a)) * rr * rad;
            vec3 s = tap(uv + o);
            float lum = max(s.r, max(s.g, s.b));
            float knee = smoothstep(0.62, 1.15, lum);
            vec3 ex = max(s - 0.62, 0.0) * knee;
            ex = ex / (1.0 + ex * 0.75);                  // compress HDR spikes so bulbs never blow out to white blobs
            b += ex * w;
            wSum += w;
          }
          col += (b / wSum) * uBloom * 1.45;
        }
        col = aces(col * uExposure);
        col = pow(col, vec3(1.0 / 2.2));
        if (uQuant > 0.0) {                               // 15-bit colour with ordered dither, on the render's own pixels
          vec2 px = floor(uv * vec2(textureSize(tDiffuse, 0)));
          int bi = int(mod(px.x, 4.0)) + int(mod(px.y, 4.0)) * 4;
          float bayer[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
          col = floor(col * 31.0 + bayer[bi] / 16.0) / 31.0;
        }

        float l = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 mono = vec3(l) * vec3(0.92, 1.0, 0.95);
        col = mix(mono, col, uSat);

        float band = 1.0 - smoothstep(0.0, 0.06, abs(fract(vUv.y - uTime * 0.045 + uSeed) - 0.5));
        float k = 1.0 - uClean * 0.75;
        col += band * 0.035 * k;
        col *= 1.0 - 0.08 * k + 0.08 * k * sin(gl_FragCoord.y * 1.5708);
        float n = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 917.0);
        col += (n - 0.5) * (0.06 + 0.05 * (1.0 - uSat)) * k;
        col *= 1.0 - min(1.0, uVig * smoothstep(0.32 - 0.12 * (uVig - 1.0), 0.9, length(c * vec2(1.0, 0.92)) * 1.2));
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
