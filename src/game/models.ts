import * as THREE from "three";
import { fbm, glowTexture, noiseTexture, rng, wingTexture, type WingKind } from "./textures";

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
  const bump = noiseTexture([3, 3], 30);
  const skin = new THREE.MeshPhysicalMaterial({
    color: 0x39534a, roughness: 0.55, bumpMap: bump, bumpScale: 4,
    clearcoat: 0.45, clearcoatRoughness: 0.35, sheen: 0.5, sheenColor: new THREE.Color(0x66ffcc),
  });
  const robe = new THREE.MeshStandardMaterial({ color: 0x1b1030, roughness: 0.9, bumpMap: bump, bumpScale: 3, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ad52, metalness: 1, roughness: 0.3, emissive: 0x3a2400 });
  const bone = new THREE.MeshStandardMaterial({ color: 0x9a8d75, roughness: 0.7, bumpMap: bump, bumpScale: 2 });

  const profile = ([
    [1.7, 0], [1.35, 0.5], [1, 1.4], [0.82, 2.3], [0.95, 3], [0.85, 3.35], [0.35, 3.65], [0.01, 3.7],
  ] as const).map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(profile, 96);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 17 + y * 0.8) * 0.08 * (1 - y / 4) + (fbm(a * 4, y * 3) - 0.5) * 0.14;
    bp.setXYZ(i, x * k, y, z * k);
  }
  body.computeVertexNormals();
  group.add(mesh(body, robe));
  const collar = mesh(new THREE.TorusGeometry(0.72, 0.07, 12, 64), gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 3.28;
  group.add(collar);

  const skull = new THREE.IcosahedronGeometry(0.68, 24);
  const sp = skull.attributes.position;
  const v = new V3();
  for (let i = 0; i < sp.count; i++) {
    v.fromBufferAttribute(sp as THREE.BufferAttribute, i);
    const n = fbm(v.x * 4 + v.y * 2, v.z * 4 - v.y * 3, 4);
    const brow = Math.max(0, 1 - Math.abs(v.y - 0.18) * 7) * (v.z > 0 ? 0.08 : 0);
    v.multiplyScalar(0.9 + n * 0.2 + brow);
    sp.setXYZ(i, v.x, v.y * 1.18, v.z);
  }
  skull.computeVertexNormals();
  const head = new THREE.Group();
  head.position.y = 4.1;
  head.add(mesh(skull, skin));
  group.add(head);

  const eyes: THREE.Object3D[] = [];
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x221500, emissive: 0xffb347, emissiveIntensity: 3 });
  const black = new THREE.MeshBasicMaterial({ color: 0 });
  for (const [x, y, z, s] of [
    [-0.25, 0.03, 0.62, 0.11], [0.25, 0.03, 0.62, 0.11], [0, 0.4, 0.63, 0.085],
    [-0.47, 0.25, 0.47, 0.05], [0.47, 0.25, 0.47, 0.05],
  ]) {
    const eye = mesh(new THREE.SphereGeometry(s, 20, 16), eyeMat, false);
    eye.position.set(x, y, z);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(s * 0.5, 10, 10), black);
    pupil.scale.set(0.35, 1.5, 0.5);
    pupil.position.z = s * 0.85;
    eye.add(pupil);
    const lid = mesh(new THREE.TorusGeometry(s * 1.05, s * 0.3, 8, 24), skin);
    lid.position.copy(eye.position);
    head.add(eye, lid);
    eyes.push(eye);
  }

  const tentacles: { joints: THREE.Group[]; phase: number; curl: number }[] = [];
  const tentacle = (parent: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler, n: number, rad: number, len: number) => {
    const root = new THREE.Group();
    root.position.copy(pos);
    root.rotation.copy(rot);
    parent.add(root);
    let cur = root;
    const joints: THREE.Group[] = [];
    for (let i = 0; i < n; i++) {
      const a = rad * (1 - (i / n) * 0.85);
      const b = rad * (1 - ((i + 1) / n) * 0.85);
      const seg = mesh(new THREE.CylinderGeometry(a, b, len, 10, 1, true), skin);
      seg.position.y = -len / 2;
      cur.add(seg, mesh(new THREE.SphereGeometry(a, 10, 8), skin));
      const next = new THREE.Group();
      next.position.y = -len;
      cur.add(next);
      joints.push(next);
      cur = next;
    }
    tentacles.push({ joints, phase: r() * 6.28, curl: 0.05 + r() * 0.09 });
  };
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 0.085;
    tentacle(head, new V3(x, -0.3 - (i % 2) * 0.08, 0.56 - Math.abs(x) * 0.5),
      new THREE.Euler(-0.35, 0, x * 0.7), 11, 0.09 - Math.abs(x) * 0.04, 0.14 + r() * 0.05);
  }
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.85, 3.05, 0);
    const curve = new THREE.CatmullRomCurve3([
      new V3(0, 0, 0), new V3(s * 0.55, -0.5, 0.15), new V3(s * 0.6, -0.9, 0.75), new V3(s * 0.35, -0.85, 1.25),
    ]);
    arm.add(mesh(new THREE.TubeGeometry(curve, 32, 0.19, 14), robe));
    const hand = new THREE.Group();
    hand.position.copy(curve.getPoint(1));
    hand.add(mesh(new THREE.SphereGeometry(0.16, 16, 12), skin));
    for (let f = 0; f < 4; f++)
      tentacle(hand, new V3((f - 1.5) * 0.075, 0, 0.08), new THREE.Euler(-1.7, 0, (f - 1.5) * 0.25), 6, 0.045, 0.085);
    arm.add(hand);
    arms.push(arm);
    group.add(arm);
  }
  const antler = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, len);
    const m = mesh(new THREE.CylinderGeometry(rad * 0.6, rad, len, 7), bone);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
    head.add(m);
    if (depth > 0)
      for (let i = 0; i < 2; i++) {
        const d = dir.clone().add(new V3((r() - 0.5) * 1.4, r() * 0.8, (r() - 0.5) * 0.9)).normalize();
        antler(to, d, len * 0.78, rad * 0.6, depth - 1);
      }
  };
  for (const s of [-1, 1]) antler(new V3(s * 0.35, 0.55, 0), new V3(s * 0.6, 0.8, -0.1).normalize(), 0.5, 0.1, 3);

  const halo = new THREE.Group();
  halo.position.set(0, 4.3, -0.7);
  const haloMat = new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffc46b, emissiveIntensity: 1.6 });
  for (const [rad, tube] of [[1.45, 0.018], [1.75, 0.008]]) halo.add(new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 8, 128), haloMat));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), haloMat);
    m.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0);
    m.scale.set(0.6, 2.2, 0.6);
    m.rotation.z = a - Math.PI / 2;
    halo.add(m);
  }
  group.add(halo);
  const light = new THREE.PointLight(0xffb45a, 2.2, 8, 2);
  light.position.set(0, 4.1, 1.3);
  group.add(light);

  return {
    group,
    eyes,
    animate(t) {
      for (const tn of tentacles)
        tn.joints.forEach((j, i) => {
          j.rotation.x = Math.sin(t * 1.4 + tn.phase - i * 0.55) * tn.curl * 1.6 + 0.03;
          j.rotation.z = Math.cos(t * 1.1 + tn.phase - i * 0.45) * tn.curl;
        });
      halo.rotation.z = t * 0.12;
      head.rotation.y = Math.sin(t * 0.4) * 0.12;
      head.rotation.z = Math.sin(t * 0.27) * 0.05;
      arms.forEach((a, i) => (a.rotation.x = Math.sin(t * 0.8 + i * 2) * 0.06));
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
