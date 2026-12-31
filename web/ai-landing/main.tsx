import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiApi3Page from '@/app/ai-api-3';

export const Landing = ({ client = new QueryClient() }: { client?: QueryClient }) => (
  <StrictMode>
    <QueryClientProvider client={client}>
      <AiApi3Page />
    </QueryClientProvider>
  </StrictMode>
);
