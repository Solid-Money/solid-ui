import { identiconFor } from '@/components/AddressIdenticon';

const REAL = '0xb1e1f7807d802989eae36df7d919e119c1d47a81';
const FAKE = '0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81';

describe('address identicon', () => {
  it('is the same for the same address, whatever the case', () => {
    expect(identiconFor(REAL)).toEqual(identiconFor(REAL.toUpperCase().replace('0X', '0x')));
  });

  it('tells a lookalike apart from the address it imitates', () => {
    const real = identiconFor(REAL);
    const fake = identiconFor(FAKE);
    expect(real.cells).toHaveLength(25);
    expect(real.cells).not.toEqual(fake.cells);
  });

  it('is mirrored down the middle', () => {
    const { cells } = identiconFor(REAL);
    for (let row = 0; row < 5; row++) {
      expect(cells[row * 5]).toBe(cells[row * 5 + 4]);
      expect(cells[row * 5 + 1]).toBe(cells[row * 5 + 3]);
    }
  });
});
