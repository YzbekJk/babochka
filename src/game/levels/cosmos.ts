import * as THREE from "three";
import type { Ctx, Level } from "../types";
import { planetTexture, rng } from "../textures";
import { glowSprite, makeButterfly, makeOldGod } from "../models";
import { nebula, starField } from "../env";

const V3 = THREE.Vector3;
const M = THREE.MathUtils;

const LINES = [
  "Мир открыл глаза. Там уже кто-то видит сны.",
  "На этой планете люди будут бояться тебя и называть по имени неправильно.",
  "Океаны зевнули.",
  "Где-то там — спальня. В ней горит лампа.",
  "Ты создал цветы, чтобы было куда садиться.",
  "Осталась последняя тьма.",
  "Ты устал. Боги тоже хотят спать.",
];

export function createCosmos(ctx: Ctx): Level {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
  const rand = rng(23);
  const sky = nebula();
  scene.add(sky.mesh, starField(6000, 120, 720, rand));
  scene.add(new THREE.HemisphereLight(0x806ed0, 0x201020, 0.8));
  const key = new THREE.DirectionalLight(0xbfd0ff, 2);
  key.position.set(5, 8, 6);
  const rim = new THREE.DirectionalLight(0xff6030, 1.6);
  rim.position.set(-8, -2, -5);
  scene.add(key, rim);

  const atmosphere = (color: THREE.Color, r: number) =>
    new THREE.Mesh(
      new THREE.SphereGeometry(r * 1.18, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { c: { value: color }, k: { value: 0.35 } },
        vertexShader: "varying vec3 vN, vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }",
        fragmentShader: "uniform vec3 c; uniform float k; varying vec3 vN, vV; void main(){ float d=max(dot(vN,vV),0.0); float f=pow(d,2.5)*(1.0-smoothstep(0.35,0.75,d))*4.0; gl_FragColor=vec4(c*f*k,1.0); }",
      }),
    );

  const worlds = ([
    [0, 4, -34, 0.58], [28, -6, -20, 0.03], [-30, 10, -14, 0.33], [16, 16, 18, 0.78],
    [-18, -12, 24, 0.12], [-6, 20, -8, 0.9], [34, 6, 22, 0.48],
  ] as const).map(([x, y, z, hue], i) => {
    const r = 2.2 + rand() * 2;
    const dark = new THREE.Color().setHSL(hue, 0.7, 0.18);
    const light = new THREE.Color().setHSL((hue + 0.12) % 1, 0.8, 0.6);
    const tex = planetTexture(i + 1, dark, light);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, color: 0x333338, roughness: 0.85, bumpMap: tex, bumpScale: 4 });
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), mat);
    const atm = atmosphere(light, r);
    g.add(body, atm);
    if (i % 3 === 1) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.5, r * 2.3, 96), new THREE.MeshStandardMaterial({ color: light, transparent: true, opacity: 0.45, side: THREE.DoubleSide, roughness: 1 }));
      ring.rotation.x = Math.PI / 2.4;
      g.add(ring);
    }
    const glow = glowSprite(light, r * 6, 0);
    const pl = new THREE.PointLight(light, 0, 40, 1.4);
    g.add(glow, pl);
    scene.add(g);
    return { g, body, mat, atm, glow, light: pl, r, lit: false, k: 0 };
  });

  const god = makeOldGod();
  const avatar = new THREE.Group();
  god.group.position.y = -2.6;
  god.group.rotation.y = Math.PI;
  avatar.add(god.group);
  scene.add(avatar);
  const friend = makeButterfly("morpho");
  friend.group.scale.setScalar(0.3);
  scene.add(friend.group);
  const friendGlow = glowSprite(0x58c8ff, 1.3, 0.5);
  scene.add(friendGlow);

  const pos = new V3(), vel = new V3();
  let yaw = 0, pitch = 0.08, count = 0, ending = -1;
  camera.position.set(0, 3, 12);
  ctx.hud({ chapter: "Сон бабочки", title: "Ты — Старый Бог", objective: "Подлети к мёртвым мирам и пробуди их взглядом", counter: "Миры 0 / 7", timer: null });
  ctx.say("Тебе миллиард лет. Ты видел, как рождается время. Почему же ты помнишь вкус нектара?", 7);

  const nearest = () => {
    let best: (typeof worlds)[number] | null = null, bd = 1e9;
    for (const w of worlds) {
      if (w.lit) continue;
      const d = w.g.position.distanceTo(pos) - w.r;
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return { best, bd };
  };
  const threadGeo = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]);
  const thread = new THREE.Line(threadGeo, new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.25 }));
  thread.frustumCulled = false;
  scene.add(thread);

  return {
    scene,
    camera,
    bloom: { strength: 0.65, radius: 0.55, threshold: 0.75 },
    exposure: 1.1,
    dreamy: 0.6,
    interact() {
      if (ending >= 0) return;
      const { best, bd } = nearest();
      if (!best || bd > 9) {
        ctx.say("Слишком далеко. Следуй за золотой нитью.", 2.5);
        return;
      }
      best.lit = true;
      count++;
      ctx.sound.boom();
      ctx.sound.chime();
      ctx.hud({ counter: `Миры ${count} / 7` });
      ctx.say(LINES[count - 1], 4.5);
      if (count === 7) {
        ending = 0;
        ctx.hud({ objective: "Бог зевает…", prompt: "" });
      }
    },
    update(dt, t, input) {
      sky.uniforms.t.value = t;
      sky.uniforms.wake.value = count / 7;
      if (ending < 0) {
        yaw -= input.x * dt * 1.7 + input.lookX * 0.004;
        pitch = M.clamp(pitch - input.lookY * 0.003, -1.1, 1.1);
      }
      const fwd = new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const target = fwd.clone().multiplyScalar(ending < 0 ? input.y * (input.boost ? 24 : 13) : 0);
      if (ending < 0) target.y += ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * 8;
      vel.lerp(target, Math.min(1, dt * 1.8));
      pos.addScaledVector(vel, dt);
      if (pos.length() > 55) pos.setLength(55);
      for (const w of worlds) {
        const min = w.r + 2.5;
        const d = pos.clone().sub(w.g.position);
        if (d.length() < min) pos.copy(w.g.position).add(d.setLength(min));
      }
      avatar.position.copy(pos);
      avatar.position.y += Math.sin(t * 0.8) * 0.2;
      avatar.rotation.set(vel.length() * -0.008, yaw, input.x * -0.1, "YXZ");
      god.animate(t);
      const cam = pos.clone().addScaledVector(fwd, -9.5).add(new V3(0, 2.4, 0));
      camera.position.lerp(cam, 1 - Math.exp(-dt * 5));
      camera.lookAt(pos.clone().addScaledVector(fwd, 6).add(new V3(0, 0.6, 0)));
      const right = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
      friend.group.position.copy(pos)
        .addScaledVector(right, 2.4 + Math.sin(t * 1.3) * 0.4)
        .addScaledVector(fwd, 1.5)
        .add(new V3(0, 0.6 + Math.sin(t * 2.1) * 0.4, 0));
      friend.group.rotation.y = yaw + Math.sin(t) * 0.4;
      friend.animate(t, 10);
      friendGlow.position.copy(friend.group.position);
      worlds.forEach((w, i) => {
        w.body.rotation.y = t * (0.04 + i * 0.01);
        if (!w.lit) return;
        w.k = Math.min(1, w.k + dt * 0.6);
        w.mat.emissiveIntensity = w.k * 0.45;
        w.mat.color.setScalar(0.2 + w.k * 0.6);
        w.atm.material.uniforms.k.value = 0.35 + w.k;
        w.glow.material.opacity = w.k * 0.22 + Math.max(0, Math.sin(w.k * Math.PI)) * 0.8;
        w.light.intensity = w.k * 40;
      });
      const { best, bd } = nearest();
      thread.visible = !!best && ending < 0;
      if (best) {
        const p = threadGeo.attributes.position;
        const f = friend.group.position;
        p.setXYZ(0, f.x, f.y, f.z);
        p.setXYZ(1, best.g.position.x, best.g.position.y, best.g.position.z);
        p.needsUpdate = true;
      }
      if (ending < 0) ctx.hud({ prompt: best && bd < 9 ? "E — пробудить мир" : "" });
      else {
        ending += dt;
        ctx.hud({ eyes: M.clamp((ending - 4.5) / 2, 0, 1) });
        if (ending > 7) {
          ending = -999;
          ctx.end("butterfly");
        }
      }
    },
  };
}
