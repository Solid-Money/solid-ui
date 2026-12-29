/** The Expo pieces the landing page uses. Going to any other route is a page load: the app is there. */
import { type AnchorHTMLAttributes, cloneElement, isValidElement, type ReactNode } from 'react';

import { leave } from '@/web/ai-landing/leave';

import { toCss } from './react-native';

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

export const router = {
  push: (href: string) => void leave(href),
  replace: (href: string) => void leave(href, true),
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
  asChild,
  children,
  href,
  className,
  accessibilityLabel,
  target,
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  accessibilityLabel?: string;
  asChild?: boolean;
}) =>
  // The child is the link then: one thing to focus, that Enter opens.
  asChild && isValidElement<Record<string, unknown>>(children) ? (
    cloneElement(children, { href, target })
  ) : (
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

export const setStringAsync = async (text: string) => {
  await navigator.clipboard.writeText(text);
  return true;
};
export const openBrowserAsync = async (url: string) => window.location.assign(url);

/** `expo-router/head`: the page's own HTML has the title. */
const Head = () => null;
export default Head;
