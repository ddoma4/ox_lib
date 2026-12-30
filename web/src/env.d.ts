/// <reference types="vite/client" />
declare const __OX_SEED__: string;

interface Window {
  invokeNative?: (native: string, arg: string) => void;
  GetParentResourceName?: () => string;
}
