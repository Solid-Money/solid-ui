import { getAsset } from '@/lib/assets';

import type { ImageSource } from 'expo-image';

export type GiftThemeId = 'christmas' | 'snow' | 'solid' | 'plain';

type GiftOpeningArt = {
  /** The lid just lifted, light coming out. */
  ajar: ImageSource;
  /** The box with its lid off. */
  open: ImageSource;
  lid: ImageSource;
};

export type GiftTheme = {
  id: GiftThemeId;
  name: string;
  /** What it says once it's open. */
  greeting: string;
  box: ImageSource;
  cardGlow: ImageSource;
  sendGlow: ImageSource;
  /** Missing until the designer exports it: such a design isn't offered. */
  opening?: GiftOpeningArt;
};

const art = (name: string) => getAsset(`images/gifts/${name}` as Parameters<typeof getAsset>[0]);

/** In the order the picker shows them. One box throughout; the ribbon is the design. */
const THEMES: Record<GiftThemeId, GiftTheme> = {
  solid: {
    id: 'solid',
    name: 'Solid',
    greeting: 'Merry Christmas!',
    box: art('gift-solid.webp'),
    cardGlow: art('card-glow-solid.svg'),
    sendGlow: art('send-glow-solid.svg'),
    opening: {
      ajar: art('gift-solid-ajar.webp'),
      open: art('gift-solid-open.webp'),
      lid: art('gift-solid-lid.webp'),
    },
  },
  snow: {
    id: 'snow',
    name: 'Snow',
    greeting: 'Happy holidays!',
    box: art('gift-snow.webp'),
    cardGlow: art('card-glow-snow.svg'),
    sendGlow: art('send-glow-snow.svg'),
  },
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    greeting: 'Merry Christmas!',
    box: art('gift-christmas.webp'),
    cardGlow: art('card-glow-christmas.svg'),
    sendGlow: art('send-glow-christmas.svg'),
  },
  plain: {
    id: 'plain',
    name: 'Plain',
    greeting: 'It’s all yours!',
    box: art('gift-plain.webp'),
    cardGlow: art('card-glow-plain.svg'),
    sendGlow: art('send-glow-plain.svg'),
  },
};

/** The designs a sender can pick: those with art for every step of opening. */
export const SENDABLE_THEMES: GiftTheme[] = Object.values(THEMES).filter(theme => theme.opening);

export const giftTheme = (id: string): GiftTheme =>
  Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id as GiftThemeId] : THEMES.solid;

/**
 * The design a gift is opened in. One without opening art (or a gift whose
 * sender's app hadn't said yet, which reads as plain) opens as Solid, so
 * the box doesn't change into another as it opens.
 */
export const openableTheme = (id: string): GiftTheme & { opening: GiftOpeningArt } => {
  const theme = giftTheme(id);
  return (theme.opening ? theme : THEMES.solid) as GiftTheme & { opening: GiftOpeningArt };
};

export const giftArt = art;
