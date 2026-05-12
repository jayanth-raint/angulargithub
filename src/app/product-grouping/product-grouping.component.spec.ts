import { ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';

import { ProductGroupingComponent } from './product-grouping.component';
import { ApiService } from '../services/api.service';
import { WishlistService } from '../services/wishlist.service';

describe('ProductGroupingComponent', () => {
  function createComponent(apiOverrides: Partial<ApiService> = {}): ProductGroupingComponent {
    const route = {
      paramMap: of({ get: () => null }),
      queryParamMap: of({}),
      snapshot: { queryParams: {} }
    } as any as ActivatedRoute;
    const router = {
      navigate: jasmine.createSpy('navigate'),
      url: '/product-grouping'
    } as any as Router;
    const apiService = {
      getProductFabricMaterialGrid: () => of({ data: [], total: 0, total_pages: 0, page: 1 }),
      getAllCategoryList: () => of({ result: [] }),
      ...apiOverrides
    } as ApiService;
    const wishlistService = {
      items$: of([]),
      getItems: () => []
    } as any as WishlistService;
    const cd = {
      markForCheck: () => {}
    } as ChangeDetectorRef;

    return new ProductGroupingComponent(route, router, apiService, wishlistService, cd);
  }

  it('captures category ids when mapping group products', () => {
    const component = createComponent();

    const groups = component['mapGroupSections']({
      blinds: [
        { id: 1, product_name: 'Roller', pi_category: 3 },
        { id: 2, product_name: 'Accessory', categoryid: 2 }
      ]
    });

    expect(groups[0].products).toEqual([
      { id: 1, name: 'Roller', categoryId: 3 },
      { id: 2, name: 'Accessory', categoryId: 2 }
    ]);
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

  it('requests refreshed filters when toggling a grouped filter', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [] }));
    const getAllCategoryList = jasmine.createSpy('getAllCategoryList').and.returnValue(of({ result: [] }));
    const component = createComponent({ getProductFabricMaterialGrid, getAllCategoryList });

    component['selectedGroupProductIds'] = [101];
    component['activeGroupProducts'] = [{ id: 101, name: 'Roller', categoryId: 3 }] as any;

    component.onFilterToggle('color', 'white', true);

    expect(getProductFabricMaterialGrid).toHaveBeenCalled();
    expect(getProductFabricMaterialGrid.calls.mostRecent().args[6]).toBeTrue();
    expect(getProductFabricMaterialGrid.calls.mostRecent().args[8]).toBeTrue();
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
});
