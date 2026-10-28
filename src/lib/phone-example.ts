import { getExampleNumber, isSupportedCountry } from "libphonenumber-js/min";
import examples from "libphonenumber-js/mobile/examples";

/**
 * A sample mobile number in the country's own format, with its calling
 * code (MA → "+212 6 50 12 34 56", US → "+1 201 555 0123"). For
 * placeholders only. Null if the country is unknown.
 */
export function exampleMobileNumber(country: string | null): string | null {
  if (!country || !isSupportedCountry(country)) return null;
  return getExampleNumber(country, examples)?.formatInternational() ?? null;
}
