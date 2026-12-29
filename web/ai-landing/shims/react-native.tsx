/**
 * The few React Native pieces the AI landing page draws with, as plain HTML.
 * Styling comes from the same Tailwind classes; `landing.css` gives each
 * element React Native's defaults.
 */
import {
  type AriaRole,
  createElement,
  type CSSProperties,
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

type Style = Record<string, unknown>;
type StyleProp = Style | StyleProp[] | null | undefined | false;
interface Props {
  [prop: string]: any;
  className?: string;
  style?: StyleProp;
  children?: ReactNode;
}

const flatten = (style: StyleProp): Style =>
  Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : style || {};

const TRANSFORM_UNITS: Record<string, string> = { translateX: 'px', translateY: 'px' };
export const toCss = (style: StyleProp): CSSProperties | undefined => {
  const css = { ...flatten(style) };
  if (!Object.keys(css).length) return undefined;
  // A React Native line height is in pixels; a bare CSS one is a multiple.
  if (typeof css.lineHeight === 'number') css.lineHeight = `${css.lineHeight}px`;
  if (Array.isArray(css.transform)) {
    css.transform = css.transform
      .flatMap((part: Style) => Object.entries(part))
      .map(([name, value]) => `${name}(${value}${TRANSFORM_UNITS[name] ?? ''})`)
      .join(' ');
  }
  delete css.includeFontPadding;
  delete css.textAlignVertical;
  return css as CSSProperties;
};

/** Props as HTML knows them. Those it has no use for are left out. */
const toHtml = ({
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  accessibilityLiveRegion,
  accessibilityElementsHidden,
  nativeID,
  id,
  role,
  tabIndex,
  onFocus,
  onBlur,
  ...props
}: Props) => {
  const html: Props = {
    id: id ?? nativeID,
    role: role ?? (accessibilityRole === 'header' ? undefined : (accessibilityRole as AriaRole)),
    tabIndex,
    onFocus,
    onBlur,
    'aria-label': accessibilityLabel,
    'aria-live': accessibilityLiveRegion,
    'aria-hidden': accessibilityElementsHidden || undefined,
    'aria-selected': undefined,
    'aria-pressed': accessibilityState?.selected,
    'aria-expanded': accessibilityState?.expanded,
  };
  for (const name in props) if (name.startsWith('aria-')) html[name] = props[name];
  return html;
};

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const useOnLayout = (node: { current: HTMLElement | null }, onLayout?: (event: any) => void) => {
  const latest = useRef(onLayout);
  useIsomorphicLayoutEffect(() => {
    latest.current = onLayout;
  });
  const wanted = !!onLayout;
  useIsomorphicLayoutEffect(() => {
    const element = node.current;
    if (!wanted || !element) return;
    const tell = () =>
      latest.current?.({
        nativeEvent: {
          layout: {
            x: element.offsetLeft,
            y: element.offsetTop,
            width: element.offsetWidth,
            height: element.offsetHeight,
          },
        },
      });
    tell();
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    return () => observer.disconnect();
  }, [node, wanted]);
};

const setRef = (ref: Ref<any> | undefined, value: unknown) => {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: unknown }).current = value;
};
const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export const View = forwardRef<HTMLElement, Props>(function View(props, ref) {
  const { className, style, children, onLayout, pointerEvents } = props;
  const node = useRef<HTMLElement | null>(null);
  useOnLayout(node, onLayout);
  // The same function each time, or React would call it again on every render.
  const attach = useCallback(
    (element: HTMLElement | null) => {
      node.current = element;
      setRef(ref, element);
    },
    [ref],
  );
  return createElement(
    'div',
    {
      ...toHtml(props),
      ref: attach,
      className: classes('rn-view', className),
      style: toCss(pointerEvents ? [style, { pointerEvents }] : style),
    },
    children,
  );
});

export const Text = forwardRef<HTMLElement, Props>(function Text(props, ref) {
  const { className, style, children, numberOfLines, accessibilityRole, onPress } = props;
  return createElement(
    accessibilityRole === 'header' ? 'h2' : 'span',
    {
      ...toHtml(props),
      ref,
      onClick: onPress,
      className: classes('rn-text', numberOfLines === 1 && 'truncate', className),
      style: toCss(
        numberOfLines > 1
          ? [
              style,
              {
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: numberOfLines,
                overflow: 'hidden',
              },
            ]
          : style,
      ),
    },
    children,
  );
});

export const Pressable = forwardRef<HTMLElement, Props>(function Pressable(props, ref) {
  const { className, style, children, onPress, onHoverIn, onHoverOut, disabled } = props;
  const { href, target } = props;
  const shared = {
    ...toHtml(props),
    ref,
    onPointerEnter: onHoverIn,
    onPointerLeave: onHoverOut,
    className: classes('rn-view rn-pressable', className),
    style: toCss(style),
  };
  // A link, from expo-router's `asChild`: the browser opens it, by mouse or keyboard.
  if (href) {
    return createElement(
      'a',
      { ...shared, role: undefined, href, target, rel: 'noopener' },
      children,
    );
  }
  return createElement(
    'div',
    {
      ...shared,
      tabIndex: disabled ? -1 : 0,
      'aria-disabled': disabled || undefined,
      onClick: disabled ? undefined : onPress,
      onKeyDown: (event: KeyboardEvent) => {
        if (disabled || event.target !== event.currentTarget) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPress?.(event);
      },
    },
    children,
  );
});
export const TouchableOpacity = Pressable;

export const ScrollView = forwardRef<{ scrollTo: (to: any) => void }, Props>(
  function ScrollView(props, ref) {
    const { className, style, children, contentContainerClassName, contentContainerStyle } = props;
    const node = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => ({
      scrollTo: ({ y = 0, animated = true }) =>
        node.current?.scrollTo({ top: y, behavior: animated ? 'smooth' : 'auto' }),
    }));
    return (
      <div
        ref={node}
        className={classes('rn-view', props.horizontal ? 'rn-scroll-x' : 'rn-scroll', className)}
        style={toCss(style)}
      >
        <div
          className={classes(
            'rn-view',
            props.horizontal && 'flex-row',
            contentContainerClassName as string,
          )}
          style={toCss(contentContainerStyle)}
        >
          {children}
        </div>
      </div>
    );
  },
);

export const TextInput = forwardRef<HTMLInputElement, Props>(function TextInput(props, ref) {
  const { className, style, value, onChangeText, placeholder, autoCapitalize } = props;
  return (
    <input
      {...toHtml(props)}
      ref={ref}
      className={classes('rn-input', className)}
      style={toCss(style)}
      value={value}
      placeholder={placeholder}
      autoCapitalize={autoCapitalize}
      autoCorrect="off"
      spellCheck={false}
      onChange={event => onChangeText?.(event.target.value)}
    />
  );
});

export const ActivityIndicator = () => null;

const watchWidth = (listener: () => void) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};
/** Set by the build, which draws the page once for a phone and once for a desktop. */
let drawnWidth = 0;
export const drawAtWidth = (width: number) => void (drawnWidth = width);
export const useWindowDimensions = () => ({
  width: useSyncExternalStore(
    watchWidth,
    () => window.innerWidth,
    () => drawnWidth,
  ),
  height: 0,
});

export const StyleSheet = {
  create: <T,>(styles: T) => styles,
  flatten,
  hairlineWidth: 1,
  absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
};
export const Platform = {
  OS: 'web',
  select: (options: Record<string, unknown>) => options.web ?? options.default,
};
export const Linking = {
  // Outside the page, as the app opens them.
  openURL: async (url: string) => void window.open(url, '_blank', 'noopener'),
};
export const AppState = {
  currentState: 'active',
  addEventListener: () => ({ remove: () => undefined }),
};
export const NativeModules = {};
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };
export class NativeEventEmitter {
  addListener = () => ({ remove: () => undefined });
}
