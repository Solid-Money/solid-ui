import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useDimension } from '@/hooks/useDimension';
import { cn } from '@/lib/utils';

const MAX_SHEET_WIDTH = 480;
const DIALOG_WIDTH = 440;

/**
 * The rewards screens' sheet (T-506): a bottom sheet on phones with Eli's
 * drag handle, a centred dialog from `md` up. The same frame as the app's
 * failure sheet, so claims read like every other confirmation.
 */
export default function CashbackRewardsSheet({
  open,
  onOpenChange,
  icon,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A round mark above the title (✓, !, the clock). */
  icon?: React.ReactNode;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  const { isScreenMedium } = useDimension();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        webPresentation="bottom-sheet"
        nativePresentation="bottom-sheet"
        overlayClassName="bg-black/60 web:backdrop-blur-none"
        className={cn(
          'max-w-none gap-0 border border-white/10 bg-[#1C1C1C]',
          isScreenMedium
            ? 'rounded-[24px] px-7 pb-7 pt-9'
            : 'rounded-b-none rounded-t-[32px] px-6 pt-3.5',
        )}
        style={
          isScreenMedium
            ? { width: DIALOG_WIDTH }
            : { width: Math.min(width, MAX_SHEET_WIDTH), paddingBottom: 24 + insets.bottom }
        }
      >
        {!isScreenMedium ? (
          <View className="mb-6 h-[5px] w-[73px] self-center rounded-[3px] bg-white/30" />
        ) : null}
        <View className="items-center gap-3">
          {icon}
          <DialogTitle
            className="native:text-[26px] w-full text-center text-[26px] font-semibold leading-8 tracking-normal text-white"
            style={styles.semibold}
          >
            {title}
          </DialogTitle>
          {description ? (
            <DialogDescription
              className="native:text-[15px] w-full text-center text-[15px] leading-[22px] text-white/60"
              style={styles.regular}
            >
              {description}
            </DialogDescription>
          ) : null}
        </View>
        {children ? <View className="mt-5 gap-3">{children}</View> : null}
      </DialogContent>
    </Dialog>
  );
}

/** The round mark above a sheet's title. */
export function SheetMark({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: 'success' | 'error' | 'pending';
}) {
  return (
    <View
      className={cn(
        'h-14 w-14 items-center justify-center rounded-full',
        tone === 'success' && 'bg-brand/20',
        tone === 'error' && 'bg-red-500/20',
        tone === 'pending' && 'bg-[#FFD151]/20',
      )}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
