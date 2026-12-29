import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceOverview from '@/components/AiApi/workspace/AiWorkspaceOverview';

/** Where "Get API key" leads: the key, the app it goes in, and topping up. */
export default function AiApi3Dashboard() {
  return (
    <AiWorkspace page="overview">
      {(context, notices) => <AiWorkspaceOverview context={context} notices={notices} />}
    </AiWorkspace>
  );
}
