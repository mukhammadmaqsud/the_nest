export interface MessengerAppearance { fontSize: 14 | 15 | 16; animations: boolean }
export const defaultAppearance: MessengerAppearance = { fontSize: 15, animations: true };
export const appearanceKey = (account: string) => `anordesk-messenger-appearance-${account}`;
export function parseAppearance(raw: string | null): MessengerAppearance {
  try {
    const value = raw ? JSON.parse(raw) : {};
    return { fontSize: [14, 15, 16].includes(value?.fontSize) ? value.fontSize : 15, animations: typeof value?.animations === 'boolean' ? value.animations : true };
  } catch { return { ...defaultAppearance }; }
}
