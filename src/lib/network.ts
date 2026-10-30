import { requireOptionalNativeModule } from "expo";
import type * as ExpoNetwork from "expo-network";

// Connectivity, for sending analyses only when they can go through (PLAN.md
// sign-in rules: offline "Analyze" waits for the connection) and for
// "Wi-Fi only for video uploads". expo-network is native: a development
// build made before it was added has no such module, so it's loaded only
// when present; without it the app behaves as before (always "online",
// connection type unknown).

export type Connection = {
  online: boolean;
  /** wifi, cellular, other (ethernet, VPN…) or unknown. */
  type: "wifi" | "cellular" | "other" | "unknown";
};

let network: typeof ExpoNetwork | null | undefined;

function load(): typeof ExpoNetwork | null {
  if (network !== undefined) return network;
  network = requireOptionalNativeModule("ExpoNetwork")
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("expo-network") as typeof ExpoNetwork)
    : null;
  return network;
}

function toConnection(state: ExpoNetwork.NetworkState): Connection {
  const N = load()!;
  // Unknown reachability (iOS sometimes) counts as online: the request
  // itself will tell.
  const online = state.isConnected !== false && state.isInternetReachable !== false;
  const type =
    state.type === N.NetworkStateType.WIFI
      ? "wifi"
      : state.type === N.NetworkStateType.CELLULAR
        ? "cellular"
        : state.type === N.NetworkStateType.NONE
          ? "unknown"
          : state.type === N.NetworkStateType.UNKNOWN
            ? "unknown"
            : "other";
  return { online, type };
}

export async function currentConnection(): Promise<Connection> {
  const N = load();
  if (!N) return { online: true, type: "unknown" };
  try {
    return toConnection(await N.getNetworkStateAsync());
  } catch {
    return { online: true, type: "unknown" };
  }
}

/** Calls `listener` whenever the connection changes. */
export function onConnectionChange(listener: (c: Connection) => void) {
  const N = load();
  if (!N) return () => {};
  const subscription = N.addNetworkStateListener((state) =>
    listener(toConnection(state)),
  );
  return () => subscription.remove();
}

/** Whether the new native module is in this build (the setting needs it). */
export const canDetectConnectionType = () => load() !== null;
