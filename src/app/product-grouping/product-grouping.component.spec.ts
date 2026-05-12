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
  });

  it('falls back to category-list filters when the grouped-grid API returns an empty filters array', () => {
    const getProductFabricMaterialGrid = jasmine.createSpy('getProductFabricMaterialGrid')
      .and.returnValue(of({ data: [], total: 0, total_pages: 0, page: 1, filters: [] }));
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

    expect(getAllCategoryList).toHaveBeenCalled();
    expect(component.filterCategories).toEqual([
      {
        name: 'Color',
        key: 'color',
        values: [
          {
            value: 'White',
            label: 'White',
            count: null,
            image: '',
            id: 1,
            categoryId: 11
          }
        ]
      }
    ]);
  });
});
