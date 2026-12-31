import { create } from 'zustand';

interface WirexQuestionnaireState {
  /**
   * Questionnaires (as `userId:questionnaireId`) whose card-screen notice was closed this session. Kept in
   * memory only: the questionnaire is mandatory, so the notice comes back the
   * next time the app starts.
   */
  dismissedIds: string[];
  dismiss: (questionnaireId: string) => void;
}

export const useWirexQuestionnaireStore = create<WirexQuestionnaireState>()(set => ({
  dismissedIds: [],
  dismiss: questionnaireId =>
    set(state => ({
      dismissedIds: [...state.dismissedIds.filter(id => id !== questionnaireId), questionnaireId],
    })),
}));
