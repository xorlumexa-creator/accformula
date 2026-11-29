import { useEffect, useId, useState } from 'react';
import logoDark from '@/assets/dynaxor-logo-dark.png';
import logoLight from '@/assets/dynaxor-logo-light.png';
import markDark from '@/assets/dynaxor-mark-dark.png';
import markLight from '@/assets/dynaxor-mark-light.png';
import { cn } from '@/lib/utils';
import { GEAR, type GearSpec } from '@/components/logoGearData';

/** Seconds for one full turn of the gear. Higher = slower. */
const GEAR_SECONDS_PER_TURN = 40;

interface LogoProps {
  /** `full` = mark + wordmark + tagline, `mark` = the raptor-and-gear icon only */
  variant?: 'full' | 'mark';
  /** Size it with a height class, e.g. `h-12`. Width follows the artwork. */
  className?: string;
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
 * The half-hidden gear from the logo, redrawn as a vector ring-gear that turns slowly.
 * It sits BEHIND the logo PNG (which has the gear cut out) and is only visible through the same
 * window the original artwork showed it in, so it looks like the gear turning inside the raptor's claw.
 */
function SpinningGear({ spec, variant }: { spec: GearSpec; variant: 'full' | 'mark' }) {
  const uid = useId().replace(/:/g, '');
  const reduceMotion = usePrefersReducedMotion();
  const { cx, cy, gradient: g } = spec;
  const viewBox =
    variant === 'full'
      ? `0 0 ${spec.full.width} ${spec.full.height}`
      : `${spec.mark.x} ${spec.mark.y} ${spec.mark.width} ${spec.mark.height}`;
  const dur = `${GEAR_SECONDS_PER_TURN}s`;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={viewBox}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <clipPath id={`${uid}-window`}>
          <path d={spec.clip} />
        </clipPath>
        {/* The light source stays put while the gear turns: the gradient counter-rotates. */}
        <linearGradient id={`${uid}-fill`} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
          <stop offset="0" stopColor={g.from} />
          <stop offset="0.5" stopColor={g.mid} />
          <stop offset="1" stopColor={g.to} />
          {!reduceMotion && (
            <animateTransform
              attributeName="gradientTransform"
              type="rotate"
              from={`360 ${cx} ${cy}`}
              to={`0 ${cx} ${cy}`}
              dur={dur}
              repeatCount="indefinite"
            />
          )}
        </linearGradient>
      </defs>
      <g clipPath={`url(#${uid}-window)`}>
        <path d={spec.d} fillRule="evenodd" fill={`url(#${uid}-fill)`}>
          {!reduceMotion && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              from={`0 ${cx} ${cy}`}
              to={`360 ${cx} ${cy}`}
              dur={dur}
              repeatCount="indefinite"
            />
          )}
        </path>
      </g>
    </svg>
  );
}

interface ThemedLogoProps {
  theme: 'light' | 'dark';
  variant: 'full' | 'mark';
  className?: string;
}

function ThemedLogo({ theme, variant, className }: ThemedLogoProps) {
  const spec = GEAR[theme];
  const src =
    variant === 'full'
      ? theme === 'light' ? logoLight : logoDark
      : theme === 'light' ? markLight : markDark;
  const size = variant === 'full' ? spec.full : { width: spec.mark.width, height: spec.mark.height };

  return (
    <span
      className={cn(
        'relative',
        theme === 'light' ? 'inline-flex dark:hidden' : 'hidden dark:inline-flex',
        className,
      )}
    >
      <SpinningGear spec={spec} variant={variant} />
      <img
        src={src}
        alt="Dynaxor"
        width={size.width}
        height={size.height}
        className="relative block h-full w-auto select-none"
        draggable={false}
      />
    </span>
  );
}

/**
 * Light mode -> the ink/orange logo (right image)
 * Dark mode  -> the silver/red logo (left image)
 *
 * Both are rendered and the `dark:` variant shows the right one, so the swap is instant
 * and never flashes the wrong logo on load. The gear turns in both.
 */
export default function Logo({ variant = 'full', className }: LogoProps) {
  return (
    <>
      <ThemedLogo theme="light" variant={variant} className={className} />
      <ThemedLogo theme="dark" variant={variant} className={className} />
    </>
  );
}
