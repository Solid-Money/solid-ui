import type { RewardsTier } from '@/lib/types';
import type { ReactElement } from 'react';

export interface TierPointsSummary {
  totalPoints: number;
  progress?: { nextTier: RewardsTier; targetPoints: number };
}

export interface TierPointsSheetProps {
  trigger?: ReactElement<{ onPress?: () => void }>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  summary?: TierPointsSummary;
}
