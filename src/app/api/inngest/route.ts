import { serve } from 'inngest/next';
import { inngest } from '@/lib/inngest';
import { analyzeProductJob } from '@/inngest/functions/analyze-product';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [analyzeProductJob],
});
