// 나라 전쟁 - 효과음 (파일 없이 소리를 직접 만들어요)
"use strict";
const SFX = (() => {
  let ctx = null, master = null, noise = null, muted = localStorage.getItem("nw-mute") === "1";
  const lastAt = {};
  let loop = null;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.45;
      const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }
  addEventListener("pointerdown", ensure, { once: false, passive: true });
  addEventListener("keydown", ensure, { passive: true });
  function burst(dur, type, freq, q, vol, freq1) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (freq1) f.frequency.exponentialRampToValueAtTime(freq1, ctx.currentTime + dur);
    const g = ctx.createGain(); const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(type, f0, f1, dur, vol, delay) {
    const o = ctx.createOscillator(); o.type = type; const t = ctx.currentTime + (delay || 0);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  const SOUNDS = {
    pistol: (v) => { burst(0.12, "bandpass", 1900, 0.9, 0.7 * v); tone("triangle", 220, 60, 0.08, 0.35 * v); },
    smg: (v) => { burst(0.08, "bandpass", 1700, 0.9, 0.55 * v); tone("triangle", 180, 60, 0.06, 0.3 * v); },
    rifle: (v) => { burst(0.16, "bandpass", 1250, 0.8, 0.8 * v); tone("triangle", 150, 45, 0.1, 0.45 * v); },
    sniper: (v) => { burst(0.55, "lowpass", 1400, 0.7, 1.0 * v, 200); tone("sine", 110, 30, 0.35, 0.6 * v); },
    shotgun: (v) => { burst(0.32, "lowpass", 1500, 0.6, 1.0 * v, 300); tone("sine", 90, 35, 0.2, 0.5 * v); },
    silenced: (v) => { burst(0.06, "bandpass", 3200, 1.5, 0.25 * v); },
    cannon: (v) => { burst(0.9, "lowpass", 700, 0.7, 1.0 * v, 80); tone("sine", 80, 25, 0.6, 0.8 * v); },
    boom: (v) => { burst(1.4, "lowpass", 500, 0.6, 1.0 * v, 40); tone("sine", 60, 18, 1.0, 0.8 * v); },
    bigboom: (v) => { burst(4, "lowpass", 300, 0.5, 1.2 * v, 20); tone("sine", 45, 12, 3.5, 1.0 * v); },
    rocket: (v) => { burst(0.7, "bandpass", 900, 0.7, 0.6 * v, 2500); },
    gun: (v) => { burst(0.05, "bandpass", 2400, 1.2, 0.45 * v); },
    hit: (v) => tone("square", 1500, 1300, 0.04, 0.12 * v),
    kill: (v) => { tone("square", 900, 900, 0.05, 0.12 * v); tone("square", 1350, 1350, 0.07, 0.12 * v, 0.05); },
    click: (v) => tone("sine", 700, 500, 0.04, 0.15 * v),
    reload: (v) => { tone("square", 400, 300, 0.03, 0.12 * v); tone("square", 600, 500, 0.03, 0.12 * v, 0.25); },
    alarm: (v) => { for (let i = 0; i < 3; i++) { tone("sawtooth", 620, 620, 0.18, 0.12 * v, i * 0.4); tone("sawtooth", 820, 820, 0.18, 0.12 * v, i * 0.4 + 0.2); } },
    musou: (v) => { burst(1.2, "bandpass", 300, 0.6, 0.9 * v, 3000); tone("sawtooth", 120, 900, 0.6, 0.25 * v); },
    coin: (v) => { tone("square", 990, 990, 0.06, 0.1 * v); tone("square", 1320, 1320, 0.12, 0.1 * v, 0.06); },
    win: (v) => { [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, 0.3, 0.2 * v, i * 0.14)); },
    lose: (v) => { [392, 330, 262].forEach((f, i) => tone("triangle", f, f * 0.98, 0.4, 0.2 * v, i * 0.22)); },
  };
  function play(name, vol) {
    if (muted || !SOUNDS[name] || !ensure()) return;
    vol = vol == null ? 1 : vol; if (vol < 0.03) return;
    const now = performance.now();
    if (now - (lastAt[name] || 0) < 28) return; lastAt[name] = now;
    try { SOUNDS[name](Math.min(1.2, vol)); } catch (e) {}
  }
  // 엔진 소리 (탈 것에 탔을 때)
  function engine(kind, level) {
    if (muted || !ensure()) { stopEngine(); return; }
    if (!loop || loop.kind !== kind) {
      stopEngine();
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = kind === "jet" ? 900 : 220;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(master); s.start();
      loop = { kind, s, f, g };
    }
    loop.g.gain.setTargetAtTime(0.12 * level, ctx.currentTime, 0.1);
    loop.f.frequency.setTargetAtTime((kind === "jet" ? 600 : 160) + level * (kind === "jet" ? 900 : 250), ctx.currentTime, 0.2);
  }
  function stopEngine() { if (loop) { try { loop.s.stop(); } catch (e) {} loop = null; } }
  function toggle() {
    muted = !muted; localStorage.setItem("nw-mute", muted ? "1" : "0");
    if (master) master.gain.value = muted ? 0 : 0.45;
    if (muted) stopEngine();
    return muted;
  }
  return { play, engine, stopEngine, toggle, get muted() { return muted; } };
})();
