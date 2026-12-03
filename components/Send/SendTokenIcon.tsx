import React, { memo } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';

import RenderTokenIcon from '@/components/RenderTokenIcon';
import { CHAIN_ICONS } from '@/constants/chains';
import getTokenIcon from '@/lib/getTokenIcon';

import type { TokenBalance } from '@/lib/types';

/**
 * A token's icon with its network's icon in the corner, so the same coin on
 * two networks never looks like one choice in Send.
 */
const SendTokenIcon = ({
  token,
  size,
}: {
  token: Pick<TokenBalance, 'chainId' | 'logoUrl' | 'contractTickerSymbol'>;
  size: number;
}) => {
  const chainIcon = CHAIN_ICONS[token.chainId];
  const badgeSize = Math.max(12, Math.round(size * 0.45));
  const badgeOffset = -Math.round(badgeSize / 4);
  return (
    <View style={{ width: size, height: size }}>
      <RenderTokenIcon
        tokenIcon={getTokenIcon({
          logoUrl: token.logoUrl,
          tokenSymbol: token.contractTickerSymbol,
          size,
        })}
        size={size}
      />
      {chainIcon ? (
        <View
          className="absolute rounded-full border-2 border-card bg-card"
          style={{ right: badgeOffset, bottom: badgeOffset }}
        >
          <Image
            source={chainIcon}
            style={{ width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2 }}
            contentFit="contain"
          />
        </View>
      ) : null}
    </View>
  );
};

export default memo(SendTokenIcon);
