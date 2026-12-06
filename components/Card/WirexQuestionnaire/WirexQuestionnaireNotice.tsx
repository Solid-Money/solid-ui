import { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';

import {
  cardNoticeStyles,
  NOTICE_AMBER,
  NoticeButton,
} from '@/components/Card/RainSunset/RainClosingCardNotice';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { useUserStore } from '@/store/useUserStore';
import { useWirexQuestionnaireStore } from '@/store/useWirexQuestionnaireStore';

import type { WirexQuestionnaireStatus } from '@/lib/types';

/**
 * The card-screen notice asking a Wirex cardholder to answer Wirex's KYC
 * questionnaire, in the card notice's frame. Shown while the questionnaire is
 * `required`; the copy (deadline included) and whether it can be closed come
 * from the card status, set on the admin dashboard. Closing it lasts until the
 * app restarts: the questionnaire is mandatory, so it comes back.
 */
const WirexQuestionnaireNotice = ({
  status,
  className,
}: {
  status: WirexQuestionnaireStatus;
  /** Spacing around the notice; nothing at all renders while it is hidden. */
  className?: string;
}) => {
  const router = useRouter();
  // Per account: the same questionnaire can be asked of several accounts.
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const dismissalKey = `${userId ?? ''}:${status.questionnaireId}`;
  const dismissed = useWirexQuestionnaireStore(state => state.dismissedIds.includes(dismissalKey));
  const dismiss = useWirexQuestionnaireStore(state => state.dismiss);
  const visible = status.state === 'required' && !dismissed;

  useEffect(() => {
    if (!visible) return;
    track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_NOTICE_SHOWN, {
      questionnaire_id: status.questionnaireId,
      has_deadline: Boolean(status.deadline),
    });
  }, [visible, status.questionnaireId, status.deadline]);

  if (!visible) return null;

  const open = () => {
    track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_NOTICE_ACTION, {
      action: 'open',
      questionnaire_id: status.questionnaireId,
    });
    router.push(path.CARD_QUESTIONNAIRE);
  };
  const close = () => {
    track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_NOTICE_ACTION, {
      action: 'dismiss',
      questionnaire_id: status.questionnaireId,
    });
    dismiss(dismissalKey);
  };

  return (
    <View className={className}>
      <View style={cardNoticeStyles.notice}>
        <View style={cardNoticeStyles.heading}>
          <View style={cardNoticeStyles.icon}>
            <ClipboardList size={20} color={NOTICE_AMBER} />
          </View>
          <View style={cardNoticeStyles.titles}>
            <Text className="text-[13px] font-semibold" style={{ color: NOTICE_AMBER }}>
              Action needed
            </Text>
            <Text className="text-[18px] font-semibold leading-[24px] text-white">
              {status.title}
            </Text>
          </View>
        </View>
        <Text className="text-[15px] leading-[21px] text-white/70">{status.body}</Text>
        <View style={cardNoticeStyles.buttons}>
          <NoticeButton label="Answer now" primary onPress={open} />
          {status.dismissible ? (
            <NoticeButton label="Later" primary={false} onPress={close} />
          ) : null}
        </View>
      </View>
    </View>
  );
};

export default WirexQuestionnaireNotice;
