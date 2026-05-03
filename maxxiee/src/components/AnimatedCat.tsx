import { useEffect, useState } from "react";

/**
 * Animated cat face — eyes follow a moving target, blinks periodically,
 * ears twitch, whiskers shimmer, and the tail sways.
 */
export const AnimatedCat = () => {
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);

  // Wander the gaze around at random intervals
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wander = () => {
      setLook({
        x: (Math.random() - 0.5) * 6,
        y: (Math.random() - 0.5) * 4,
      });
      timer = setTimeout(wander, 1200 + Math.random() * 1800);
    };
    wander();
    return () => clearTimeout(timer);
  }, []);

  // Blink loop
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setBlink(true);
      setTimeout(() => setBlink(false), 140);
      timer = setTimeout(tick, 2400 + Math.random() * 2200);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  return (
    <svg
      viewBox="0 0 240 260"
      className="h-72 w-72 drop-shadow-[0_0_40px_hsl(var(--orb-glow)/0.25)]"
      role="img"
      aria-label="Animated cat"
    >
      <defs>
        <radialGradient id="furGradient" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="hsl(var(--orb-tint-warm))" stopOpacity="1" />
          <stop offset="60%" stopColor="hsl(0 0% 96%)" stopOpacity="1" />
          <stop offset="100%" stopColor="hsl(220 20% 70%)" stopOpacity="1" />
        </radialGradient>
        <radialGradient id="eyeGradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="hsl(var(--orb-glow))" />
          <stop offset="100%" stopColor="hsl(220 90% 30%)" />
        </radialGradient>
      </defs>

      {/* Tail — sways */}
      <g className="origin-[140px_220px] animate-cat-tail">
        <path
          d="M140 215 Q175 200 195 170 Q210 145 200 120"
          stroke="url(#furGradient)"
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Body */}
      <ellipse cx="120" cy="200" rx="70" ry="40" fill="url(#furGradient)" />

      {/* Head group */}
      <g className="origin-[120px_120px] animate-cat-head">
        {/* Ears with twitch */}
        <g className="origin-[80px_75px] animate-ear-left">
          <path d="M70 90 L60 40 L100 70 Z" fill="url(#furGradient)" />
          <path d="M75 80 L70 55 L92 70 Z" fill="hsl(350 60% 80%)" opacity="0.7" />
        </g>
        <g className="origin-[160px_75px] animate-ear-right">
          <path d="M170 90 L180 40 L140 70 Z" fill="url(#furGradient)" />
          <path d="M165 80 L170 55 L148 70 Z" fill="hsl(350 60% 80%)" opacity="0.7" />
        </g>

        {/* Face */}
        <ellipse cx="120" cy="120" rx="65" ry="58" fill="url(#furGradient)" />

        {/* Eyes */}
        <g>
          {/* Left eye */}
          <ellipse cx="95" cy="118" rx="11" ry={blink ? 0.8 : 13} fill="white" />
          {!blink && (
            <>
              <circle cx={95 + look.x} cy={118 + look.y} r="8" fill="url(#eyeGradient)" />
              <circle cx={95 + look.x} cy={118 + look.y} r="4" fill="hsl(222 80% 8%)" />
              <circle cx={93 + look.x} cy={116 + look.y} r="1.6" fill="white" />
            </>
          )}

          {/* Right eye */}
          <ellipse cx="145" cy="118" rx="11" ry={blink ? 0.8 : 13} fill="white" />
          {!blink && (
            <>
              <circle cx={145 + look.x} cy={118 + look.y} r="8" fill="url(#eyeGradient)" />
              <circle cx={145 + look.x} cy={118 + look.y} r="4" fill="hsl(222 80% 8%)" />
              <circle cx={143 + look.x} cy={116 + look.y} r="1.6" fill="white" />
            </>
          )}
        </g>

        {/* Nose */}
        <path
          d="M115 142 L125 142 L120 150 Z"
          fill="hsl(350 70% 65%)"
        />

        {/* Mouth */}
        <path
          d="M120 150 Q120 158 112 158 M120 150 Q120 158 128 158"
          stroke="hsl(222 30% 20%)"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />

        {/* Whiskers */}
        <g stroke="hsl(0 0% 90%)" strokeWidth="1" strokeLinecap="round" className="animate-whiskers origin-[120px_150px]">
          <line x1="80" y1="148" x2="55" y2="142" />
          <line x1="80" y1="155" x2="52" y2="158" />
          <line x1="80" y1="162" x2="55" y2="172" />
          <line x1="160" y1="148" x2="185" y2="142" />
          <line x1="160" y1="155" x2="188" y2="158" />
          <line x1="160" y1="162" x2="185" y2="172" />
        </g>
      </g>
    </svg>
  );
};
