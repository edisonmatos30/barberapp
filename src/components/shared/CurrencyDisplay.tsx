import { useAuth } from '@/features/auth/context/AuthContext';
import { formatCurrency, type CurrencyFormatConfig } from '@/utils/currencies';

export function CurrencyDisplay({
  amount,
  config,
  className,
}: {
  amount: number;
  config?: CurrencyFormatConfig;
  className?: string;
}) {
  const { activeTenant } = useAuth();
  const resolved: CurrencyFormatConfig = config ?? {
    currency_code: activeTenant?.currency_code,
    currency_symbol: activeTenant?.currency_symbol,
    locale: activeTenant?.locale,
  };

  return <span className={className}>{formatCurrency(amount, resolved)}</span>;
}
