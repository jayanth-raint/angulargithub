// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// For local development, you can use these placeholder values.
// For a real development environment, consider using a local configuration
// or environment variables to manage these settings securely.
export const environment = {
  production: false,
  apiUrl: 'https://curtainmatrix.co.uk/devsource',
  apiKey: '736e789f-aa3c-459c-a5f0-848689f18de7',
  apiName: 'TRADEDOR',
  site: 'https://ecom.blindssoftware.com/',
  cart_productid: '7584',
  wooproduct:false,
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
