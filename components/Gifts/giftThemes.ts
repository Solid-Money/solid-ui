import { getAsset } from '@/lib/assets';

import type { ImageSource } from 'expo-image';

export type GiftThemeId = 'christmas' | 'snow' | 'solid' | 'plain';

export type GiftTheme = {
  id: GiftThemeId;
  name: string;
  /** What it says once it's open. */
  greeting: string;
  box: ImageSource;
  /**
   * The box as it opens. Each drawing is the same size and outline in every
   * design, which is what lets one set of positions animate them all.
   */
  opening: {
    /** The lid just lifted, light coming out. */
    ajar: ImageSource;
    /** The box with its lid off. */
    open: ImageSource;
    lid: ImageSource;
  };
  cardGlow: ImageSource;
  sendGlow: ImageSource;
};

const art = (name: string) => getAsset(`images/gifts/${name}` as Parameters<typeof getAsset>[0]);

const design = (id: GiftThemeId, name: string, greeting: string): GiftTheme => ({
  id,
  name,
  greeting,
  box: art(`gift-${id}.webp`),
  opening: {
    ajar: art(`gift-${id}-ajar.webp`),
    open: art(`gift-${id}-open.webp`),
    lid: art(`gift-${id}-lid.webp`),
  },
  cardGlow: art(`card-glow-${id}.svg`),
  sendGlow: art(`send-glow-${id}.svg`),
});

/** One box throughout; the ribbon is the design. */
const THEMES: Record<GiftThemeId, GiftTheme> = {
  solid: design('solid', 'Solid', 'Merry Christmas!'),
  snow: design('snow', 'Snow', 'Happy holidays!'),
  christmas: design('christmas', 'Christmas', 'Merry Christmas!'),
  plain: design('plain', 'Plain', 'It’s all yours!'),
};

/** The designs, in the order the picker shows them. */
export const GIFT_THEMES: GiftTheme[] = Object.values(THEMES);

export const giftTheme = (id: string): GiftTheme =>
  Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id as GiftThemeId] : THEMES.solid;

export const giftArt = art;
