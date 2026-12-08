import { computeAmount } from './pricing';

describe('computeAmount', () => {
  it('applies a percentage discount', () => {
    expect(computeAmount(80, 20).toString()).toBe('64');
  });

  it('keeps the fare when the discount is 0', () => {
    expect(computeAmount('120.00', '0.00').toString()).toBe('120');
  });

  it('rounds to 2 decimals (half up)', () => {
    expect(computeAmount('33.33', 50).toString()).toBe('16.67');
    expect(computeAmount('85.50', 20).toString()).toBe('68.4');
  });

  it('gives 0 for a 100 percent discount', () => {
    expect(computeAmount(80, 100).toString()).toBe('0');
  });
});
