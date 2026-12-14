import { useSyncExternalStore } from "react";
import { currentPath, toHash } from "./routes";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function usePathname() {
  return useSyncExternalStore(subscribe, currentPath, () => "/overview");
}
export function useRouter() {
  return {
    push: (href: string) => { window.location.hash = toHash(href); },
    replace: (href: string) => { window.location.hash = toHash(href); },
    refresh: () => {},
    back: () => history.back(),
  };
}
export function useSearchParams() {
  return new URLSearchParams();
}
export function redirect(href: string): never {
  window.location.hash = toHash(href);
  throw new Error("redirect");
}
