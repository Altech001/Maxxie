const isNode = typeof window === 'undefined';

interface FakeStorage {
  _data: Map<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const createFakeStorage = (): FakeStorage => {
  const _data = new Map<string, string>();
  return {
    _data,
    getItem: (key: string) => _data.get(key) ?? null,
    setItem: (key: string, value: string) => { _data.set(key, value); },
    removeItem: (key: string) => { _data.delete(key); },
  };
};

const storage: Storage | FakeStorage = isNode ? createFakeStorage() : window.localStorage;

const toSnakeCase = (str: string): string => {
  return str.replace(/([A-Z])/g, '_$1').toLowerCase();
};

interface GetAppParamOptions {
  defaultValue?: string;
  removeFromUrl?: boolean;
}

const getAppParamValue = (
  paramName: string,
  { defaultValue, removeFromUrl = false }: GetAppParamOptions = {}
): string | null => {
  if (isNode) {
    return defaultValue ?? null;
  }
  const storageKey = `maxxie_${toSnakeCase(paramName)}`;
  const urlParams = new URLSearchParams(window.location.search);
  const searchParam = urlParams.get(paramName);
  if (removeFromUrl) {
    urlParams.delete(paramName);
    const newUrl = `${window.location.pathname}${
      urlParams.toString() ? `?${urlParams.toString()}` : ''
    }${window.location.hash}`;
    window.history.replaceState({}, document.title, newUrl);
  }
  if (searchParam) {
    storage.setItem(storageKey, searchParam);
    return searchParam;
  }
  if (defaultValue) {
    storage.setItem(storageKey, defaultValue);
    return defaultValue;
  }
  const storedValue = storage.getItem(storageKey);
  if (storedValue) {
    return storedValue;
  }
  return null;
};

export interface AppParams {
  appId: string | null;
  token: string | null;
  fromUrl: string | null;
  functionsVersion: string | null;
  appBaseUrl: string | null;
}

const getAppParams = (): AppParams => {
  if (getAppParamValue('clear_access_token') === 'true') {
    storage.removeItem('maxxie_access_token');
    storage.removeItem('token');
  }
  return {
    appId: getAppParamValue('app_id', { defaultValue: import.meta.env.VITE_MAXXIE_APP_ID || import.meta.env.VITE_BASE44_APP_ID }),
    token: getAppParamValue('access_token', { removeFromUrl: true }),
    fromUrl: getAppParamValue('from_url', { defaultValue: window.location.href }),
    functionsVersion: getAppParamValue('functions_version', { defaultValue: import.meta.env.VITE_MAXXIE_FUNCTIONS_VERSION || import.meta.env.VITE_BASE44_FUNCTIONS_VERSION }),
    appBaseUrl: getAppParamValue('app_base_url', { defaultValue: import.meta.env.VITE_MAXXIE_APP_BASE_URL || import.meta.env.VITE_BASE44_APP_BASE_URL }),
  };
};

export const appParams: AppParams = {
  ...getAppParams(),
};
