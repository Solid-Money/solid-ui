import { BalanceHeadline } from '@/components/BalanceHeadline';

interface SavingsBalanceHeadlineProps {
  balance: number;
}

/** `balance` is the total redeemable savings value in USD. */
const SavingsBalanceHeadline = ({ balance }: SavingsBalanceHeadlineProps) => (
  <BalanceHeadline label="Savings Balance" balance={balance} />
);

export default SavingsBalanceHeadline;
