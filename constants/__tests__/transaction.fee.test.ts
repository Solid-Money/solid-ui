import { getTransactionCategory, TRANSACTION_DETAILS } from '@/constants/transaction';
import { TransactionCategory, TransactionDirection, TransactionType } from '@/lib/types';

/**
 * The server writes these for a setup fee or a Solid Business pre-order, and
 * for a refund of one. Absent from TRANSACTION_DETAILS they would render with
 * no sign and an "Unknown" category.
 */
describe('fee transaction types', () => {
  it('shows a fee as money going out', () => {
    expect(TRANSACTION_DETAILS[TransactionType.FEE_PAYMENT]).toEqual({
      sign: TransactionDirection.OUT,
      category: TransactionCategory.FEE,
    });
  });

  it('shows a refund as money coming in', () => {
    expect(TRANSACTION_DETAILS[TransactionType.FEE_REFUND]).toEqual({
      sign: TransactionDirection.IN,
      category: TransactionCategory.FEE,
    });
  });

  it('is labelled a one-time fee, whatever its title', () => {
    expect(getTransactionCategory(TransactionType.FEE_PAYMENT, 'Card setup fee')).toBe(
      TransactionCategory.FEE,
    );
  });
});
