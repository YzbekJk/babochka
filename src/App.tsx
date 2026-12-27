import { useEffect, useRef, useState, type ReactNode } from "react";
import { Engine } from "./game/engine";
import { emptyHud, type EndingId, type Form, type Hud, type LevelName } from "./game/types";
import TouchControls from "./components/TouchControls";

const ENDINGS: Record<EndingId, { name: string; text: string; hint: string }> = {
  butterfly: {
    name: "Сон о бабочке",
    text: "Бог уснул, создав семь миров. Ему снится бабочка, которой снится он. Где-то между ними ворочается человек и не знает, кто из троих настоящий.",
    hint: "Ляг в кровать вовремя",
  },
  god: {
    name: "Колыбельная для Бога",
    text: "Ты не смог уснуть сам — и за тобой пришли. Вы летали на бабочке, пока Старый Бог не задремал у тебя на плече. Не шевелись: пока он спит, мир существует.",
    hint: "Не ложись спать",
  },
  wakeHuman: {
    name: "Будильник",
    text: "07:00. Подушка мокрая, на подоконнике сидит синяя бабочка. Ты долго смотришь на неё и никак не можешь вспомнить, почему хочется извиниться.",
    hint: "Зеркало: разбуди человека",
  },
  wakeButterfly: {
    name: "Один день",
    text: "Бабочка взлетает к луне. У неё есть только сегодня — и этого хватает, чтобы вместить всех богов и всех спящих. Они машут ей из прошлого.",
    hint: "Зеркало: разбуди бабочку",
  },
  wakeGod: {
    name: "Пробуждение древнего",
    text: "Он открывает все глаза — и ничего не исчезает. «Оказывается, вы мне не только снились», — говорит Старый Бог и впервые за вечность ставит чайник.",
    hint: "Зеркало: разбуди Старого Бога",
  },
};
const ENDING_IDS = Object.keys(ENDINGS) as EndingId[];

function Epilogue() {
  return (
    <div className="mt-6 max-w-xl rounded-2xl border border-amber-200/50 bg-amber-200/10 p-5">
      <div className="text-2xl italic text-amber-100">Все сны собраны</div>
      <p className="mt-2 leading-relaxed text-stone-300">
        Бабочка, человек и Старый Бог наконец сидят на одной кровати и спорят, кто кому приснился. Никто не выигрывает.
        Бог гасит лампу, бабочка садится тебе на нос. «Спи, — говорят они вдвоём. — Утром полетаем».
      </p>
    </div>
  );
}

const CHAPTERS: { id: LevelName; icon: string; name: string; sub: string }[] = [
  { id: "room", icon: "🛏️", name: "Явь", sub: "спальня, начало" },
  { id: "meadow", icon: "🌸", name: "Бабочка", sub: "луг и лотос" },
  { id: "cosmos", icon: "🪐", name: "Старый Бог", sub: "семь миров" },
  { id: "flight", icon: "🌙", name: "Полёт", sub: "сквозь кольца" },
  { id: "mirror", icon: "🪞", name: "Три отражения", sub: "новая глава" },
];

const SAVE = "butterfly-dream-endings";
const loadSave = (): EndingId[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is EndingId => ENDING_IDS.includes(x)) : [];
  } catch {
    return [];
  }
};

function Pill({ children, onClick, className = "" }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={`rounded-full border border-amber-200/60 bg-amber-100/10 px-8 py-2.5 text-lg text-amber-100 transition hover:bg-amber-100/25 hover:scale-105 ${className}`}
    >
      {children}
    </button>
  );
}

export default function App() {
  const mount = useRef<HTMLDivElement>(null);
  const game = useRef<Engine | null>(null);
  const [hud, setHud] = useState<Hud>(emptyHud);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voice, setVoice] = useState(false);
  const [found, setFound] = useState<EndingId[]>(loadSave);
  const [failed, setFailed] = useState(false);
  const [touch] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);

  useEffect(() => {
    try {
      game.current = new Engine(mount.current!, setHud);
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
    return () => {
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => {
    const e = hud.ending;
    if (!e) return;
    setFound((list) => {
      if (list.includes(e)) return list;
      const next = [...list, e];
      try {
        localStorage.setItem(SAVE, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, [hud.ending]);

  const play = (level: LevelName) => {
    setStarted(true);
    setTimeout(() => game.current?.start(level), 60);
  };
  const menu = () => {
    game.current?.quit();
    setStarted(false);
  };
  const toggleMute = () => {
    game.current?.sound.setMuted(!muted);
    setMuted(!muted);
  };
  const toggleVoice = () => {
    if (game.current) game.current.sound.voice = !voice;
    if (voice) window.speechSynthesis?.cancel();
    setVoice(!voice);
  };

  const playing = started && !hud.ending;
  const shadow = "[text-shadow:0_2px_10px_rgba(0,0,0,.95)]";

  return (
    <div className="fixed inset-0 overflow-hidden bg-black font-serif text-stone-100 select-none">
      <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {started && (
        <>
          {["top-0", "bottom-0"].map((side) => (
            <div
              key={side}
              className={`pointer-events-none absolute inset-x-0 ${side} bg-black`}
              style={{ height: `${hud.eyes * 52}%`, boxShadow: hud.eyes > 0 ? "0 0 80px 60px black" : "none" }}
            />
          ))}
        </>
      )}
      {started && !hud.chapter && !hud.ending && (
        <div className="absolute inset-0 grid animate-pulse place-items-center text-xl italic text-stone-400">Сон сгущается…</div>
      )}

      {playing && hud.chapter && (
        <>
          <div className={`pointer-events-none absolute left-4 top-4 max-w-[66%] sm:left-6 sm:top-5 sm:max-w-sm ${shadow}`}>
            <div className="text-[11px] uppercase tracking-[0.35em] text-amber-200/80">{hud.chapter}</div>
            <div className="text-xl italic sm:text-3xl">{hud.title}</div>
            <div className="mt-1 text-sm text-stone-200/90">{hud.objective}</div>
            {hud.counter && <div className="mt-2 text-lg text-amber-200">✦ {hud.counter}</div>}
          </div>

          {hud.timer !== null && (
            <div className={`pointer-events-none absolute left-1/2 top-40 -translate-x-1/2 text-center sm:top-5 ${shadow}`}>
              <div className="text-[10px] uppercase tracking-[0.3em] text-stone-300">Старый Бог придёт через</div>
              <div className={`text-4xl tabular-nums ${hud.timer <= 11 ? "animate-pulse text-red-400" : ""}`}>{hud.timer}</div>
            </div>
          )}

          {hud.form > 0 && (
            <div className="absolute right-3 top-20 z-10 flex flex-col gap-2">
              {(["🦋", "🧍", "🐙"] as const).map((icon, i) => (
                <button
                  key={icon}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    game.current?.setForm((i + 1) as Form);
                  }}
                  className={`relative h-12 w-12 rounded-full border text-2xl backdrop-blur transition ${hud.form === i + 1 ? "scale-110 border-amber-200 bg-amber-200/25" : "border-white/20 bg-black/40 hover:bg-white/10"}`}
                >
                  {icon}
                  {!touch && <span className="absolute -left-4 top-3 font-sans text-xs text-stone-300">{i + 1}</span>}
                </button>
              ))}
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-44 flex flex-col items-center gap-3 px-4 text-center sm:bottom-24">
            {hud.subtitle && (
              <p className="max-w-2xl text-lg italic leading-snug [text-shadow:0_2px_12px_black,0_0_4px_black] sm:text-2xl">{hud.subtitle}</p>
            )}
            {hud.prompt && !touch && (
              <div className="rounded-full border border-amber-200/50 bg-black/50 px-5 py-1.5 text-amber-100 backdrop-blur">{hud.prompt}</div>
            )}
          </div>

          {!touch ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center font-sans text-xs text-stone-300/70 [text-shadow:0_1px_4px_black]">
              WASD / стрелки — движение · мышь с зажатой кнопкой — обзор · Пробел / Q — вверх и вниз · Shift — быстрее · E — действие · Esc — пауза
            </div>
          ) : (
            game.current && <TouchControls game={game.current} prompt={hud.prompt} />
          )}
        </>
      )}

      {started && (
        <div className="absolute right-3 top-3 z-30 flex gap-2 font-sans text-sm">
          {[
            { label: muted ? "🔇" : "🔊", title: "Звук", on: toggleMute },
            { label: voice ? "🗣️" : "🤐", title: "Озвучка текста", on: toggleVoice },
            ...(playing ? [{ label: "⏸", title: "Пауза", on: () => game.current?.setPaused(!hud.paused) }] : []),
          ].map((b) => (
            <button
              key={b.title}
              title={b.title}
              onMouseDown={(e) => e.preventDefault()}
              onClick={b.on}
              className="rounded-full border border-white/20 bg-black/40 px-3 py-1.5 backdrop-blur hover:bg-white/10"
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      {playing && hud.paused && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/65 backdrop-blur-sm">
          <h2 className="mb-2 text-4xl italic">Дремота</h2>
          <Pill onClick={() => game.current?.setPaused(false)}>Продолжить сон</Pill>
          <Pill onClick={menu}>В начало</Pill>
        </div>
      )}

      {!started && (
        <div className="absolute inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_30%,#2b1b52_0%,#0b0716_55%,#000_100%)]">
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-5 py-10 text-center">
            <div className="animate-pulse text-6xl">🦋</div>
            <h1 className="mt-3 bg-gradient-to-r from-sky-300 via-violet-300 to-amber-200 bg-clip-text py-1 text-4xl italic text-transparent sm:text-6xl">
              Кому снится бабочка
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-stone-300">
              Тебе снится, что ты бабочка. Бабочке снится, что она Старый Бог.
              <br />
              Но если тебе <em>не</em> снится бабочка — Старый Бог придёт с ней сам, уложит тебя спать, и вы полетите.
            </p>

            {failed ? (
              <p className="mt-8 text-red-400">Не удалось запустить 3D: в браузере недоступен WebGL.</p>
            ) : (
              <Pill className="mt-7 !px-10 !text-xl" onClick={() => play("room")}>
                Закрыть глаза
              </Pill>
            )}

            <div className="mt-8 text-[11px] uppercase tracking-[0.35em] text-amber-200/60">Или провалиться сразу в сон</div>
            <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:grid-cols-5">
              {CHAPTERS.map((c) => (
                <button
                  key={c.id}
                  disabled={failed}
                  onClick={() => play(c.id)}
                  className={`rounded-xl border p-3 transition hover:-translate-y-0.5 hover:bg-white/10 ${c.id === "mirror" ? "col-span-2 border-violet-300/60 bg-violet-400/15 sm:col-span-1" : "border-white/10 bg-white/5"}`}
                >
                  <div className="text-2xl">{c.icon}</div>
                  <div className="mt-1 text-sm">{c.name}</div>
                  <div className="font-sans text-[11px] text-stone-400">{c.sub}</div>
                </button>
              ))}
            </div>

            <div className="mt-8 text-[11px] uppercase tracking-[0.35em] text-amber-200/60">
              Дневник снов · {found.length} / {ENDING_IDS.length}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2 font-sans text-xs">
              {ENDING_IDS.map((id) => (
                <span
                  key={id}
                  className={`rounded-full border px-3 py-1 ${found.includes(id) ? "border-amber-200/60 bg-amber-200/10 text-amber-100" : "border-white/10 text-stone-500"}`}
                >
                  {found.includes(id) ? `✦ ${ENDINGS[id].name}` : `??? — ${ENDINGS[id].hint}`}
                </span>
              ))}
            </div>
            {found.length === ENDING_IDS.length && <Epilogue />}
            <p className="mt-5 font-sans text-xs text-stone-500">Лучше в наушниках и на компьютере</p>
          </div>
        </div>
      )}

      {hud.ending && (
        <div className="absolute inset-0 z-20 overflow-y-auto bg-black/80">
          <div className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
            <div className="text-xs uppercase tracking-[0.4em] text-amber-200/70">
              Концовка открыта · {found.length} из {ENDING_IDS.length}
            </div>
            <h2 className="mt-3 text-4xl italic sm:text-5xl">{ENDINGS[hud.ending].name}</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-300">{ENDINGS[hud.ending].text}</p>
            {(hud.ending === "butterfly" || hud.ending === "god") && (
              <p className="mt-5 text-sm text-violet-300">Где-то под закрытыми веками блеснуло озеро. В нём три отражения.</p>
            )}
            {found.length === ENDING_IDS.length && <Epilogue />}
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {(hud.ending === "butterfly" || hud.ending === "god") && (
                <Pill className="!border-violet-300 !bg-violet-400/25" onClick={() => game.current?.start("mirror")}>
                  Дальше: Три отражения
                </Pill>
              )}
              <Pill onClick={() => game.current?.start("room")}>Проснуться</Pill>
              <Pill onClick={menu}>Дневник снов</Pill>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
