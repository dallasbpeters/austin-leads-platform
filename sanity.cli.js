import { defineCliConfig } from 'sanity/cli'

import { dataset, projectId, studioDeploymentAppId } from './src/sanity/env'

export default defineCliConfig({
  api: {
    projectId: projectId || 'missing-project-id',
    dataset,
  },
  /*
   * The production Studio and the preview Studio (dataset `preview`, used by
   * outside partners) are separate hosted apps. SANITY_STUDIO_PREVIEW_APP_ID
   * picks the preview one when deploying with SANITY_STUDIO_DATASET=preview.
   */
  deployment: {
    appId:
      dataset === 'production'
        ? studioDeploymentAppId
        : process.env.SANITY_STUDIO_PREVIEW_APP_ID || 'lbkvp1eqvq2ep4qml25x33ud',
  },
})
