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
  /** The card's gradient, top left to bottom right. */
  colors: readonly [string, string];
  cardGlow: ImageSource;
  sendGlow: ImageSource;
  /** Missing until the designer exports it: such a design isn't offered. */
  opening?: GiftOpeningArt;
};

const art = (name: string) => getAsset(`images/gifts/${name}` as Parameters<typeof getAsset>[0]);

const THEMES: Record<GiftThemeId, GiftTheme> = {
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    greeting: 'Merry Christmas!',
    box: art('gift-christmas.png'),
    colors: ['rgb(110,18,27)', 'rgb(37,6,10)'],
    cardGlow: art('card-glow-christmas.svg'),
    sendGlow: art('send-glow-christmas.svg'),
    opening: {
      ajar: art('gift-christmas-ajar.png'),
      open: art('gift-christmas-open.png'),
      lid: art('gift-christmas-lid.png'),
    },
  },
  snow: {
    id: 'snow',
    name: 'Snow',
    greeting: 'Happy holidays!',
    box: art('gift-snow.png'),
    colors: ['rgb(68,99,127)', 'rgb(21,34,49)'],
    cardGlow: art('card-glow-snow.svg'),
    sendGlow: art('send-glow-snow.svg'),
  },
  solid: {
    id: 'solid',
    name: 'Solid',
    greeting: 'It’s all yours!',
    box: art('gift-solid.png'),
    colors: ['rgb(29,84,41)', 'rgb(8,25,12)'],
    cardGlow: art('card-glow-solid.svg'),
    sendGlow: art('send-glow-solid.svg'),
  },
  plain: {
    id: 'plain',
    name: 'Plain',
    greeting: 'It’s all yours!',
    box: art('gift-plain.png'),
    colors: ['rgb(59,59,63)', 'rgb(22,22,24)'],
    cardGlow: art('card-glow-plain.svg'),
    sendGlow: art('send-glow-plain.svg'),
  },
};

/** The designs a sender can pick: those with art for every step of opening. */
export const SENDABLE_THEMES: GiftTheme[] = Object.values(THEMES).filter(theme => theme.opening);

export const giftTheme = (id: string): GiftTheme =>
  Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id as GiftThemeId] : THEMES.christmas;

/**
 * The design a gift is opened in. One without opening art (or a gift whose
 * sender's app hadn't said yet, which reads as plain) opens as Christmas, so
 * the box doesn't change into another as it opens.
 */
export const openableTheme = (id: string): GiftTheme & { opening: GiftOpeningArt } => {
  const theme = giftTheme(id);
  return (theme.opening ? theme : THEMES.christmas) as GiftTheme & { opening: GiftOpeningArt };
};

export const giftArt = art;
