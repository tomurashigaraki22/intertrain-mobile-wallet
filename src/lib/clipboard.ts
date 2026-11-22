import { Share } from 'react-native';

/* Copy text. Uses the clipboard when this build has it; an older build falls back to the share sheet, which has Copy. */
let clip: { setStringAsync(t: string): Promise<boolean> } | null = null;
try { clip = require('expo-clipboard'); } catch { clip = null; }

export async function copy(text: string): Promise<'copied' | 'shared'> {
  if (clip) { try { await clip.setStringAsync(text); return 'copied'; } catch { /* fall through */ } }
  await Share.share({ message: text });
  return 'shared';
}
