// A missing rate cannot safely be multiplied by a token count (null coerces to zero).
export function completePricing(pin) {
  return (
    Array.isArray(pin.usdPerMillion) &&
    pin.usdPerMillion.length === 3 &&
    pin.usdPerMillion.every((rate) => Number.isFinite(rate) && rate >= 0)
  );
}
