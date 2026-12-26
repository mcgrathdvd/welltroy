export function compareQuotes(a, b) {
  const calculate = ({quantity, unit, extras}) => {
    if (!/^\d{1,8}$/.test(quantity) || Number(quantity) < 1 ||
        !/^\d{1,5}(\.\d{1,6})?$/.test(unit) || Number(unit) <= 0 ||
        !/^\d{1,9}(\.\d{1,2})?$/.test(extras)) throw new RangeError('Check the quantity, unit price and extra charges for each quote.');
    // Multiply in millionths, then round each goods subtotal to cents.
    const millionths = BigInt(Math.round(Number(unit) * 1e6));
    const cents = (millionths * BigInt(quantity) + 5000n) / 10000n + BigInt(Math.round(Number(extras) * 100));
    if (cents < 1n || cents > 100000000000000n) throw new RangeError('Check your currency and price units.');
    return {total: Number(cents) / 100, perPiece: Number(cents) / (100 * Number(quantity))};
  };
  return [calculate(a), calculate(b)];
}
