import { create } from 'zustand';

interface StoreUpdateGateState {
  /** `StoreUpdateGate` covers the app: this build is below the minimum version. */
  blocking: boolean;
  setBlocking: (blocking: boolean) => void;
}

/**
 * Whether the "Update Solid" gate is up. A native `Modal` shows above every
 * view, the gate included, so the hosts that open one on their own (What's
 * New, the device check) stay closed while it is.
 */
export const useStoreUpdateGateStore = create<StoreUpdateGateState>(set => ({
  blocking: false,
  setBlocking: blocking => set({ blocking }),
}));
