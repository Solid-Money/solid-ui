import { useEffect, useState } from 'react';

import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceChat from '@/components/AiApi/workspace/AiWorkspaceChat';
import { waitingAiChat } from '@/lib/aiChat';

/** Chat with any model, paid from the key's balance. */
export default function AiApi3Chat() {
  const [chatId, setChatId] = useState<string | null>(null);
  // Back from paying to a question that was waiting for it.
  useEffect(() => setChatId(open => open ?? waitingAiChat()?.id ?? null), []);
  return (
    <AiWorkspace page="chat" chatId={chatId} onChat={setChatId} onNewChat={() => setChatId(null)}>
      {(context, notices) => (
        <AiWorkspaceChat context={context} notices={notices} chatId={chatId} onChat={setChatId} />
      )}
    </AiWorkspace>
  );
}
