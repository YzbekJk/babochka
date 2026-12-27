import * as THREE from "three";
import type { Ctx, Level } from "../types";
import { cloudTexture, fbm, glowTexture, grassTexture, noiseTexture, rng } from "../textures";
import { glowSprite, makeButterfly } from "../models";
import { skyDome, water } from "../env";

const V3 = THREE.Vector3;
const M = THREE.MathUtils;

const height = (x: number, z: number) => {
  const d = Math.hypot(x, z);
  const hills = (fbm(x * 0.05 + 10, z * 0.05 + 10) - 0.45) * 6;
  const rise = Math.max(0, d - 55) * 0.35;
  const k = M.smoothstep(Math.hypot(x, z + 18), 11, 17);
  return (hills + rise) * k - (1 - k) * 1.2;
};

// под водой пруда трава и цветы не растут
const inPond = (x: number, z: number, y: number) => y < -0.4 && Math.hypot(x, z + 18) < 15;

const LINES = [
  "Вкус похож на чьё-то детство.",
  "Где-то далеко человек перевернулся на другой бок.",
  "Цветок шепчет: «ты мне тоже снишься».",
  "На крыльях проступают чужие звёзды.",
  "Тебе кажется, что у тебя когда-то были щупальца.",
  "Ещё один. Небо моргнуло.",
  "Лотос в пруду раскрылся. Лети к нему и усни.",
];

export function createMeadow(ctx: Ctx): Level {
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0xe6a878, 0.011);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 900);
  const rand = rng(11);
  const sunDir = new V3(-0.5, 0.28, -0.8).normalize();
  const sky = skyDome(0x2c5a9e, 0xf0b080, 0x8a6a50, sunDir, 0xffc070);
  scene.add(sky);
  const pm = new THREE.PMREMGenerator(ctx.renderer);
  const envScene = new THREE.Scene();
  const envSky = skyDome(0x2c5a9e, 0xf0b080, 0x4a5a30, sunDir, 0xffc070);
  envScene.add(envSky);
  scene.environment = pm.fromScene(envScene, 0, 0.1, 1000).texture;
  scene.environmentIntensity = 0.5;
  pm.dispose();
  envSky.geometry.dispose();
  envSky.material.dispose();

  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x4a5a20, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc78a, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -16;
  sc.right = sc.top = 16;
  sc.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const groundGeo = new THREE.PlaneGeometry(220, 220, 220, 220);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, height(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // grass with wind and interaction
  const uTime = { value: 0 };
  const uPos = { value: new V3() };
  const blade = new THREE.PlaneGeometry(0.07, 1, 1, 5);
  blade.translate(0, 0.5, 0);
  const bp = blade.attributes.position;
  const cols: number[] = [];
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i);
    bp.setX(i, bp.getX(i) * (1 - y * 0.9));
    bp.setZ(i, y * y * 0.25);
    const c = new THREE.Color(0x1f3d0c).lerp(new THREE.Color(0xb9d455), y);
    cols.push(c.r, c.g, c.b);
  }
  blade.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  const bn = blade.attributes.normal;
  for (let i = 0; i < bn.count; i++) bn.setXYZ(i, 0, 1, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  bladeMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uPos = uPos;
    s.vertexShader = "uniform float uTime; uniform vec3 uPos;\n" + s.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float w = sin(uTime*1.8 + wp.x*0.35 + wp.z*0.22)*0.22 + sin(uTime*3.7 + wp.x*1.3)*0.06;
      transformed.x += w * position.y * position.y;
      transformed.z += w * 0.6 * position.y * position.y;
      vec2 away = wp.xz - uPos.xz;
      float near = (1.0 - smoothstep(0.2, 1.8, length(away))) * (1.0 - smoothstep(0.8, 2.2, uPos.y - wp.y));
      transformed.xz += normalize(away + 0.001) * near * position.y * 0.8;`,
    );
  };
  const GRASS = ctx.lowSpec ? 22000 : 60000;
  const grass = new THREE.InstancedMesh(blade, bladeMat, GRASS);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  // Нулевой масштаб по одной оси даёт NaN в нормалях, а bloom раздувает его в чёрные квадраты,
  // поэтому подводные травинки не создаются вовсе, а не сплющиваются.
  let blades = 0;
  for (let i = 0; i < GRASS; i++) {
    const r = Math.sqrt(rand()) * 52, a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = height(x, z);
    if (inPond(x, z, y)) continue;
    const h = 0.35 + fbm(x * 0.2, z * 0.2) * 0.9 * (0.6 + rand() * 0.6);
    o.position.set(x, y - 0.03, z);
    o.rotation.set(0, rand() * 6.28, (rand() - 0.5) * 0.3);
    o.scale.set(1 + rand(), h, 1);
    o.updateMatrix();
    grass.setMatrixAt(blades, o.matrix);
    grass.setColorAt(blades++, col.setHSL(0.18 + rand() * 0.12, 0.4, 0.55 + rand() * 0.25).multiplyScalar(1.5));
  }
  grass.count = blades;
  grass.receiveShadow = true;
  scene.add(grass);

  // flowers
  const petalGeo = new THREE.SphereGeometry(1, 12, 8);
  petalGeo.scale(0.11, 0.02, 0.24);
  petalGeo.translate(0, 0, 0.24);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f6a1e, roughness: 0.8 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0x6a3a00, roughness: 0.9, bumpMap: noiseTexture([2, 2], 50), bumpScale: 5 });
  const bigFlower = (x: number, z: number, h: number, color: number) => {
    const g = new THREE.Group();
    const y = height(x, z);
    const curve = new THREE.QuadraticBezierCurve3(new V3(), new V3((rand() - 0.5) * 0.5, h * 0.6, (rand() - 0.5) * 0.5), new V3(0, h, 0));
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.03, 6), stemMat);
    stem.castShadow = true;
    g.add(stem);
    const petal = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0xffffff), emissive: color, emissiveIntensity: 0.08 });
    const head = new THREE.Group();
    head.position.y = h;
    for (let l = 0; l < 2; l++)
      for (let i = 0; i < 9; i++) {
        const p = new THREE.Mesh(petalGeo, petal);
        p.rotation.order = "YXZ";
        p.rotation.y = (i / 9) * Math.PI * 2 + l * 0.4;
        p.rotation.x = -0.18 - l * 0.35;
        p.scale.setScalar(1 - l * 0.25);
        p.position.y = l * 0.025;
        p.castShadow = p.receiveShadow = true;
        head.add(p);
      }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), coreMat);
    core.scale.y = 0.55;
    core.position.y = 0.04;
    head.add(core);
    g.add(head);
    g.position.set(x, y, z);
    g.scale.setScalar(1.35);
    scene.add(g);
  };
  const tiny = new THREE.IcosahedronGeometry(0.07, 1);
  tiny.scale(1, 0.45, 1);
  for (const color of [0xf4f0ff, 0xffd23f, 0xff70d1, 0x9b7bff, 0xff8a3d]) {
    const im = new THREE.InstancedMesh(tiny, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12, roughness: 0.7 }), 260);
    let placed = 0;
    for (let i = 0; i < 260; i++) {
      const r = Math.sqrt(rand()) * 48, a = rand() * 6.28;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = height(x, z);
      o.position.set(x, y + 0.35 + rand() * 0.4, z);
      o.rotation.set(rand() * 0.4, rand() * 6, 0);
      o.scale.setScalar(0.6 + rand());
      o.updateMatrix();
      if (!inPond(x, z, y)) im.setMatrixAt(placed++, o.matrix);
    }
    im.count = placed;
    scene.add(im);
  }

  // trees
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 1, bumpMap: noiseTexture([2, 6], 20), bumpScale: 6 });
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.4);
  leafShape.quadraticCurveTo(0.38, -0.05, 0, 0.4);
  leafShape.quadraticCurveTo(-0.38, -0.05, 0, -0.4);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 4);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 });
  const PER = ctx.lowSpec ? 260 : 480;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 34 * PER);
  let li = 0;
  for (let t = 0; t < 34; t++) {
    const a = (t / 34) * 6.28 + rand() * 0.15;
    const r = 30 + rand() * 26;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = height(x, z);
    const h = 4 + rand() * 4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.55, h, 10), bark);
    trunk.position.set(x, y + h / 2, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const blossom = rand() > 0.75;
    for (let i = 0; i < PER; i++) {
      const th = rand() * 6.28, ph = Math.acos(rand() * 2 - 1);
      const rr = (1.8 + h * 0.18) * Math.cbrt(rand());
      o.position.set(x + Math.sin(ph) * Math.cos(th) * rr, y + h + Math.cos(ph) * rr * 0.75, z + Math.sin(ph) * Math.sin(th) * rr);
      o.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      o.scale.set(0.5 + rand() * 0.6, 0.5 + rand() * 0.6, 1);
      o.updateMatrix();
      leaves.setMatrixAt(li, o.matrix);
      leaves.setColorAt(li, blossom ? col.setHSL(0.94, 0.6, 0.6 + rand() * 0.2) : col.setHSL(0.2 + rand() * 0.1, 0.5, 0.16 + rand() * 0.18));
      li++;
    }
  }
  scene.add(leaves);

  // mountains & clouds
  const rock = new THREE.MeshStandardMaterial({ color: 0x45566a, roughness: 1, flatShading: true });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.28 + rand() * 0.2;
    const g = new THREE.ConeGeometry(30 + rand() * 25, 25 + rand() * 30, 24, 8);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const n = fbm(p.getX(j) * 0.15 + i, p.getZ(j) * 0.15 + p.getY(j) * 0.1) - 0.5;
      p.setXYZ(j, p.getX(j) * (1 + n * 0.5), p.getY(j) + n * 7, p.getZ(j) * (1 + n * 0.5));
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, rock);
    m.position.set(Math.cos(a) * 150, 8, Math.sin(a) * 150);
    scene.add(m);
  }
  const cloud = cloudTexture(3);
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloud, color: 0xffd8c0, opacity: 0.75, fog: false, depthWrite: false }));
    const a = rand() * 6.28;
    s.position.set(Math.cos(a) * 250, 40 + rand() * 80, Math.sin(a) * 250);
    s.scale.set(90 + rand() * 60, 45, 1);
    scene.add(s);
  }

  // pond with real reflection
  const pond = water(new THREE.CircleGeometry(14, 64), 0x0c2c2a, ctx.lowSpec ? 512 : 1024);
  pond.mesh.position.set(0, -0.35, -18);
  scene.add(pond.mesh);
  const pad = new THREE.MeshPhysicalMaterial({ color: 0x2f6a2a, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.4 + rand() * 0.5, 24, 0.3, 5.9), pad);
    m.rotation.set(-Math.PI / 2, 0, rand() * 6);
    m.position.set((rand() - 0.5) * 14, -0.33 + i * 0.001, -18 + (rand() - 0.5) * 14);
    scene.add(m);
  }
  // reeds
  const reed = new THREE.MeshStandardMaterial({ color: 0x66702a, roughness: 0.9 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 1 });
  for (let i = 0; i < 90; i++) {
    const a = rand() * 6.28, r = 12.2 + rand() * 1.8;
    const x = Math.cos(a) * r, z = -18 + Math.sin(a) * r;
    const h = 0.9 + rand() * 1.1;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, h, 5), reed);
    s.position.set(x, -0.4 + h / 2, z);
    s.rotation.z = (rand() - 0.5) * 0.25;
    scene.add(s);
    if (i % 3 === 0) {
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8), tail);
      c.position.set(x - Math.sin(s.rotation.z) * h * 0.5, -0.4 + h, z);
      scene.add(c);
    }
  }
  // lotus
  const lotus = new THREE.Group();
  lotus.position.set(0, -0.2, -18);
  const lotusMat = new THREE.MeshPhysicalMaterial({ color: 0xffb8d9, emissive: 0xff5fae, emissiveIntensity: 0.05, roughness: 0.4, sheen: 1 });
  for (let l = 0; l < 3; l++) {
    const n = 14 - l * 3;
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(petalGeo, lotusMat);
      p.rotation.order = "YXZ";
      p.rotation.set(-0.25 - l * 0.42, (i / n) * 6.28 + l * 0.2, 0);
      p.scale.setScalar(3.6 - l * 0.8);
      p.castShadow = p.receiveShadow = true;
      lotus.add(p);
    }
  }
  const lotusGlow = glowSprite(0xff8fcc, 6, 0);
  lotusGlow.position.y = 1;
  lotus.add(lotusGlow);
  scene.add(lotus);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 1.2, 40, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff9ed4, transparent: true, opacity: 0.1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  beam.position.set(0, 20, -18);
  beam.visible = false;
  scene.add(beam);

  const hues = [0xff3b6e, 0x8a5bff, 0xffd23f, 0x35c8ff, 0xff7a5a, 0xffffff, 0xff5ad8];
  const nectar = ([[6, -4, 1.6], [-11, 3, 2.4], [14, -20, 3.2], [-17, -17, 2], [3, 17, 2.8], [-8, -32, 4.5], [22, 8, 2.2]] as const).map(([x, z, h], i) => {
    bigFlower(x, z, h, hues[i]);
    const top = new V3(x, height(x, z) + h * 1.35 + 0.35, z);
    const glow = glowSprite(hues[i], 1.6, 0.8);
    glow.position.copy(top);
    scene.add(glow);
    return { top, glow, taken: false };
  });

  const threadGeo = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]);
  const thread = new THREE.Line(threadGeo, new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.45 }));
  thread.frustumCulled = false;
  scene.add(thread);

  const POLLEN = 900;
  const pp = new Float32Array(POLLEN * 3);
  for (let i = 0; i < POLLEN; i++) pp.set([(rand() - 0.5) * 60, rand() * 8, (rand() - 0.5) * 60], i * 3);
  const pollenGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pp, 3));
  const pollenMat = new THREE.PointsMaterial({ size: 0.07, color: 0xffe4a0, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(pollenGeo, pollenMat));

  // dragonflies
  const chitin = new THREE.MeshPhysicalMaterial({ color: 0x1a8a7a, metalness: 0.7, roughness: 0.2, iridescence: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false, iridescence: 1 });
  const dragonflies = Array.from({ length: 4 }, () => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.6, 4, 8), chitin);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), chitin);
    head.position.z = -0.16;
    g.add(body, head);
    const wings: THREE.Mesh[] = [];
    for (const s of [-1, 1])
      for (const z of [-0.05, 0.1]) {
        const geo = new THREE.CircleGeometry(1, 16);
        geo.scale(0.32, 0.055, 1);
        geo.translate(0.32, 0, 0);
        geo.rotateX(-Math.PI / 2);
        const w = new THREE.Mesh(geo, glass);
        w.position.z = z;
        w.scale.x = s;
        g.add(w);
        wings.push(w);
      }
    scene.add(g);
    return { g, wings, p: rand() * 6, r: 6 + rand() * 6 };
  });

  const others = Array.from({ length: 6 }, (_, i) => {
    const b = makeButterfly(i % 2 ? "monarch" : "morpho");
    b.group.scale.setScalar(0.3 + rand() * 0.15);
    scene.add(b.group);
    return { b, cx: (rand() - 0.5) * 30, cz: (rand() - 0.5) * 30, r: 3 + rand() * 5, s: 0.3 + rand() * 0.4, p: rand() * 6 };
  });
  const hero = makeButterfly("morpho");
  hero.group.scale.setScalar(0.62);
  scene.add(hero.group);

  const pos = new V3(0, 2, 8);
  let yaw = 0, swing = 0, camPitch = 0.28, speed = 0, count = 0, sleeping = -1, dusk = 0;
  camera.position.set(0, 3, 11);
  ctx.hud({
    chapter: "Сон первый",
    title: "Ты — бабочка",
    objective: "Собери нектар с 7 цветов — золотая нить ведёт к ближайшему (выше — Пробел или ▲)",
    counter: "Нектар 0 / 7",
    timer: null,
  });
  ctx.say("Ты не помнишь, что когда-то был человеком. Есть только крылья и свет.", 6);
  const lotusTarget = new V3(0, 0.55, -18);
  const skyU = sky.material.uniforms;
  const day = { top: new THREE.Color(0x2c5a9e), mid: new THREE.Color(0xf0b080), sun: new THREE.Color(0xffc070), fog: new THREE.Color(0xe6a878) };
  const night = { top: new THREE.Color(0x0b1038), mid: new THREE.Color(0x8a4a86), sun: new THREE.Color(0xff6a50), fog: new THREE.Color(0x6a4a78) };

  return {
    scene,
    camera,
    bloom: { strength: 0.4, radius: 0.6, threshold: 0.9 },
    exposure: 1,
    dreamy: 0.35,
    sun: sunDir,
    rays: 0.55,
    dispose: () => pond.dispose(),
    interact() {
      if (sleeping >= 0 || count < 7 || pos.distanceTo(lotusTarget) >= 2.6) return;
      sleeping = 0;
      ctx.sound.chime();
      ctx.hud({ prompt: "", objective: "Бабочка засыпает…" });
      ctx.say("Бабочка складывает крылья. Ей начинает сниться что-то огромное.", 5);
    },
    update(dt, t, input) {
      uTime.value = t;
      skyU.t.value = t;
      pond.uniforms.time.value = t;
      pond.uniforms.ripple.value.set(pos.x, pos.z, Math.max(0, 1 - Math.abs(pos.y - 0.1) / 1.4));
      // the sun sets as the butterfly drinks
      dusk += (count / 7 - dusk) * Math.min(1, dt * 0.6);
      (skyU.top.value as THREE.Color).lerpColors(day.top, night.top, dusk);
      (skyU.mid.value as THREE.Color).lerpColors(day.mid, night.mid, dusk);
      (skyU.sunCol.value as THREE.Color).lerpColors(day.sun, night.sun, dusk);
      fog.color.lerpColors(day.fog, night.fog, dusk);
      sun.intensity = 3.4 - dusk * 1.6;
      hemi.intensity = 0.9 - dusk * 0.2;
      scene.environmentIntensity = 0.5 - dusk * 0.2;
      pollenMat.size = 0.07 + dusk * 0.09;

      if (sleeping < 0) {
        yaw -= input.x * dt * 2.3 + input.lookX * 0.004;
        camPitch = M.clamp(camPitch + input.lookY * 0.003, -0.35, 0.9);
        const target = input.y * (input.boost ? 10 : 5.5);
        speed += (target - speed) * Math.min(1, dt * 3);
        pos.x -= Math.sin(yaw) * speed * dt;
        pos.z -= Math.cos(yaw) * speed * dt;
        pos.y += ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * dt * 3.2;
        const r = Math.hypot(pos.x, pos.z);
        if (r > 46) {
          pos.x *= 46 / r;
          pos.z *= 46 / r;
        }
        pos.y = M.clamp(pos.y, Math.max(height(pos.x, pos.z), -0.2) + 0.5, 14);
      } else {
        sleeping += dt;
        pos.lerp(lotusTarget, Math.min(1, dt * 2));
        swing += dt * 0.5;
        ctx.hud({ eyes: M.clamp((sleeping - 3) / 2, 0, 1) });
        if (sleeping > 5.3) ctx.goto("cosmos");
      }
      const awake = sleeping < 0 ? 1 : 0;
      hero.group.position.set(pos.x, pos.y + Math.sin(t * 9) * 0.035 * awake, pos.z);
      hero.group.rotation.set(((input.up ? 0.3 : 0) - (input.down ? 0.3 : 0)) * awake, yaw, input.x * -0.3 * awake, "YXZ");
      hero.animate(t, 11 + Math.abs(speed) * 0.8, awake ? 1 : Math.max(0, 1 - sleeping / 2.5));
      uPos.value.copy(pos);
      const a = yaw + swing;
      const dist = 3.1;
      const cam = new V3(pos.x + Math.sin(a) * Math.cos(camPitch) * dist, pos.y + Math.sin(camPitch) * dist + 0.35, pos.z + Math.cos(a) * Math.cos(camPitch) * dist);
      cam.y = Math.max(cam.y, height(cam.x, cam.z) + 0.5, 0);
      camera.position.lerp(cam, 1 - Math.exp(-dt * 6));
      camera.lookAt(pos.x, pos.y + 0.25, pos.z);
      sun.target.position.copy(pos);
      sun.position.copy(pos).addScaledVector(sunDir, 40);
      sun.position.y += 12;

      nectar.forEach((f, i) => {
        if (f.taken) {
          f.glow.scale.multiplyScalar(Math.max(0, 1 - dt * 2));
          return;
        }
        f.glow.scale.setScalar(1.6 + Math.sin(t * 3 + i) * 0.35);
        if (pos.distanceTo(f.top) < 1.1) {
          f.taken = true;
          count++;
          ctx.sound.chime();
          ctx.hud({ counter: `Нектар ${count} / 7` });
          ctx.say(LINES[count - 1], 4);
          if (count === 7) {
            beam.visible = true;
            ctx.hud({ objective: "Долети до светящегося лотоса в пруду и усни" });
          }
        }
      });
      if (count >= 7) {
        lotusGlow.material.opacity = 0.5 + Math.sin(t * 2) * 0.2;
        lotusMat.emissiveIntensity = 0.35;
      }
      let goal: THREE.Vector3 | null = count >= 7 ? lotusTarget : null;
      if (!goal)
        for (const f of nectar) if (!f.taken && (!goal || pos.distanceTo(f.top) < pos.distanceTo(goal))) goal = f.top;
      thread.visible = !!goal && sleeping < 0;
      if (goal) {
        const tp = threadGeo.attributes.position;
        tp.setXYZ(0, pos.x, pos.y, pos.z);
        tp.setXYZ(1, goal.x, goal.y, goal.z);
        tp.needsUpdate = true;
      }
      if (sleeping < 0) ctx.hud({ prompt: count >= 7 && pos.distanceTo(lotusTarget) < 2.6 ? "E — уснуть в лотосе" : "" });
      const p = pollenGeo.attributes.position;
      for (let i = 0; i < POLLEN; i++) {
        p.setX(i, p.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.3);
        p.setY(i, (p.getY(i) + dt * 0.12) % 8);
      }
      p.needsUpdate = true;
      for (const b of others) {
        const k = t * b.s + b.p;
        const x = b.cx + Math.cos(k) * b.r, z = b.cz + Math.sin(k) * b.r;
        b.b.group.position.set(x, Math.max(height(x, z), 0) + 1.6 + Math.sin(t * 2 + b.p) * 0.6, z);
        b.b.group.rotation.y = -k + Math.PI;
        b.b.animate(t, 13);
      }
      for (const d of dragonflies) {
        const k = t * 0.5 + d.p;
        const x = Math.cos(k) * d.r + Math.sin(k * 3) * 1.5, z = -18 + Math.sin(k * 1.3) * d.r;
        const dx = x - d.g.position.x, dz = z - d.g.position.z;
        d.g.position.set(x, 0.8 + Math.sin(k * 4) * 0.35, z);
        if (dx * dx + dz * dz > 1e-6) d.g.rotation.y = Math.atan2(-dx, -dz);
        d.wings.forEach((w, i) => (w.rotation.z = Math.sin(t * 60 + i) * 0.4 * Math.sign(w.scale.x)));
      }
    },
  };
}
