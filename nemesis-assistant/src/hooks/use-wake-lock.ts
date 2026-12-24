import { useEffect, useState } from "react";

// The TypeScript DOM library used by the app does not declare Screen Wake Lock.
type ScreenWakeLock = EventTarget & { released: boolean; release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: "screen") => Promise<ScreenWakeLock> } };

function release(lock: ScreenWakeLock): void {
  void lock.release().catch(() => undefined);
}

export function useWakeLock(enabled: boolean): "active" | "inactive" | "off" | "unsupported" {
  const wakeLock = typeof navigator === "undefined" ? undefined : (navigator as WakeLockNavigator).wakeLock;
  const [active, setActive] = useState(false);

  useEffect(() => {
    setActive(false);
    if (!enabled || !wakeLock?.request || typeof document === "undefined") return;

    let disposed = false;
    let pending = false;
    let retryOnVisibility = false;
    let lock: ScreenWakeLock | undefined;

    const onRelease = (event: Event) => {
      if (event.currentTarget !== lock) return;
      lock = undefined;
      setActive(false);
    };

    const acquire = async () => {
      if (disposed || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      if (pending) {
        retryOnVisibility = true;
        return;
      }

      pending = true;
      try {
        const acquired = await wakeLock.request("screen");
        if (disposed || document.visibilityState !== "visible") {
          release(acquired);
        } else if (!acquired.released) {
          lock = acquired;
          lock.addEventListener("release", onRelease, { once: true });
          setActive(true);
        }
      } catch {
        // The next foreground transition can retry if the OS denied this request.
      } finally {
        pending = false;
        if (retryOnVisibility) {
          retryOnVisibility = false;
          void acquire();
        }
      }
    };

    const onVisibilityChange = () => void acquire();
    document.addEventListener("visibilitychange", onVisibilityChange);
    void acquire();

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (lock) {
        lock.removeEventListener("release", onRelease);
        release(lock);
      }
    };
  }, [enabled, wakeLock]);

  if (!wakeLock?.request) return "unsupported";
  if (!enabled) return "off";
  return active ? "active" : "inactive";
}
