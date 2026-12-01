import Logo from '@/components/Logo';
import { cn } from '@/lib/utils';

interface LoadingScreenProps {
  /** Short line under the logo, e.g. "Opening your workspace" */
  message?: string;
  /** `true` covers the whole viewport (app start, sign-in). `false` fills the content area. */
  fullScreen?: boolean;
  className?: string;
}

/**
 * Every loading state in Dynaxor uses this: the logo zooms in, then breathes while the gear spins fast
 * and soft rings pulse out behind it.
 */
export default function LoadingScreen({ message = 'Loading', fullScreen = true, className }: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden',
        fullScreen ? 'min-h-screen' : 'min-h-[60vh]',
        className,
      )}
    >
      {/* pulsing rings behind the logo (the keyframes only scale, so the ring box itself stays centred) */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-[75%]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="absolute inset-0 rounded-full border border-primary/40"
            style={{ animation: 'dx-ring 2.8s cubic-bezier(0.22,1,0.36,1) infinite', animationDelay: `${i * 0.9}s` }}
          />
        ))}
      </div>

      <div className="relative animate-zoom-in">
        <Logo className="h-36 sm:h-44" gearSeconds={2.6} />
      </div>

      <div className="relative mt-8 flex flex-col items-center gap-3">
        <div className="relative h-1 w-44 overflow-hidden rounded-full bg-border">
          <span className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-primary" style={{ animation: 'dx-shimmer 1.3s ease-in-out infinite' }} />
        </div>
        <p className="text-sm font-medium text-muted-foreground">
          {message}
          <span className="inline-flex w-5 justify-start">
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ animation: 'dx-dots 1.2s infinite', animationDelay: `${i * 0.2}s` }}>.</span>
            ))}
          </span>
        </p>
      </div>
    </div>
  );
}
