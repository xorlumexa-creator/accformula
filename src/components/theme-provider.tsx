import * as React from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

type ThemeProviderProps = React.ComponentProps<typeof NextThemesProvider>;

/**
 * Thin wrapper around next-themes. It toggles the `dark` class on <html>,
 * which is what Tailwind's `darkMode: ["class"]` and the CSS variables in index.css listen to.
 */
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
