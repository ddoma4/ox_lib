import { Kbd } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { fetchNui, useNuiEvent } from "../../nui";
import type { Difficulty } from "../../nui/schema";
import { createRound, isHit, pressedKey, TURN_MS, type Round } from "./game";

const SIZE = 160;
const R = 66;
const LENGTH = 2 * Math.PI * R;

export function SkillCheck() {
  const [game, setGame] = useState<{ rounds: Difficulty[]; index: number; inputs: string[] | undefined; round: Round } | null>(null);
  const needle = useRef<SVGLineElement>(null);

  useNuiEvent("startSkillCheck", ({ difficulty, inputs }) => {
    const rounds = Array.isArray(difficulty) ? difficulty : [difficulty];
    setGame({ rounds, inputs, index: 0, round: createRound(rounds[0]!, inputs) });
  });
  const end = (success: boolean) => { setGame(null); void fetchNui("skillCheckOver", success); };
  useNuiEvent("skillCheckCancel", () => { if (game) end(false); });

  useEffect(() => {
    if (!game) return;
    const { round, index, rounds, inputs } = game;
    const began = performance.now();
    const duration = TURN_MS / round.speed;
    const angle = () => ((performance.now() - began) / duration) * 360;
    let frame = 0;
    let over = false;
    const finish = (hit: boolean) => {
      if (over) return;
      over = true;
      if (hit && index < rounds.length - 1) setGame({ rounds, inputs, index: index + 1, round: createRound(rounds[index + 1]!, inputs) });
      else end(hit);
    };
    const draw = () => {
      needle.current?.setAttribute("transform", `rotate(${Math.min(angle(), 360)} ${SIZE / 2} ${SIZE / 2})`);
      frame = requestAnimationFrame(draw);
    };
    draw();
    // A timer, so that the check also ends when the page is not being drawn.
    const timeout = setTimeout(() => finish(false), duration);
    const allowed = inputs?.map((k) => k.toLowerCase());
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = pressedKey(e);
      // Keys that are not part of the check are ignored, when the script lists them.
      if (allowed && !allowed.includes(key)) return;
      finish(key === round.key && isHit(round, angle()));
    };
    window.addEventListener("keydown", onKey);
    return () => { over = true; cancelAnimationFrame(frame); clearTimeout(timeout); window.removeEventListener("keydown", onKey); };
  }, [game]);

  if (!game) return null;
  const { round, rounds, index } = game;
  const circle = { cx: SIZE / 2, cy: SIZE / 2, r: R, fill: "none" };
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
      <div className="relative grid place-items-center">
        <span className="ox-panel absolute size-28 rounded-full" />
        <svg width={SIZE} height={SIZE} className="relative" role="img" aria-label={`Press ${round.key.toUpperCase()} when the needle is in the marked area`}>
          <circle {...circle} className="stroke-overlay" strokeWidth="12" />
          <circle {...circle} className="stroke-accent" strokeWidth="12" strokeDasharray={`${(round.area / 360) * LENGTH} ${LENGTH}`} transform={`rotate(${round.start - 90} ${SIZE / 2} ${SIZE / 2})`} />
          <line ref={needle} x1={SIZE / 2} x2={SIZE / 2} y1={SIZE / 2 - R - 10} y2={SIZE / 2 - R + 10} className="stroke-danger" strokeWidth="4" strokeLinecap="round" />
        </svg>
        <div className="absolute flex flex-col items-center gap-2">
          <Kbd className="min-w-9 justify-center px-2 py-1 text-xl font-semibold">{round.key.toUpperCase()}</Kbd>
          {rounds.length > 1 && <span className="text-xs text-muted tabular-nums">{index + 1} / {rounds.length}</span>}
        </div>
      </div>
    </div>
  );
}
