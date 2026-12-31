import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useActiveWallet, useConnectModal } from 'thirdweb/react';

import DepositWalletProvider from '@/components/DepositOption/DepositWalletProvider';
import { cleanupThirdwebStyles, client, thirdwebTheme, thirdwebWallets } from '@/lib/thirdweb';

import type { Wallet } from 'thirdweb/wallets';

type Props = {
  /** Ask even when one is connected already. */
  another: boolean;
  /** The wallet to pay from, or null when none was chosen. */
  onDone: (wallet: Wallet | null) => void;
};

const Choose = ({ another, onDone }: Props) => {
  const connected = useActiveWallet();
  const { connect } = useConnectModal();
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (connected?.getAccount() && !another) return onDone(connected);
    void connect({
      client,
      showThirdwebBranding: false,
      size: 'compact',
      wallets: thirdwebWallets,
      theme: thirdwebTheme,
    })
      // Rejected when it is closed without choosing one.
      .then(
        wallet => onDone(wallet ?? null),
        () => onDone(null),
      )
      .finally(cleanupThirdwebStyles);
  }, [another, connect, connected, onDone]);
  return null;
};

/**
 * The list of wallets, in thirdweb's own dialog. It must not open over ours:
 * a press in it is a press outside ours, which would close it. So the popup is
 * hidden meanwhile, and this is drawn beside it.
 */
const ChooseWallet = (props: Props) => (
  // The provider draws a spinner while it loads; the popup's page is no place for it.
  <View pointerEvents="none" className="absolute h-0 w-0 overflow-hidden">
    <DepositWalletProvider active>
      <Choose {...props} />
    </DepositWalletProvider>
  </View>
);

export default ChooseWallet;
