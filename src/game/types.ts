import type * as THREE from "three";
import type { Sound, Mood } from "./audio";

export type LevelName = Mood;
export type EndingId = "butterfly" | "god" | "wakeHuman" | "wakeButterfly" | "wakeGod";
export type Form = 0 | 1 | 2 | 3; // 0 — no switching, 1 butterfly, 2 human, 3 god

export interface Hud {
  chapter: string;
  title: string;
  objective: string;
  counter: string;
  timer: number | null;
  prompt: string;
  subtitle: string;
  eyes: number;
  ending: EndingId | null;
  form: Form;
  paused: boolean;
}

export const emptyHud: Hud = {
  chapter: "", title: "", objective: "", counter: "", timer: null,
  prompt: "", subtitle: "", eyes: 0, ending: null, form: 0, paused: false,
};

export interface Input {
  x: number;
  y: number;
  up: boolean;
  down: boolean;
  boost: boolean;
  lookX: number;
  lookY: number;
}

export interface Level {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  bloom: { strength: number; radius: number; threshold: number };
  exposure: number;
  dreamy: number;
  /** direction towards the light source for god rays */
  sun?: THREE.Vector3;
  rays?: number;
  interact(): void;
  update(dt: number, t: number, input: Input): void;
  setForm?(f: Form): void;
  dispose?(): void;
}

export interface Ctx {
  sound: Sound;
  renderer: THREE.WebGLRenderer;
  lowSpec: boolean;
  visits: Record<LevelName, number>;
  hud(patch: Partial<Hud>): void;
  say(text: string, seconds?: number): void;
  goto(level: LevelName): void;
  end(ending: EndingId): void;
}
