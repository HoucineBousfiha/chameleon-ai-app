import Storage from "expo-sqlite/kv-store";

/**
 * Small app preferences that must be readable synchronously before the first
 * frame (launch flow, language). Not for drafts or anything large.
 */
export const preferences = {
  get(key: string): string | null {
    try {
      return Storage.getItemSync(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    Storage.setItemSync(key, value);
  },
  remove(key: string) {
    Storage.removeItemSync(key);
  },
};
