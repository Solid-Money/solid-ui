import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { FileDown, ShieldX } from 'lucide-react-native';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import {
  CardSheetBody,
  sheetBodyInset,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import { Text } from '@/components/ui/text';
import { usePrivacyRequests } from '@/hooks/usePrivacyRequests';
import { PrivacyRequestType } from '@/lib/types';
import { cn } from '@/lib/utils';

import { PRIVACY_REQUEST_COPY } from './privacyRequests';

const ACCENT = '#94F27F';
const DANGER = '#FF7D7D';

/** The server's own reason when it gives one (requests switched off, say). */
const reasonOf = async (error: unknown): Promise<string> => {
  if (error instanceof Response) {
    try {
      const body = await error.json();
      if (typeof body?.message === 'string' && body.message.trim()) return body.message;
    } catch {
      // Not JSON: fall through to the generic line.
    }
  }
  return "Couldn't send your request. Please try again, or contact support.";
};

interface PrivacyRequestSheetBodyProps extends CardSheetBody {
  type: PrivacyRequestType;
  onClose: () => void;
}

const PrivacyRequestSheetBody = ({
  session,
  topPadding,
  presentation,
  type,
  onClose,
}: PrivacyRequestSheetBodyProps) => {
  const { send, isSending } = usePrivacyRequests();
  const [error, setError] = useState<string | null>(null);
  const copy = PRIVACY_REQUEST_COPY[type];
  const isErasure = type === 'erasure';
  const color = isErasure ? DANGER : ACCENT;

  useEffect(() => {
    setError(null);
  }, [session]);

  const confirm = async () => {
    if (isSending) return;
    setError(null);
    try {
      await send(type);
      onClose();
    } catch (sendError) {
      setError(await reasonOf(sendError));
    }
  };

  return (
    <View
      style={{ paddingTop: topPadding, paddingHorizontal: sheetBodyInset(presentation) }}
      className="items-center"
    >
      <View
        className={cn(
          'h-14 w-14 items-center justify-center rounded-full',
          isErasure ? 'bg-[#FF7D7D]/15' : 'bg-[#94F27F]/15',
        )}
      >
        {isErasure ? <ShieldX size={24} color={color} /> : <FileDown size={24} color={color} />}
      </View>
      <Text className="mt-4 text-center text-xl font-semibold text-white">{copy.sheetTitle}</Text>
      <View className="mt-3 w-full gap-2">
        {copy.sheetBody.map(line => (
          <Text key={line} className="text-center text-sm leading-5 text-[#ACACAC]">
            {line}
          </Text>
        ))}
      </View>
      {error ? <Text className="mt-3 self-start text-sm text-red-400">{error}</Text> : null}

      <Pressable
        onPress={confirm}
        disabled={isSending}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSending, busy: isSending }}
        className={cn(
          'mt-5 h-[50px] w-full items-center justify-center rounded-full',
          isErasure ? 'bg-[#FF7D7D]/20' : 'bg-[#94F27F]',
          isSending ? 'opacity-50' : 'active:opacity-80',
        )}
      >
        {isSending ? (
          <ActivityIndicator color={isErasure ? DANGER : '#000000'} />
        ) : (
          <Text
            className={cn('text-base font-semibold', isErasure ? 'text-[#FF7D7D]' : 'text-black')}
          >
            {copy.confirm}
          </Text>
        )}
      </Pressable>
      <Pressable
        onPress={onClose}
        disabled={isSending}
        accessibilityRole="button"
        className="mt-1 h-12 w-full items-center justify-center active:opacity-70"
      >
        <Text className="text-base font-semibold text-white">Not now</Text>
      </Pressable>
    </View>
  );
};

interface PrivacyRequestSheetProps {
  /** The request to confirm, or null when closed. */
  type: PrivacyRequestType | null;
  onClose: () => void;
}

/**
 * Account details → Your data: confirm a request for a copy of your data or
 * for it to be erased. Sending records it for the team, who answer within the
 * deadline; nothing is erased from the app itself.
 */
const PrivacyRequestSheet = ({ type, onClose }: PrivacyRequestSheetProps) => {
  // Keeps the last type while the sheet animates closed.
  const [shown, setShown] = useState<PrivacyRequestType>(type ?? 'access');
  useEffect(() => {
    if (type) setShown(type);
  }, [type]);

  return (
    <CardBottomSheet
      isOpen={type !== null}
      onOpenChange={open => !open && onClose()}
      contentKey={`privacy-request-${shown}`}
      designTop={36}
      designBottom={16}
    >
      {body => <PrivacyRequestSheetBody {...body} type={shown} onClose={onClose} />}
    </CardBottomSheet>
  );
};

export default PrivacyRequestSheet;
