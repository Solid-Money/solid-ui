import React, { useMemo } from 'react';
import { View } from 'react-native';
import { keccak256, toBytes } from 'viem';

const GRID = 5;
const HALF = Math.ceil(GRID / 2);

/**
 * The cells and colours of an address's identicon: a 5×5 grid mirrored down
 * the middle, every cell and the colour drawn from the hash of the whole
 * address. Two lookalike addresses share their first and last characters but
 * not their hash, so they almost never share a picture, which a truncated
 * `0xb1e1…7a81` cannot show.
 */
export function identiconFor(address: string): { cells: boolean[]; color: string; bg: string } {
  const bytes = toBytes(keccak256(toBytes(address.trim().toLowerCase())));
  const cells: boolean[] = [];
  for (let row = 0; row < GRID; row++) {
    const half: boolean[] = [];
    for (let col = 0; col < HALF; col++) {
      half.push(bytes[row * HALF + col] % 2 === 0);
    }
    cells.push(...half, ...half.slice(0, GRID - HALF).reverse());
  }
  const hue = ((bytes[28] << 8) | bytes[29]) % 360;
  const saturation = 55 + (bytes[30] % 30);
  const lightness = 55 + (bytes[31] % 15);
  return {
    cells,
    color: `hsl(${hue}, ${saturation}%, ${lightness}%)`,
    bg: `hsla(${hue}, ${saturation}%, ${lightness}%, 0.18)`,
  };
}

interface AddressIdenticonProps {
  address: string;
  size?: number;
}

/** A round identicon for an address with no contact name. See `identiconFor`. */
const AddressIdenticon = ({ address, size = 40 }: AddressIdenticonProps) => {
  const { cells, color, bg } = useMemo(() => identiconFor(address), [address]);
  // The grid sits inside the circle with a margin, so its corners stay visible.
  const cell = Math.floor((size * 0.62) / GRID);
  const grid = cell * GRID;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <View style={{ width: grid, height: grid, flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((filled, index) => (
          <View
            key={index}
            style={{
              width: cell,
              height: cell,
              backgroundColor: filled ? color : 'transparent',
            }}
          />
        ))}
      </View>
    </View>
  );
};

export default AddressIdenticon;
