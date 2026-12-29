// Open-air stretch: suspended monorail gliding above a sunset coastline.
// variant: 'coast' (sea + city lights + sun glint) or 'forest' (pines).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trussPylonGeometry, terrain, rockPortal, fbm, smoothstep, rng } from '../lib/helpers.js';

export default function openAir({ length = 240, variant = 'coast', seed = 7 } = {}) {
  return {
    id: `openair-${variant}-${seed}`,
    name: variant === 'coast' ? 'The Coast' : 'The Pines',
    length,
    env: {
      fog: 0xd49a78, density: 0.0035,
      skyTop: 0x2f5a9e, skyBot: 0xe09a68,
      sun: 1.0, clouds: 1, lamp: 0, ambient: 0.75, ambientColor: 0xfff0dd,
    },
    audio: { drone: 0.12, pad: 0.34, bells: 0.14, chant: 0.0, wind: 0.5, bright: 1.0, melody: 0.22 },

    build(ctx) {
      const g = new THREE.Group();
      const r = rng(seed * 1000 + length);

      const coast = variant === 'coast';
      const SEA = -21;
      // a valley under the rail, ridges climbing away from it; on the coast the
      // left side slides under the water instead
      const heightAt = (x, z) => {
        const ax = Math.abs(x);
        const n = fbm(x * 0.012 + seed, z * 0.012 + seed * 3, 5);
        const hill = smoothstep(18, 420, ax) * n * 150 + (n - 0.5) * 5;
        const h = -22 + hill;
        return coast && x < 0 ? h * (1 - smoothstep(22, 85, ax)) - 34 * smoothstep(22, 85, ax) : h;
      };
      const low = new THREE.Color(coast ? 0x6d7a44 : 0x4d6a3a), high = new THREE.Color(0x8d7a62);
      const sand = new THREE.Color(0xd9b98a), snow = new THREE.Color(0xf3e6dc);
      g.add(terrain({
        width: 1500, near: 60, far: -length - 60, height: heightAt,
        paint(x, z, h, c) {
          const n = fbm(x * 0.06, z * 0.06, 3);
          c.copy(low).lerp(high, smoothstep(-12, 34, h + n * 24)).multiplyScalar(0.7 + n * 0.6);
          c.lerp(snow, smoothstep(48, 74, h + n * 14));
          if (coast && x < -14) c.lerp(sand, 1 - smoothstep(SEA, SEA + 5, h));
        },
      }));

      let sea = null;
      if (coast) {
        // moving water: two crossing wave trains, a sun lane, horizon haze
        const fog = ctx.scene.fog;
        sea = new THREE.Mesh(
          new THREE.PlaneGeometry(1300, length + 700),
          new THREE.ShaderMaterial({
            uniforms: { t: { value: 0 }, fc: { value: fog.color }, fd: { value: 0.0035 } },
            vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz;
              gl_Position = projectionMatrix * viewMatrix * p; }`,
            fragmentShader: `uniform float t, fd; uniform vec3 fc; varying vec3 w;
              float hash(vec2 p){ p = fract(p * vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
              float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
                return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
              float wave(vec2 p){ return vn(p*0.16+vec2(t*0.5,t*0.2))*0.6 + vn(p*0.41-vec2(t*0.4,-t*0.5))*0.3 + vn(p*1.1+t)*0.1; }
              void main(){ vec3 v = w - cameraPosition; float d = length(v); v /= d;
                vec2 e = vec2(0.6,0.0); float h = wave(w.xz);
                float flat_ = 1.0 / (1.0 + d * 0.006);
                vec3 n = normalize(vec3((h-wave(w.xz+e.xy))*1.6*flat_, 1.0, (h-wave(w.xz+e.yx))*1.6*flat_));
                float fres = pow(1.0 - max(dot(-v,n),0.0), 4.0);
                vec3 col = mix(vec3(0.03,0.13,0.21), vec3(0.80,0.52,0.42), fres);
                float s = max(dot(reflect(v,n), normalize(vec3(-500.0,75.0,-300.0))), 0.0);
                col += vec3(1.0,0.72,0.42) * (pow(s,160.0)*1.3 + pow(s,14.0)*0.12);
                col = mix(fc, col, exp(-fd*fd*d*d));
                gl_FragColor = vec4(col,1.0); }`,
          })
        );
        sea.rotation.x = -Math.PI / 2;
        sea.position.set(-700, SEA, -length / 2);
        g.add(sea);

        // harbour lights scattered along the shoreline
        const n = 260, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          pos[i * 3] = -70 - r() * 200;
          pos[i * 3 + 1] = SEA + 1 + r() * 3;
          pos[i * 3 + 2] = -r() * (length + 100) + 50;
        }
        const pg = new THREE.BufferGeometry();
        pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.add(new THREE.Points(pg, new THREE.PointsMaterial({
          color: 0xffe9c4, size: 0.9, transparent: true, opacity: 0.85, depthWrite: false,
        })));
      }

      // tiered pines, each its own green, thickening in the forest
      const treeGeos = [], tint = new THREE.Color();
      const treeCount = coast ? 70 : 260;
      for (let i = 0; i < treeCount; i++) {
        const s = 0.8 + r() * 1.7;
        const side = coast ? (r() > 0.2 ? 1 : -1) : (r() > 0.5 ? 1 : -1);
        const x = side * (10 + Math.pow(r(), 1.5) * (side < 0 && coast ? 14 : 130));
        const z = -r() * length;
        const y = heightAt(x, z) - 0.5, spin = r() * 6;
        tint.setHSL(0.27 + r() * 0.1, 0.32, 0.13 + r() * 0.1);
        for (let k = 0; k < 4; k++) {
          const cone = new THREE.ConeGeometry((2.3 - k * 0.5) * s, 3.4 * s, 7, 1, true);
          cone.rotateY(spin + k);
          cone.translate(x, y + (3 + k * 1.9) * s, z);
          const cn = cone.attributes.position.count, cc = new Float32Array(cn * 3);
          for (let v = 0; v < cn; v++) {
            const b = 0.75 + k * 0.16 + (v < cn / 2 ? 0.25 : 0);
            cc[v * 3] = tint.r * b; cc[v * 3 + 1] = tint.g * b; cc[v * 3 + 2] = tint.b * b;
          }
          cone.setAttribute('color', new THREE.BufferAttribute(cc, 3));
          treeGeos.push(cone);
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(treeGeos),
        new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

      // the line leaves and enters the mountain through cliff faces
      const back = rockPortal({ color: 0x7d6a5a, face: -1, seed }); back.position.z = -1; g.add(back);
      const front = rockPortal({ color: 0x7d6a5a, face: 1, seed: seed + 5 }); front.position.z = -length + 1; g.add(front);

      // ----- the suspended monorail structure -----
      const steel = new THREE.MeshLambertMaterial({ color: 0xcfd6dd, emissive: 0x3a3f46 });
      // overhead beam, continuous
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, length + 8), steel);
      beam.position.set(0, 6, -length / 2);
      g.add(beam);
      // tall open-lattice truss pylons (Tibidabo style) every 30u, their arm
      // reaching over the beam; the open steelwork sweeps right past the cab
      const pylonGeos = [];
      for (let z = 10; z < length; z += 30) {
        const px = 4.6;
        const tower = trussPylonGeometry({ height: 29.5, base: 2.6, top: 1.2 });
        tower.translate(px, -22, -z);
        pylonGeos.push(tower);
        const arm = new THREE.BoxGeometry(7.6, 0.5, 0.7); arm.translate(px - 2.6, 7.2, -z);
        const tie = new THREE.BoxGeometry(0.14, 1.4, 0.14); tie.translate(0, 6.6, -z);
        // finial cap like the Tibidabo towers
        const cap = new THREE.ConeGeometry(0.55, 1.2, 6); cap.translate(px, 8.1, -z);
        pylonGeos.push(arm, tie, cap);
      }
      g.add(new THREE.Mesh(mergeGeometries(pylonGeos), steel));

      // a gull flock circling, wings beating
      const wingGeo = new THREE.BufferGeometry();
      wingGeo.setAttribute('position', new THREE.Float32BufferAttribute(
        [0, 0, -0.35, 0, 0, 0.35, 1.5, 0.12, 0.1], 3));
      wingGeo.computeVertexNormals();
      const wingMat = new THREE.MeshLambertMaterial({ color: coast ? 0xf4efe8 : 0x3a3230, side: THREE.DoubleSide });
      const birds = [];
      for (let i = 0; i < 11; i++) {
        const b = new THREE.Group();
        const R = new THREE.Mesh(wingGeo, wingMat), L = new THREE.Mesh(wingGeo, wingMat);
        L.scale.x = -1;
        b.add(R, L);
        birds.push({ b, L, R, ph: r() * 6, rad: 14 + r() * 16, y: 7 + r() * 9, z: -length * (i % 2 ? 0.3 : 0.7) - r() * 14 });
        g.add(b);
      }

      return {
        group: g,
        update(t) {
          if (sea) sea.material.uniforms.t.value = t;
          for (const o of birds) {
            const a = t * 0.22 + o.ph;
            o.b.position.set(-24 + Math.cos(a) * o.rad, o.y + Math.sin(t * 0.5 + o.ph) * 1.5, o.z + Math.sin(a) * o.rad);
            o.b.rotation.set(0, -a + Math.PI, 0.25);
            const flap = Math.sin(t * 6 + o.ph * 3) * 0.5 * (0.5 + 0.5 * Math.sin(t * 0.7 + o.ph));
            o.R.rotation.z = flap; o.L.rotation.z = -flap;
          }
        },
      };
    },
  };
}
