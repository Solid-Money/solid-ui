/** `react-native-svg` as the SVG elements it is named after. */
import { createElement, forwardRef } from 'react';

import { toCss } from './react-native';

const element = (tag: string) =>
  forwardRef<unknown, Record<string, any>>(function SvgElement({ style, ...props }, ref) {
    delete props.accessible;
    return createElement(tag, { ...props, ref, style: toCss(style) });
  });

export const Svg = element('svg');
export const Circle = element('circle');
export const ClipPath = element('clipPath');
export const Defs = element('defs');
export const Ellipse = element('ellipse');
export const FeGaussianBlur = element('feGaussianBlur');
export const Filter = element('filter');
export const G = element('g');
export const Line = element('line');
export const LinearGradient = element('linearGradient');
export const Path = element('path');
export const Polygon = element('polygon');
export const Polyline = element('polyline');
export const RadialGradient = element('radialGradient');
export const Rect = element('rect');
export const Stop = element('stop');
export default Svg;
