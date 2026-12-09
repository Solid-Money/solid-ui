import { type PointerEvent, useRef } from 'react';
import { Pressable, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';

import { cashbackAssetCardText } from '@/lib/cashbackAsset';

import CashbackAssetCard from './CashbackAssetCard';

import type { AvailableCashbackAssetState, CashbackAssetOption } from '@/lib/types/cashback-asset';

const DRAG_ACTIVATION_DISTANCE = 8;
const SWIPE_DISTANCE = 40;
const SWIPE_SPEED = 0.4;

type CardAnimation = (position: number) => ViewStyle;

interface Drag {
  pointerId: number;
  x: number;
  y: number;
  startedAt: number;
  origin?: number;
}

export default function CashbackAssetWebCarousel({
  state,
  width,
  height,
  cardWidth,
  step,
  index,
  targetIndex,
  progress,
  animation,
  onSelect,
}: {
  state: AvailableCashbackAssetState;
  width: number;
  height: number;
  cardWidth: number;
  step: number;
  index: number;
  targetIndex: { readonly current: number };
  progress: SharedValue<number>;
  animation: CardAnimation;
  onSelect: (index: number) => void;
}) {
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const lastIndex = state.assets.length - 1;
  const clamp = (page: number) => Math.max(0, Math.min(lastIndex, page));

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || lastIndex < 1) return;
    suppressClick.current = false;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: event.timeStamp,
    };
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const distance = event.clientX - current.x;
    if (current.origin === undefined) {
      const horizontal = Math.abs(distance);
      const vertical = Math.abs(event.clientY - current.y);
      if (Math.max(horizontal, vertical) < DRAG_ACTIVATION_DISTANCE) return;
      suppressClick.current = true;
      if (vertical >= horizontal) {
        drag.current = null;
        return;
      }
      cancelAnimation(progress);
      current.origin = progress.get();
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    progress.set(clamp(current.origin - distance / step));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.origin === undefined) return;
    const distance = event.clientX - current.x;
    const speed = Math.abs(distance) / Math.max(1, event.timeStamp - current.startedAt);
    const advance =
      Math.abs(distance) >= SWIPE_DISTANCE ||
      (Math.abs(distance) >= DRAG_ACTIVATION_DISTANCE && speed >= SWIPE_SPEED);
    // Use the selected destination even if the previous animation is still in flight.
    onSelect(clamp(targetIndex.current - (advance ? Math.sign(distance) : 0)));
  };

  const cancelDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.origin !== undefined) onSelect(targetIndex.current);
  };

  return (
    <div
      style={{
        position: 'relative',
        height,
        overflow: 'hidden',
        touchAction: 'pan-y',
        userSelect: 'none',
      }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={cancelDrag}
      onPointerLeave={event => {
        if (drag.current?.origin === undefined) cancelDrag(event);
      }}
      onLostPointerCapture={event => {
        if (event.target === event.currentTarget) cancelDrag(event);
      }}
      onDragStart={event => event.preventDefault()}
      onClickCapture={event => {
        if (suppressClick.current && event.detail > 0) {
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      {state.assets.map((asset, cardIndex) => {
        const text = cashbackAssetCardText(state, asset);
        return (
          <WebCarouselCard
            key={asset.key}
            asset={asset}
            width={cardWidth}
            left={(width - cardWidth) / 2}
            index={cardIndex}
            selected={cardIndex === index}
            inTabOrder={Math.abs(cardIndex - index) <= 1}
            progress={progress}
            animation={animation}
            badge={text.badge}
            line={text.cardLine}
            onSelect={onSelect}
          />
        );
      })}
    </div>
  );
}

function WebCarouselCard({
  asset,
  width,
  left,
  index,
  selected,
  inTabOrder,
  progress,
  animation,
  badge,
  line,
  onSelect,
}: {
  asset: CashbackAssetOption;
  width: number;
  left: number;
  index: number;
  selected: boolean;
  inTabOrder: boolean;
  progress: SharedValue<number>;
  animation: CardAnimation;
  badge: string;
  line: string;
  onSelect: (index: number) => void;
}) {
  const position = useDerivedValue(() => index - progress.value);
  const style = useAnimatedStyle(() => animation(position.value));

  return (
    <Animated.View style={[{ position: 'absolute', left, top: 4 }, style]}>
      <Pressable
        className="cursor-pointer rounded-[32px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        accessibilityRole="button"
        accessibilityLabel={`View ${asset.label} cashback`}
        aria-pressed={selected}
        tabIndex={inTabOrder ? 0 : -1}
        onPress={() => onSelect(index)}
      >
        <CashbackAssetCard
          option={asset}
          width={width}
          badge={badge}
          line={line}
          position={position}
        />
      </Pressable>
    </Animated.View>
  );
}
