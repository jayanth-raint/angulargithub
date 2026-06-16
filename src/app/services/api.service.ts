import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';

interface ApiCommonParams {
  api_url: string;
  api_key: string;
  api_name: string;
  recipeid?: string;
  productid?: string;
  product_id?: string | number;
  [key: string]: any;
}

interface ApiResponse {
  success: boolean;
  data: any;
  message?: string;
  [key: string]: any;
  fullpriceobject?: any;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private apiUrl = 'http://localhost/wordpress/wp-content/plugins/blindmatrix-v4-api/api.php';
  private cache = new Map<string, Observable<ApiResponse>>();

  constructor(private http: HttpClient) { }

  private constructUrl(base: string, endpoint: string): string {
    return `${base.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
  }

  private getHeaders(api_name: string, api_key: string): HttpHeaders {
    return new HttpHeaders({
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'companyname': api_name,
      'platform': 'Ecommerce',
      'Ecommercekey': api_key,
      'activity': JSON.stringify({
        ipaddress: '',
        location: '',
        devicenameversion: '',
        browsernameversion: ''
      })
    });
  }

  callApi(
    method: string,
    passData: string,
    payload: any = null,
    node: boolean = false,
    appointment: boolean = false,
    api_url: string,
    api_key: string,
    api_name: string
  ): Observable<ApiResponse> {
    let url = '';
    if (appointment) {
      url = this.constructUrl(`${api_url}/api/public/api`, passData);
    } else if (node) {
      url = this.constructUrl(`${api_url}/nodeapi/`, passData);
    } else {
      url = this.constructUrl(`${api_url}/api/public/api`, passData);
    }

    const headers = this.getHeaders(api_name, api_key);

    switch (method.toUpperCase()) {
      case 'POST':
        return this.http.post<ApiResponse>(url, payload || {}, { headers }).pipe(
          catchError(this.handleError)
        );
      case 'PUT':
        return this.http.put<ApiResponse>(url, payload || {}, { headers }).pipe(
          catchError(this.handleError)
        );
      case 'GET':
      default:
        let params = new HttpParams();
        if (payload) {
          Object.keys(payload).forEach(key => {
            if (payload[key] !== undefined && payload[key] !== null) {
              params = params.set(key, payload[key].toString());
            }
          });
        }
        return this.http.get<ApiResponse>(url, { headers, params }).pipe(
          catchError(this.handleError)
        );
    }
  }

  private handleError(error: any): Observable<never> {
    console.error('API Error:', error);
    return throwError(() => new Error('An error occurred. Please try again later.'));
  }

  private cacheKey(prefix: string, params: any): string {
    return `${prefix}:${JSON.stringify(params)}`;
  }

  private filterPricedOptionData(optiondata: any): any {
    if (!Array.isArray(optiondata)) {
      return optiondata;
    }

    return optiondata
      .filter(option => Number(option?.hasprice) === 1)
      .map(option => {
        if (!option || typeof option !== 'object') {
          return option;
        }

        const { hasprice, ...rest } = option;
        return rest;
      });
  }

  private fromCacheOr<T extends ApiResponse>(key: string, factory: () => Observable<T>): Observable<T> {
    const cached = this.cache.get(key) as Observable<T> | undefined;
    if (cached) return cached;
    const obs = factory().pipe(shareReplay(1));
    this.cache.set(key, obs as any);
    return obs;
  }

  getProductData(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `getproductsdetails/${product_id}`;
    const key = this.cacheKey('productData', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }

  getProducts(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name } = params;
    const passData = 'getproducts';
    return this.callApi('GET', passData, null, false, false, api_url, api_key, api_name);
  }

  getProductGroups(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, ...payload } = params;
    const passData = 'getproductgroup';
    const key = this.cacheKey('productGroups', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }

  getAllProductData(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `getproductsdetails`;
    const key = this.cacheKey('productDataAll', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));

  }

  getRecipeList(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `products/recipe/list/${product_id}`;
    const key = this.cacheKey('recipeList', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, true, false, api_url, api_key, api_name));
  }

  getFractionList(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `appSetup/fractionlist/${product_id}`;
    const key = this.cacheKey('fractionList', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }

  getProductParameters(params: ApiCommonParams, recipeId: number): Observable<ApiResponse> {
    const { api_url, api_key, api_name, ...payload } = params;
    if (!recipeId) {
      return throwError(() => new Error('recipeid is required'));
    }
    const passData = `products/fields/withdefault/list/${recipeId}/1/0`;
    const key = this.cacheKey('productParams', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, true, false, api_url, api_key, api_name));
  }

  getCategoryList(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `getcategorylist/${product_id}`;
    const key = this.cacheKey('categoryList', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }

  getBrands(params: ApiCommonParams): Observable<ApiResponse> {
    const { api_url, api_key, api_name, ...payload } = params;
    const passData = 'getbrands';
    const key = this.cacheKey('brands', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }

  getFabricListView(
    params: ApiCommonParams,
    fieldsCategoryId: number,
    extraPayload: Record<string, any> = {},
    page: number = 1,
    perpage: number = 24
  ): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id } = params;
    const passData = `fabriclistview/${fieldsCategoryId}/${product_id}/?page=${page}&perpage=${perpage}`;
    const payload = { ...extraPayload };
    return this.callApi('POST', passData, payload, false, false, api_url, api_key, api_name);
  }
  getminandmax(params: ApiCommonParams, colorid: string, unittype: number, pricegroup: number, fabricFieldType: number): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, category } = params;
    const payload = {
      width: "0",
      drop: "0",
      unittype: unittype,
      mode: "both",
      pricegroup: pricegroup,
      colorid: colorid,
      fieldtypeid: fabricFieldType,
      fabriciddual: "",
      coloriddual: "",
      pricegroupdual: "",
      productid: product_id
    };

    const passData = `orderitems/check/widthdrop/minandmax/`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }
  getFractionData(params: ApiCommonParams, faction_value: any): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...payload } = params;
    const passData = `appSetup/fractionlist/${product_id}/-1/${faction_value}`;
    const key = this.cacheKey('fractionData', { passData, payload });
    return this.fromCacheOr(key, () => this.callApi('GET', passData, payload, false, false, api_url, api_key, api_name));
  }
  addToCart(
    formData: any,
    cart_productId: string,
    productId: number,
    apiUrl: string,
    cartproductName: string,
    priceData: any,
    vatpercentage: number,
    vatName: string,
    currenturl: string,
    productName: string,
    categoryId: number,
    visualizerImage?: string,
    action: string = "add_to_cart",
    colorid?: number,
    fabricid?: number,
    orderitemqty: number = 1
  ): Observable<ApiResponse> {

    let body = new HttpParams()
      .set('action', action)
      .set('cart_productid', cart_productId)
      .set('product_id', String(productId))
      .set('form_data', JSON.stringify(formData))
      .set('cart_product_name', cartproductName)
      .set('pricedata', JSON.stringify(priceData))
      .set('vatpercentage', String(vatpercentage))
      .set('vatname', vatName)
      .set('currenturl', currenturl)
      .set('product_name', productName)
      .set('category_id', String(categoryId))
      .set('orderitemqty', String(Math.max(Number(orderitemqty) || 1, 1)));

    if (visualizerImage) {
      body = body.set('visualizer_image', visualizerImage);
    }
    if (colorid !== undefined && colorid !== null) {
      body = body.set('color_id', String(colorid));
    }
    if (fabricid !== undefined && fabricid !== null) {
      body = body.set('fabric_id', String(fabricid));
    }

    const requestUrl = apiUrl.replace(/\/+$/, '') +
      '/wp-admin/admin-ajax.php?action=blindmatrix_api';

    return this.http.post<ApiResponse>(requestUrl, body.toString(), {
      headers: new HttpHeaders({
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
      })
    }).pipe(
      catchError(this.handleError)
    );
  }

  addFreeSample(siteUrl: string, payload: Record<string, any>): Observable<ApiResponse> {
    const requestUrl = `${String(siteUrl || '').replace(/\/+$/, '')}/wp-admin/admin-ajax.php`;
    let body = new HttpParams().set('action', 'add_freesample');

    Object.keys(payload || {}).forEach((key) => {
      const value = payload[key];
      if (value === null || value === undefined) {
        return;
      }
      const finalValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
      body = body.set(key, finalValue);
    });

    return this.http.post<ApiResponse>(requestUrl, body.toString(), {
      headers: new HttpHeaders({
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
      })
    }).pipe(
      catchError(this.handleError)
    );
  }

  calculateRules(
    params: ApiCommonParams,
    width: any = "",
    drop: any = "",
    unittype: any,
    supplierid: any,
    widthfieldtypeid: any,
    dropfieldtypeid: any,
    pricegroup: any,
    vatprice: any,
    optiondata: any,
    fabricid: any = "",
    colorid: any = "",
    orderitemdata: any = "",
    mode: number = 0,
    fabricFieldType: number = 0,
    recipeId: number,
    orderitemqty: number = 1
  ) {
    const { api_url, api_key, api_name, recipeid, product_id } = params;

    const payload = {
      vatpercentage: vatprice,
      blindopeningwidth: [],
      recipeid: recipeId,
      productid: product_id,
      orderitemdata: orderitemdata,
      supplierid: supplierid,
      mode: fabricFieldType === 21 ? "" : "pricetableprice",
      width: width,
      drop: drop,
      pricegroup: [pricegroup],
      pricegroupdual: "",
      pricegroupmulticurtain: [],
      customertype: 4,
      optiondata: optiondata,
      unittype: unittype,
      orderitemqty: Math.max(Number(orderitemqty) || 1, 1),
      jobid: null,
      customerid: "",
      rulemode: mode,
      productionoveridedata: [],
      widthfieldtypeid: widthfieldtypeid,
      dropfieldtypeid: dropfieldtypeid,
      overridetype: 1,
      overrideprice: "",
      fabricid: fabricid,
      fabriciddual: "",
      colorid: colorid,
      coloriddual: "",
      subfabricid: "",
      subcolorid: "",
      fabricmulticurtain: [],
      colormulticurtain: []
    };

    const passData = `orderitems/calculate/rules`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }

  relatedProducts(
    params: ApiCommonParams,
    category_id: number,
    related_fabric: number = 0,
    colorid: number = 0
  ): Observable<ApiResponse> {

 const { api_url, api_key, api_name, product_id } = params;


    let fabric_id = related_fabric || colorid;

  const payload: Record<string, any> = {
    productid: product_id,
  };

  if (fabric_id > 0) {
    payload['related_fabric'] = fabric_id;
  }

  if (colorid > 0) {
    payload['colorid'] = colorid;
  }


    const passData = `fabriclistview/${category_id}/${product_id}/?page=1&perpage=2000`;

    return this.callApi('POST', passData, payload, false, false, api_url, api_key, api_name);
  }

  getOptionlist(
    params: ApiCommonParams,
    level: number = 0,
    fieldtype: number,
    fabriccolor: number = 0,
    fieldid: number,
    filter: any,
    recipeId: number,
    page: number = 1,
    perpage: number = 2000
  ): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, ...rest } = params;

    if (!recipeId) {
      return throwError(() => new Error('recipeid is required'));
    }

    const payload = {
      customertype: 4,
      filterids: filter,
      productionformulalist: [],
      fieldselectedids: "",
      productid: product_id || null,
    };



    const safePage = Math.max(Number(page) || 1, 1);
    const safePerPage = Math.max(Number(perpage) || 2000, 1);
    const passData = `products/get/fabric/options/list/${recipeId}/${level}/0/${fieldtype}/${fabriccolor}/${fieldid}/?page=${safePage}&perpage=${safePerPage}`;

    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }

  filterbasedlist(
    params: ApiCommonParams,
    level: string = "",
    fabriccolor: string = "",
    fieldid: string = "",
    pricegroup: any = "",
    colorid: any = "",
    fabricid: any = "",
    unittype: any = "",
    fabricFieldType: number
  ): Observable<ApiResponse> {
    const { api_url, api_key, api_name, product_id, category } = params;
    const payload = {
      changedfieldtypeid: "",
      colorid: colorid,
      coloriddual: "",
      customertype: "4",
      drop: null,
      fabricid: fabricid,
      fabriciddual: "",
      fieldtypeid: fabricFieldType,
      lineitemselectedvalues: [],
      numFraction: null,
      orderItemId: "",
      orderitemselectedvalues: "",
      pricegroup: pricegroup,
      pricegroupdual: "",
      productid: product_id,
      selectedfieldids: "",
      selectedvalues: {
        supplierarray: [],
        pricegrouparray: []
      },
      subcolorid: "",
      subfabricid: "",
      supplier: "",
      unittype: unittype,
      width: null,
      level: level,
      fabriccolor: fabriccolor,
      fieldid: fieldid
    };

    const passData = `products/fields/filterbasedongeneraldata`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }

  sublist(
    params: ApiCommonParams,
    level: number = 2,
    fieldtype: number,
    optionlinkid: any,
    selectedvalue: any,
    masterparentfieldid: any,
    supplierid: any,
    recipeId: number
  ): Observable<ApiResponse> {
    const { api_url, api_key, api_name, recipeid, product_id } = params;
    const payload = {
      supplierid: supplierid,
      productid: product_id,
      optionid: [selectedvalue],
      subfieldoptionlinkid: [optionlinkid],
      productionformulalist: [],
      orderitemselectedvalues: {
        [masterparentfieldid]: [selectedvalue]
      }
    };

    const passData = `products/fields/list/0/${recipeId}/${level}/${fieldtype}/${masterparentfieldid}`;

    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }
  getVat(params: ApiCommonParams) {
    const { api_url, api_key, api_name, recipeid, product_id } = params;
    const payload = {
      productid: product_id,
    };
    const passData = `/job/get/vat/percentage/orderitem`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }
  getCurrencyConversion(params: ApiCommonParams, payload: Record<string, any> = {}) {
    const { api_url, api_key, api_name } = params;
    const passData = `customer/currency-conversion/`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }
  getPrice(params: ApiCommonParams,
    width: any = "",
    drop: any = "",
    unittype: any,
    supplierid: any,
    widthfieldtypeid: any,
    dropfieldtypeid: any,
    pricegroup: any,
    vatprice: any,
    optiondata: any,
    fabricid: any = "",
    colorid: any = "",
    netpricecomesfrom: any = "",
    costpricecomesfrom: any = "",
    productionmaterialcostprice: any = "",
    productionmaterialnetprice: any = "",
    productionmaterialnetpricewithdiscount: any = "",
    fabricFieldType: number = 0,
    orderitemqty: number = 1
  ) {
    const { api_url, api_key, api_name, recipeid, product_id } = params;
    const filteredOptionData = this.filterPricedOptionData(optiondata);
    const payload = {
      blindopeningwidth: [],
      productid: product_id,
      supplierid: supplierid,
      mode: fabricFieldType === 21 ? "" : "pricetableprice",
      width: width,
      drop: drop,
      pricegroup: [pricegroup],
      customertype: 4,
      optiondata: filteredOptionData,
      unittype: unittype,
      orderitemqty: Math.max(Number(orderitemqty) || 1, 1),
      jobid: null,
      overridetype: 1,
      overrideprice: "",
      overridevalue: null,
      vatpercentage: vatprice,
      costpriceoverride: 0,
      costpriceoverrideprice: 0,
      orderitemcostprice: 0,
      productionmaterialcostprice: productionmaterialcostprice,
      materialFormulaPrice: 0,
      productionmaterialnetprice: productionmaterialnetprice,
      productionmaterialnetpricewithdiscount: productionmaterialnetpricewithdiscount,
      overridepricevalue: 0,
      getpricegroupprice: 0,
      rulescostpricecomesfrom: costpricecomesfrom,
      rulesnetpricecomesfrom: netpricecomesfrom,
      fabricfieldtype: fabricFieldType,
      widthfieldtypeid: widthfieldtypeid,
      dropfieldtypeid: dropfieldtypeid,
      colorid: colorid,
      reportpriceresults: [],
      fabricid: fabricid,
      orderid: "",
      customerid: "",
      fabriciddual: [],
      fabricmulticurtain: [],
      coloriddual: [],
      subfabricid: "",
      subcolorid: "",
      pricegroupdual: "",
      pricegroupmulticurtain: []
    };
    const passData = `orderitems/calculate/option/price`;
    return this.callApi('POST', passData, payload, true, false, api_url, api_key, api_name);
  }


  searchProducts(params: ApiCommonParams, query: string): Observable<ApiResponse> {
    const { api_url, api_key, api_name } = params;
    const safeQuery = encodeURIComponent(query.trim());
    const passData = `products/search/${safeQuery}`;
    return this.callApi('GET', passData, null, true, false, api_url, api_key, api_name);
  }

  getAllCategoryList(params: ApiCommonParams, productIds: number[]): Observable<ApiResponse> {
    const { api_url, api_key, api_name } = params;
    return this.callApi('POST', 'allgetCategoryList', { productIds }, false, false, api_url, api_key, api_name);
  }

  getProductFabricMaterialGrid(
    params: ApiCommonParams,
    productIds: number[],
    filterData: Record<string, string[]> = {},
    sort: string = '',
    page: number = 1,
    perpage: number = 24,
    includeFilters: boolean = false,
    includeProductMeta: boolean = false,
    enableFacetedFilters?: boolean
  ): Observable<ApiResponse> {
    const { api_url, api_key, api_name } = params;
    return this.callApi('POST', 'productbasedfabricviewmaterialgrid', {
      productIds,
      filter_data: filterData,
      sort,
      page,
      perpage,
      include_filters: includeFilters,
      include_product_meta: includeProductMeta,
      enable_faceted_filters: enableFacetedFilters
    }, false, false, api_url, api_key, api_name);
  }
}
