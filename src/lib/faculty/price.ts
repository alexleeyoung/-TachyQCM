// Price of a faculty year, with its optional launch price. Pure.

export interface PricedFacultyYear {
  priceDzd: number;
  promoPriceDzd: number | null;
  promoEndsAt: Date | null;
}

export interface CurrentPrice {
  /** What the student pays now. */
  price: number;
  /** The usual price (equal to `price` when no launch price applies). */
  regularPrice: number;
  /** End of the launch price while it applies, else null. */
  promoEndsAt: Date | null;
}

/** The launch price applies while now < promoEndsAt. */
export function currentPrice(year: PricedFacultyYear, now: Date): CurrentPrice {
  const promoActive =
    year.promoPriceDzd !== null && year.promoEndsAt !== null && now.getTime() < year.promoEndsAt.getTime();
  return promoActive
    ? { price: year.promoPriceDzd!, regularPrice: year.priceDzd, promoEndsAt: year.promoEndsAt }
    : { price: year.priceDzd, regularPrice: year.priceDzd, promoEndsAt: null };
}
