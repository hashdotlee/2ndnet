import { serve } from 'inngest/next';
import { inngest } from '@/lib/inngest';
import { analyzeProductJob } from '@/inngest/functions/analyze-product';
import { postPublishEnrichJob } from '@/inngest/functions/post-publish-enrich';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [analyzeProductJob, postPublishEnrichJob],
});
