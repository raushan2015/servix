// Author: RAUSHAN KUMAR CHAUDHARY
jest.mock('expo-secure-store', () => {
  const secureStoreMemory = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    isAvailableAsync: jest.fn(async () => true),
    getItemAsync: jest.fn(async (key: string) => secureStoreMemory.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      secureStoreMemory.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      secureStoreMemory.delete(key);
    }),
    __clearMockStore: () => secureStoreMemory.clear(),
  };
});

jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string>>();
  const getMap = (id = 'default') => {
    let m = stores.get(id);
    if (!m) {
      m = new Map<string, string>();
      stores.set(id, m);
    }
    return m;
  };
  const createInstance = (cfg?: { id?: string }) => {
    const map = getMap(cfg?.id);
    return {
      getString: (k: string) => map.get(k),
      set: (k: string, v: string | number | boolean) => {
        map.set(k, String(v));
      },
      remove: (k: string) => map.delete(k),
      delete: (k: string) => {
        map.delete(k);
      },
      clearAll: () => map.clear(),
      getAllKeys: () => [...map.keys()],
    };
  };
  return {
    createMMKV: (cfg?: { id?: string }) => createInstance(cfg),
    MMKV: class {
      private inst;
      constructor(cfg?: { id?: string }) {
        this.inst = createInstance(cfg);
      }
      getString(k: string) {
        return this.inst.getString(k);
      }
      set(k: string, v: string | number | boolean) {
        this.inst.set(k, v);
      }
      remove(k: string) {
        return this.inst.remove(k);
      }
      delete(k: string) {
        this.inst.delete(k);
      }
      clearAll() {
        this.inst.clearAll();
      }
      getAllKeys() {
        return this.inst.getAllKeys();
      }
    },
    __clearAllMockMMKV: () => stores.forEach((m) => m.clear()),
  };
});

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'en', textDirection: 'ltr' }]),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto');
  return {
    randomUUID: jest.fn(() => nodeCrypto.randomUUID()),
  };
});

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => () => undefined),
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

jest.mock('expo-router', () => ({
  useIsFocused: jest.fn(() => true),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
  useSegments: () => [],
  Redirect: () => null,
  Stack: { Screen: () => null },
  Tabs: { Screen: () => null },
}));

jest.mock('react-native-marked', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ value }: { value: string }) => React.createElement(Text, null, value),
    useMarkdown: (value: string) => (value ? [React.createElement(Text, { key: 'md-0' }, value)] : []),
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: Record<string, unknown>) => React.createElement(View, props);
      },
    },
  );
});
