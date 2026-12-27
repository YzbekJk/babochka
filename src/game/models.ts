import * as THREE from "three";
import { glowTexture, noiseTexture, rng, wingTexture, type WingKind } from "./textures";

const V3 = THREE.Vector3;

export function glowSprite(color: THREE.ColorRepresentation, scale: number, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(scale);
  return s;
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}

function wingShape(draw: (s: THREE.Shape) => void) {
  const shape = new THREE.Shape();
  draw(shape);
  const geo = new THREE.ShapeGeometry(shape, 32);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, x, (y + 1) / 2);
    pos.setZ(i, Math.sin(x * Math.PI) * 0.06);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface Butterfly {
  group: THREE.Group;
  /** t — global time, speed — flap rate, amp — 0 folded, 1 full flaps */
  animate(t: number, speed: number, amp?: number): void;
}

export function makeButterfly(kind: WingKind = "morpho"): Butterfly {
  const group = new THREE.Group();
  const map = wingTexture(kind);
  const wingMat = new THREE.MeshPhysicalMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
    roughness: 0.38,
    metalness: 0.15,
    iridescence: 0.8,
    iridescenceIOR: 1.6,
    clearcoat: 0.3,
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x050309, roughness: 0.6, side: THREE.DoubleSide });
  const dotMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffefcc, emissiveIntensity: 0.7, side: THREE.DoubleSide,
  });
  const fore = wingShape((s) => {
    s.moveTo(0.02, 0.05);
    s.bezierCurveTo(0.15, 0.55, 0.55, 1, 0.98, 0.93);
    s.bezierCurveTo(1.08, 0.8, 0.92, 0.45, 0.82, 0.2);
    s.bezierCurveTo(0.75, 0.02, 0.35, -0.02, 0.02, 0);
  });
  const hind = wingShape((s) => {
    s.moveTo(0.02, 0.02);
    s.bezierCurveTo(0.35, 0.08, 0.82, 0.02, 0.82, -0.3);
    s.bezierCurveTo(0.84, -0.6, 0.6, -0.72, 0.5, -0.78);
    s.bezierCurveTo(0.45, -0.98, 0.32, -0.98, 0.34, -0.82);
    s.bezierCurveTo(0.12, -0.8, 0.05, -0.4, 0.02, -0.05);
  });
  const rim = (g: THREE.BufferGeometry, k: number) => {
    const m = mesh(g, edgeMat);
    m.scale.set(k, 1, k);
    m.position.y = -0.006;
    return m;
  };
  const dotGeo = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  const buildSide = () => {
    const side = new THREE.Group();
    const front = new THREE.Group();
    const back = new THREE.Group();
    front.add(mesh(fore, wingMat), rim(fore, 1.06));
    back.add(mesh(hind, wingMat), rim(hind, 1.07));
    const dots: [number, number, number, THREE.Group][] = [
      [0.94, 0.86, 0.018, front], [0.97, 0.74, 0.022, front], [0.92, 0.61, 0.018, front],
      [0.86, 0.45, 0.02, front], [0.82, 0.32, 0.015, front], [0.85, 0.82, 0.012, front],
      [0.76, -0.26, 0.018, back], [0.77, -0.4, 0.022, back], [0.71, -0.55, 0.02, back],
      [0.57, -0.66, 0.018, back],
    ];
    for (const [x, y, r, parent] of dots) {
      const d = mesh(dotGeo, dotMat, false);
      d.position.set(x, Math.sin(x * Math.PI) * 0.06 + 0.012, -y);
      d.scale.setScalar(r);
      parent.add(d);
    }
    side.add(front, back);
    return { side, front, back };
  };
  const right = buildSide();
  const left = buildSide();
  left.side.scale.x = -1;
  right.side.position.x = 0.04;
  left.side.position.x = -0.04;
  group.add(right.side, left.side);

  const fur = new THREE.MeshStandardMaterial({
    color: 0x1a120e, roughness: 0.85, bumpMap: noiseTexture([2, 2], 40), bumpScale: 3,
  });
  const thorax = mesh(new THREE.SphereGeometry(0.085, 20, 16), fur);
  thorax.scale.set(1, 0.95, 1.7);
  thorax.position.z = -0.06;
  group.add(thorax);
  for (let i = 0; i < 8; i++) {
    const seg = mesh(new THREE.SphereGeometry(0.062 - i * 0.005, 16, 12), fur);
    seg.position.set(0, -i * 0.006, 0.1 + i * 0.065);
    seg.scale.z = 1.1;
    group.add(seg);
  }
  // fuzzy hairs
  const r = rng(12);
  const hairGeo = new THREE.CylinderGeometry(0.0004, 0.0018, 0.05, 3);
  hairGeo.translate(0, 0.025, 0);
  const hairs = new THREE.InstancedMesh(hairGeo, new THREE.MeshStandardMaterial({ color: 0x8a6e58, roughness: 1 }), 320);
  const o = new THREE.Object3D();
  for (let i = 0; i < 320; i++) {
    const dir = new V3(r() - 0.5, r() - 0.3, r() - 0.5).normalize();
    o.position.set(dir.x * 0.08, dir.y * 0.078, -0.06 + dir.z * 0.14);
    o.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
    o.scale.setScalar(0.5 + r() * 0.8);
    o.updateMatrix();
    hairs.setMatrixAt(i, o.matrix);
  }
  group.add(hairs);

  const head = mesh(new THREE.SphereGeometry(0.066, 20, 16), fur);
  head.position.z = -0.25;
  group.add(head);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x120a06, roughness: 0.08, clearcoat: 1, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.036, 16, 12), eyeMat);
    eye.position.set(s * 0.048, 0.015, -0.28);
    group.add(eye);
    const antenna = new THREE.CubicBezierCurve3(
      new V3(s * 0.025, 0.05, -0.28), new V3(s * 0.06, 0.22, -0.4),
      new V3(s * 0.15, 0.3, -0.55), new V3(s * 0.24, 0.3, -0.66),
    );
    group.add(mesh(new THREE.TubeGeometry(antenna, 24, 0.006, 6), fur));
    const tip = mesh(new THREE.SphereGeometry(0.018, 10, 8), fur);
    tip.position.copy(antenna.getPoint(1));
    tip.scale.z = 1.8;
    group.add(tip);
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.CatmullRomCurve3([
        new V3(s * 0.04, -0.04, -0.14 + i * 0.08),
        new V3(s * 0.14, -0.08, -0.2 + i * 0.13),
        new V3(s * 0.17, -0.22, -0.22 + i * 0.16),
      ]);
      group.add(mesh(new THREE.TubeGeometry(leg, 10, 0.008, 5), fur));
    }
  }

  let phase = 0, last = 0;
  return {
    group,
    animate(t, speed, amp = 1) {
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      phase += dt * speed;
      const a = (Math.sin(phase) * 0.85 + 0.25) * amp + (1 - amp) * 1.05;
      const b = (Math.sin(phase - 0.45) * 0.8 + 0.22) * amp + (1 - amp) * 1;
      right.front.rotation.z = left.front.rotation.z = a;
      right.back.rotation.z = left.back.rotation.z = b;
    },
  };
}

export interface OldGod {
  group: THREE.Group;
  eyes: THREE.Object3D[];
  animate(t: number): void;
}

export function makeOldGod(): OldGod {
  const group = new THREE.Group();
  const r = rng(42);
  const std = (color: number, roughness = 0.7, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xe3ad93, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xff9977) });
  const shirt = std(0x121114, 0.95, { bumpMap: noiseTexture([4, 4], 40), bumpScale: 1 });
  const hair = std(0x241812, 0.75);
  const black = std(0x0c0b0e, 0.45);
  const orange = std(0xc8702c, 0.55);
  const red = std(0x8a0d10, 0.4, { emissive: 0xff1a24, emissiveIntensity: 0.9 });
  const lip = std(0xa85a58, 0.6);
  const white = std(0xf2eee8, 0.3, { emissive: 0x222020 });
  const iris = std(0x2a1a10, 0.2);

  const ball = (parent: THREE.Object3D, mat: THREE.Material, rad: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(rad, 24, 18), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  };
  /** капсула от точки a до точки b */
  const bone = (parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, rad: number) => {
    const dir = b.clone().sub(a);
    const m = mesh(new THREE.CapsuleGeometry(rad, dir.length(), 8, 16), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.normalize());
    parent.add(m);
    return m;
  };
  const tube = (parent: THREE.Object3D, mat: THREE.Material, pts: THREE.Vector3[], rad: number) => {
    const m = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, rad, 8), mat);
    parent.add(m);
    return m;
  };

  // кресло-трон
  bone(group, black, new V3(0, 0.1, -0.2), new V3(0, 1.1, -0.2), 0.16);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const end = new V3(Math.cos(a) * 1.3, 0.12, Math.sin(a) * 1.3 - 0.2);
    bone(group, black, new V3(0, 0.3, -0.2), end, 0.09);
    ball(group, black, 0.13, end.x, 0.08, end.z);
  }
  ball(group, black, 1, 0, 1.25, 0, 1.15, 0.22, 0.95);
  ball(group, black, 1, 0, 3.05, -0.72, 1.05, 1.95, 0.18);
  const rimPts = [
    new V3(-0.75, 1.25, -0.6), new V3(-1.2, 2.3, -0.55), new V3(-1.05, 3.4, -0.6), new V3(-0.95, 4.6, -0.65), new V3(0, 5.1, -0.7),
    new V3(0.95, 4.6, -0.65), new V3(1.05, 3.4, -0.6), new V3(1.2, 2.3, -0.55), new V3(0.75, 1.25, -0.6),
  ];
  tube(group, orange, rimPts, 0.14);
  tube(group, red, rimPts.map((p) => new V3(p.x * 0.88, p.y - 0.12, p.z + 0.14)), 0.025);

  // ноги и туловище
  for (const s of [-1, 1]) {
    bone(group, black, new V3(s * 0.35, 1.5, 0), new V3(s * 0.55, 1.5, 1), 0.27);
    bone(group, black, new V3(s * 0.55, 1.45, 1), new V3(s * 0.55, 0.35, 1.15), 0.2);
    ball(group, black, 0.24, s * 0.55, 0.22, 1.32, 1, 0.7, 1.5);
  }
  ball(group, shirt, 0.6, 0, 1.75, 0, 1.15, 1, 0.8);
  bone(group, shirt, new V3(0, 1.85, 0), new V3(0, 2.85, 0), 0.6).scale.z = 0.75;
  bone(group, shirt, new V3(-0.6, 3.05, 0), new V3(0.6, 3.05, 0), 0.34);
  bone(group, skin, new V3(0, 3.3, 0), new V3(0, 3.7, 0.04), 0.23);

  // левая рука напрягает бицепс
  const flex = new THREE.Group();
  flex.position.set(0.85, 3.1, 0);
  group.add(flex);
  const elbow = new V3(1.35, -0.02, 0.05);
  const fist = new V3(0.62, 1.02, 0.15);
  bone(flex, shirt, new V3(0, 0, 0), new V3(0.3, 0, 0), 0.29);
  bone(flex, skin, new V3(0.25, 0, 0), elbow, 0.2);
  const bicep = ball(flex, skin, 0.3, 0.68, 0.14, 0, 1.4, 1, 1);
  bone(flex, skin, elbow, fist, 0.15);
  ball(flex, skin, 0.2, fist.x - 0.06, fist.y + 0.08, fist.z, 1, 1.1, 1);
  for (let i = 0; i < 4; i++) ball(flex, skin, 0.065, fist.x - 0.22, fist.y + 0.2 - i * 0.085, fist.z + 0.08);

  // правая рука оттягивает рукав
  const sh = new V3(-0.85, 3.05, 0), el = new V3(-0.85, 2.15, 0.6), hand = new V3(0.62, 2.82, 0.62);
  bone(group, shirt, sh, sh.clone().lerp(el, 0.45), 0.27);
  bone(group, skin, sh.clone().lerp(el, 0.4), el, 0.18);
  bone(group, skin, el, hand, 0.13);
  ball(group, skin, 0.17, hand.x, hand.y, hand.z);
  for (let i = 0; i < 3; i++) bone(group, skin, new V3(hand.x, hand.y + 0.08 - i * 0.08, hand.z), new V3(hand.x + 0.24, hand.y + 0.16 - i * 0.08, hand.z - 0.14), 0.038);

  // голова
  const head = new THREE.Group();
  head.position.y = 4.1;
  group.add(head);
  ball(head, skin, 0.56, 0, 0, 0, 0.93, 1.1, 0.95);
  ball(head, skin, 0.36, 0, -0.27, 0.15, 1, 0.85, 1);
  const eyes: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.19, 0.06, 0.5);
    ball(eye, white, 0.085, 0, 0, 0, 1.15, 0.7, 0.6);
    ball(eye, iris, 0.042, 0, 0, 0.045, 1, 1, 0.6);
    head.add(eye);
    eyes.push(eye);
    bone(head, hair, new V3(s * 0.09, 0.19, 0.55), new V3(s * 0.31, 0.2, 0.49), 0.028);
    ball(head, skin, 0.12, s * 0.52, -0.02, 0, 0.5, 1, 0.8);
  }
  bone(head, skin, new V3(0, 0.08, 0.53), new V3(0, -0.11, 0.6), 0.05);
  ball(head, skin, 0.075, 0, -0.13, 0.57);
  tube(head, lip, [new V3(-0.15, -0.29, 0.49), new V3(0, -0.31, 0.53), new V3(0.15, -0.27, 0.49)], 0.028);

  // растрёпанные тёмные волосы
  const cap = mesh(new THREE.SphereGeometry(0.6, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.47), hair);
  cap.scale.set(0.96, 1.12, 1);
  cap.rotation.x = -0.35;
  cap.position.set(0, 0.04, -0.02);
  head.add(cap);
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, h = 0.2 + r() * 0.35;
    const x = Math.cos(a) * h, z = Math.sin(a) * h * 0.95 - 0.03;
    const y = 0.36 + Math.sqrt(Math.max(0, 0.4 - h * h)) * 0.55;
    bone(head, hair, new V3(x, y, z), new V3(x * 1.1 + 0.14, y + 0.04 + r() * 0.12, z + (z > 0 ? 0.04 : -0.06)), 0.035 + r() * 0.03);
  }

  // наушники
  const band = mesh(new THREE.TorusGeometry(0.66, 0.06, 10, 48, Math.PI), black);
  band.position.set(0, 0.08, -0.06);
  head.add(band);
  for (const s of [-1, 1]) {
    ball(head, black, 0.26, s * 0.62, -0.03, -0.02, 0.55, 1.1, 0.9);
    const ring = mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 32), red);
    ring.position.set(s * 0.77, -0.03, -0.02);
    ring.rotation.y = Math.PI / 2;
    head.add(ring);
  }

  // красный микрофон
  const mic = new THREE.Group();
  mic.position.set(-1.35, 2.75, 1.05);
  mic.rotation.set(-0.3, 0, -0.55);
  group.add(mic);
  bone(mic, red, new V3(0, -0.55, 0), new V3(0, 0.05, 0), 0.19);
  bone(mic, black, new V3(0, 0.2, 0), new V3(0, 0.55, 0), 0.21);
  for (const y of [0.1, 0.62]) {
    const m = mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 32), black);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    mic.add(m);
  }
  bone(group, black, new V3(-1.55, 2.3, 0.95), new V3(-1.8, 0.1, 0.7), 0.05);

  // божественный нимб
  const halo = new THREE.Group();
  halo.position.set(0, 4.3, -1.05);
  const haloMat = std(0x221100, 0.6, { emissive: 0xffc46b, emissiveIntensity: 1.6 });
  for (const [rad, t] of [[1.45, 0.018], [1.75, 0.008]]) halo.add(new THREE.Mesh(new THREE.TorusGeometry(rad, t, 8, 128), haloMat));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), haloMat);
    m.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0);
    m.scale.set(0.6, 2.2, 0.6);
    m.rotation.z = a - Math.PI / 2;
    halo.add(m);
  }
  group.add(halo);
  const light = new THREE.PointLight(0xffc89a, 1.4, 8, 2);
  light.position.set(0.6, 4.2, 1.8);
  group.add(light);

  return {
    group,
    eyes,
    animate(t) {
      halo.rotation.z = t * 0.12;
      head.rotation.y = Math.sin(t * 0.4) * 0.12;
      head.rotation.z = Math.sin(t * 0.27) * 0.05;
      const pump = Math.max(0, Math.sin(t * 1.6));
      flex.rotation.z = pump * 0.07;
      bicep.scale.set(1.4, 1 + pump * 0.22, 1 + pump * 0.22);
      const blink = Math.sin(t * 0.9) > 0.985 ? 0.15 : 1;
      eyes.forEach((e) => (e.scale.y = blink));
    },
  };
}

const skinMat = () => new THREE.MeshPhysicalMaterial({ color: 0xd8a98a, roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0xff9977) });
const hairMat = () => new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.8 });

function headWithHair(y: number) {
  const g = new THREE.Group();
  const head = mesh(new THREE.SphereGeometry(0.16, 32, 24), skinMat());
  const hair = mesh(new THREE.SphereGeometry(0.172, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat());
  hair.position.y = 0.01;
  hair.rotation.x = -0.35;
  g.add(head, hair);
  g.position.y = y;
  return g;
}

/** Person sitting on the butterfly's back */
export function makeRider(color: number) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.36, 8, 16), cloth);
  torso.position.y = 0.42;
  g.add(torso, headWithHair(0.92));
  for (const s of [-1, 1]) {
    const leg = mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 10), cloth);
    leg.rotation.set(-1.25, 0, s * 0.35);
    leg.position.set(s * 0.2, 0.14, -0.22);
    const arm = mesh(new THREE.CapsuleGeometry(0.06, 0.38, 6, 10), cloth);
    arm.rotation.set(-0.9, 0, s * 0.35);
    arm.position.set(s * 0.26, 0.45, -0.14);
    g.add(leg, arm);
  }
  return g;
}

/** Standing sleeper in pyjamas, walk cycle */
export function makeWalker() {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x9fb4d8, emissive: 0x25304a, roughness: 0.95, bumpMap: noiseTexture([4, 4], 40), bumpScale: 1 });
  const foot = skinMat();
  const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.45, 8, 20), cloth);
  torso.position.y = 1.15;
  torso.scale.z = 0.75;
  group.add(torso, headWithHair(1.73));
  const limb = (x: number, y: number, len: number, rad: number, end: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = mesh(new THREE.CapsuleGeometry(rad, len, 6, 12), cloth);
    m.position.y = -len / 2;
    const e = mesh(new THREE.SphereGeometry(rad * 0.95, 12, 10), end);
    e.position.y = -len - rad * 0.8;
    pivot.add(m, e);
    group.add(pivot);
    return pivot;
  };
  const legs = [limb(-0.12, 0.82, 0.66, 0.095, foot), limb(0.12, 0.82, 0.66, 0.095, foot)];
  const arms = [limb(-0.29, 1.42, 0.55, 0.062, foot), limb(0.29, 1.42, 0.55, 0.062, foot)];
  let phase = 0;
  return {
    group,
    animate(dt: number, speed: number) {
      phase += dt * speed * 3;
      const s = Math.sin(phase) * Math.min(1, speed / 2) * 0.6;
      legs[0].rotation.x = s;
      legs[1].rotation.x = -s;
      arms[0].rotation.x = -s * 0.7;
      arms[1].rotation.x = s * 0.7;
    },
  };
}
