import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react-native';
import { colors } from '@/theme';

export type { IconSvgElement };

/* Every icon in the app goes through here: Hugeicons stroke set, one stroke weight, ink by default. */
export function Icon({ icon, size = 22, color = colors.ink, strokeWidth = 1.7 }: { icon: IconSvgElement; size?: number; color?: string; strokeWidth?: number }) {
  return <HugeiconsIcon icon={icon} size={size} color={color} strokeWidth={strokeWidth} />;
}
