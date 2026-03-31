// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// For local development, you can use these placeholder values.
// For a real development environment, consider using a local configuration
// or environment variables to manage these settings securely.
export const environment = {
  production: false,
  apiUrl: 'https://blindmatrix.software',
  apiKey: '0d5b2abe-d707-4eb3-a7cb-3f05a5e5d3fb',
  apiName: 'ECOMMERCE',
  site: 'https://blindssoftware.com',
  GROQ_API_KEY: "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",
  GROQ_MODEL: 'llama-3.1-8b-instant',
  aiIntentProxyUrl: '',
  loaderMode: 'topbar' as 'overlay' | 'topbar',
  loaderEnabled: true
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
