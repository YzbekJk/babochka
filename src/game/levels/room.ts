import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Ctx, Level } from "../types";
import { clockTexture, clothTexture, moonTexture, noiseTexture, rng, wallpaperTexture, woodTexture } from "../textures";
import { glowSprite, makeButterfly, makeOldGod } from "../models";

const V3 = THREE.Vector3;
const LIMIT = 40;

export function createRoom(ctx: Ctx): Level {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1230);
  scene.fog = new THREE.FogExp2(0x070a18, 0.012);
  const pmrem = new THREE.PMREMGenerator(ctx.renderer);
  const envRoom = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envRoom, 0.04).texture;
  scene.environmentIntensity = 0.06;
  envRoom.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 200);
  const rand = rng(5);
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const add = <G extends THREE.BufferGeometry, M extends THREE.Material>(
    g: G, m: M, x: number, y: number, z: number, parent: THREE.Object3D = scene,
  ) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number) =>
    new RoundedBoxGeometry(w, h, d, 2, Math.min(0.035, Math.min(w, h, d) * 0.3));
  const flatBox = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  const floorMat = std({ map: woodTexture([2, 2]), roughness: 0.35, bumpMap: noiseTexture([3, 3], 20), bumpScale: 0.4 });
  const wood = std({ map: woodTexture(), color: 0x8a6a55, roughness: 0.4 });
  const wall = std({ map: wallpaperTexture(), roughness: 0.95 });
  const plaster = std({ color: 0x8c8a92, roughness: 1, bumpMap: noiseTexture([4, 4], 30), bumpScale: 1.5 });
  const brass = std({ color: 0xb08d52, metalness: 1, roughness: 0.3 });

  add(new THREE.PlaneGeometry(8, 9), floorMat, 0, 0, 0).rotation.x = -Math.PI / 2;
  add(new THREE.PlaneGeometry(8, 9), plaster, 0, 3.6, 0).rotation.x = Math.PI / 2;
  add(flatBox(0.2, 3.6, 9), wall, -4.1, 1.8, 0);
  add(flatBox(0.2, 3.6, 9), wall, 4.1, 1.8, 0);
  add(flatBox(8, 3.6, 0.2), wall, 0, 1.8, 4.6);
  add(flatBox(2.7, 3.6, 0.2), wall, -2.65, 1.8, -4.6);
  add(flatBox(2.7, 3.6, 0.2), wall, 2.65, 1.8, -4.6);
  add(flatBox(2.6, 0.9, 0.2), wall, 0, 0.45, -4.6);
  add(flatBox(2.6, 0.7, 0.2), wall, 0, 3.25, -4.6);
  for (const [w, h, x, y] of [
    [2.75, 0.1, 0, 0.9], [2.75, 0.1, 0, 2.9], [0.1, 2, -1.3, 1.9],
    [0.1, 2, 1.3, 1.9], [0.06, 2, 0, 1.9], [2.6, 0.06, 0, 1.9],
  ]) add(box(w, h, 0.14), wood, x, y, -4.48);
  add(box(2.9, 0.07, 0.35), wood, 0, 0.86, -4.36);
  for (const [w, d, x, z] of [[8, 0.05, 0, -4.47], [8, 0.05, 0, 4.47], [0.05, 9, -3.97, 0], [0.05, 9, 3.97, 0]])
    add(box(w, 0.16, d), wood, x, 0.08, z);

  const curtainMat = std({ map: clothTexture([96, 40, 62], [2, 4]), roughness: 1, side: THREE.DoubleSide });
  const curtains = [-1, 1].map((s) => {
    const g = new THREE.PlaneGeometry(0.9, 2.6, 40, 20);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 28) * 0.06);
    g.computeVertexNormals();
    return add(g, curtainMat, s * 1.72, 1.75, -4.3);
  });
  add(new THREE.CylinderGeometry(0.025, 0.025, 4.6), brass, 0, 3.1, -4.3).rotation.z = Math.PI / 2;

  // sky outside
  const moon = add(new THREE.SphereGeometry(2.4, 48, 32), new THREE.MeshBasicMaterial({ map: moonTexture(), color: 0xe9ecff, fog: false }), 6, 14, -40);
  moon.castShadow = false;
  const moonGlow = glowSprite(0x9fb8ff, 16, 0.6);
  moonGlow.position.copy(moon.position);
  scene.add(moonGlow);
  const sp = new Float32Array(1500);
  for (let i = 0; i < 500; i++) sp.set([(rand() - 0.5) * 90, rand() * 45 - 6, -45 - rand() * 10], i * 3);
  const starGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.14, color: 0xffffff, fog: false })));

  // moonlight shaft through the window
  const shaft = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 5.4, 1, 1),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, k: { value: 1 } },
      vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
      fragmentShader: `uniform float t,k; varying vec2 v; void main(){
        float a = smoothstep(0.0,0.3,v.x)*smoothstep(1.0,0.7,v.x)*pow(v.y,1.6);
        a *= 0.8+0.2*sin(v.x*23.0+t*0.3)*sin(v.x*11.0-t*0.2);
        gl_FragColor=vec4(vec3(0.35,0.45,0.75)*a*0.11*k,1.0); }`,
    }),
  );
  const shaftGroup = new THREE.Group();
  for (const x of [-0.6, 0.6]) {
    const s = shaft.clone();
    s.position.set(x * 0.8, 1.2, -2.35);
    s.rotation.set(1.1, 0, 0, "XYZ");
    s.rotateY(x * 0.9);
    shaftGroup.add(s);
  }
  scene.add(shaftGroup);

  // bed
  const bed = new THREE.Group();
  bed.position.set(-2.6, 0, -2);
  scene.add(bed);
  const sheet = std({ map: clothTexture([190, 188, 200]), roughness: 0.95 });
  const blanket = std({ map: clothTexture([42, 62, 110], [3, 3]), roughness: 1, side: THREE.DoubleSide });
  add(box(2.2, 0.3, 3.3), wood, 0, 0.3, 0, bed);
  add(new RoundedBoxGeometry(2.1, 0.28, 3.2, 4, 0.1), sheet, 0, 0.57, 0, bed);
  add(box(2.3, 1.4, 0.14), wood, 0, 0.7, -1.68, bed);
  add(box(2.3, 0.75, 0.14), wood, 0, 0.37, 1.68, bed);
  const cover = new THREE.PlaneGeometry(2.4, 2.2, 60, 60);
  cover.rotateX(-Math.PI / 2);
  const cp = cover.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), z = cp.getZ(i);
    const over = Math.max(0, Math.abs(x) - 1.03);
    cp.setY(i, Math.sin(x * 5 + z * 2) * 0.022 + Math.sin(z * 9 - x * 3) * 0.016 - over * 2.2);
  }
  cover.computeVertexNormals();
  add(cover, blanket, 0, 0.75, 0.5, bed);
  add(new THREE.SphereGeometry(0.5, 32, 20), sheet, 0, 0.77, -1.15, bed).scale.set(1.4, 0.28, 0.8);

  // nightstand, lamp, digital clock
  add(box(0.7, 0.6, 0.7), wood, -0.9, 0.3, -3.8);
  add(new THREE.CylinderGeometry(0.12, 0.16, 0.05, 24), brass, -0.9, 0.63, -3.8);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.4), brass, -0.9, 0.83, -3.8);
  const shade = std({ color: 0xf2c78a, emissive: 0xc77a4a, emissiveIntensity: 1.1, side: THREE.DoubleSide });
  add(new THREE.CylinderGeometry(0.14, 0.26, 0.28, 32, 1, true), shade, -0.9, 1.1, -3.8).castShadow = false;
  add(box(0.26, 0.11, 0.1), std({ color: 0x111111, roughness: 0.3 }), -0.7, 0.66, -3.55);
  const digits = add(new THREE.PlaneGeometry(0.22, 0.082), new THREE.MeshBasicMaterial({ map: clockTexture("03:00") }), -0.7, 0.66, -3.498);
  digits.castShadow = false;

  // bookshelf
  const shelf = new THREE.Group();
  shelf.position.set(3.75, 0, -2.2);
  scene.add(shelf);
  add(box(0.5, 2.6, 0.08), wood, 0, 1.3, -1.1, shelf);
  add(box(0.5, 2.6, 0.08), wood, 0, 1.3, 1.1, shelf);
  const unit = flatBox(1, 1, 1);
  for (let i = 0; i < 5; i++) {
    const y = 0.15 + i * 0.55;
    add(box(0.5, 0.06, 2.2), wood, 0, y, 0, shelf);
    if (i === 4) continue;
    let z = -1.02;
    while (z < 0.95) {
      const w = 0.05 + rand() * 0.08;
      const h = 0.28 + rand() * 0.18;
      const c = new THREE.Color().setHSL(rand(), 0.4, 0.14 + rand() * 0.2);
      add(unit, std({ color: c, roughness: 0.7 }), 0.02, y + 0.03 + h / 2, z + w / 2, shelf).scale.set(0.34, h, w * 0.92);
      z += w;
    }
  }
  // desk and chair
  add(box(1, 0.07, 2), wood, 3.4, 0.85, 1.6);
  for (const [x, z] of [[3, 0.7], [3.8, 0.7], [3, 2.5], [3.8, 2.5]]) add(box(0.08, 0.84, 0.08), wood, x, 0.42, z);
  add(box(0.6, 0.08, 0.6), wood, 2.55, 0.52, 1.5);
  add(box(0.07, 0.7, 0.6), wood, 2.28, 0.9, 1.5);
  for (const [x, z] of [[2.33, 1.27], [2.78, 1.27], [2.33, 1.73], [2.78, 1.73]]) add(box(0.05, 0.5, 0.05), wood, x, 0.25, z);
  add(box(0.45, 0.03, 0.6), std({ color: 0xd8d0b8, roughness: 1 }), 3.35, 0.9, 1.4);
  // mug
  const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xc9d4e0, roughness: 0.15, clearcoat: 1 });
  add(new THREE.CylinderGeometry(0.07, 0.065, 0.16, 24), ceramic, 3.2, 0.97, 2.15);
  add(new THREE.TorusGeometry(0.045, 0.012, 8, 20), ceramic, 3.12, 0.97, 2.15);
  const rug = add(new THREE.CircleGeometry(1.5, 64), std({ map: clothTexture([110, 45, 40], [6, 6]), roughness: 1 }), 0.4, 0.012, -0.4);
  rug.rotation.x = -Math.PI / 2;
  rug.castShadow = false;

  // framed butterfly
  const frame = new THREE.Group();
  frame.position.set(-3.96, 2.2, 1.2);
  frame.rotation.y = Math.PI / 2;
  add(box(1.3, 1, 0.06), wood, 0, 0, 0, frame);
  add(box(1.15, 0.85, 0.02), std({ color: 0xcfc3a8, roughness: 1 }), 0, 0, 0.035, frame);
  const pinned = makeButterfly("monarch");
  pinned.group.rotation.x = Math.PI / 2;
  pinned.group.scale.setScalar(0.4);
  pinned.group.position.z = 0.09;
  pinned.animate(0, 0, 0);
  pinned.group.children.slice(0, 2).forEach((s) => s.children.forEach((w) => (w.rotation.z = 0.05)));
  frame.add(pinned.group);
  scene.add(frame);

  // wall clock
  const clock = new THREE.Group();
  clock.position.set(2.6, 2.6, -4.47);
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 48), wood, 0, 0, 0, clock).rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(0.34, 48), std({ color: 0xe8e0cc, emissive: 0x151208 }), 0, 0, 0.05, clock);
  const hand = (len: number, w: number) => {
    const g = new THREE.Group();
    g.position.z = 0.065;
    add(flatBox(w, len, 0.01), std({ color: 0x111111 }), 0, len / 2, 0, g);
    clock.add(g);
    return g;
  };
  const hourHand = hand(0.18, 0.025);
  const minHand = hand(0.29, 0.014);
  scene.add(clock);

  // dust
  const DUST = 420;
  const dp = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) dp.set([(rand() - 0.5) * 4, rand() * 3, -4.4 + rand() * 5], i * 3);
  const dustGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.007, color: 0xaebcff, transparent: true, opacity: 0.35, depthWrite: false })));

  const hemi = new THREE.HemisphereLight(0x7080c0, 0x4a3020, 1.5);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0x9db8ff, 2.6);
  moonLight.position.set(1.5, 6, -10);
  moonLight.target.position.set(-0.3, 0, -1);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.left = moonLight.shadow.camera.bottom = -7;
  moonLight.shadow.camera.right = moonLight.shadow.camera.top = 7;
  moonLight.shadow.bias = -0.0004;
  moonLight.shadow.normalBias = 0.02;
  scene.add(moonLight, moonLight.target);
  const lamp = new THREE.PointLight(0xff9e4d, 7, 12, 2);
  lamp.position.set(-0.9, 1.12, -3.7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(512, 512);
  lamp.shadow.bias = -0.003;
  scene.add(lamp);
  const fill = new THREE.PointLight(0x6070c0, 9, 12, 2);
  fill.position.set(1, 3, 2);
  scene.add(fill);

  const god = makeOldGod();
  god.group.scale.setScalar(0.62);
  god.group.position.set(0, -1.5, -12);
  god.group.visible = false;
  scene.add(god.group);
  const herButterfly = makeButterfly("void");
  herButterfly.group.scale.setScalar(0.35);
  herButterfly.group.visible = false;
  scene.add(herButterfly.group);
  const voidLight = new THREE.PointLight(0xb060ff, 0, 7, 2);
  scene.add(voidLight);

  let yaw = 0.25, pitch = -0.08;
  const pos = new V3(0.6, 1.65, 2.8);
  let timeLeft = LIMIT;
  let state: "awake" | "sleeping" | "visit" | "tucking" = "awake";
  let st = 0, beat = 0, stage = 0, bob = 0;
  const from = new V3();
  const fromQ = new THREE.Quaternion();
  const visits = ctx.visits.room;

  ctx.hud({
    chapter: visits > 1 ? "Явь (снова?)" : "Явь",
    title: "Спальня в три часа ночи",
    objective: "Ляг в кровать и усни, чтобы тебе приснилась бабочка",
    counter: "",
    timer: LIMIT,
  });
  ctx.say(visits > 1 ? "Ты проснулся. Или это кто-то другой уснул и видит тебя?" : "Если тебе не снится бабочка — к тебе придёт Старый Бог.", 7);

  const nearBed = () => pos.x < -0.7 && pos.z < 0.4;
  const dummy = new THREE.Object3D();
  const lookQ = (p: THREE.Vector3, target: THREE.Vector3) => {
    dummy.position.copy(p);
    dummy.lookAt(target);
    return dummy.quaternion.clone().multiply(new THREE.Quaternion(0, 1, 0, 0));
  };
  const pillow = new V3(-2.6, 1.05, -2.9);
  const blocked = (p: THREE.Vector3) =>
    (p.x < -1.3 && p.z > -3.9 && p.z < -0.15) ||
    (p.x > 2.1 && p.z > 0.4 && p.z < 2.8) ||
    (p.x > 3.1 && p.z < -0.9 && p.z > -3.5) ||
    (p.x < -0.4 && p.x > -1.4 && p.z < -3.3);

  return {
    scene,
    camera,
    bloom: { strength: 0.45, radius: 0.5, threshold: 0.85 },
    exposure: 1.4,
    dreamy: 0.15,
    interact() {
      if (state !== "awake") return;
      if (!nearBed()) {
        ctx.say("Кровать слева, у окна. Подойди ближе.", 2.5);
        return;
      }
      state = "sleeping";
      st = 0;
      from.copy(camera.position);
      fromQ.copy(camera.quaternion);
      ctx.hud({ prompt: "", timer: null, objective: "Засыпаешь…" });
      ctx.say("Веки тяжелеют. Крылья… лёгкие.", 4);
      ctx.sound.chime();
    },
    update(dt, t, input) {
      const dread = THREE.MathUtils.clamp(1 - timeLeft / LIMIT, 0, 1);
      god.animate(t);
      herButterfly.animate(t, 9);
      pinned.group.position.z = 0.09;
      minHand.rotation.z = -t * 0.4 * (1 + dread * dread * 20);
      hourHand.rotation.z = -Math.PI / 2 - t * 0.033 * (1 + dread * 20);
      (shaft.material as THREE.ShaderMaterial).uniforms.t.value = t;
      (shaft.material as THREE.ShaderMaterial).uniforms.k.value = 1 - dread * 0.6;
      const p = dustGeo.attributes.position;
      for (let i = 0; i < DUST; i++) {
        let y = p.getY(i) + dt * (dread > 0.7 ? 0.25 : -0.03);
        if (y < 0) y = 3;
        if (y > 3) y = 0;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.03);
      }
      p.needsUpdate = true;
      curtains.forEach((c, i) => (c.rotation.y = Math.sin(t * 1.3 + i * 2) * (0.04 + dread * 0.2)));

      if (state === "awake") {
        yaw -= input.lookX * 0.004;
        pitch = THREE.MathUtils.clamp(pitch - input.lookY * 0.004, -1.2, 1.2);
        const fwd = new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new V3(-fwd.z, 0, fwd.x);
        const next = pos.clone().addScaledVector(fwd, input.y * dt * 2.4).addScaledVector(right, input.x * dt * 2.4);
        next.x = THREE.MathUtils.clamp(next.x, -3.6, 3.6);
        next.z = THREE.MathUtils.clamp(next.z, -4, 4.1);
        if (!blocked(new V3(next.x, 0, pos.z))) pos.x = next.x;
        if (!blocked(new V3(pos.x, 0, next.z))) pos.z = next.z;
        if (input.x || input.y) bob += dt * 8;
        camera.position.set(pos.x, pos.y + Math.sin(bob) * 0.028, pos.z);
        camera.rotation.set(pitch, yaw, 0, "YXZ");
        timeLeft -= dt;
        ctx.hud({ timer: Math.max(0, Math.ceil(timeLeft)), prompt: nearBed() ? "E — лечь и уснуть" : "" });
        if (stage === 0 && timeLeft < 25) {
          stage = 1;
          ctx.say("За окном кто-то дышит.", 3.5);
          ctx.sound.boom();
        }
        if (stage === 1 && timeLeft < 11) {
          stage = 2;
          ctx.say("ОН УЖЕ ЗДЕСЬ. Звёзды гаснут в форме бабочки.", 4);
          ctx.sound.godArrives();
          god.group.visible = true;
        }
        if (god.group.visible) god.group.position.z = -12 + THREE.MathUtils.clamp((11 - timeLeft) / 11, 0, 1) * 5;
        if (timeLeft <= 0) {
          state = "visit";
          st = 0;
          from.copy(camera.position);
          fromQ.copy(camera.quaternion);
          god.group.visible = herButterfly.group.visible = true;
          ctx.sound.boom();
          ctx.hud({ timer: null, prompt: "", objective: "Старый Бог пришёл уложить тебя спать" });
          ctx.say("«Не спится, дитя? Я принёс тебе бабочку».", 5);
        }
      } else if (state === "sleeping") {
        st += dt;
        const k = THREE.MathUtils.smoothstep(st, 0, 2.5);
        camera.position.lerpVectors(from, pillow, k);
        camera.quaternion.slerpQuaternions(fromQ, lookQ(pillow, new V3(-0.5, 2.6, 1)), k);
        ctx.hud({ eyes: THREE.MathUtils.clamp((st - 2) / 1.8, 0, 1) });
        if (st > 4) ctx.goto("meadow");
      } else {
        st += dt;
        const k = THREE.MathUtils.smoothstep(st, 0, 6);
        god.group.position.set(-k * 0.4, -1.5 + k * 1.3 + Math.sin(t) * 0.08, -7 + k * 3.9);
        const bx = -0.3 + Math.sin(t * 1.7) * 0.5;
        herButterfly.group.position.set(bx - k * 0.8, 1.9 + Math.sin(t * 2.3) * 0.2, god.group.position.z + 1.2);
        herButterfly.group.rotation.y = Math.PI + Math.sin(t) * 0.6;
        god.group.rotation.y = Math.atan2(camera.position.x - god.group.position.x, camera.position.z - god.group.position.z);
        voidLight.position.copy(herButterfly.group.position);
        voidLight.position.y += 0.4;
        voidLight.intensity = 8 * k;
        const face = new V3(god.group.position.x, god.group.position.y + 2.4, god.group.position.z);
        if (state === "visit") {
          camera.quaternion.slerpQuaternions(fromQ, lookQ(camera.position, face), THREE.MathUtils.smoothstep(st, 0, 2));
          camera.position.x = from.x + Math.sin(t * 31) * 0.006;
          if (st > 7) {
            state = "tucking";
            st = 6;
            from.copy(camera.position);
            fromQ.copy(camera.quaternion);
            ctx.say("«Спи. А потом мы полетим. Ты, я и она».", 5);
          }
        } else {
          const m = THREE.MathUtils.smoothstep(st, 6, 10);
          camera.position.lerpVectors(from, pillow, m);
          camera.position.y += Math.sin(m * Math.PI) * 0.9;
          camera.quaternion.slerpQuaternions(fromQ, lookQ(pillow, face), m);
          ctx.hud({ eyes: THREE.MathUtils.clamp((st - 10.5) / 2, 0, 1) });
          if (st > 13) ctx.goto("flight");
        }
      }
      const flicker = dread > 0.6 && Math.sin(t * 37) + Math.sin(t * 23) > 1.1 ? 0.15 : 1;
      lamp.intensity = 7 * flicker * (1 - dread * 0.3);
      shade.emissiveIntensity = 1.1 * flicker;
      moonGlow.material.color.setHSL(0.63 + dread * 0.3, 0.8, 0.7);
      moonLight.color.setHSL(0.63 + dread * 0.15, 0.8, 0.8);
      if (dread > 0.55) {
        beat -= dt;
        if (beat <= 0) {
          beat = 1.4 - dread * 0.8;
          ctx.sound.heartbeat();
        }
      }
    },
  };
}
