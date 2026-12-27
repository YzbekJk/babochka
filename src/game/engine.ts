import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { Sound } from "./audio";
import { emptyHud, type Ctx, type Form, type Hud, type Input, type Level, type LevelName } from "./types";
import { createRoom } from "./levels/room";
import { createMeadow } from "./levels/meadow";
import { createCosmos } from "./levels/cosmos";
import { createFlight } from "./levels/flight";
import { createMirror } from "./levels/mirror";

const LEVELS: Record<LevelName, (c: Ctx) => Level> = {
  room: createRoom,
  meadow: createMeadow,
  cosmos: createCosmos,
  flight: createFlight,
  mirror: createMirror,
};

const DreamShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    dreamy: { value: 0.3 },
    sunPos: { value: new THREE.Vector2(0.5, 0.5) },
    rays: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, dreamy, rays; uniform vec2 sunPos; varying vec2 vUv;
  void main(){
    vec2 c = vUv - 0.5; float r2 = dot(c,c);
    vec2 uv = vUv + vec2(sin(vUv.y*9.0+time*0.8), cos(vUv.x*8.0+time*0.7))*0.0035*dreamy*r2*3.0;
    vec2 off = c * r2 * 0.012 * (0.4+dreamy);
    vec3 col = vec3(texture2D(tDiffuse, uv+off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv-off).b);
    vec3 soft = vec3(0.0);
    for(int i=0;i<8;i++){ float a=float(i)*0.785; soft += texture2D(tDiffuse, uv+vec2(cos(a),sin(a))*0.007).rgb; }
    soft/=8.0;
    col = mix(col, soft, smoothstep(0.08,0.45,r2)*dreamy);
    if(rays > 0.001){
      vec2 d = (sunPos - vUv) / 32.0; vec2 p = vUv; float w = 1.0; vec3 acc = vec3(0.0);
      float j = fract(sin(dot(vUv, vec2(12.9898,78.233)))*43758.5453);
      p += d*j;
      for(int i=0;i<32;i++){
        p += d;
        vec3 s = texture2D(tDiffuse, p).rgb;
        acc += s * smoothstep(0.72, 1.0, dot(s, vec3(0.299,0.587,0.114))) * w;
        w *= 0.95;
      }
      col += acc / 16.0 * rays * (1.0 - smoothstep(0.1, 0.9, length(sunPos - vUv)));
    }
    col *= 1.0 - smoothstep(0.15,0.75,r2)*0.6;
    col += (fract(sin(dot(vUv*vec2(1234.5,987.6)+fract(time),vec2(12.9898,78.233)))*43758.5453)-0.5)*0.035;
    gl_FragColor = vec4(col,1.0);
  }`,
};

// один NaN-пиксель после размытия bloom превращается в большой чёрный квадрат — убираем до свечения
const SafeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: DreamShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
  void main(){
    vec4 c = texture2D(tDiffuse, vUv);
    if(any(isnan(c.rgb)) || any(isinf(c.rgb))) c.rgb = vec3(0.0);
    gl_FragColor = vec4(clamp(c.rgb, 0.0, 64.0), 1.0);
  }`,
};

function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !(o instanceof THREE.Sprite)) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !v.userData.shared && !v.isRenderTargetTexture) v.dispose();
      mat.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
  scene.environment?.dispose();
}

export class Engine {
  readonly sound = new Sound();
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloom: UnrealBloomPass;
  private dream: ShaderPass;
  private level?: Level;
  private pending: LevelName | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private hudState: Hud = { ...emptyHud };
  private subtitleLeft = 0;
  private wake = 0;
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private dragId: number | null = null;
  private prev = { x: 0, y: 0 };
  private visits: Record<LevelName, number> = { room: 0, meadow: 0, cosmos: 0, flight: 0, mirror: 0 };
  private cleanup: (() => void)[] = [];
  private halted = true;
  private paused = false;
  stick = { x: 0, y: 0 };
  touch = { up: false, down: false };
  readonly lowSpec = window.matchMedia?.("(pointer: coarse)").matches ?? false;

  constructor(private container: HTMLElement, private onHud: (h: Hud) => void) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.lowSpec ? 1.25 : 1.5));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.domElement.style.touchAction = "none";
    container.appendChild(r.domElement);
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.85);
    this.dream = new ShaderPass(DreamShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(new ShaderPass(SafeShader));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.dream);
    this.bindInput();
    this.resize();
  }

  private listen<K extends keyof WindowEventMap>(t: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void) {
    t.addEventListener(type, fn as EventListener);
    this.cleanup.push(() => t.removeEventListener(type, fn as EventListener));
  }

  private bindInput() {
    const el = this.renderer.domElement;
    this.listen(window, "keydown", (e) => {
      if (this.halted) return;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) this.setPaused(!this.paused);
      if ((e.code === "KeyE" || e.code === "Enter") && !e.repeat) {
        e.preventDefault();
        this.interact();
      }
      const f = ["Digit1", "Digit2", "Digit3"].indexOf(e.code);
      if (f >= 0) this.setForm((f + 1) as Form);
      this.keys.add(e.code);
    });
    this.listen(window, "keyup", (e) => this.keys.delete(e.code));
    this.listen(window, "blur", () => this.keys.clear());
    this.listen(window, "resize", () => this.resize());
    this.listen(el, "pointerdown", (e) => {
      this.dragId = e.pointerId;
      this.prev = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });
    this.listen(el, "pointermove", (e) => {
      if (e.pointerId !== this.dragId) return;
      this.lookX += e.clientX - this.prev.x;
      this.lookY += e.clientY - this.prev.y;
      this.prev = { x: e.clientX, y: e.clientY };
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId === this.dragId) this.dragId = null;
    };
    this.listen(el, "pointerup", up);
    this.listen(el, "pointercancel", up);
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.level) this.fit(this.level.camera);
  }

  private fit(cam: THREE.PerspectiveCamera) {
    const s = this.renderer.getSize(new THREE.Vector2());
    cam.aspect = s.x / s.y;
    cam.zoom = cam.aspect < 1 ? Math.max(0.65, cam.aspect + 0.2) : 1;
    cam.updateProjectionMatrix();
  }

  private patch(p: Partial<Hud>) {
    let changed = false;
    for (const key of Object.keys(p) as (keyof Hud)[]) {
      let v = p[key];
      if (key === "eyes") v = Math.round((v as number) * 40) / 40;
      if (this.hudState[key] !== v) {
        this.hudState = { ...this.hudState, [key]: v };
        changed = true;
      }
    }
    if (changed) this.onHud(this.hudState);
  }

  private ctx(): Ctx {
    return {
      sound: this.sound,
      renderer: this.renderer,
      lowSpec: this.lowSpec,
      visits: this.visits,
      hud: (p) => this.patch(p),
      say: (text, s = 4) => {
        this.subtitleLeft = s;
        this.patch({ subtitle: text });
        this.sound.speak(text);
      },
      goto: (l) => (this.pending = l),
      end: (ending) => {
        this.halted = true;
        this.sound.chime();
        this.patch({ ending, eyes: 1, prompt: "", subtitle: "" });
      },
    };
  }

  private unload() {
    if (!this.level) return;
    this.level.dispose?.();
    disposeScene(this.level.scene);
    this.level = undefined;
  }

  private load(name: LevelName) {
    this.unload();
    this.visits[name]++;
    this.hudState = { ...emptyHud, eyes: 1 };
    this.onHud(this.hudState);
    this.subtitleLeft = 0;
    const l = LEVELS[name](this.ctx());
    this.level = l;
    this.renderPass.scene = l.scene;
    this.renderPass.camera = l.camera;
    Object.assign(this.bloom, l.bloom);
    this.renderer.toneMappingExposure = l.exposure;
    this.dream.uniforms.dreamy.value = l.dreamy;
    this.fit(l.camera);
    this.sound.setMood(name);
    this.wake = 1;
    this.keys.clear();
    this.lookX = this.lookY = 0;
  }

  start(name: LevelName = "room") {
    this.halted = false;
    this.paused = false;
    this.sound.start();
    this.sound.suspend(false);
    this.load(name);
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  /** back to title screen */
  quit() {
    this.halted = true;
    this.paused = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.unload();
    this.sound.suspend(true);
    window.speechSynthesis?.cancel();
    this.renderer.clear();
    this.hudState = { ...emptyHud };
    this.onHud(this.hudState);
  }

  setPaused(p: boolean) {
    if (this.halted) return;
    this.paused = p;
    this.keys.clear();
    this.sound.suspend(p);
    this.patch({ paused: p });
  }

  setForm(f: Form) {
    if (!this.halted && !this.paused) this.level?.setForm?.(f);
  }

  interact() {
    if (!this.halted && !this.paused && this.wake < 0.5) this.level?.interact();
  }

  private updateRays(l: Level) {
    let strength = 0;
    if (l.sun && l.rays) {
      const fwd = l.camera.getWorldDirection(new THREE.Vector3());
      const facing = fwd.dot(l.sun);
      if (facing > 0) {
        const p = l.camera.position.clone().addScaledVector(l.sun, 100).project(l.camera);
        this.dream.uniforms.sunPos.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
        strength = l.rays * THREE.MathUtils.smoothstep(facing, 0.3, 0.85);
      }
    }
    this.dream.uniforms.rays.value = strength;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.load(p);
    }
    const l = this.level;
    if (!l) return;
    if (!this.halted && !this.paused) {
      this.time += dt;
      const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
      const clamp = THREE.MathUtils.clamp;
      const input: Input = {
        x: clamp(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + this.stick.x, -1, 1),
        y: clamp(k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + this.stick.y, -1, 1),
        up: this.keys.has("Space") || this.touch.up,
        down: this.keys.has("KeyC") || this.keys.has("KeyQ") || this.touch.down,
        boost: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
        lookX: this.lookX,
        lookY: this.lookY,
      };
      this.lookX = this.lookY = 0;
      if (this.wake > 0) {
        this.wake = Math.max(0, this.wake - dt * 0.6);
        this.patch({ eyes: this.wake });
      }
      l.update(dt, this.time, input);
      if (this.subtitleLeft > 0) {
        this.subtitleLeft -= dt;
        if (this.subtitleLeft <= 0) this.patch({ subtitle: "" });
      }
    }
    this.dream.uniforms.time.value = this.time;
    this.updateRays(l);
    this.composer.render();
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.unload();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.sound.dispose();
  }
}
