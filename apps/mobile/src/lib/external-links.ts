// Author: RAUSHAN KUMAR CHAUDHARY
import * as WebBrowser from 'expo-web-browser';

export const BUY_ME_A_COFFEE_URL = 'https://www.buymeacoffee.com/raushan2015';

/** Opens the project's Buy Me a Coffee page in the system browser. */
export async function openBuyMeACoffee(): Promise<void> {
  await WebBrowser.openBrowserAsync(BUY_ME_A_COFFEE_URL);
}
