import { useQuery } from "@tanstack/react-query";
import { getItem, setItem } from "@rbx/core-lib/local-storage";
import "../constants/localStorageRegistry";
import useMountedValue from "../hooks/useMountedValue";
import { useNavCapability } from "./navCapabilities";

const localStorageKey = "my-library-nav";

const readCachedValues = (): Record<string, boolean> => {
  const localData = getItem(localStorageKey);
  if (localData == null || typeof localData !== "object") {
    return {};
  }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const userLookup = (localData as Record<string, unknown>).data;
  if (userLookup == null || typeof userLookup !== "object") {
    return {};
  }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return userLookup as Record<string, boolean>;
};

// The IXP read isn't cached across .NET page loads, so the last answer per user is kept in local
// storage and shown first; otherwise the item pops in and shifts the rows below it.
export const useMyLibraryNavEnabled = (id: number): boolean => {
  const isMyLibraryNavEnabled = useNavCapability("isMyLibraryNavEnabled");
  const userId = String(id);
  const cachedValue = useMountedValue(() => readCachedValues()[userId] === true, false);
  const { data } = useQuery({
    queryKey: ["my-library-nav-enabled"],
    queryFn: async () => {
      const isEnabled = (await isMyLibraryNavEnabled?.().catch(() => false)) === true;
      setItem(localStorageKey, { data: { ...readCachedValues(), [userId]: isEnabled } });
      return isEnabled;
    },
    enabled: isMyLibraryNavEnabled != null,
    staleTime: Infinity,
    placeholderData: cachedValue,
  });
  return isMyLibraryNavEnabled != null && data === true;
};
