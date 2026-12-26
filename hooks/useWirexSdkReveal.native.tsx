import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { getAsset } from '@/lib/assets';
import { WirexRevealSdkError } from '@/lib/utils/wirexCardReveal';
import { loadWirexMobileSdk } from '@/lib/wirexMobileWallet';
import { prepareWirexReveal, revokeWirexRevealGrant } from '@/lib/wirexRevealCredentials';
import {
  CARD_REVEAL_SLOT_LABELS,
  type CardRevealSlot,
  type CardRevealSlotBox,
  type UseWirexSdkRevealOptions,
  type UseWirexSdkRevealReturn,
  WIREX_SDK_REVEAL_TIMEOUT_MS,
  type WirexSdkRevealGrant,
  type WirexSdkRevealStatus,
} from '@/lib/wirexRevealSdk.types';

import type {
  WirexRevealAppearance,
  WirexRevealField,
  WirexRevealIcons,
  WirexRevealSession,
  WirexRevealSnapshot,
  WirexRevealStrings,
} from '@wirexapp/mobile-sdk';

const SLOT_FIELDS: Record<CardRevealSlot, WirexRevealField> = {
  number: 'pan',
  expiry: 'expiry',
  cvv: 'cvv',
};

/** Requested in one session, so one action token covers all three. No PIN on this face. */
const REVEAL_FIELDS: WirexRevealField[] = ['pan', 'expiry', 'cvv'];

/**
 * An empty label hides the SDK's label line and its spacing, which is what
 * lets a row sit inside an oval of the card artwork like the app's own values.
 */
const SLOT_STRINGS: Record<CardRevealSlot, WirexRevealStrings> = Object.fromEntries(
  (Object.keys(SLOT_FIELDS) as CardRevealSlot[]).map(slot => [
    slot,
    {
      fieldLabels: { [SLOT_FIELDS[slot]]: '' },
      copy: `Copy ${CARD_REVEAL_SLOT_LABELS[slot].toLowerCase()}`,
      copied: 'Copied',
      accessibilityShown: `${CARD_REVEAL_SLOT_LABELS[slot]}, shown`,
      accessibilityHidden: `${CARD_REVEAL_SLOT_LABELS[slot]}, hidden`,
      loadError: 'Unavailable',
    },
  ]),
) as Record<CardRevealSlot, WirexRevealStrings>;

/** The face's own copy and tick glyphs, so the SDK's rows match the rest of the card. */
const ICONS: WirexRevealIcons = {
  copy: getAsset('images/card-reveal-copy.png'),
  copied: getAsset('images/card-reveal-copied.png'),
};

/** The copy control's box around its glyph — the icon plus a 6pt touch margin each side. */
const controlSize = (box: CardRevealSlotBox) => box.iconSize + 12 * box.scale;

/** White text on the card's glass ovals, at the design's size for this card width. */
const appearanceFor = (box: CardRevealSlotBox): WirexRevealAppearance => ({
  colorText: '#FFFFFF',
  colorLabel: '#FFFFFF',
  colorPlaceholder: 'rgba(255, 255, 255, 0.6)',
  colorError: 'rgba(255, 255, 255, 0.6)',
  colorFocus: '#FFFFFF',
  colorBackground: 'transparent',
  colorBorder: 'transparent',
  surfaceColor: 'transparent',
  fontSizeBase: box.fontSize,
  lineHeightBase: box.lineHeight,
  fontWeightBase: 'medium',
  textAlignBase: 'left',
  borderWidth: 0,
  borderRadius: 0,
  paddingHorizontal: 0,
  paddingVertical: 0,
  paddingValueHorizontal: 0,
  paddingValueVertical: 0,
  spacingLabel: 0,
  spacingAction: 4 * box.scale,
  iconSize: box.iconSize,
  controlMinHeight: controlSize(box),
});

/**
 * iOS / Android: the revealed values as Wirex's sealed native rows.
 *
 * One SDK session per reveal, holding the three values natively; each oval
 * gets a `WirexRevealFieldView` drawing one of them. The values are fetched,
 * formatted, drawn and copied in native code and never cross into JavaScript —
 * all this hook sees is whether each one loaded.
 *
 * The rows draw in a capture-proof layer: blank in screenshots and recordings,
 * and on the iOS Simulator — test on a device.
 * @see https://docs.wirexapp.com/docs/retail-pci-sdk-react-native-reveal
 */
export const useWirexSdkReveal = (
  grant: WirexSdkRevealGrant | null,
  options: UseWirexSdkRevealOptions = {},
): UseWirexSdkRevealReturn => {
  const sdk = loadWirexMobileSdk();
  const [session, setSession] = useState<WirexRevealSession | null>(null);
  const [status, setStatus] = useState<WirexSdkRevealStatus>('idle');
  const [error, setError] = useState<unknown>(null);
  const [heights, setHeights] = useState<Partial<Record<CardRevealSlot, number>>>({});
  const optionsRef = useRef(options);
  // Appearance is sent across the bridge as a prop: a fresh object each render
  // would restyle the rows each render.
  const appearances = useRef(new Map<string, WirexRevealAppearance>());

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    setSession(null);
    setHeights({});
    if (!grant) {
      setStatus('idle');
      setError(null);
      return;
    }

    let disposed = false;
    let settled = false;
    let current: WirexRevealSession | null = null;
    let unsubscribe: (() => void) | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const fail = (cause: unknown) => {
      if (disposed || settled) return;
      settled = true;
      clearTimeout(timeout);
      setError(cause);
      setStatus('error');
    };

    const apply = (snapshot: WirexRevealSnapshot) => {
      if (disposed || settled) return;
      if (snapshot.state === 'ready') {
        settled = true;
        clearTimeout(timeout);
        // A partial reveal is still a reveal; the row shows only that it failed,
        // so the reason is logged here.
        const failed = snapshot.fields.filter(field => field.outcome === 'failed');
        if (failed.length) {
          console.warn(
            'Wirex reveal: some fields failed',
            failed.map(field => `${field.field}:${field.error?.code ?? 'unknown'}`).join(', '),
          );
        }
        setStatus('ready');
      } else if (snapshot.state === 'error') {
        fail(new WirexRevealSdkError(snapshot.error?.code ?? 'unknown'));
      }
    };

    if (!sdk) {
      fail(new WirexRevealSdkError('native_module_missing'));
      return;
    }

    setStatus('loading');
    setError(null);
    timeout = setTimeout(
      () => fail(new WirexRevealSdkError('timeout')),
      WIREX_SDK_REVEAL_TIMEOUT_MS,
    );

    void (async () => {
      await prepareWirexReveal(sdk.WirexReveal, grant, __DEV__ ? 'debug' : 'warn');
      const created = await sdk.WirexReveal.createSession({
        cardId: grant.session.cardId,
        fields: REVEAL_FIELDS,
      });
      if (disposed) {
        void created.destroy().catch(() => {});
        return;
      }
      current = created;
      unsubscribe = created.onSnapshot(apply);
      setSession(created);
      const snapshot = await created.load();
      apply(snapshot);
      // Resolved with nothing loaded and no error: the SDK abandoned the reveal,
      // which it does only when the credential provider declined.
      if (snapshot.state === 'idle') fail(new WirexRevealSdkError('declined'));
    })().catch(fail);

    return () => {
      disposed = true;
      clearTimeout(timeout);
      unsubscribe?.();
      revokeWirexRevealGrant(grant);
      // Drops the values the session holds natively.
      void current?.destroy().catch(() => {});
    };
  }, [grant, sdk]);

  const renderSlot = useCallback(
    (slot: CardRevealSlot, box: CardRevealSlotBox) => {
      if (!session || !sdk) return null;
      const { WirexRevealFieldView } = sdk;

      const key = `${slot}:${box.scale.toFixed(4)}`;
      let appearance = appearances.current.get(key);
      if (!appearance) {
        appearance = appearanceFor(box);
        appearances.current.set(key, appearance);
      }

      return (
        <View
          pointerEvents="box-none"
          style={{
            height: box.height,
            justifyContent: 'center',
            // The design places the copy glyph, not its touch box.
            paddingLeft: box.insetLeft,
            paddingRight: Math.max(0, box.insetRight - (controlSize(box) - box.iconSize) / 2),
            width: box.width,
          }}
        >
          <WirexRevealFieldView
            session={session}
            field={SLOT_FIELDS[slot]}
            // The user confirmed with a passkey a moment ago: show the values.
            masked={false}
            themeMode="dark"
            appearance={appearance}
            strings={SLOT_STRINGS[slot]}
            icons={ICONS}
            // A native row cannot be measured from JS; a box shorter than what it
            // reports clips the value.
            onNaturalHeight={height =>
              setHeights(previous =>
                previous[slot] === height ? previous : { ...previous, [slot]: height },
              )
            }
            onCopyResult={copied => {
              if (copied) optionsRef.current.onCopied?.(slot);
            }}
            onMaskedChange={state => {
              if (state.masked && state.revealRequested && !state.screenshotProtectionActive) {
                optionsRef.current.onCaptureBlocked?.();
              }
            }}
            style={{ height: heights[slot] ?? box.height, width: '100%' }}
          />
        </View>
      );
    },
    [heights, sdk, session],
  );

  return { status, error, renderSlot };
};
