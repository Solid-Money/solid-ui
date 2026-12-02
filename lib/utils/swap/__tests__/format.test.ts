import {
  formatSwapAmount,
  formatSwapTokenAmount,
  formatSwapUsd,
  groupAmountInput,
  sanitizeAmountInput,
  ungroupAmountInput,
} from '@/lib/utils/swap/format';

describe('swap number formatting', () => {
  it.each([
    [18.43, '18.43'],
    [19.8412, '19.84'],
    [145000, '145,000'],
    [0.0081234, '0.008123'],
    [0.00081234, '0.000812'],
    [0.5, '0.5'],
    [0, '0'],
    [0.0000001, '<0.000001'],
  ])('writes the amount %p as %p', (value, expected) => {
    expect(formatSwapAmount(value)).toBe(expected);
  });

  it.each([
    [19.94, '$19.94'],
    [1204.1, '$1,204.10'],
    [0.004, '<$0.01'],
    [0, '$0.00'],
  ])('writes $%p as %p', (value, expected) => {
    expect(formatSwapUsd(value)).toBe(expected);
  });

  it.each([
    ['18,43', 6, '18.43'],
    ['1.2.3', 6, '1.23'],
    ['0012', 6, '12'],
    ['.5', 6, '0.5'],
    ['1.1234567', 6, '1.123456'],
    ['1,234', 6, '1.234'],
    ['abc', 6, ''],
    ['5.', 6, '5.'],
  ])('keeps %p as %p for a %p-decimal token', (raw, decimals, expected) => {
    expect(sanitizeAmountInput(raw, decimals as number)).toBe(expected);
  });

  it('groups thousands while typing and keeps the point', () => {
    expect(groupAmountInput('1234567.5')).toBe('1,234,567.5');
    expect(groupAmountInput('1000.')).toBe('1,000.');
    expect(groupAmountInput('12')).toBe('12');
  });

  it.each([
    ['1,0000', '1,000', '10000'],
    ['1,00', '1,000', '100'],
    ['1,000.5', '1,000.', '1000.5'],
    ['1,000,', '1,000', '1000.'],
    ['12,', '12', '12.'],
    ['1,,000', '1,000', '1.000'],
    ['1,000.5,', '1,000.5', '1000.5'],
    ['1,234,567', '', '1234567'],
    ['18,43', '', '18.43'],
    ['18,43', '1,000', '18.43'],
    ['2,500', '1,000', '2500'],
    ['1000', '1,000', '1000'],
    ['2000', '1,000', '2000'],
    ['1,2,345', '12,345', '1.2345'],
  ])('reads %p, typed over %p, as %p', (text, shown, expected) => {
    expect(ungroupAmountInput(text, shown)).toBe(expected);
  });
});

describe('formatSwapTokenAmount', () => {
  const units = (value: string, decimals = 8) => ({
    raw: BigInt(value.replace('.', '').replace(/^0+(?=\d)/, '')),
    decimals,
  });

  it('writes amounts of 1 or more to two decimals by default', () => {
    expect(formatSwapTokenAmount(units('1.23456789'))).toBe('1.23');
  });

  it('takes more decimals above 1 for a coin whose fractions matter', () => {
    // A stock token: 0.0046 AAPLc is a dollar and more.
    expect(formatSwapTokenAmount(units('1.23456789'), 0, 4)).toBe('1.2346');
    expect(formatSwapTokenAmount(units('0.28283774'), 0, 4)).toBe('0.2828');
  });
});
