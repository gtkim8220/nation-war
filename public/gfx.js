// 나라 전쟁 - 3D 그림 도우미 (세계 지도와 전투가 같이 씀)
"use strict";
const GFX = (() => {
  const cache = {};
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  function canvasTex(w, h, draw, srgb) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // 부드러운 동그라미 (연기, 불꽃, 구름)
  function soft() {
    return cache.soft || (cache.soft = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.7)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }));
  }
  function cloud() {
    return cache.cloud || (cache.cloud = canvasTex(256, 128, (g) => {
      for (let i = 0; i < 26; i++) {
        const x = 40 + Math.random() * 176, y = 50 + Math.random() * 36, r = 18 + Math.random() * 30;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
      }
    }));
  }
  // 물결 노멀맵
  function waterNormal() {
    return cache.wn || (cache.wn = (() => {
      const S = 256, hgt = new Float32Array(S * S);
      // 여러 방향의 작은 물결을 섞어서 줄무늬가 안 보이게
      let sd = 7;
      const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const waves = [];
      for (let i = 0; i < 26; i++) { const f = 2 + Math.floor(i * 0.9 + rnd() * 4); const a = rnd() * Math.PI * 2; waves.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.28, 1 / (1 + f * 0.35)]); }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * Math.PI * 2, v = (y / S) * Math.PI * 2;
        let h = 0; for (const [a, b, ph, amp] of waves) h += Math.sin(u * a + v * b + ph) * amp;
        hgt[y * S + x] = h * 0.35;
      }
      const t = canvasTex(S, S, (g) => {
        const img = g.createImageData(S, S);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const l = hgt[y * S + ((x - 1 + S) % S)], r = hgt[y * S + ((x + 1) % S)], u = hgt[((y - 1 + S) % S) * S + x], d = hgt[((y + 1) % S) * S + x];
          let nx = (l - r) * 2, ny = (u - d) * 2, nz = 1; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
          const o = (y * S + x) * 4; img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    })());
  }
  // 풀밭 무늬
  function grass(tex) {
    const [base, hue, sat, lig] = tex || ["#7c9c5a", 85, 30, 40], key = "grass" + base;
    return cache[key] || (cache[key] = (() => {
      const t = canvasTex(256, 256, (g) => {
        g.fillStyle = base; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 9000; i++) {
          const l = lig + Math.random() * (lig > 60 ? 16 : 30), s = sat + Math.random() * 25;
          g.fillStyle = `hsl(${hue + Math.random() * (hue === 85 ? 25 : 14)},${s}%,${l}%)`;
          g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 3);
        }
        for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(120,95,60,${0.05 + Math.random() * 0.1})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 20, 0, 7); g.fill(); }
      }, true);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      return t;
    })());
  }
  // 건물 벽 (창문)
  function wall() {
    return cache.wall || (cache.wall = (() => {
      const t = canvasTex(128, 128, (g) => {
        g.fillStyle = "#cfc6b4"; g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          g.fillStyle = "#3d4b57"; g.fillRect(x * 32 + 8, y * 32 + 8, 16, 14);
          g.fillStyle = "rgba(170,210,240,0.5)"; g.fillRect(x * 32 + 9, y * 32 + 9, 6, 5);
          g.fillStyle = "#8f8676"; g.fillRect(x * 32 + 6, y * 32 + 22, 20, 3);
        }
      }, true);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    })());
  }
  function deck() {
    return cache.deck || (cache.deck = canvasTex(64, 256, (g) => {
      g.fillStyle = "#4b5056"; g.fillRect(0, 0, 64, 256);
      g.strokeStyle = "#e8e8e8"; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
      g.setLineDash([]); g.strokeStyle = "#d8c24a"; g.beginPath(); g.moveTo(8, 40); g.lineTo(56, 180); g.stroke();
      g.fillStyle = "#fff"; g.fillRect(4, 0, 2, 256); g.fillRect(58, 0, 2, 256);
    }, true));
  }
  // 하늘 (위는 진한 파랑, 지평선은 밝게, 해)
  function sky(radius, top, horizon, sunDir) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, sun: { value: sunDir.clone().normalize() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 top; uniform vec3 hor; uniform vec3 sun; varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.55)); if (vP.y < 0.0) c = hor*0.92; float s = max(dot(vP, sun),0.0); c += vec3(1.0,0.9,0.7)*pow(s,400.0)*1.2 + vec3(1.0,0.85,0.6)*pow(s,8.0)*0.18; gl_FragColor = vec4(c,1.0); }",
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
    m.renderOrder = -1;
    return m;
  }

  // ── 입자 (불꽃, 연기, 먼지, 불똥)
  class Particles {
    constructor(scene, max, additive) {
      this.max = max; this.i = 0;
      this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
      this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max);
      this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max); this.a1 = new Float32Array(max);
      this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.c1 = new Float32Array(max * 3); this.c0 = new Float32Array(max * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
      g.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
      this.geo = g;
      this.mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { map: { value: soft() }, scale: { value: 500 } },
        vertexShader: "attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; }",
        fragmentShader: "uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); float a = vC.a * t.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a); }",
      });
      this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false;
      scene.add(this.pts);
    }
    emit(o) {
      const i = this.i; this.i = (this.i + 1) % this.max;
      const j = i * 3;
      this.pos[j] = o.x; this.pos[j + 1] = o.y; this.pos[j + 2] = o.z;
      this.vel[j] = o.vx || 0; this.vel[j + 1] = o.vy || 0; this.vel[j + 2] = o.vz || 0;
      this.life[i] = this.ml[i] = o.life || 1;
      this.s0[i] = o.size || 1; this.s1[i] = o.size1 != null ? o.size1 : this.s0[i];
      this.a0[i] = o.a != null ? o.a : 1; this.a1[i] = o.a1 || 0;
      this.drag[i] = o.drag || 0; this.grav[i] = o.grav || 0;
      const c = o.color || [1, 1, 1], c1 = o.color1 || c;
      this.c0[j] = c[0]; this.c0[j + 1] = c[1]; this.c0[j + 2] = c[2];
      this.c1[j] = c1[0]; this.c1[j + 1] = c1[1]; this.c1[j + 2] = c1[2];
    }
    update(dt, camera, height) {
      for (let i = 0; i < this.max; i++) {
        if (this.life[i] <= 0) { this.size[i] = 0; continue; }
        this.life[i] -= dt;
        const k = 1 - Math.max(0, this.life[i]) / this.ml[i], j = i * 3, d = Math.max(0, 1 - this.drag[i] * dt);
        this.vel[j] *= d; this.vel[j + 1] = this.vel[j + 1] * d - this.grav[i] * dt; this.vel[j + 2] *= d;
        this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
        this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
        const q = i * 4;
        this.col[q] = this.c0[j] + (this.c1[j] - this.c0[j]) * k; this.col[q + 1] = this.c0[j + 1] + (this.c1[j + 1] - this.c0[j + 1]) * k; this.col[q + 2] = this.c0[j + 2] + (this.c1[j + 2] - this.c0[j + 2]) * k;
        this.col[q + 3] = this.a0[i] + (this.a1[i] - this.a0[i]) * k;
        if (this.life[i] <= 0) this.size[i] = 0;
      }
      this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
      this.mat.uniforms.scale.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    }
    clear() { this.life.fill(0); this.size.fill(0); }
    dispose() { this.geo.dispose(); this.mat.dispose(); }
  }

  // 펄럭이는 깃발
  function flag(color, w, h) {
    const geo = new THREE.PlaneGeometry(w, h, 10, 5); geo.translate(w / 2, 0, 0);
    const base = geo.attributes.position.array.slice();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: lin(color), side: THREE.DoubleSide }));
    m.userData.wave = (t) => {
      const p = geo.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) { const x = base[i]; p[i + 2] = Math.sin(x * 1.3 - t * 6 + base[i + 1] * 0.5) * 0.12 * x; }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    };
    return m;
  }

  return { lin, canvasTex, soft, cloud, waterNormal, grass, wall, deck, sky, Particles, flag };
})();
