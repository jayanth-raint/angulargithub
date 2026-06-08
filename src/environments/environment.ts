// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// For local development, you can use these placeholder values.
// For a real development environment, consider using a local configuration
// or environment variables to manage these settings securely.
export const environment = {
  production: false,
  apiUrl: 'https://us.blindmatrix.software',
  apiKey: '250f9885-11f2-427e-9b1f-0dc7f8b98f8c',
  apiName: 'VISTABLINDSCANADA',
  site: 'https://vistablindscanada.com',
  cart_productid: '17710',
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
