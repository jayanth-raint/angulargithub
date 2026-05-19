import { ChangeDetectorRef } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';

import { ProductGroupingComponent } from './product-grouping.component';
import { ApiService } from '../services/api.service';
import { WishlistService } from '../services/wishlist.service';

describe('ProductGroupingComponent', () => {
  function createComponent(
    apiOverrides: Partial<ApiService> = {},
    dependencyOverrides: {
      route?: Partial<ActivatedRoute>;
      router?: Partial<Router>;
      location?: Partial<Location>;
      wishlistService?: Partial<WishlistService>;
    } = {}
  ): ProductGroupingComponent {
    const route = {
      paramMap: of({ get: () => null }),
      queryParamMap: of({}),
      snapshot: { queryParams: {} },
      ...dependencyOverrides.route
    } as any as ActivatedRoute;
    const router = {
      navigate: jasmine.createSpy('navigate'),
      createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue('/product-grouping?f_colorname=white'),
      serializeUrl: jasmine.createSpy('serializeUrl').and.callFake((url) => String(url)),
      url: '/product-grouping',
      ...dependencyOverrides.router
    } as any as Router;
    const location = {
      replaceState: jasmine.createSpy('replaceState'),
      ...dependencyOverrides.location
    } as any as Location;
    const apiService = {
      getProductGroups: () => of({ result: {} }),
      getAllProductData: () => of({ result: { EcomProductlist: [] } }),
      getProductFabricMaterialGrid: () => of({ data: [], total: 0, total_pages: 0, page: 1 }),
      getAllCategoryList: () => of({ result: [] }),
      ...apiOverrides
    } as ApiService;
    const wishlistService = {
      items$: of([]),
      getItems: () => [],
      ...dependencyOverrides.wishlistService
    } as any as WishlistService;
    const cd = {
      markForCheck: () => {}
    } as ChangeDetectorRef;

    return new ProductGroupingComponent(route, router, location, apiService, wishlistService, cd);
  }

  it('captures category ids when mapping group products', () => {
    const component = createComponent();

    const groups = component['mapGroupSections']({
      'Single Roller Garage Doors': [
        { id: 1, product_name: 'Roller', pi_category: 3 },
        { id: 2, product_name: 'Accessory', categoryid: 2 }
      ]
    });

    expect(groups[0].products).toEqual([
      { id: 1, name: 'Roller', categoryId: 3 },
      { id: 2, name: 'Accessory', categoryId: 2 }
    ]);
  });

  it('shows only the configured garage door groups in the configured order', () => {
    const component = createComponent();
    const configuredGroups = [
      { slug: 'diy-roller-garage-door-kits', label: 'DIY Roller Garage Door Kits' },
      { slug: 'electric-roller-garage-doors', label: 'Electric Roller Garage Doors' },
      { slug: 'rd55-fixed-size-roller-garage-doors', label: 'RD55 Fixed Size Roller Garage Doors' }
    ];

    component['visibleProductGroupConfig'].splice(0, component['visibleProductGroupConfig'].length, ...configuredGroups);
    component['visibleProductGroupSlugs'].clear();
    component['visibleProductGroupOrder'].clear();
    component['visibleProductGroupLabels'].clear();

    configuredGroups.forEach((group, index) => {
      component['visibleProductGroupSlugs'].add(group.slug);
      component['visibleProductGroupOrder'].set(group.slug, index);
      component['visibleProductGroupLabels'].set(group.slug, group.label);
    });

    const groups = component['mapGroupSections']({
      'Electric Roller Garage Doors': [
        { id: 6, product_name: 'Electric Roller', pi_category: 3 }
      ],
      Accessories: [
        { id: 99, product_name: 'Accessory Pack', pi_category: 3 }
      ],
      'DIY roller garage door kits': [
        { id: 1, product_name: 'DIY Roller', pi_category: 3 }
      ],
      'RD55 Fixed Size Roller Garage Doors': [
        { id: 7, product_name: 'RD55 Roller', pi_category: 3 }
      ]
    });

    expect(groups.map((group) => group.name)).toEqual([
      'DIY Roller Garage Door Kits',
      'Electric Roller Garage Doors',
      'RD55 Fixed Size Roller Garage Doors'
    ]);
  });

  it('falls back to showing all groups when the visible product group config is empty', () => {
    const component = createComponent();
    component['visibleProductGroupConfig'].length = 0;

    const groups = component['mapGroupSections']({
      Accessories: [
        { id: 99, product_name: 'Accessory Pack', pi_category: 3 }
      ],
      'DIY roller garage door kits': [
        { id: 1, product_name: 'DIY Roller', pi_category: 3 }
      ],
      'Custom Group': [
        { id: 7, product_name: 'Custom Product', pi_category: 4 }
      ]
    });

    expect(groups.map((group) => group.name)).toEqual([
      'Accessories',
      'DIY roller garage door kits',
      'Custom Group'
    ]);
  });

  it('resolves product-scoped route aliases from ecommerce product detail names', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [] }));
    const component = createComponent(
      {
        getProductGroups: () => of({
          success: true,
          data: null,
          result: {
            'Single Door': [
              { id: 55, product_name: 'RD55', pi_category: 3 }
            ]
          }
        }),
        getAllProductData: () => of({
          success: true,
          data: null,
          result: {
            EcomProductlist: [
              {
                pei_productid: 55,
                pei_ecomProductName: 'RD55 Single Door',
                label: 'RD55',
                pi_category: 3
              }
            ]
          }
        }),
        getProductFabricMaterialGrid
      },
      {
        route: {
          paramMap: of({
            get: (key: string) => key === 'product' ? 'rd55-single-door' : null
          } as any),
          snapshot: {
            params: { product: 'rd55-single-door' },
            queryParams: {}
          } as any
        }
      }
    );

    component.ngOnInit();

    expect(component.noGroupMatch).toBeFalse();
    expect(component.scopedRouteProductId).toBe(55);
    expect(component.activeGroupProducts.map((product) => product.id)).toEqual([55]);
    expect(getProductFabricMaterialGrid).toHaveBeenCalled();
    expect(getProductFabricMaterialGrid.calls.mostRecent().args[1]).toEqual([55]);
    expect(getProductFabricMaterialGrid.calls.mostRecent().args[7]).toBeFalse();
  });

  it('limits all-groups products to categories 3, 4, and 5 when category ids are available', () => {
    const component = createComponent();

    component['allGroups'] = [
      {
        name: 'Blinds',
        routeSegment: 'blinds',
        productIds: [1, 2],
        products: [
          { id: 1, name: 'Roller', categoryId: 3 },
          { id: 2, name: 'Accessories', categoryId: 2 }
        ]
      },
      {
        name: 'Shutters',
        routeSegment: 'shutters',
        productIds: [3],
        products: [
          { id: 3, name: 'Plantation', categoryId: 5 }
        ]
      }
    ] as any;

    const products = component['buildAllGroupsSelectableProducts']();

    expect(products.map((product: any) => product.id)).toEqual([1, 3]);
  });

  it('falls back to all products when category ids are unavailable', () => {
    const component = createComponent();

    component['allGroups'] = [
      {
        name: 'Unknown',
        routeSegment: 'unknown',
        productIds: [1, 2],
        products: [
          { id: 1, name: 'One', categoryId: null },
          { id: 2, name: 'Two', categoryId: null }
        ]
      }
    ] as any;

    const products = component['buildAllGroupsSelectableProducts']();

    expect(products.map((product: any) => product.id)).toEqual([1, 2]);
  });

  it('preserves HTML in product descriptions for card rendering', () => {
    const component = createComponent();
    const htmlDescription = '<p><strong>Premium</strong> finish with <em>quiet</em> operation.</p>';

    const description = component.getProductDescription({
      ecomdescription: htmlDescription
    } as any);

    expect(description).toBe(htmlDescription);
  });

  it('prefers ecommerce product names over legacy productname values', () => {
    const component = createComponent();

    component['productMetaById'].set(101, {
      id: 101,
      name: 'Batch Ecommerce Name',
      frameImageUrl: '',
      description: '',
      descriptionHtml: '',
      inlineBannerUrl: ''
    });

    const product = {
      productid: 101,
      pei_ecomProductName: 'Grid Ecommerce Name',
      productname: 'Legacy Product Name'
    } as any;

    expect(component.getProductTitle(product)).toBe('Batch Ecommerce Name');
    expect(component.getProductDisplayName(product)).toBe('Batch Ecommerce Name');
  });

  it('registers ecommerce aliases from product_meta payloads with ecommerce product ids', () => {
    const component = createComponent();

    component['consumeProductMetaPayload']({
      product_detail: {
        pei_productid: 77,
        pei_ecomProductName: 'Ecommerce Product Alias'
      }
    });

    expect(component['resolveRequestedProductId']('ecommerce-product-alias')).toBe(77);
  });

  it('does not hide card images when frame composition is disabled', () => {
    const component = createComponent();
    (component as any).showFrameInGrid = false;

    expect(component.showFrameInGrid).toBeFalse();
    expect(component.isCardImageLoading('grouping::123')).toBeFalse();
  });

  it('requests refreshed filters when toggling a grouped filter', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [] }));
    const getAllCategoryList = jasmine.createSpy('getAllCategoryList').and.returnValue(of({ result: [] }));
    const component = createComponent({ getProductFabricMaterialGrid, getAllCategoryList });

    component['selectedGroupProductIds'] = [101];
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;

    jasmine.clock().install();
    try {
      component.onFilterToggle('color', 'white', true);

      expect(getProductFabricMaterialGrid).not.toHaveBeenCalled();

      jasmine.clock().tick(component['filterRequestDebounceMs']);

      expect(getProductFabricMaterialGrid).toHaveBeenCalledTimes(1);
      expect(getProductFabricMaterialGrid.calls.mostRecent().args[6]).toBeTrue();
      expect(getProductFabricMaterialGrid.calls.mostRecent().args[8]).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('folds a pending filter refresh into an immediate pagination request', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 24, total_pages: 3, page: 2, filters: [] }));
    const component = createComponent({ getProductFabricMaterialGrid });

    component['selectedGroupProductIds'] = [101];
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;
    component.totalPages = 3;
    component.currentPage = 1;

    jasmine.clock().install();
    try {
      component.onFilterToggle('color', 'white', true);

      expect(getProductFabricMaterialGrid).not.toHaveBeenCalled();

      component.goToNextPage();

      expect(getProductFabricMaterialGrid).toHaveBeenCalledTimes(1);
      expect(getProductFabricMaterialGrid.calls.mostRecent().args[6]).toBeTrue();

      jasmine.clock().tick(component['filterRequestDebounceMs']);

      expect(getProductFabricMaterialGrid).toHaveBeenCalledTimes(1);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('treats an empty grouped-grid filters array as authoritative when filters are unsupported', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [], filters_supported: false }));
    const getAllCategoryList = jasmine.createSpy('getAllCategoryList').and.returnValue(of({
      result: [
        {
          name: 'Color',
          values: [
            { name: 'White', id: 1, categoryid: 11 }
          ]
        }
      ]
    }));
    const component = createComponent({ getProductFabricMaterialGrid, getAllCategoryList });

    component['selectedGroupProductIds'] = [101];
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;

    component['loadGroupProducts'](true);

    expect(getAllCategoryList).not.toHaveBeenCalled();
    expect(component.filterCategories).toEqual([]);
    expect(component.hasSidebar).toBeFalse();
  });

  it('keeps the sidebar visible when dynamic filters are supported but the current response is empty', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [], filters_supported: true }));
    const component = createComponent({ getProductFabricMaterialGrid });

    component['selectedGroupProductIds'] = [101];
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;
    component['selectedFilters'] = {
      colorname: new Set(['white'])
    } as any;

    component['loadGroupProducts'](true);

    expect(component['selectedFilters']).toEqual({
      colorname: new Set(['white'])
    });
    expect(component.hasSidebar).toBeTrue();
  });

  it('keeps the sidebar visible when all local product selections are removed for a filterable group', () => {
    const component = createComponent();

    component['filtersSupportedByApi'] = true;
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;
    component['selectedGroupProductIds'] = [101];
    component['selectedFilters'] = {
      __products: new Set()
    } as any;
    component['localProductFilterDirty'] = true;

    component['loadGroupProducts'](true);

    expect(component.hasSidebar).toBeTrue();
  });

  it('clears stale non-local filters when the API reports filters are unsupported', () => {
    const component = createComponent();

    component['selectedFilters'] = {
      invalidfilter: new Set(['x']),
      colorname: new Set(['white', 'missing'])
    } as any;

    component['applyFilterCategories']([], false);

    expect(component['selectedFilters']).toEqual({});
  });

  it('prunes stale selected filters that are not present in the latest supported filter metadata', () => {
    const component = createComponent();

    component['selectedFilters'] = {
      invalidfilter: new Set(['x']),
      colorname: new Set(['white', 'missing'])
    } as any;

    component['applyFilterCategories']([
      {
        name: 'Colour',
        key: 'colorname',
        values: [
          {
            value: 'White',
            label: 'White',
            count: 1,
            image: '',
            id: 1,
            categoryId: 11
          }
        ]
      }
    ] as any, true);

    expect(component['selectedFilters']).toEqual({
      colorname: new Set(['white'])
    });
  });

  it('updates listing query params without triggering router navigation', () => {
    const createUrlTree = jasmine.createSpy('createUrlTree').and.returnValue('/product-grouping?sort=priceasc');
    const serializeUrl = jasmine.createSpy('serializeUrl').and.callFake((url) => String(url));
    const navigate = jasmine.createSpy('navigate');
    const replaceState = jasmine.createSpy('replaceState');
    const component = createComponent(
      {},
      {
        router: {
          createUrlTree,
          serializeUrl,
          navigate,
          url: '/product-grouping'
        },
        location: {
          replaceState
        }
      }
    );

    component.sortBy = 'priceasc';

    component['syncListingStateToUrl']();

    expect(createUrlTree).toHaveBeenCalled();
    expect(serializeUrl).toHaveBeenCalledWith('/product-grouping?sort=priceasc');
    expect(replaceState).toHaveBeenCalledWith('/product-grouping?sort=priceasc');
    expect(navigate).not.toHaveBeenCalled();
  });
});
