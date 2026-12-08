import { Pressable, StyleSheet, View } from 'react-native';

import { InlineChevronIcon } from '@/components/Card/NewCardDetails/icons';
import {
  SPEND_MODE_COPY,
  type SpendMode,
} from '@/components/Card/NewCardDetails/SpendMode/spendModes';
import { Text } from '@/components/ui/text';

interface SpendingModeCardProps {
  /** The mode the card is spending in today. */
  mode?: SpendMode;
  onChangeMode: () => void;
}

/**
 * "Spend mode › … Credit [Change]" (Figma 26134:24137), the row between the
 * action icons and the borrow position.
 *
 * The mode it names is read from whichever spend module operates the Safe, and is
 * `cash` for every cardholder still on v1 — which is all of them at launch. The
 * card screen only renders this row once the other modes are actually reachable,
 * so it never offers a change it cannot make.
 */
const SpendingModeCard = ({ mode = 'cash', onChangeMode }: SpendingModeCardProps) => (
  <Pressable
    accessibilityLabel="Change spend mode"
    accessibilityRole="button"
    className="overflow-hidden rounded-[23px] bg-card active:opacity-80"
    onPress={onChangeMode}
    style={styles.row}
  >
    <View style={styles.label}>
      <Text className="shrink text-[18px] font-medium leading-[25px] text-white">Spend mode</Text>
      <InlineChevronIcon />
    </View>
    <View style={styles.value}>
      <Text className="shrink text-[18px] font-medium leading-[25px] text-white">
        {SPEND_MODE_COPY[mode].label}
      </Text>
      <View pointerEvents="none" className="bg-white" style={styles.button}>
        <Text className="text-center text-[16px] font-semibold text-black">Change</Text>
      </View>
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  // Figma 385 × 61, inset 17 either side, everything centred on the height.
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    minHeight: 61,
    paddingHorizontal: 17,
    paddingVertical: 8,
  },
  label: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 9 },
  value: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
    marginLeft: 'auto',
  },
  button: {
    alignItems: 'center',
    borderRadius: 100,
    flexShrink: 1,
    justifyContent: 'center',
    minHeight: 35,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
});

export default SpendingModeCard;
