import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Toast from 'react-native-toast-message';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react-native';

import ResponsiveDialog from '@/components/ResponsiveDialog';
import { Button } from '@/components/ui/button';
import Input from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { addToAddressBook } from '@/lib/api';
import { eclipseAddress, withRefreshToken } from '@/lib/utils';

/** Long enough for "Mum's Coinbase", short enough to fit a row title. */
const MAX_NAME_LENGTH = 40;

/**
 * "Save as contact" beside a transfer's counterparty, for an address the feed can only show as
 * "0x8678...646c". Saving it names this row and every other transfer to or from that address
 * ("Sent to Alice"), since the feed titles transfers by contact name.
 */
const SaveContactButton = ({ address }: { address: string }) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const trimmed = name.trim();

  const saveContact = useMutation({
    mutationFn: () =>
      withRefreshToken(() => addToAddressBook({ walletAddress: address, name: trimmed })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['address-book'] });
      setOpen(false);
      setName('');
      Toast.show({ type: 'success', text1: 'Saved to contacts' });
    },
    onError: () => {
      Toast.show({ type: 'error', text1: 'Could not save the contact', text2: 'Please try again' });
    },
  });

  const handleSave = useCallback(() => {
    if (!trimmed || saveContact.isPending) return;
    saveContact.mutate();
  }, [trimmed, saveContact]);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      title="Save as contact"
      contentClassName="max-w-sm px-6 py-6"
      mobilePlacement="center"
      trigger={
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel="Save as contact"
          className="web:hover:bg-primary/10"
        >
          <UserPlus size={14} color="#A1A1AA" />
        </Button>
      }
    >
      <View className="gap-5">
        <Text className="text-base text-muted-foreground">
          Name {eclipseAddress(address)} so your activity shows who it is.
        </Text>
        <Input
          value={name}
          onChangeText={setName}
          placeholder="Contact name"
          maxLength={MAX_NAME_LENGTH}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />
        <Button
          variant="brand"
          className="h-12 rounded-xl"
          onPress={handleSave}
          disabled={!trimmed || saveContact.isPending}
        >
          <Text className="text-base font-bold">
            {saveContact.isPending ? 'Saving…' : 'Save contact'}
          </Text>
        </Button>
      </View>
    </ResponsiveDialog>
  );
};

export default SaveContactButton;
