/**
 * Bikram Sambat date, shown beside the Gregorian one on the home header.
 *
 * Not implemented. A correct BS conversion needs the per-year month-length
 * table (the months are 29-32 days and vary year to year), and a date that is
 * off by one is worse than no date at all in an app people use to check
 * assignment deadlines. Wire this up to a vetted converter: the
 * `nepali-date-converter` package is the usual choice, and the home header
 * will start rendering it automatically.
 */
export function nepaliDate(date: Date): string | null {
  void date;
  return null;
}
