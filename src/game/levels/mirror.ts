import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Ctx, EndingId, Form, Level } from "../types";
import { clothTexture, glowTexture, moonTexture, rng, woodTexture } from "../textures";
import { glowSprite, makeButterfly, makeOldGod, makeWalker, mesh } from "../models";
import { nebula, starField, water } from "../env";

const V3 = THREE.Vector3;
const M = THREE.MathUtils;

type Kind = 1 | 2 | 3;
const NAMES: Record<Kind, string> = { 1: "Ты — бабочка", 2: "Ты — спящий", 3: "Ты — Старый Бог" };
const HINTS: Record<Kind, string> = {
  1: "Бабочка видит капли нектара над водой",
  2: "Человек видит бумажные фонари на воде",
  3: "Бог видит упавшие звёзды высоко в небе",
};

const MEMORIES: Record<Kind, string[]> = {
  1: [
    "Бабочка помнит: однажды она была гусеницей и боялась неба.",
    "Бабочка помнит чей-то подоконник и тёплую лампу за стеклом.",
    "Бабочка помнит, что живёт один день. И всё же видела миллиард лет.",
  ],
  2: [
    "Ты помнишь: мама гасит свет и говорит «спи, а то придёт старый бог».",
    "Ты помнишь бабочку в банке. Ты отпустил её. Она запомнила.",
    "Ты помнишь, что завтра на работу. Или это помнит кто-то другой?",
  ],
  3: [
    "«Я помню, как придумал сон. Мне было одиноко».",
    "«Я помню мальчика, который не боялся меня. Он предложил одеяло».",
    "«Я помню, что меня тоже кто-то снит. И мне не страшно».",
  ],
};

export function createMirror(ctx: Ctx): Level {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d0a22, 0.009);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
  const rand = rng(314);
  const sky = nebula();
  const stars = starField(4000, 300, 700, rand, true, 1.5);
  scene.add(sky.mesh, stars);

  const moonDir = new V3(0.1, 0.24, -1).normalize();
  const moon = new THREE.Mesh(new THREE.SphereGeometry(22, 64, 48), new THREE.MeshBasicMaterial({ map: moonTexture(), color: 0xdfe4ff, fog: false }));
  moon.position.copy(moonDir).multiplyScalar(260);
  const halo = glowSprite(0x9fb0ff, 130, 0.55);
  halo.material.fog = false;
  halo.position.copy(moon.position).multiplyScalar(1.02);
  scene.add(halo, moon);

  scene.add(new THREE.HemisphereLight(0x8898e0, 0x1a1030, 1.1));
  const moonLight = new THREE.DirectionalLight(0xc0ccff, 2.2);
  moonLight.position.copy(moonDir).multiplyScalar(50);
  moonLight.position.y += 20;
  scene.add(moonLight);

  const lake = water(new THREE.CircleGeometry(400, 96), 0x05060f, ctx.lowSpec ? 512 : 1024, 0.6);
  scene.add(lake.mesh);

  // ——— the three dreamers ———
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a2838, roughness: 0.8, flatShading: true });
  const island = (x: number, z: number, r: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = mesh(new THREE.CylinderGeometry(r, r * 1.2, 0.5, 24, 1), stone, false);
    base.position.y = 0;
    g.add(base);
    scene.add(g);
    return g;
  };
  // sleeping human in bed
  const bedIsle = island(-18, -6, 3.2);
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x8a6a55, roughness: 0.4 });
  const sheet = new THREE.MeshStandardMaterial({ map: clothTexture([190, 188, 200]), roughness: 0.95 });
  const blanket = new THREE.MeshStandardMaterial({ map: clothTexture([42, 62, 110], [3, 3]), roughness: 1 });
  const part = (w: number, h: number, d: number, m: THREE.Material, y: number, z: number) => {
    const b = mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.3), m, false);
    b.position.set(0, y, z);
    bedIsle.add(b);
    return b;
  };
  part(1.9, 0.3, 3, wood, 0.45, 0);
  part(1.8, 0.3, 2.9, sheet, 0.7, 0);
  part(2, 1.2, 0.15, wood, 0.9, -1.55);
  part(1.2, 0.22, 0.6, sheet, 0.93, -1.05);
  const covers = part(1.9, 0.3, 1.9, blanket, 0.93, 0.5);
  const sleeperHead = mesh(new THREE.SphereGeometry(0.24, 32, 24), new THREE.MeshStandardMaterial({ color: 0xd8a98a, roughness: 0.6 }), false);
  sleeperHead.position.set(0, 1.18, -0.85);
  bedIsle.add(sleeperHead);
  const lampGlow = new THREE.PointLight(0xffa050, 30, 14, 2);
  lampGlow.position.set(1.8, 2.2, -1);
  const lampSprite = glowSprite(0xffb060, 1.6, 0.9);
  lampSprite.position.copy(lampGlow.position);
  bedIsle.add(lampGlow, lampSprite);
  // sleeping butterfly on a lotus
  const lotusIsle = island(18, -6, 3);
  const petalGeo = new THREE.SphereGeometry(1, 12, 8);
  petalGeo.scale(0.11, 0.02, 0.24);
  petalGeo.translate(0, 0, 0.24);
  const petal = new THREE.MeshPhysicalMaterial({ color: 0xffb8d9, emissive: 0xff5fae, emissiveIntensity: 0.3, roughness: 0.4, sheen: 1 });
  for (let l = 0; l < 3; l++)
    for (let i = 0; i < 14 - l * 3; i++) {
      const p = new THREE.Mesh(petalGeo, petal);
      p.rotation.order = "YXZ";
      p.rotation.set(-0.2 - l * 0.4, (i / (14 - l * 3)) * 6.28 + l * 0.2, 0);
      p.scale.setScalar(5 - l * 1.1);
      p.position.y = 0.35;
      lotusIsle.add(p);
    }
  const sleepingFly = makeButterfly("morpho");
  sleepingFly.group.scale.setScalar(1.3);
  sleepingFly.group.position.y = 1.2;
  const lotusLight = new THREE.PointLight(0x60c0ff, 25, 14, 2);
  lotusLight.position.y = 3;
  lotusIsle.add(sleepingFly.group, lotusLight);
  // sleeping god
  const godIsle = island(0, -28, 4);
  const sleepingGod = makeOldGod();
  sleepingGod.group.scale.setScalar(1.4);
  godIsle.add(sleepingGod.group);

  const dreamers: { g: THREE.Group; ending: EndingId; label: string; reach: number }[] = [
    { g: bedIsle, ending: "wakeHuman", label: "E — разбудить человека", reach: 6 },
    { g: lotusIsle, ending: "wakeButterfly", label: "E — разбудить бабочку", reach: 6 },
    { g: godIsle, ending: "wakeGod", label: "E — разбудить Старого Бога", reach: 9 },
  ];
  const beams = dreamers.map(({ g }, i) => {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 2.6, 70, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: [0xffb060, 0x60c0ff, 0xb070ff][i], transparent: true, opacity: 0.07, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    b.position.set(g.position.x, 35, g.position.z);
    b.visible = false;
    scene.add(b);
    return b;
  });

  // ——— memories ———
  const layers: Record<Kind, THREE.Group> = { 1: new THREE.Group(), 2: new THREE.Group(), 3: new THREE.Group() };
  scene.add(layers[1], layers[2], layers[3]);
  interface Memory { kind: Kind; obj: THREE.Group; taken: boolean }
  const memories: Memory[] = [];
  const dropMat = new THREE.MeshPhysicalMaterial({ color: 0xffd060, emissive: 0xffa020, emissiveIntensity: 1.4, roughness: 0.05, clearcoat: 1 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xffc890, emissive: 0xff7a30, emissiveIntensity: 1.3, side: THREE.DoubleSide });
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xa0b8ff, emissiveIntensity: 2 });
  const spots: Record<Kind, [number, number, number][]> = {
    1: [[8, 1.2, 8], [-9, 3.5, -18], [22, 2, -22]],
    2: [[-8, 0.3, 10], [6, 0.3, -15], [-24, 0.3, -24]],
    3: [[0, 16, 6], [-22, 13, -14], [20, 18, -30]],
  };
  ([1, 2, 3] as Kind[]).forEach((kind) =>
    spots[kind].forEach(([x, y, z]) => {
      const obj = new THREE.Group();
      obj.position.set(x, y, z);
      if (kind === 1) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), dropMat);
        d.scale.y = 1.35;
        obj.add(d, glowSprite(0xffc040, 2.2, 0.7));
      } else if (kind === 2) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.6, 16, 1, true), paper);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20), wood);
        base.position.y = -0.3;
        obj.add(l, base, glowSprite(0xff9040, 2.6, 0.6));
      } else {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), starMat);
        s.scale.set(0.6, 1.4, 0.6);
        const s2 = s.clone();
        s2.rotation.z = Math.PI / 2;
        obj.add(s, s2, glowSprite(0x90a8ff, 7, 0.7));
      }
      layers[kind].add(obj);
      memories.push({ kind, obj, taken: false });
    }),
  );

  // ——— avatars ———
  const fly = makeButterfly("morpho");
  fly.group.scale.setScalar(0.8);
  const walker = makeWalker();
  // человек играет от первого лица: туловище и голова скрыты от глаз, но видны в отражении озера
  const ownBody = walker.group.children.slice(0, 2);
  let hideOwn = false;
  const reflect = lake.mesh.onBeforeRender;
  lake.mesh.onBeforeRender = function (this: typeof lake.mesh, ...args) {
    ownBody.forEach((o) => (o.visible = true));
    reflect.apply(this, args);
    ownBody.forEach((o) => (o.visible = !hideOwn));
  };
  const godModel = makeOldGod();
  godModel.group.position.y = -3;
  godModel.group.rotation.y = Math.PI;
  const godAvatar = new THREE.Group();
  godAvatar.add(godModel.group);
  scene.add(fly.group, walker.group, godAvatar);

  const mist = 240;
  const mp = new Float32Array(mist * 3);
  for (let i = 0; i < mist; i++) mp.set([(rand() - 0.5) * 80, rand() * 5, (rand() - 0.5) * 80 - 10], i * 3);
  const mistGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(mp, 3));
  scene.add(new THREE.Points(mistGeo, new THREE.PointsMaterial({ size: 0.18, color: 0xb0c8ff, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  const threadGeo = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]);
  const thread = new THREE.Line(threadGeo, new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.35 }));
  thread.frustumCulled = false;
  scene.add(thread);

  const pos = new V3(0, 2, 16);
  let form: Kind = 1;
  let yaw = 0, pitch = 0.18, found = 0, choosing = false, waking = -1;
  let chosen: (typeof dreamers)[number] | null = null;
  let speedNow = 0;

  const show = () => {
    ([1, 2, 3] as Kind[]).forEach((k) => (layers[k].visible = k === form));
    fly.group.visible = form === 1;
    walker.group.visible = form === 2;
    godAvatar.visible = form === 3;
    ctx.hud({ form: form as Form, title: NAMES[form] });
  };

  ctx.hud({
    chapter: "Сон третий · Зеркало",
    objective: "Найди 9 воспоминаний. Меняй облик: 1 — бабочка, 2 — человек, 3 — бог",
    counter: "Воспоминания 0 / 9",
    timer: null,
  });
  show();
  ctx.say("Три спящих на одном озере. Каждый помнит только своё. Кто из них ты?", 7);
  camera.position.set(0, 4, 24);

  return {
    scene,
    camera,
    bloom: { strength: 0.6, radius: 0.55, threshold: 0.82 },
    exposure: 1.1,
    dreamy: 0.4,
    sun: moonDir,
    rays: 0.35,
    dispose: () => lake.dispose(),
    setForm(f) {
      if (waking >= 0 || f === 0 || f === form) return;
      form = f;
      ctx.sound.chime();
      show();
      const left = memories.filter((m) => m.kind === form && !m.taken).length;
      if (!choosing) ctx.say(left ? `${HINTS[form]}.` : "Этот спящий уже всё вспомнил. Смени облик.", 3.5);
    },
    interact() {
      if (waking >= 0) return;
      if (!choosing) {
        ctx.say("Сначала вспомни всё. " + HINTS[form] + ".", 3);
        return;
      }
      const d = dreamers.find((d) => Math.hypot(pos.x - d.g.position.x, pos.z - d.g.position.z) < d.reach);
      if (!d) {
        ctx.say("Подойди к одному из трёх столбов света. Выбирай осторожно.", 3);
        return;
      }
      chosen = d;
      waking = 0;
      ctx.sound.boom();
      ctx.sound.chime();
      ctx.hud({ prompt: "", objective: "Кто-то просыпается…" });
      ctx.say(
        d.ending === "wakeHuman" ? "Человек открывает глаза. Вода идёт кругами."
          : d.ending === "wakeButterfly" ? "Бабочка расправляет крылья. Луна вздрагивает."
            : "Все его глаза открываются разом.",
        5,
      );
    },
    update(dt, t, input) {
      sky.uniforms.t.value = t;
      sky.uniforms.wake.value = found / 9;
      lake.uniforms.time.value = t;

      let fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
      if (waking < 0) {
        yaw -= input.x * dt * 2 + input.lookX * 0.004;
        pitch = M.clamp(pitch + input.lookY * 0.003, -0.45, 0.9);
        fwdX = -Math.sin(yaw);
        fwdZ = -Math.cos(yaw);
        const max = { 1: 9, 2: 5.5, 3: 15 }[form] * (input.boost ? 1.7 : 1);
        speedNow += (input.y * max - speedNow) * Math.min(1, dt * 3);
        pos.x += fwdX * speedNow * dt;
        pos.z += fwdZ * speedNow * dt;
        const vert = (input.up ? 1 : 0) - (input.down ? 1 : 0);
        if (form === 1) pos.y = M.clamp(pos.y + vert * dt * 4, 0.7, 8);
        else if (form === 3) pos.y = M.clamp(pos.y + vert * dt * 9, 4, 24);
        else pos.y += (0 - pos.y) * Math.min(1, dt * 3);
        const r = Math.hypot(pos.x, pos.z + 10);
        if (r > 45) {
          pos.x *= 45 / r;
          pos.z = ((pos.z + 10) * 45) / r - 10;
        }
      }
      if (form === 3 && pos.y < 4) pos.y += (4 - pos.y) * Math.min(1, dt * 2);
      if (form === 1 && pos.y < 0.7) pos.y = 0.7;

      fly.group.position.set(pos.x, pos.y + Math.sin(t * 8) * 0.04, pos.z);
      fly.group.rotation.set(0, yaw, input.x * -0.3, "YXZ");
      fly.animate(t, 10 + Math.abs(speedNow) * 0.6);
      walker.group.position.copy(pos);
      walker.group.rotation.y = yaw + Math.PI;
      hideOwn = form === 2 && waking < 0;
      ownBody.forEach((o) => (o.visible = !hideOwn));
      walker.animate(dt, Math.abs(speedNow));
      godAvatar.position.copy(pos);
      godAvatar.position.y += Math.sin(t * 0.8) * 0.25;
      godAvatar.rotation.y = yaw;
      godModel.animate(t);
      lake.uniforms.ripple.value.set(pos.x, pos.z, form === 2 ? 0.2 + Math.min(1, Math.abs(speedNow) / 4) : form === 1 && pos.y < 1.5 ? 0.6 : 0);

      sleepingFly.animate(t, waking >= 0 && chosen?.ending === "wakeButterfly" ? 9 : 1.2, waking >= 0 && chosen?.ending === "wakeButterfly" ? 1 : 0.25);
      sleepingGod.animate(t * 0.5);
      const godAwake = waking >= 0 && chosen?.ending === "wakeGod";
      sleepingGod.eyes.forEach((e) => (e.scale.y = godAwake ? Math.min(1.4, 0.06 + waking * 0.5) : 0.06));
      covers.scale.y = 1 + Math.sin(t * 1.4) * 0.12;

      const dist = { 1: 5, 2: 6, 3: 13 }[form];
      const lift = { 1: 0.4, 2: 1.4, 3: 2 }[form];
      const cam = new V3(
        pos.x - fwdX * Math.cos(pitch) * dist,
        pos.y + lift + Math.sin(pitch) * dist,
        pos.z - fwdZ * Math.cos(pitch) * dist,
      );
      cam.y = Math.max(0.6, cam.y);
      if (waking < 0 && form === 2) {
        camera.position.set(pos.x + fwdX * 0.12, pos.y + 1.75 + Math.sin(t * 9) * 0.03 * Math.min(1, Math.abs(speedNow) / 3), pos.z + fwdZ * 0.12);
        camera.rotation.set(-pitch, yaw, 0, "YXZ");
      } else if (waking < 0) {
        camera.position.lerp(cam, 1 - Math.exp(-dt * 5));
        camera.lookAt(pos.x, pos.y + lift, pos.z);
      } else if (chosen) {
        waking += dt;
        const c = chosen.g.position;
        const god = chosen.ending === "wakeGod";
        const goal = new V3(c.x + Math.sin(waking * 0.3) * (god ? 11 : 6), god ? 8 : 4, c.z + (god ? 14 : 7));
        camera.position.lerp(goal, 1 - Math.exp(-dt * 1.2));
        camera.lookAt(c.x, god ? 5 : 1.2, c.z);
        if (chosen.ending === "wakeHuman") {
          const k = M.smoothstep(waking, 1, 4);
          sleeperHead.position.set(0, 1.18 + k * 0.7, -0.85 + k * 0.5);
          covers.position.z = 0.5 + k * 0.5;
        }
        if (chosen.ending === "wakeButterfly") sleepingFly.group.position.y = 1.2 + Math.max(0, waking - 1.5) * 1.1;
        ctx.hud({ eyes: M.clamp((waking - 6) / 2.5, 0, 1) });
        if (waking > 9) {
          ctx.end(chosen.ending);
          waking = 9;
        }
      }

      let best: Memory | null = null, bd = 1e9;
      for (const m of memories) {
        m.obj.rotation.y = t * 0.6;
        if (m.taken) {
          m.obj.scale.multiplyScalar(Math.max(0, 1 - dt * 3));
          continue;
        }
        if (m.kind === 2) m.obj.position.y = 0.35 + Math.sin(t * 1.5 + m.obj.position.x) * 0.06;
        if (m.kind !== form) continue;
        const target = m.obj.position;
        const d = form === 2 ? Math.hypot(pos.x - target.x, pos.z - target.z) : pos.distanceTo(target);
        if (d < bd) {
          bd = d;
          best = m;
        }
      }
      if (best && bd < { 1: 1.3, 2: 1.4, 3: 3.2 }[form]) {
        best.taken = true;
        found++;
        ctx.sound.chime();
        ctx.hud({ counter: `Воспоминания ${found} / 9` });
        const idx = memories.filter((m) => m.kind === form && m.taken).length - 1;
        ctx.say(MEMORIES[form][idx], 5);
        if (found === 9) {
          choosing = true;
          beams.forEach((b) => (b.visible = true));
          ctx.sound.boom();
          ctx.hud({ objective: "Выбери, кого разбудить: подойди к столбу света и нажми E" });
          ctx.say("Они помнят всё. Теперь один должен проснуться — а двое останутся его сном.", 7);
        }
      }
      thread.visible = !!best && waking < 0;
      if (best) {
        const p = threadGeo.attributes.position;
        p.setXYZ(0, pos.x, pos.y + (form === 2 ? 1.3 : 0.2), pos.z);
        p.setXYZ(1, best.obj.position.x, best.obj.position.y, best.obj.position.z);
        p.needsUpdate = true;
      }
      if (waking < 0) {
        const near = choosing ? dreamers.find((d) => Math.hypot(pos.x - d.g.position.x, pos.z - d.g.position.z) < d.reach) : undefined;
        ctx.hud({ prompt: near ? near.label : "" });
      }
      beams.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).opacity = 0.07 + Math.sin(t * 2 + i * 2) * 0.025));
      const p = mistGeo.attributes.position;
      for (let i = 0; i < mist; i++) p.setY(i, (p.getY(i) + dt * 0.15) % 5);
      p.needsUpdate = true;
    },
  };
}
