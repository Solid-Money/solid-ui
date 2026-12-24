import { useEffect, useState } from 'react';
import { View } from 'react-native';

import FuseMigrationCard from '@/components/Card/FuseMigration/FuseMigrationCard';
import FuseMigrationPopup from '@/components/Card/FuseMigration/FuseMigrationPopup';
import FuseMigrationSheet from '@/components/Card/FuseMigration/FuseMigrationSheet';
import { useFuseMigration } from '@/hooks/useFuseMigration';
import useUser from '@/hooks/useUser';
import { useFuseMigrationStore } from '@/store/useFuseMigrationStore';

export default function CardFuseMigration({
  active,
  suppressPopup = false,
  className,
}: {
  active: boolean;
  suppressPopup?: boolean;
  className?: string;
}) {
  const { user } = useUser();
  const migration = useFuseMigration();
  const noticeSeen = useFuseMigrationStore(state =>
    user?.userId ? Boolean(state.noticeSeenBy[user.userId]) : true,
  );
  const markNoticeSeen = useFuseMigrationStore(state => state.markNoticeSeen);
  const [source, setSource] = useState<'popup' | 'banner' | null>(null);

  useEffect(() => {
    if (!active) setSource(null);
  }, [active]);

  const open = (entry: 'popup' | 'banner') => {
    migration.clearError();
    setSource(entry);
  };

  return (
    <>
      {migration.isEligible && (
        <View className={className}>
          <FuseMigrationCard movableUsd={migration.movableUsd} onPress={() => open('banner')} />
        </View>
      )}
      {/* Native dialog roots keep their views mounted. Only the banner belongs in the card stack. */}
      <View pointerEvents="box-none" style={{ position: 'absolute' }}>
        <FuseMigrationPopup
          isOpen={
            active && migration.isEligible && !noticeSeen && !suppressPopup && source === null
          }
          movableUsd={migration.movableUsd}
          onClose={() => {
            if (user?.userId) markNoticeSeen(user.userId);
          }}
          onReview={() => open('popup')}
        />
        <FuseMigrationSheet
          isOpen={active && source !== null}
          source={source ?? 'banner'}
          onClose={() => setSource(null)}
          items={migration.items}
          movableUsd={migration.movableUsd}
          needsBaseEnable={migration.needsBaseEnable}
          isMigrating={migration.isMigrating}
          isEnablingBase={migration.isEnablingBase}
          error={migration.error}
          onMigrate={migration.migrate}
        />
      </View>
    </>
  );
}
