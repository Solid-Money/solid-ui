/** What the landing page's animations use of Reanimated, on the browser's own frames. */
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { toCss, View } from './react-native';

type Ease = (t: number) => number;
interface Animation {
  to: number;
  duration: number;
  easing: Ease;
  repeat?: boolean;
}

const watchers = new Set<() => void>();
let frame = 0;
const tick = () => {
  watchers.forEach(draw => draw());
  frame = watchers.size ? requestAnimationFrame(tick) : 0;
};
const watch = (draw: () => void) => {
  watchers.add(draw);
  frame ||= requestAnimationFrame(tick);
  return () => void watchers.delete(draw);
};

class SharedValue {
  private from: number;
  private startedAt = 0;
  private running: Animation | null = null;
  constructor(value: number) {
    this.from = value;
  }
  get value(): number {
    if (!this.running) return this.from;
    const { to, duration, easing, repeat } = this.running;
    const turns = (performance.now() - this.startedAt) / duration;
    if (turns >= 1 && !repeat) {
      this.running = null;
      return (this.from = to);
    }
    return this.from + (to - this.from) * easing(turns % 1);
  }
  set value(next: number | Animation) {
    this.from = typeof next === 'number' ? next : this.value;
    this.running = typeof next === 'number' ? null : next;
    this.startedAt = typeof next === 'number' ? 0 : performance.now();
  }
  stop() {
    this.from = this.value;
    this.running = null;
  }
}

export const useSharedValue = (value: number) => useState(() => new SharedValue(value))[0];
export const cancelAnimation = (value: SharedValue) => value.stop();
export const withTiming = (
  to: number,
  { duration = 300, easing = Easing.linear }: Partial<Animation> = {},
): Animation => ({ to, duration, easing });
export const withRepeat = (animation: Animation): Animation => ({ ...animation, repeat: true });

/** Only a skeleton's pulse, which the web version doesn't draw. */
export const withSequence = (...animations: Animation[]): Animation => animations[0];

export const useReducedMotion = () =>
  useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )[0];

type Animated = () => Record<string, unknown>;
export const useAnimatedStyle = (style: Animated): Animated => style;

const AnimatedView = ({
  style,
  children,
  ...props
}: {
  style?: unknown;
  children?: ReactNode;
  className?: string;
}) => {
  const styles = ([style] as unknown[]).flat(Infinity);
  const still = styles.filter(part => typeof part !== 'function');
  const moving = styles.filter(part => typeof part === 'function') as Animated[];
  const node = useRef<HTMLElement>(null);
  const latest = useRef(moving);
  useEffect(() => {
    latest.current = moving;
  });
  useEffect(
    () =>
      watch(() => {
        if (node.current) {
          Object.assign(node.current.style, toCss(latest.current.map(style => style())));
        }
      }),
    [],
  );
  return (
    <View ref={node} {...props} style={[...still, ...moving.map(style => style())] as never}>
      {children}
    </View>
  );
};
export default { View: AnimatedView };

export const Extrapolation = { CLAMP: 'clamp' };
/** Between evenly or unevenly spaced samples, held at both ends. */
export const interpolate = (value: number, input: number[], output: number[]) => {
  const after = input.findIndex(point => point >= value);
  if (after === 0) return output[0];
  if (after === -1) return output[output.length - 1];
  const share = (value - input[after - 1]) / (input[after] - input[after - 1]);
  return output[after - 1] + (output[after] - output[after - 1]) * share;
};

/** CSS's cubic-bezier: find the curve's `t` for this x, then its y. */
const bezier = (x1: number, y1: number, x2: number, y2: number): Ease => {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return x => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 20; step++) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, (low + high) / 2);
  };
};
export const Easing = {
  linear: (t: number) => t,
  bezier: (x1: number, y1: number, x2: number, y2: number) => ({
    factory: () => bezier(x1, y1, x2, y2),
  }),
};
