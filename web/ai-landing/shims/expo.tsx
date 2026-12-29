/** The Expo pieces the landing page uses. Going to any other route is a page load: the app is there. */
import { toCss } from './react-native';

import type { AnchorHTMLAttributes, ReactNode } from 'react';

const sourceOf = (source: any): string | undefined =>
  typeof source === 'string' ? source : source?.uri;

export const Image = ({ source, style, contentFit, onError, className }: any) => (
  <img
    src={sourceOf(source)}
    alt=""
    decoding="async"
    draggable={false}
    onError={onError}
    className={className}
    style={{ flexShrink: 0, objectFit: contentFit ?? 'cover', ...toCss(style) }}
  />
);

export const LinearGradient = ({
  colors,
  locations,
  start = { x: 0.5, y: 0 },
  end = { x: 0.5, y: 1 },
  style,
  pointerEvents,
}: any) => {
  const angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI + 90;
  const stops = colors.map(
    (color: string, index: number) =>
      `${color} ${(locations?.[index] ?? index / (colors.length - 1)) * 100}%`,
  );
  return (
    <div
      style={{
        ...toCss([style, { pointerEvents }]),
        backgroundImage: `linear-gradient(${angle}deg, ${stops.join(', ')})`,
      }}
    />
  );
};

const leave = (href: string) => window.location.assign(href);
export const router = {
  push: leave,
  replace: (href: string) => window.location.replace(href),
  back: () => window.history.back(),
  canGoBack: () => false,
};
export const useRouter = () => router;
export const useLocalSearchParams = () =>
  typeof window === 'undefined'
    ? {}
    : Object.fromEntries(new URLSearchParams(window.location.search));
export const Redirect = () => null;
export const Link = ({
  children,
  href,
  className,
  accessibilityLabel,
  target,
}: AnchorHTMLAttributes<HTMLAnchorElement> & { accessibilityLabel?: string }) => (
  <a
    href={href}
    target={target}
    rel="noopener"
    aria-label={accessibilityLabel}
    className={`rn-text ${className ?? ''}`}
  >
    {children}
  </a>
);

export const SafeAreaView = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => <div className={`rn-view ${className ?? ''}`}>{children}</div>;
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });

export const setStringAsync = (text: string) => navigator.clipboard.writeText(text);
export const openBrowserAsync = async (url: string) => leave(url);

/** `expo-router/head`: the page's own HTML has the title. */
const Head = () => null;
export default Head;
