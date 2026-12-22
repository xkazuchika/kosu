import { useSyncExternalStore } from "react";

/** ブラウザで操作できる状態になったら true。サーバー側の描画では false。 */
export function useIsHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

function subscribe() {
  return () => {};
}
