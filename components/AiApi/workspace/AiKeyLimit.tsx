import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { INPUT_STYLE, PLACEHOLDER } from '@/components/AiApi/AiKeySheets';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import { Text } from '@/components/ui/text';

/** The presets a key's own limit is picked from, where the backend names none. */
export const AI_KEY_LIMITS = [10, 25, 50];

type LimitChoice = number | 'none' | 'custom';

const Choice = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ checked: selected }}
    aria-checked={selected}
    onPress={onPress}
    className="h-11 min-w-[60px] flex-grow items-center justify-center rounded-full px-3 active:opacity-80"
    style={{ backgroundColor: selected ? '#FFFFFF' : '#2B2B2B' }}
  >
    {/* Inline, not classes: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
    <Text
      className="text-[14px]"
      style={{
        color: selected ? '#000000' : '#FFFFFF',
        fontFamily: selected ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
      }}
    >
      {label}
    </Text>
  </Pressable>
);

/**
 * A key's monthly limit: none, a preset, or whole dollars typed in. Starts on
 * `start`, a preset's own pill when it is one. Each must be under `maxUsd`.
 */
export const useAiKeyLimit = (start: number | null, presets: number[], maxUsd: number) => {
  const options = presets.filter(limit => limit < maxUsd);
  const [choice, setChoice] = useState<LimitChoice>(
    start === null ? 'none' : options.includes(start) ? start : 'custom',
  );
  const [typed, setTyped] = useState(start === null ? '' : String(start));
  // Whole dollars or nothing: 1.50 must not turn into 150.
  const customUsd = /^\d+$/.test(typed.trim()) ? Number(typed) : 0;
  const limitUsd = choice === 'custom' ? customUsd : choice === 'none' ? null : choice;
  const valid = limitUsd === null || (limitUsd >= 1 && limitUsd < maxUsd);
  return { options, choice, setChoice, typed, setTyped, maxUsd, limitUsd, valid };
};

/** The choices of `useAiKeyLimit`, and what the one picked means. */
export const AiKeyLimit = ({
  limit: { options, choice, setChoice, typed, setTyped, maxUsd, limitUsd, valid },
  subject = 'This key',
}: {
  limit: ReturnType<typeof useAiKeyLimit>;
  /** Whose limit it is, as the sentence under the choices starts. */
  subject?: string;
}) => (
  <View className="gap-2">
    <Text className="text-[13px] text-white/55">Monthly limit</Text>
    <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
      <Choice label="No limit" selected={choice === 'none'} onPress={() => setChoice('none')} />
      {options.map(option => (
        <Choice
          key={option}
          label={`$${option}`}
          selected={choice === option}
          onPress={() => setChoice(option)}
        />
      ))}
      <Choice label="Custom" selected={choice === 'custom'} onPress={() => setChoice('custom')} />
    </View>
    {choice === 'custom' ? (
      <SheetTextInput
        value={typed}
        onChangeText={setTyped}
        inputMode="numeric"
        placeholder="100"
        placeholderTextColor={PLACEHOLDER}
        selectionColor={AI_API_BRAND}
        accessibilityLabel="Monthly limit in dollars"
        style={INPUT_STYLE}
      />
    ) : null}
    <Text className="text-[13px] leading-[18px] text-white/50">
      {choice !== 'none'
        ? valid
          ? `${subject} stops at $${limitUsd} a month. Your other keys keep working.`
          : `Enter whole dollars, from $1 to $${maxUsd - 1}.`
        : `${subject} can use your whole balance.`}
    </Text>
  </View>
);
