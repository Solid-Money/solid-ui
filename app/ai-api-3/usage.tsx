import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceUsage from '@/components/AiApi/workspace/AiWorkspaceUsage';

/** What is left, where it went and what was paid. */
export default function AiApi3Usage() {
  return (
    <AiWorkspace page="usage">
      {(context, notices) => <AiWorkspaceUsage context={context} notices={notices} />}
    </AiWorkspace>
  );
}
