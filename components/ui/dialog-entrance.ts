import { createContext, useContext } from 'react';

/** Tracks the entrance of native dialog content that is measured in window coordinates. */
export const DialogEntranceContext = createContext(true);

export const useDialogEntranceComplete = () => useContext(DialogEntranceContext);
