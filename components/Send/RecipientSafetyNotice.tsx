import React, { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { ShieldAlert } from 'lucide-react-native';

import AddressIdenticon from '@/components/AddressIdenticon';
import { Checkbox } from '@/components/ui/checkbox';
import { Text } from '@/components/ui/text';
import WarningNotice from '@/components/WarningNotice';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { RecipientSafetyState } from '@/hooks/useRecipientSafety';
import { AddressPoisoningAppConfig, splitAddressForReview } from '@/lib/addressPoisoning';
import { track } from '@/lib/analytics';

interface RecipientSafetyNoticeProps {
  address: string;
  safety: RecipientSafetyState;
  config: AddressPoisoningAppConfig;
  /** Whether the user ticked "I've checked the full address". */
  confirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
  /** Which send flow, for analytics. */
  flow: 'send' | 'cross_chain_send';
}

/** The address in full, its middle (what a lookalike gets wrong) drawn stronger. */
const FullAddress = ({
  address,
  config,
}: {
  address: string;
  config: AddressPoisoningAppConfig;
}) => {
  const { start, middle, end } = splitAddressForReview(address, config);
  return (
    <Text selectable className="flex-1 font-mono text-[13px] leading-5 text-white/60">
      {start}
      <Text className="font-mono text-[13px] font-bold leading-5 text-white">{middle}</Text>
      {end}
    </Text>
  );
};

/**
 * The review screen's address-poisoning check. A recipient that shares its
 * first and last characters with someone the user pays, but is not them, gets
 * a red warning with both addresses side by side, and (when the dashboard asks
 * for it) a box to tick before Send unlocks. A recipient the user has never
 * paid gets a short note to check the whole address. Nothing shows for a
 * known recipient.
 */
const RecipientSafetyNotice = ({
  address,
  safety,
  config,
  confirmed,
  onConfirmedChange,
  flow,
}: RecipientSafetyNoticeProps) => {
  const trackedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!safety.showLookalikeWarning || trackedFor.current === address) return;
    trackedFor.current = address;
    track(TRACKING_EVENTS.SEND_LOOKALIKE_WARNING_SHOWN, {
      flow,
      requires_confirmation: safety.requiresConfirmation,
      imitates_contact: !!safety.imitatesName,
      prefix_length: config.lookalikePrefixLength,
      suffix_length: config.lookalikeSuffixLength,
    });
  }, [address, flow, safety, config]);

  if (safety.showLookalikeWarning && safety.imitates) {
    const imitated = safety.imitatesName ?? 'an address you’ve paid before';
    const toggle = () => {
      const next = !confirmed;
      onConfirmedChange(next);
      if (next) track(TRACKING_EVENTS.SEND_LOOKALIKE_WARNING_CONFIRMED, { flow });
    };

    return (
      <View
        accessibilityRole="alert"
        className="gap-4 rounded-2xl border border-red-500/40 bg-red-500/10 px-5 py-4"
      >
        <View className="flex-row gap-3">
          <ShieldAlert size={22} color="#f87171" />
          <View className="flex-1 gap-1">
            <Text className="text-base font-bold text-red-400">
              This address only looks like {imitated}
            </Text>
            <Text className="text-sm font-medium leading-5 text-red-300">
              It starts and ends the same way but is a different wallet. Scammers send tiny or fake
              transfers from lookalike addresses so they show up in your history. Check every
              character against the address you were given.
            </Text>
          </View>
        </View>

        <View className="gap-3 rounded-xl bg-black/25 p-3">
          <View className="gap-1.5">
            <Text className="text-xs font-medium uppercase text-white/50">You’re sending to</Text>
            <View className="flex-row items-center gap-3">
              <AddressIdenticon address={address} size={32} />
              <FullAddress address={address} config={config} />
            </View>
          </View>
          <View className="gap-1.5">
            <Text className="text-xs font-medium uppercase text-white/50">
              {safety.imitatesName ?? 'You’ve paid before'}
            </Text>
            <View className="flex-row items-center gap-3">
              <AddressIdenticon address={safety.imitates} size={32} />
              <FullAddress address={safety.imitates} config={config} />
            </View>
          </View>
        </View>

        {safety.requiresConfirmation ? (
          <View className="flex-row items-start">
            <Checkbox checked={confirmed} onCheckedChange={toggle} className="mr-3 mt-0.5" />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: confirmed }}
              onPress={toggle}
              className="flex-1"
            >
              <Text className="text-sm font-medium leading-5 text-white">
                I’ve checked every character and this is the right address
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  if (safety.showNewRecipientNote && !safety.isLoading) {
    return (
      <WarningNotice
        title="First time sending to this address"
        body="Check the whole address against the one you were given, not just the first and last characters."
        titleClassName="max-w-72"
        bodyClassName="max-w-80"
      />
    );
  }

  return null;
};

export default RecipientSafetyNotice;
