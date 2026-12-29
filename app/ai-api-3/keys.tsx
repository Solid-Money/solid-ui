import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceKeys from '@/components/AiApi/workspace/AiWorkspaceKeys';

/** Every key on this balance: making, limiting and deleting them. */
export default function AiApi3Keys() {
  return (
    <AiWorkspace page="keys">
      {(context, notices) => <AiWorkspaceKeys context={context} notices={notices} />}
    </AiWorkspace>
  );
}
