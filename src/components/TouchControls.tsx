import { useEffect, useState, type PointerEvent } from "react";
import type { Engine } from "../game/engine";

export default function TouchControls({ game, prompt }: { game: Engine; prompt: string }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    game.stick = { x, y: -y };
    setKnob({ x, y });
  };
  const stop = () => {
    game.stick = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
  };
  useEffect(
    () => () => {
      game.stick = { x: 0, y: 0 };
      game.touch = { up: false, down: false };
    },
    [game],
  );
  const hold = (k: "up" | "down") => ({
    onPointerDown: () => (game.touch[k] = true),
    onPointerUp: () => (game.touch[k] = false),
    onPointerLeave: () => (game.touch[k] = false),
    onPointerCancel: () => (game.touch[k] = false),
  });
  const btn = "h-14 w-14 rounded-full border border-white/30 bg-black/35 text-xl backdrop-blur active:bg-white/25 touch-none";
  return (
    <>
      <div
        className="absolute bottom-6 left-5 h-32 w-32 touch-none rounded-full border border-white/25 bg-black/25"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        <div
          className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/40"
          style={{ transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))` }}
        />
      </div>
      <div className="absolute bottom-6 right-4 flex items-end gap-3">
        <button className={`${btn} ${prompt ? "!border-amber-200 !bg-amber-300/30 animate-pulse" : ""}`} onClick={() => game.interact()}>
          ✋
        </button>
        <div className="flex flex-col gap-3">
          <button className={btn} {...hold("up")}>▲</button>
          <button className={btn} {...hold("down")}>▼</button>
        </div>
      </div>
    </>
  );
}
