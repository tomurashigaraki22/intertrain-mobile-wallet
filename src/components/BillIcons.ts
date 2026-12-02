import { FlashIcon, Invoice01Icon, SmartPhone01Icon, Tv01Icon, Wifi01Icon } from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@/components/Icon';
import type { BillCategory } from '@/lib/bills';

export const BILL_ICONS: Record<BillCategory | 'bills', IconSvgElement> = { airtime: SmartPhone01Icon, data: Wifi01Icon, electricity: FlashIcon, cable: Tv01Icon, bills: Invoice01Icon };
