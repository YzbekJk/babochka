import * as THREE from "three";
import type { Ctx, Level } from "../types";
import { cloudTexture, glowTexture, moonTexture, rng } from "../textures";
import { glowSprite, makeButterfly, makeOldGod, makeRider } from "../models";
import { skyDome, starField } from "../env";

const V3 = THREE.Vector3;
const M = THREE.MathUtils;
const RINGS = 10;

const LINES = [
  "«Видишь огонёк внизу? Это твоя спальня».",
  "«Раньше я был гусеницей. Никому не говори».",
  "«Когда я сплю, вы называете это реальностью».",
  "Бабочка оборачивается и смотрит на вас обоих. Ей снитесь вы.",
  "«Я укладываю всех. А кто уложит меня?»",
  "«Ты. Сегодня это будешь ты».",
];

export function createFlight(ctx: Ctx): Level {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2a2458, 0.0042);
  const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 1500);
  const rand = rng(91);
  const moonDir = new V3(0.15, 0.22, -1).normalize();
  const sky = skyDome(0x040620, 0x3b2b70, 0x171334, moonDir, 0x8090d0);
  scene.add(sky, new THREE.HemisphereLight(0x8899ff, 0x302030, 1.3));
  const key = new THREE.DirectionalLight(0xc8d8ff, 2.2);
  key.position.set(3, 8, -5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -9;
  sc.right = sc.top = 9;
  key.shadow.bias = -0.001;
  scene.add(key, key.target);
  const warm = new THREE.DirectionalLight(0xff9d50, 1.1);
  warm.position.set(-5, 3, 6);
  scene.add(warm);
  const stars = starField(3000, 380, 382, rand, true, 1.4);
  scene.add(stars);
  const moon = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.SphereGeometry(15, 48, 32), new THREE.MeshBasicMaterial({ map: moonTexture(), color: 0xe6ecff, fog: false }));
  const halo = glowSprite(0xdfe6ff, 80, 0.8);
  halo.material.fog = false;
  moon.add(disc, halo);
  scene.add(moon);

  const textures = [cloudTexture(1), cloudTexture(2), cloudTexture(7)];
  const clouds = Array.from({ length: 420 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textures[i % 3], color: new THREE.Color().setHSL(0.66 + rand() * 0.18, 0.4, 0.35 + rand() * 0.3), depthWrite: false, opacity: 0.85,
    }));
    const high = i > 380;
    s.position.set((rand() - 0.5) * 260, high ? 8 + rand() * 25 : -20 + rand() * 7, -rand() * 320);
    const k = high ? 14 + rand() * 12 : 30 + rand() * 34;
    s.scale.set(k, k * 0.6, 1);
    scene.add(s);
    return s;
  });

  // village lights far below
  const lp = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) lp.set([(rand() - 0.5) * 300, -34 + rand() * 2, -rand() * 460], i * 3);
  const village = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(lp, 3)),
    new THREE.PointsMaterial({ size: 1.6, color: 0xffb060, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  scene.add(village);

  const mount = new THREE.Group();
  scene.add(mount);
  const big = makeButterfly("void");
  big.group.scale.setScalar(4.2);
  mount.add(big.group);
  const rider = makeRider(0x9fb4d8);
  rider.position.set(0, 0.36, 0.75);
  rider.scale.setScalar(1.15);
  rider.rotation.y = Math.PI;
  // вид из глаз: свои туловище и голову не рисуем, руки и ноги остаются
  rider.children[0].visible = rider.children[1].visible = false;
  mount.add(rider);
  const god = makeOldGod();
  god.group.scale.setScalar(0.38);
  const godSeat = new V3(1.25, 0.12, -1.1);
  const godShoulder = new V3(0.75, 0.3, 0.15);
  god.group.position.copy(godSeat);
  god.group.rotation.y = -0.6;
  mount.add(god.group);

  const TRAIL = 300;
  const tp = new Float32Array(TRAIL * 3).fill(-999);
  const trailGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(tp, 3));
  const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.45, color: 0xd9a8ff, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  trail.frustumCulled = false;
  scene.add(trail);
  let ti = 0;

  const ringMat = new THREE.MeshStandardMaterial({ color: 0x302000, emissive: 0xffd070, emissiveIntensity: 2.2 });
  const rings = Array.from({ length: RINGS }, (_, i) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(5, 0.14, 12, 80), ringMat);
    r.position.set(Math.sin(i * 1.9) * 13, Math.sin(i * 1.1) * 6 + 1, -50 - i * 42);
    r.add(glowSprite(0xffc060, 16, 0.18));
    scene.add(r);
    return r;
  });

  const pos = new V3();
  let vx = 0, vy = 0, caught = 0, next = 0, ending = -1, elapsed = 0;
  const EYE = new V3(0, 1.5, 0.7);
  let lookYaw = 0, lookPitch = -0.2;
  camera.position.copy(EYE);
  ctx.hud({ chapter: "Полёт вдвоём", title: "Ты, Старый Бог и бабочка", objective: "Правь бабочкой сквозь кольца (WASD / стрелки / джойстик), мышь или палец — осмотреться", counter: `Кольца 0 / ${RINGS}`, timer: null });
  ctx.say("«Держись, — говорит Бог. — Я сам боюсь высоты».", 6);

  return {
    scene,
    camera,
    bloom: { strength: 0.55, radius: 0.6, threshold: 0.8 },
    exposure: 1.05,
    dreamy: 0.45,
    sun: moonDir,
    rays: 0.35,
    interact() {
      ctx.sound.chime();
      ctx.say("Ты гладишь бабочку по пушистой спинке. Она мурлычет на частоте вселенной.", 3);
    },
    update(dt, t, input) {
      elapsed += dt;
      const free = ending < 0;
      const ix = free ? M.clamp(input.x, -1, 1) : 0;
      const iy = free ? M.clamp(input.y + (input.up ? 1 : 0) - (input.down ? 1 : 0), -1, 1) : 0;
      vx += (ix * 13 - vx) * Math.min(1, dt * 2.5);
      vy += (iy * 9 - vy) * Math.min(1, dt * 2.5);
      pos.x = M.clamp(pos.x + vx * dt, -28, 28);
      pos.y = M.clamp(pos.y + vy * dt, -10, 16);
      pos.z -= (input.boost ? 26 : 15) * dt;
      big.animate(t, 3.2, 0.55);
      mount.position.set(pos.x, pos.y - Math.sin(t * 3.2) * 0.22, pos.z);
      mount.rotation.set(vy * 0.025, -vx * 0.018, -vx * 0.028);
      rider.rotation.z = Math.sin(t * 2) * 0.04;
      god.animate(t);
      const p = trailGeo.attributes.position;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        p.setXYZ(ti, pos.x + s * (2 + rand() * 2), pos.y + (rand() - 0.3) * 1.4, pos.z + 1 + rand());
        ti = (ti + 1) % TRAIL;
      }
      p.needsUpdate = true;
      if (free) {
        lookYaw = M.clamp(lookYaw - input.lookX * 0.004, -2.6, 2.6);
        lookPitch = M.clamp(lookPitch - input.lookY * 0.004, -1.1, 0.8);
      } else {
        // Бог склоняется на плечо, взгляд мягко поворачивается к нему
        const k = Math.min(1, dt * 0.8);
        god.group.position.lerp(godShoulder, k);
        god.group.rotation.z += (0.3 - god.group.rotation.z) * k;
        lookYaw += (-0.75 - lookYaw) * k;
        lookPitch += (-0.05 - lookPitch) * k;
      }
      mount.updateMatrixWorld();
      camera.position.copy(EYE).applyMatrix4(mount.matrixWorld);
      camera.rotation.set(lookPitch + mount.rotation.x * 0.6, lookYaw + mount.rotation.y, mount.rotation.z * 0.6, "YXZ");
      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      moon.position.copy(camera.position).addScaledVector(moonDir, 350);
      key.position.set(pos.x + 4, pos.y + 12, pos.z - 6);
      key.target.position.copy(pos);
      for (const c of clouds) if (c.position.z > camera.position.z + 15) c.position.z -= 330;
      const vp = village.geometry.attributes.position;
      for (let i = 0; i < vp.count; i++) if (vp.getZ(i) > camera.position.z) vp.setZ(i, vp.getZ(i) - 460);
      vp.needsUpdate = true;

      if (next < RINGS) {
        const ring = rings[next];
        rings.forEach((r, i) => r.scale.setScalar(i === next ? 1 + Math.sin(t * 5) * 0.06 : 0.85));
        if (pos.z < ring.position.z) {
          if (Math.hypot(pos.x - ring.position.x, pos.y - ring.position.y) < 5.6) {
            caught++;
            next++;
            ctx.sound.chime();
            ctx.hud({ counter: `Кольца ${caught} / ${RINGS}` });
            const line = LINES[Math.floor((caught - 1) / 1.5)];
            if (line) ctx.say(line, 4.5);
          } else {
            const far = rings.reduce((m, r) => Math.min(m, r.position.z), 0);
            ring.position.z = Math.min(ring.position.z - 70, far - 42);
            rings.push(rings.splice(next, 1)[0]);
            ctx.say("«Мимо. Ничего, кольцо ещё приснится».", 2.5);
          }
        }
      } else if (ending < 0 && elapsed > 1) {
        ending = 0;
        ctx.hud({ objective: "Бог засыпает у тебя на плече" });
        ctx.say("Старый Бог закрывает все свои глаза. Теперь твоя очередь стеречь его сон.", 6);
      }
      if (ending >= 0) {
        ending += dt;
        god.eyes.forEach((e) => (e.scale.y = Math.max(0.08, 1 - ending / 3)));
        ctx.hud({ eyes: M.clamp((ending - 5) / 2.5, 0, 1) });
        if (ending > 7.8) {
          ending = -999;
          ctx.end("god");
        }
      }
    },
  };
}
