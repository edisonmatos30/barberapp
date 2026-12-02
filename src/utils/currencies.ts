export interface CurrencyPreset {
  id: string;
  country: string;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  timezone: string;
  flag: string;
}

export const COUNTRY_CURRENCY_PRESETS: CurrencyPreset[] = [
  {
    id: 'DO',
    country: 'República Dominicana',
    currency_code: 'DOP',
    currency_symbol: 'RD$',
    locale: 'es-DO',
    timezone: 'America/Santo_Domingo',
    flag: '🇩🇴',
  },
  {
    id: 'US',
    country: 'Estados Unidos',
    currency_code: 'USD',
    currency_symbol: '$',
    locale: 'en-US',
    timezone: 'America/New_York',
    flag: '🇺🇸',
  },
  {
    id: 'MX',
    country: 'México',
    currency_code: 'MXN',
    currency_symbol: '$',
    locale: 'es-MX',
    timezone: 'America/Mexico_City',
    flag: '🇲🇽',
  },
  {
    id: 'CO',
    country: 'Colombia',
    currency_code: 'COP',
    currency_symbol: '$',
    locale: 'es-CO',
    timezone: 'America/Bogota',
    flag: '🇨🇴',
  },
  {
    id: 'ES',
    country: 'España',
    currency_code: 'EUR',
    currency_symbol: '€',
    locale: 'es-ES',
    timezone: 'Europe/Madrid',
    flag: '🇪🇸',
  },
  {
    id: 'PE',
    country: 'Perú',
    currency_code: 'PEN',
    currency_symbol: 'S/',
    locale: 'es-PE',
    timezone: 'America/Lima',
    flag: '🇵🇪',
  },
  {
    id: 'CL',
    country: 'Chile',
    currency_code: 'CLP',
    currency_symbol: '$',
    locale: 'es-CL',
    timezone: 'America/Santiago',
    flag: '🇨🇱',
  },
  {
    id: 'AR',
    country: 'Argentina',
    currency_code: 'ARS',
    currency_symbol: '$',
    locale: 'es-AR',
    timezone: 'America/Argentina/Buenos_Aires',
    flag: '🇦🇷',
  },
  {
    id: 'CR',
    country: 'Costa Rica',
    currency_code: 'CRC',
    currency_symbol: '₡',
    locale: 'es-CR',
    timezone: 'America/Costa_Rica',
    flag: '🇨🇷',
  },
  {
    id: 'GT',
    country: 'Guatemala',
    currency_code: 'GTQ',
    currency_symbol: 'Q',
    locale: 'es-GT',
    timezone: 'America/Guatemala',
    flag: '🇬🇹',
  },
  {
    id: 'PA',
    country: 'Panamá',
    currency_code: 'PAB',
    currency_symbol: 'B/.',
    locale: 'es-PA',
    timezone: 'America/Panama',
    flag: '🇵🇦',
  },
  {
    id: 'PR',
    country: 'Puerto Rico',
    currency_code: 'USD',
    currency_symbol: '$',
    locale: 'es-PR',
    timezone: 'America/Puerto_Rico',
    flag: '🇵🇷',
  },
  {
    id: 'VE',
    country: 'Venezuela',
    currency_code: 'VES',
    currency_symbol: 'Bs.',
    locale: 'es-VE',
    timezone: 'America/Caracas',
    flag: '🇻🇪',
  },
];

export const COMMON_TIMEZONES: string[] = [
  'America/Santo_Domingo',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Puerto_Rico',
  'America/Mexico_City',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Costa_Rica',
  'America/Guatemala',
  'America/Panama',
  'America/Caracas',
  'Europe/Madrid',
];

export interface CurrencyFormatConfig {
  currency_code?: string;
  currency_symbol?: string;
  locale?: string;
}

/**
 * Formats an amount respecting tenant currency symbol and locale, with a clean fallback.
 */
export function formatCurrency(amount: number, config?: CurrencyFormatConfig): string {
  const code = config?.currency_code || 'USD';
  const symbol = config?.currency_symbol || '$';
  const locale = config?.locale || 'es-DO';

  try {
    const formattedNumber = new Intl.NumberFormat(locale, {
      minimumFractionDigits: code === 'CLP' ? 0 : 2,
      maximumFractionDigits: code === 'CLP' ? 0 : 2,
    }).format(amount);
    return `${symbol} ${formattedNumber}`;
  } catch {
    return `${symbol} ${amount.toFixed(2)}`;
  }
}
