import { useEffect, useId, useState } from 'react';
import logoDark from '@/assets/dynaxor-logo-dark.png';
import logoLight from '@/assets/dynaxor-logo-light.png';
import markDark from '@/assets/dynaxor-mark-dark.png';
import markLight from '@/assets/dynaxor-mark-light.png';
import { cn } from '@/lib/utils';
import { GEAR, type GearSpec } from '@/components/logoGearData';

interface LogoProps {
  /** `full` = mark + wordmark + tagline, `mark` = the raptor-and-gear icon only */
  variant?: 'full' | 'mark';
  /** Size it with a height class, e.g. `h-12`. Width follows the artwork. */
  className?: string;
  /** Seconds for one full turn of the gear. Lower = faster. */
  gearSeconds?: number;
  /** Extra "alive" touches: breathing, a glowing eye and a gear that pulses. */
  alive?: boolean;
}

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduce;
}

/**
 * The half-hidden gear from the logo, redrawn as a vector ring-gear.
 * It sits BEHIND the logo PNG (which has the gear cut out) and is only visible through the same
 * window the original artwork showed it in, so it looks like the gear turning inside the raptor's claw.
 *
 * The gear always turns (it is small, slow and part of the brand). Only the optional extras
 * (breathing / eye glow) stand down when the device asks for reduced motion.
 */
function SpinningGear({ spec, variant, seconds, alive }: { spec: GearSpec; variant: 'full' | 'mark'; seconds: number; alive: boolean }) {
  const uid = useId().replace(/:/g, '');
  const { cx, cy, gradient: g } = spec;
  const viewBox =
    variant === 'full'
      ? `0 0 ${spec.full.width} ${spec.full.height}`
      : `${spec.mark.x} ${spec.mark.y} ${spec.mark.width} ${spec.mark.height}`;
  const dur = `${seconds}s`;

  return (
    <svg aria-hidden="true" focusable="false" viewBox={viewBox} className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <clipPath id={`${uid}-window`}>
          <path d={spec.clip} />
        </clipPath>
        {/* The light source stays put while the gear turns: the gradient counter-rotates. */}
        <linearGradient id={`${uid}-fill`} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
          <stop offset="0" stopColor={g.from} />
          <stop offset="0.5" stopColor={g.mid} />
          <stop offset="1" stopColor={g.to} />
          <animateTransform attributeName="gradientTransform" type="rotate" from={`360 ${cx} ${cy}`} to={`0 ${cx} ${cy}`} dur={dur} repeatCount="indefinite" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${uid}-window)`}>
        <path d={spec.d} fillRule="evenodd" fill={`url(#${uid}-fill)`}>
          <animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${cy}`} to={`360 ${cx} ${cy}`} dur={dur} repeatCount="indefinite" />
          {alive && (
            <animate attributeName="opacity" values="1;0.82;1" dur="2.4s" repeatCount="indefinite" />
          )}
        </path>
      </g>
    </svg>
  );
}

/** A soft pulsing glow on the dragon's eye. Sits ABOVE the artwork. */
function EyeGlow({ spec, variant }: { spec: GearSpec; variant: 'full' | 'mark' }) {
  const uid = useId().replace(/:/g, '');
  const viewBox =
    variant === 'full'
      ? `0 0 ${spec.full.width} ${spec.full.height}`
      : `${spec.mark.x} ${spec.mark.y} ${spec.mark.width} ${spec.mark.height}`;
  return (
    <svg aria-hidden="true" focusable="false" viewBox={viewBox} className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <radialGradient id={`${uid}-eye`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={spec.eye.color} stopOpacity="0.9" />
          <stop offset="0.45" stopColor={spec.eye.color} stopOpacity="0.35" />
          <stop offset="1" stopColor={spec.eye.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={spec.eye.cx} cy={spec.eye.cy} rx="20" ry="11" fill={`url(#${uid}-eye)`} opacity="0.2">
        <animate attributeName="opacity" values="0.15;0.85;0.15" keyTimes="0;0.5;1" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="rx" values="14;24;14" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="ry" values="8;13;8" dur="3.2s" repeatCount="indefinite" />
      </ellipse>
    </svg>
  );
}

interface ThemedLogoProps {
  theme: 'light' | 'dark';
  variant: 'full' | 'mark';
  className?: string;
  gearSeconds: number;
  alive: boolean;
}

function ThemedLogo({ theme, variant, className, gearSeconds, alive }: ThemedLogoProps) {
  const reduceMotion = usePrefersReducedMotion();
  const spec = GEAR[theme];
  const src =
    variant === 'full'
      ? theme === 'light' ? logoLight : logoDark
      : theme === 'light' ? markLight : markDark;
  const size = variant === 'full' ? spec.full : { width: spec.mark.width, height: spec.mark.height };
  const living = alive && !reduceMotion;

  return (
    <span
      className={cn(
        'relative',
        theme === 'light' ? 'inline-flex dark:hidden' : 'hidden dark:inline-flex',
        living && 'animate-breathe',
        className,
      )}
    >
      <SpinningGear spec={spec} variant={variant} seconds={gearSeconds} alive={living} />
      <img
        src={src}
        alt="Dynaxor"
        width={size.width}
        height={size.height}
        className="relative block h-full w-auto select-none"
        draggable={false}
      />
      {living && <EyeGlow spec={spec} variant={variant} />}
    </span>
  );
}

/**
 * Light mode -> the ink/orange logo (right image)
 * Dark mode  -> the silver/red logo (left image)
 *
 * Both are rendered and the `dark:` variant shows the right one, so the swap is instant
 * and never flashes the wrong logo on load.
 */
export default function Logo({ variant = 'full', className, gearSeconds = 12, alive = true }: LogoProps) {
  return (
    <>
      <ThemedLogo theme="light" variant={variant} className={className} gearSeconds={gearSeconds} alive={alive} />
      <ThemedLogo theme="dark" variant={variant} className={className} gearSeconds={gearSeconds} alive={alive} />
    </>
  );
}
