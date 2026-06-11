import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, Subscription, forkJoin, from, of, Observable } from 'rxjs';
import { catchError, finalize, map, mergeMap, reduce, switchMap, takeUntil } from 'rxjs/operators';
import { ApiService } from '../services/api.service';
import { environment } from '../../environments/environment';
import { ProductPreloadService } from '../services/product-preload.service';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FreesampleComponent } from '../freesample/freesample.component';
import { WishlistItem, WishlistService } from '../services/wishlist.service';
import Swal from 'sweetalert2';

interface ListingCategoryValue {
  name: string;
  id: string | number;
  categoryid?: string | number;
  img?: string;
  optionCount?: number | null;
  normalizedName?: string;
  resolvedImg?: string;
}

interface ListingCategory {
  name: string;
  id: string | number;
  values: ListingCategoryValue[];
}

interface ListingProductItem {
  pei_productid?: string | number;
  productname?: string;
  metadescription?: string;
  ecomdescription?: string;
  description?: string;
  fd_id?: string | number;
  fabricid?: string | number;
  fabricname?: string;
  fabric_name?: string;
  cd_id?: string | number;
  colorid?: string | number;
  colorname?: string;
  color_name?: string;
  suppliername?: string;
  supplier_name?: string;
  supplier?: string;
  supplierid?: string | number;
  supplier_id?: string | number;
  groupid?: string | number;
  pricegroupid?: string | number;
  matmapid?: string | number;
  prices?: string;
  category?: string | number;
  pricetablesupplier?: string;
  salecount?: string | number;
  minprice?: string | number;
  minimum_price?: string | number;
  price?: string | number;
  ecom_unitcost?: string | number;
  unitcost?: string | number;
  extraoffer?: string | number;
  extra_offer?: string | number;
  colorimage?: string;
  color_image?: string;
  optionimage?: string;
  option_image?: string;
  __listing?: ListingProductComputed;
  __trackKey?: string;
  __variantKey?: string;
  __wishlistKey?: string;
  __freeSampleData?: Record<string, any>;
  [key: string]: any;
}

interface ListingProductComputed {
  imageUrl: string;
  displayName: string;
  swatchName: string;
  colorName: string;
  description: string;
  categoryLabel: string;
  price: number;
  originalPrice: number;
  offerPercent: number;
  savingsAmount: number;
}

interface TransparentHoleRegion {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  found: boolean;
}

interface ListingFabricGroup {
  key: string;
  fabricName: string;
  variants: ListingProductItem[];
  previewVariants: ListingProductItem[];
  hiddenVariantCount: number;
  hasMoreVariants: boolean;
  activeVariant: ListingProductItem;
}

interface ListingActiveFilterChip {
  key: string;
  categoryKey: string;
  categoryName: string;
  normalizedValue: string;
  valueName: string;
  label: string;
}

interface ListingFilterCategoryView {
  category: ListingCategory;
  values: ListingCategoryValue[];
  totalOptionCount: number;
  selectedOptionCount: number;
}

interface WishlistRefreshProductData {
  productId: number;
  items: ListingProductItem[];
}

type SortKey = 'defaultsorting' | 'bestselling' | 'priceasc' | 'pricedesc';

@Component({
  selector: 'app-product-listing',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    FreesampleComponent
  ],
  templateUrl: './product-listing.component.html',
  styleUrls: ['./product-listing.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductListingComponent implements OnInit, OnDestroy {
  @ViewChild('sortDropdownRef') sortDropdownRef?: ElementRef<HTMLElement>;
  private destroy$ = new Subject<void>();
  private listRequestSub: Subscription | null = null;
  private listRequestVersion = 0;
  private productDataPayload: any = null;
  private parameters_data: any[] = [];
  private shouldRestoreListingScroll = false;
  private readonly listingScrollStoragePrefix = 'listing_scroll::';
  private readonly listingScrollPendingStorageKey = 'listing_scroll_pending';
  private listingScrollRestoreTimerId: ReturnType<typeof setTimeout> | null = null;
  private listingScrollRestoreRafId: number | null = null;
  private resizeDebounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private listFetchDebounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private wishlistRefreshSub: Subscription | null = null;
  private listingRecipeId = 0;
  private listingParametersData: any[] = [];
  private accessoriesCatalogProducts: any[] = [];
  private accessoryOptionsByProductCache = new Map<number, ListingProductItem[]>();
  private isLoadingMoreAllAccessories = false;
  private loadedAllAccessoriesChunkPages = 0;
  private selectedAccessorySupplierId = 0;
  private accessoryRulesCount = 0;
  private accessoryFormulaCount = 0;
  private accessoryNetPriceComesFrom = '';
  private accessoryCostPriceComesFrom = '';
  private accessoryQuantityByKey: Record<string, number> = {};

  isLoading = false;
  isListLoading = false;
  isAddingAccessoryToCart = false;
  addingAccessoryCartKey: string | null = null;
  errorMessage: string | null = null;
  listErrorMessage: string | null = null;

  params: any = {};
  productId = 0;
  cartProductId = 0;
  productTitle = '';
  productDescription = '';
  productSlug = '';
  bannerImageUrl = '';
  inlineBannerUrl = '';
  listingFrameImageUrl = '';
  productCategory = 0;
  ecomFreeSample = false;
  ecomSamplePrice = 0;
  fieldscategoryid = 20;

  gridColumns = 3;
  isMobileViewport = false;
  isMobileFilterDrawerOpen = false;
  isWishlistPopupOpen = false;
  isWishlistRefreshing = false;
  wishlistRefreshError: string | null = null;
  isSortMenuOpen = false;
  sortBy: SortKey = 'defaultsorting';
  currencySymbol = '\u00A3';
  // VAT properties for add to cart
  vatpercentage = 0;
  vatname = '';
  pricedata: any = [];
  // Component-level toggle: set true to show Supplier/Brands filter category.
  showSupplierBrandsCategory = false;
  // Component-level toggle: set true to enable grouped Fabric view switch.
  enableFabricGroupedView = true;
  // Only listing category 3 supports grouped fabric view.
  private readonly fabricViewCategoryId = 3;
  private readonly accessoriesProductCategoryId = 2;
  private readonly blindsVisualFilterCategoryIds = new Set<number>([3, 4]);
  // Component-level toggle: set false to hide frame in listing cards.
  showFrameInProductListing = true;
  // Component-level toggle: set false to hide top banner.
  // When hidden, breadcrumb is shown under the listing page title.
  showListingBanner = false;
  // Component-level toggle: set false to disable wishlist feature entirely.
  enableWishlist = true;
  catalogViewMode: 'products' | 'fabrics' = 'products';

  categories: ListingCategory[] = [];
  hasSidebarFilters = false;
  paginatedProducts: ListingProductItem[] = [];
  fabricGroups: ListingFabricGroup[] = [];
  paginatedFabricGroups: ListingFabricGroup[] = [];
  private selectedFabricVariantByGroup: Record<string, string> = {};
  private hoveredFabricVariantByGroup: Record<string, string> = {};
  private hoveredProductSwatchSlots = new Set<string>();
  fabricColorPopupGroupKey: string | null = null;
  selectedCategoryValues: Record<string, Set<string>> = {};
  collapsedFilterGroups: Record<string, boolean> = {};
  filterSearchTerm = '';
  pageSizeOptions: number[] = [12, 24, 48, 96];
  pageSize = 24;
  pageIndex = 0;
  totalProducts = 0;
  totalPages = 0;
  private readonly fabricFetchPerPage = 2000;
  private readonly fabricColorPreviewLimitMobile = 10;
  private readonly fabricColorPreviewLimitDesktopGrid = 5;
  private readonly fabricColorPreviewLimitDesktopList = 15;
  readonly skeletonCards = Array.from({ length: 6 });
  readonly skeletonFilterBlocks = Array.from({ length: 3 });
  readonly skeletonFilterLines = Array.from({ length: 4 });
  readonly sortOptions: Array<{ value: SortKey; label: string }> = [
    { value: 'defaultsorting', label: 'Default sorting' },
    { value: 'bestselling', label: 'Bestselling' },
    { value: 'priceasc', label: 'Price: Low to High' },
    { value: 'pricedesc', label: 'Price: High to Low' }
  ];

  readonly imgpath = `${environment.apiUrl}/api/public/storage/attachments/${environment.apiName}/material/colour/`;
  private readonly composedImageCacheLimit = 120;
  private readonly imageLoadPromiseCacheLimit = 300;
  private readonly frameTransparentRegionCacheLimit = 200;
  private readonly lastRenderedFabricGroupImageCacheLimit = 400;
  private readonly listingCardImageStateCacheLimit = 500;
  private readonly frameAlphaThreshold = 245;
  private readonly listingFrameHolePaddingRatio = 0.05;
  private readonly listingFrameColorBleedRatio = 1.12;
  private composedListingImageMap = new Map<string, string>();
  private composingListingImageKeys = new Set<string>();
  private failedListingImageKeys = new Set<string>();
  private imageLoadPromiseCache = new Map<string, Promise<HTMLImageElement>>();
  private frameTransparentRegionCache = new Map<string, TransparentHoleRegion>();
  private lastRenderedFabricGroupImageMap = new Map<string, string>();
  private listingCardImageSrcBySlot = new Map<string, string>();
  private listingCardImageLoadedBySlot = new Map<string, boolean>();
  private listingCompositionQueue: Array<{ key: string; frameUrl: string; colorUrl: string }> = [];
  private activeListingCompositions = 0;
  private readonly maxParallelListingCompositions = 4;
  private readonly mobileViewportMaxWidth = 860;
  private readonly forceListViewportMaxWidth = 640;
  private readonly frameHiddenProductIds = new Set<number>([4, 5]);
  private forceListByMobileViewport = false;
  private lastDesktopGridColumns = this.gridColumns;

  get canUseFabricView(): boolean {
    return this.enableFabricGroupedView && this.productCategory === this.fabricViewCategoryId;
  }

  get isFabricViewMode(): boolean {
    return this.canUseFabricView && this.catalogViewMode === 'fabrics';
  }

  get shouldHideFrameForCurrentProduct(): boolean {
    const currentProductId = this.productId || this.toNumber(this.params?.product_id);
    return this.frameHiddenProductIds.has(currentProductId);
  }
  private get isAccessoriesListing(): boolean {
    return this.productCategory === this.accessoriesProductCategoryId;
  }

  get showListGridViewToggle(): boolean {
    if(2 == this.productCategory){
      return false;
    }
    return !this.forceListByMobileViewport;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private apiService: ApiService,
    private productPreloadService: ProductPreloadService,
    private wishlistService: WishlistService,
    private cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.applyViewportMode();
    if (this.enableWishlist) {
      this.wishlistService.items$.pipe(takeUntil(this.destroy$)).subscribe(() => {
        this.cd.markForCheck();
      });
    }
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe((routeParams) => {
      const queryParams = this.route.snapshot.queryParams || {};
      this.applyGridColumnsFromQueryParams(queryParams);
      const productId = routeParams['product_id'] ?? queryParams['product_id'];
      const routeCartProductId = this.resolveCartProductId(routeParams, queryParams);
      this.shouldRestoreListingScroll =
        this.router.getCurrentNavigation()?.trigger === 'popstate' || this.hasPendingScrollRestore();

      if (!productId) {
        this.errorMessage = 'Missing product id for listing page.';
        this.cd.markForCheck();
        return;
      }

      this.params = {
        ...queryParams,
        ...routeParams,
        product_id: productId,
        cart_productid: routeCartProductId,
        api_url: environment.apiUrl,
        api_key: environment.apiKey,
        api_name: environment.apiName,
        site: environment.site
      };

      this.loadListingData();
    });
  }

  ngOnDestroy(): void {
    this.listRequestSub?.unsubscribe();
    this.wishlistRefreshSub?.unsubscribe();
    if (this.resizeDebounceTimerId !== null) {
      clearTimeout(this.resizeDebounceTimerId);
      this.resizeDebounceTimerId = null;
    }
    if (this.listFetchDebounceTimerId !== null) {
      clearTimeout(this.listFetchDebounceTimerId);
      this.listFetchDebounceTimerId = null;
    }
    this.clearListingScrollRestoreHandles();
    this.composingListingImageKeys.clear();
    this.failedListingImageKeys.clear();
    this.imageLoadPromiseCache.clear();
    this.frameTransparentRegionCache.clear();
    this.composedListingImageMap.clear();
    this.listingCompositionQueue = [];
    this.activeListingCompositions = 0;
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.resizeDebounceTimerId !== null) {
      clearTimeout(this.resizeDebounceTimerId);
    }
    this.resizeDebounceTimerId = setTimeout(() => {
      this.resizeDebounceTimerId = null;
      this.applyViewportMode();
    }, 120);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.isSortMenuOpen) {
      return;
    }
    const dropdownElement = this.sortDropdownRef?.nativeElement;
    const targetNode = event.target as Node | null;
    if (!dropdownElement || !targetNode || !dropdownElement.contains(targetNode)) {
      this.isSortMenuOpen = false;
      this.cd.markForCheck();
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKeydown(event: Event): void {
    if (this.isWishlistPopupOpen) {
      event.preventDefault();
      this.isWishlistPopupOpen = false;
      this.cd.markForCheck();
      return;
    }
    if (this.fabricColorPopupGroupKey) {
      event.preventDefault();
      this.fabricColorPopupGroupKey = null;
      this.cd.markForCheck();
      return;
    }
    if (!this.isSortMenuOpen) {
      return;
    }
    event.preventDefault();
    this.isSortMenuOpen = false;
    this.cd.markForCheck();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (!this.shouldAutoLoadMoreAllAccessories()) {
      return;
    }

    const scrollPosition = (window.scrollY || window.pageYOffset || 0) + window.innerHeight;
    const threshold = Math.max(document.documentElement.scrollHeight - 320, 0);
    if (scrollPosition < threshold) {
      return;
    }

    this.loadNextAllAccessoriesChunk();
  }

  private applyViewportMode(): void {
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const nextIsMobile = viewportWidth <= this.mobileViewportMaxWidth;
    const shouldForceListByViewport = this.shouldForceListByViewport(viewportWidth);
    let shouldMarkForCheck = false;

    if (this.isMobileViewport !== nextIsMobile) {
      this.isMobileViewport = nextIsMobile;
      shouldMarkForCheck = true;
      // Recompute preview chips count when switching desktop/mobile.
      if (this.isFabricViewMode && this.paginatedProducts.length) {
        this.rebuildFabricGroups(this.paginatedProducts);
      }
    }

    if (nextIsMobile && this.isSortMenuOpen) {
      this.isSortMenuOpen = false;
      shouldMarkForCheck = true;
    }

    if (shouldForceListByViewport) {
      if (this.gridColumns !== 1) {
        this.lastDesktopGridColumns = this.gridColumns;
        this.gridColumns = 1;
        this.forceListByMobileViewport = true;
        shouldMarkForCheck = true;
      }
    } else if (this.forceListByMobileViewport) {
      const restoreColumns = [1, 2, 3, 4].includes(this.lastDesktopGridColumns) ? this.lastDesktopGridColumns : 4;
      this.gridColumns = restoreColumns;
      this.forceListByMobileViewport = false;
      shouldMarkForCheck = true;
    }

    if (!nextIsMobile && this.isMobileFilterDrawerOpen) {
      this.isMobileFilterDrawerOpen = false;
      shouldMarkForCheck = true;
    }

    if (shouldMarkForCheck) {
      this.cd.markForCheck();
    }
  }

  private shouldForceListByViewport(viewportWidth?: number): boolean {
    const width = typeof viewportWidth === 'number'
      ? viewportWidth
      : (typeof window !== 'undefined' ? window.innerWidth : 1280);
    return width <= this.forceListViewportMaxWidth;
  }

  openMobileFilterDrawer(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isMobileViewport || !this.hasSidebar) {
      return;
    }
    if (this.isMobileFilterDrawerOpen) {
      return;
    }
    this.isSortMenuOpen = false;
    this.isWishlistPopupOpen = false;
    this.isMobileFilterDrawerOpen = true;
    this.cd.markForCheck();
  }

  closeMobileFilterDrawer(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isMobileFilterDrawerOpen) {
      return;
    }
    this.isMobileFilterDrawerOpen = false;
    this.cd.markForCheck();
  }

  private loadListingData(): void {
    this.isSortMenuOpen = false;
    this.isLoading = true;
    this.errorMessage = null;
    this.listErrorMessage = null;
    this.paginatedProducts = [];
    this.fabricGroups = [];
    this.paginatedFabricGroups = [];
    this.hasSidebarFilters = false;
    this.selectedFabricVariantByGroup = {};
    this.hoveredFabricVariantByGroup = {};
    this.hoveredProductSwatchSlots.clear();
    this.fabricColorPopupGroupKey = null;
    this.lastRenderedFabricGroupImageMap.clear();
    this.listingCardImageSrcBySlot.clear();
    this.listingCardImageLoadedBySlot.clear();
    this.isWishlistPopupOpen = false;
    this.isWishlistRefreshing = false;
    this.wishlistRefreshError = null;
    this.wishlistRefreshSub?.unsubscribe();
    this.wishlistRefreshSub = null;
    this.filterSearchTerm = '';
    this.collapsedFilterGroups = {};
    this.pageIndex = 0;
    this.totalProducts = 0;
    this.totalPages = 0;
    this.listingRecipeId = 0;
    this.listingParametersData = [];
    this.accessoriesCatalogProducts = [];
    this.accessoryOptionsByProductCache.clear();
    this.isLoadingMoreAllAccessories = false;
    this.loadedAllAccessoriesChunkPages = 0;
    this.selectedAccessorySupplierId = 0;

    this.apiService.getProductData(this.params).pipe(
      takeUntil(this.destroy$),
      switchMap((productData: any) => {
        const product = productData?.result?.EcomProductlist?.[0];
        if (!product) {
          throw new Error('Product details not found.');
        }

        this.productDataPayload = productData;
        this.productId = Number(product.pei_productid || this.params.product_id || 0);
        const resolvedCartProductId = this.resolveCartProductId();
        const routeCartId = this.toNumber(resolvedCartProductId);
        const productCartId = this.toNumber(
          product.pei_id || product.cart_productid || product.cartproductid || product.wp_product_id
        );
        this.cartProductId = routeCartId > 0 ? routeCartId : (productCartId > 0 ? productCartId : this.productId);
        this.params = {
          ...this.params,
          cart_productid: resolvedCartProductId || String(this.cartProductId || '')
        };
        this.productTitle = product.pei_ecomProductName || product.label || '';
        this.productSlug = this.slugify(product.label || this.productTitle);
        this.productDescription = String(product.pi_productdescription || '');
        this.bannerImageUrl = this.resolveBannerImage(product);
        this.inlineBannerUrl = this.resolveStorageImageUrl(product?.banner_url) || this.bannerImageUrl || 'assets/no-image.jpg';
        const nextFrameUrl = this.resolveListingFrameImage(product);
        if (this.listingFrameImageUrl !== nextFrameUrl) {
          this.resetListingImageCompositionCaches();
        }
        this.listingFrameImageUrl = nextFrameUrl;
        this.productCategory = this.toNumber(product.pi_category);
        this.showSupplierBrandsCategory = !this.isAccessoriesListing;
        this.catalogViewMode = this.canUseFabricView ? 'fabrics' : 'products';
        this.ecomFreeSample = this.toBoolean(product.pei_ecomFreeSample);
        this.ecomSamplePrice = this.toNumber(product.pei_ecomsampleprice);
        this.fieldscategoryid = this.resolveFieldsCategoryId(product.pi_category);
        this.listingRecipeId = this.toNumber(product.recipeid || product.recipe_id || this.productId);

        this.productPreloadService.set(this.productId || this.params.product_id, productData);
        return forkJoin({
          accessoriesProducts: this.isAccessoriesListing
            ? this.apiService.getAllProductData(this.params).pipe(
                map((res: any) =>
                  (res?.result?.EcomProductlist || []).filter(
                    (item: any) => this.toNumber(item?.pi_category) === this.accessoriesProductCategoryId
                  )
                ),
                catchError(() => of([]))
              )
            : of([]),
          categoryData: this.apiService.getCategoryList(this.params).pipe(
            catchError(() => of(null))
          ),
          brandsData: this.apiService.getBrands(this.params).pipe(
            catchError(() => of(null))
          ),
          vatData: this.getVat().pipe(
            catchError(() => of(null))
          ),
          currencySymbol: this.getCurrencySymbol(this.params),
          recipeList: this.listingRecipeId
            ? this.apiService.getRecipeList(this.params).pipe(
                catchError(() => of(null))
              )
            : of(null),
          parametersData: this.listingRecipeId
            ? this.apiService.getProductParameters(this.params, this.listingRecipeId).pipe(
                catchError(() => of(null))
              )
            : of(null)
        });
      }),
      catchError((err) => {
        console.error('Listing page load failed:', err);
        this.errorMessage = 'Unable to load listing data.';
        return of(null);
      }),
      finalize(() => {
        this.isLoading = false;
        this.cd.markForCheck();
      })
    ).subscribe((result: any) => {
      console.log('API result:', result);
      console.log('parametersData:', result?.parametersData);
      if (!result) {
        return;
      }

      this.currencySymbol = result?.currencySymbol || this.currencySymbol || '£';
      this.vatpercentage = Number(result?.vatData?.data || 0);
      this.vatname =
        result?.vatData?.taxlist?.find((tax: any) => tax.id === result?.vatData?.vatselected)?.name ||
        result?.vatData?.defaultsalestaxlabel ||
        '';
      this.listingParametersData = this.extractParametersData(result?.parametersData);
      this.parameters_data = this.listingParametersData;
      const pricingSourceConfig = this.extractPricingSourceConfig(result?.parametersData);
      this.accessoryNetPriceComesFrom = pricingSourceConfig.netpricecomesfrom;
      this.accessoryCostPriceComesFrom = pricingSourceConfig.costpricecomesfrom;
      this.accessoryRulesCount = this.toNumber(result?.recipeList?.[0]?.data?.[0]?.rulescount);
      this.accessoryFormulaCount = this.toNumber(result?.recipeList?.[0]?.data?.[0]?.formulacount);
      this.accessoriesCatalogProducts = this.toArray(result?.accessoriesProducts);
      console.log('parameters_data set to:', this.parameters_data);
      this.categories = this.prepareCategories(result?.categoryData?.result, result?.brandsData?.result,result?.accessoriesProducts);
      this.hasSidebarFilters = this.categories.some((category) => Array.isArray(category.values) && category.values.length > 0);
      this.initializeSelectedFilters();
      this.applyQueryParamSelections();
      this.applyCurrentAccessorySelection();
      this.fetchListingProducts(false);
      this.cd.markForCheck();
    });
  }

  private prepareCategories(rawCategories: any, rawBrands: any, accessoriesProducts: any): ListingCategory[] {
    const categories: ListingCategory[] = [];
    const categoryArray = this.toArray(rawCategories);

    categoryArray.forEach((cat: any) => {
      const valuesArray = this.toArray(cat?.values);
      if (!cat || !cat.name || valuesArray.length === 0) {
        return;
      }

      const values = valuesArray
        .filter((value: any) => value && value.name)
        .map((value: any) => ({
          name: String(value.name),
          id: value.id,
          categoryid: value.categoryid,
          img: value.img || '',
          optionCount: this.resolveCategoryValueCount(value),
          normalizedName: this.normalize(value.name),
          resolvedImg: this.resolveCategoryValueImage(value.img || '')
        }));

      if (!values.length) {
        return;
      }

      categories.push({
        name: String(cat.name),
        id: cat.id ?? '',
        values
      });
    });

    const brands = this.toArray(rawBrands);
    const supplierValues: ListingCategoryValue[] = [];
    let supplierId = 99999;

    brands.forEach((brand: any) => {
      const supplierName = brand?.supplier_name || brand?.name || '';
      if (!supplierName) {
        return;
      }

      supplierValues.push({
        name: String(supplierName),
        id: supplierId--,
        categoryid: '0',
        img: '',
        normalizedName: this.normalize(supplierName),
        resolvedImg: ''
      });
    });

    if (this.showSupplierBrandsCategory && supplierValues.length) {
      categories.unshift({
        name: 'Supplier',
        id: '0',
        values: supplierValues
      });
    }

    // Add accessories category
    const accessories = this.toArray(accessoriesProducts);
    const accessoriesValues: ListingCategoryValue[] = [];
    if (this.isAccessoriesListing) {
      accessoriesValues.push({
        name: 'All Products',
        id: 'all_accessories',
        categoryid: 'accessories',
        img: '',
        optionCount: null,
        normalizedName: this.normalize('All Products'),
        resolvedImg: ''
      });
    }
    accessories.forEach((product: any) => {
      const name = product?.pei_ecomProductName || product?.label || '';
      if (!name) {
        return;
      }
      accessoriesValues.push({
        name: String(name),
        id: product.pei_productid || product.id || accessoriesValues.length + 1,
        categoryid: 'accessories',
        img: '',
        optionCount: null,
        normalizedName: this.normalize(name),
        resolvedImg: ''
      });
    });
    if (accessoriesValues.length) {
      categories.push({
        name: 'Accessories Products',
        id: 'accessories',
        values: accessoriesValues
      });
    }

    return categories.sort((a, b) => {
      if (a.name === 'Color') return -1;
      if (b.name === 'Color') return 1;
      return 0;
    });
  }

  private initializeSelectedFilters(): void {
    this.selectedCategoryValues = {};
    this.collapsedFilterGroups = {};
    this.categories.forEach((category) => {
      const key = this.categoryKey(category);
      this.selectedCategoryValues[key] = new Set<string>();
      this.collapsedFilterGroups[key] = false;
    });
  }

  private resolveCategoryValueCount(value: any): number | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const candidates = [
      value.count,
      value.option_count,
      value.optioncount,
      value.product_count,
      value.productcount,
      value.total
    ];

    for (const candidate of candidates) {
      if (candidate === null || candidate === undefined || candidate === '') {
        continue;
      }
      const parsed = Number(candidate);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }

    return null;
  }

  private applyQueryParamSelections(): void {
    const queryParams = this.route.snapshot.queryParams || {};
    this.categories.forEach((category) => {
      const key = this.categoryKey(category);
      const fromQuery = queryParams[category.name];
      if (!fromQuery || typeof fromQuery !== 'string') {
        return;
      }

      const selected = fromQuery
        .split(',')
        .map((value: string) => this.normalize(value))
        .filter((value: string) => !!value);

      selected.forEach((value: string) => this.selectedCategoryValues[key].add(value));
    });

    const sortBy = String(queryParams['product_sorting'] || queryParams['sort'] || '').trim();
    const validValues: SortKey[] = ['defaultsorting', 'bestselling', 'priceasc', 'pricedesc'];
    if (validValues.includes(sortBy as SortKey)) {
      this.sortBy = sortBy as SortKey;
    } else {
      this.sortBy = 'defaultsorting';
    }

    const pageFromQuery = this.toNumber(queryParams['page'] ?? queryParams['page_no']);
    if (pageFromQuery > 0) {
      this.pageIndex = pageFromQuery - 1;
    }

    const perPageFromQuery = this.toNumber(queryParams['per_page'] ?? queryParams['perpage']);
    if (perPageFromQuery > 0) {
      this.pageSize = perPageFromQuery;
      this.mergePageSizeOption(perPageFromQuery);
    }

    const catalogFromQuery = String(
      queryParams['catalog'] ?? queryParams['catalog_view'] ?? queryParams['view_mode'] ?? ''
    ).trim().toLowerCase();
    if (this.canUseFabricView && (catalogFromQuery === 'products' || catalogFromQuery === 'fabrics')) {
      this.catalogViewMode = catalogFromQuery as 'products' | 'fabrics';
    }

    this.applyGridColumnsFromQueryParams(queryParams);
  }

  private applyCurrentAccessorySelection(): void {
    if (!this.isAccessoriesListing) {
      return;
    }

    const accessoriesCategory = this.categories.find((category) => this.isAccessoriesCategory(category));
    if (!accessoriesCategory) {
      return;
    }

    const selectedSet = this.selectedCategoryValues[this.categoryKey(accessoriesCategory)];
    if (!selectedSet) {
      return;
    }

    if (this.isAllAccessoriesRoute()) {
      const allProductsValue = accessoriesCategory.values.find((value) => String(value.id) === 'all_accessories');
      if (!allProductsValue) {
        return;
      }
      selectedSet.clear();
      selectedSet.add(this.getNormalizedCategoryValue(allProductsValue));
      return;
    }

    const currentProductId = this.productId || this.toNumber(this.params?.product_id);
    if (!currentProductId) {
      return;
    }

    const currentAccessory = accessoriesCategory.values.find(
      (value) => this.toNumber(value.id) === currentProductId
    );
    if (!currentAccessory) {
      return;
    }

    selectedSet.clear();
    selectedSet.add(this.getNormalizedCategoryValue(currentAccessory));
  }

  private applyGridColumnsFromQueryParams(queryParams: Record<string, any>): void {
    const gridFromQuery = this.toPositiveInt(
      queryParams['grid'] ?? queryParams['cols'] ?? queryParams['columns'],
      0
    );
    if (![1, 2, 3, 4].includes(gridFromQuery)) {
      return;
    }

    this.lastDesktopGridColumns = gridFromQuery;
    if (this.shouldForceListByViewport()) {
      this.gridColumns = 1;
      this.forceListByMobileViewport = true;
      return;
    }

    this.gridColumns = gridFromQuery;
    this.forceListByMobileViewport = false;
  }

  private syncListingStateToQueryParams(options: { resetPage?: boolean } = {}): void {
    const currentQueryParams = this.getCurrentQueryParamsForSync();
    const nextQueryParams = { ...currentQueryParams };

    this.categories.forEach((category) => {
      delete nextQueryParams[category.name];
      const categoryKey = this.categoryKey(category);
      const selectedSet = this.selectedCategoryValues[categoryKey];
      if (!selectedSet || selectedSet.size === 0) {
        return;
      }

      const selectedNames = this.getSelectedCategoryNames(category, selectedSet);
      if (!selectedNames.length) {
        return;
      }
      nextQueryParams[category.name] = selectedNames.join(',');
    });

    delete nextQueryParams['sort'];
    if (this.sortBy === 'defaultsorting') {
      delete nextQueryParams['product_sorting'];
    } else {
      nextQueryParams['product_sorting'] = this.sortBy;
    }

    delete nextQueryParams['page_no'];
    const pageIndexForQuery = options.resetPage ? 0 : Math.max(this.pageIndex, 0);
    if (pageIndexForQuery > 0) {
      nextQueryParams['page'] = String(pageIndexForQuery + 1);
    } else {
      delete nextQueryParams['page'];
    }

    delete nextQueryParams['perpage'];
    if (this.pageSize > 0 && this.pageSize !== 24) {
      nextQueryParams['per_page'] = String(this.pageSize);
    } else {
      delete nextQueryParams['per_page'];
    }

    delete nextQueryParams['cols'];
    delete nextQueryParams['columns'];
    const gridForQuery = this.forceListByMobileViewport ? this.lastDesktopGridColumns : this.gridColumns;
    if ([1, 2, 3, 4].includes(gridForQuery) && gridForQuery !== 4) {
      nextQueryParams['grid'] = String(gridForQuery);
    } else {
      delete nextQueryParams['grid'];
    }

    delete nextQueryParams['catalog_view'];
    delete nextQueryParams['view_mode'];
    if (this.canUseFabricView) {
      nextQueryParams['catalog'] = this.catalogViewMode;
    } else {
      delete nextQueryParams['catalog'];
    }

    if (this.areQueryParamsEqual(currentQueryParams, nextQueryParams)) {
      return;
    }

    const urlTree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: nextQueryParams
    });
    this.location.replaceState(this.router.serializeUrl(urlTree));
  }

  private getCurrentQueryParamsForSync(): Record<string, string> {
    if (typeof window === 'undefined') {
      return this.normalizeComparableQueryParams(this.route.snapshot.queryParams || {});
    }

    const params: Record<string, string> = {};
    const search = new URLSearchParams(window.location.search || '');
    search.forEach((value, key) => {
      const normalizedValue = this.normalizeQueryParamValue(value);
      if (!normalizedValue) {
        return;
      }
      params[key] = normalizedValue;
    });
    return params;
  }

  private normalizeComparableQueryParams(queryParams: Record<string, any>): Record<string, string> {
    const normalized: Record<string, string> = {};
    Object.keys(queryParams || {}).forEach((key) => {
      const value = this.normalizeQueryParamValue(queryParams[key]);
      if (!value) {
        return;
      }
      normalized[key] = value;
    });
    return normalized;
  }

  private normalizeQueryParamValue(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (Array.isArray(value)) {
      return value
        .map((item) => String(item ?? '').trim())
        .filter((item) => !!item)
        .join(',');
    }
    return String(value).trim();
  }

  private areQueryParamsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }

    for (let index = 0; index < leftKeys.length; index += 1) {
      const leftKey = leftKeys[index];
      const rightKey = rightKeys[index];
      if (leftKey !== rightKey) {
        return false;
      }
      if (left[leftKey] !== right[rightKey]) {
        return false;
      }
    }
    return true;
  }

  onFilterToggle(category: ListingCategory, value: ListingCategoryValue, checked: boolean): void {
    const key = this.categoryKey(category);
    const selectedSet = this.selectedCategoryValues[key];
    if (!selectedSet) {
      return;
    }

    const normalizedValue = this.getNormalizedCategoryValue(value);
    if (checked) {
      selectedSet.add(normalizedValue);
    } else {
      selectedSet.delete(normalizedValue);
    }
    this.syncListingStateToQueryParams({ resetPage: true });
    this.scheduleListingFetch(true, 120);
  }

  isSelected(category: ListingCategory, value: ListingCategoryValue): boolean {
    const selectedSet = this.selectedCategoryValues[this.categoryKey(category)];
    if (!selectedSet) {
      return false;
    }
    return selectedSet.has(this.getNormalizedCategoryValue(value));
  }

  clearAllFilters(): void {
    Object.values(this.selectedCategoryValues).forEach((set) => set.clear());
    this.syncListingStateToQueryParams({ resetPage: true });
    this.scheduleListingFetch(true);
  }

  onFilterSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.filterSearchTerm = String(target?.value || '');
    this.cd.markForCheck();
  }

  clearFilterSearch(): void {
    if (!this.filterSearchTerm) {
      return;
    }
    this.filterSearchTerm = '';
    this.cd.markForCheck();
  }

  get hasFilterSearch(): boolean {
    return this.normalize(this.filterSearchTerm).length > 0;
  }

  get visibleFilterCategories(): ListingFilterCategoryView[] {
    const normalizedSearch = this.normalize(this.filterSearchTerm);
    const hasSearch = normalizedSearch.length > 0;

    return this.categories
      .map((category) => {
        if (this.isSupplierCategory(category)) {
          return null;
        }

        const allValues = this.getOrderedCategoryValues(category);
        if (!allValues.length) {
          return null;
        }

        const categoryMatches = hasSearch && this.normalize(category.name).includes(normalizedSearch);
        const values = !hasSearch || categoryMatches
          ? allValues
          : allValues.filter((value) => this.getNormalizedCategoryValue(value).includes(normalizedSearch));

        const visibleValues = values.filter((value) => this.shouldDisplayCategoryValue(value));

        if (!visibleValues.length) {
          return null;
        }

        return {
          category,
          values: visibleValues,
          totalOptionCount: visibleValues.length,
          selectedOptionCount: this.selectedCategoryValues[this.categoryKey(category)]?.size || 0
        } as ListingFilterCategoryView;
      })
      .filter((view): view is ListingFilterCategoryView => !!view);
  }

  private getOrderedCategoryValues(category: ListingCategory): ListingCategoryValue[] {
    const values = Array.isArray(category?.values) ? [...category.values] : [];
    if (!this.isAccessoriesCategory(category)) {
      return values;
    }

    const allProductsIndex = values.findIndex((value) => String(value?.id) === 'all_accessories');
    if (allProductsIndex > 0) {
      const [allProductsValue] = values.splice(allProductsIndex, 1);
      values.unshift(allProductsValue);
    }

    return values;
  }

  toggleFilterGroup(category: ListingCategory): void {
    if (!category || this.hasFilterSearch) {
      return;
    }
    const key = this.categoryKey(category);
    this.collapsedFilterGroups[key] = !this.collapsedFilterGroups[key];
    this.cd.markForCheck();
  }

  isFilterGroupCollapsed(category: ListingCategory): boolean {
    if (this.hasFilterSearch) {
      return false;
    }
    return !!this.collapsedFilterGroups[this.categoryKey(category)];
  }

  hasOptionCount(value: ListingCategoryValue): boolean {
    return typeof value?.optionCount === 'number' && Number.isFinite(value.optionCount) && value.optionCount >= 0;
  }

  onSortChange(rawValue: string): void {
    const validValues: SortKey[] = ['defaultsorting', 'bestselling', 'priceasc', 'pricedesc'];
    const nextSort = (validValues.includes(rawValue as SortKey) ? rawValue : 'defaultsorting') as SortKey;
    this.isSortMenuOpen = false;
    if (this.sortBy === nextSort) {
      this.cd.markForCheck();
      return;
    }
    this.sortBy = nextSort;
    this.syncListingStateToQueryParams({ resetPage: true });
    this.scheduleListingFetch(true, 100);
  }

  toggleSortMenu(event?: Event): void {
    event?.preventDefault();
    this.isSortMenuOpen = !this.isSortMenuOpen;
    this.cd.markForCheck();
  }

  onSortOptionSelect(value: SortKey, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.onSortChange(value);
  }

  getSortLabel(sortBy: SortKey): string {
    const option = this.sortOptions.find((sortOption) => sortOption.value === sortBy);
    return option?.label || 'Default sorting';
  }

  private scheduleListingFetch(resetPage: boolean, delayMs = 0): void {
    if (this.listFetchDebounceTimerId !== null) {
      clearTimeout(this.listFetchDebounceTimerId);
      this.listFetchDebounceTimerId = null;
    }

    if (delayMs <= 0) {
      this.fetchListingProducts(resetPage);
      return;
    }

    this.listFetchDebounceTimerId = setTimeout(() => {
      this.listFetchDebounceTimerId = null;
      this.fetchListingProducts(resetPage);
    }, delayMs);
  }

  private fetchListingProducts(resetPage: boolean): void {
    if (this.listFetchDebounceTimerId !== null) {
      clearTimeout(this.listFetchDebounceTimerId);
      this.listFetchDebounceTimerId = null;
    }

    if (resetPage) {
      this.pageIndex = 0;
    }

    if (!this.productId) {
      this.paginatedProducts = [];
      this.fabricGroups = [];
      this.paginatedFabricGroups = [];
      this.selectedFabricVariantByGroup = {};
      this.hoveredFabricVariantByGroup = {};
      this.fabricColorPopupGroupKey = null;
      this.lastRenderedFabricGroupImageMap.clear();
      this.listingCardImageSrcBySlot.clear();
      this.listingCardImageLoadedBySlot.clear();
      this.totalProducts = 0;
      this.totalPages = 0;
      return;
    }

    const isAccessoryListing = this.isAccessoriesListing;
    const isFabricMode = !isAccessoryListing && this.isFabricViewMode;
    const page = isFabricMode ? 1 : this.pageIndex + 1;
    const perPage = isFabricMode ? this.fabricFetchPerPage : this.pageSize;
    const sort = this.sortBy === 'defaultsorting' ? '' : this.sortBy;
    const filterData = this.buildFilterPayload();
    const requestVersion = ++this.listRequestVersion;
    const listRequest$: any = isAccessoryListing
      ? this.fetchAccessoryListingProducts(page, perPage)
      : this.apiService.getFabricListView(
        this.params,
        this.fieldscategoryid,
        {
          page,
          filter_data: filterData,
          sort
        },
        page,
        perPage
      );

    this.listRequestSub?.unsubscribe();
    this.listErrorMessage = null;
    this.isListLoading = true;
    this.listRequestSub = listRequest$.pipe(
      takeUntil(this.destroy$),
      map((response: any) => isAccessoryListing ? response : this.parseListingResponse(response, page, perPage)),
      switchMap((parsed: any) => {
        if (!isFabricMode || parsed.totalPages <= 1) {
          return of(parsed);
        }
        return this.fetchRemainingFabricPages(filterData, sort, perPage, parsed.totalPages, requestVersion).pipe(
          map((remainingItems) => {
            const mergedItems = [...parsed.items, ...remainingItems];
            return {
              ...parsed,
              items: mergedItems,
              total: Math.max(parsed.total, mergedItems.length),
              totalPages: Math.max(parsed.totalPages, 1),
              currentPage: 1,
              perPage
            };
          })
        );
      }),
      catchError((err) => {
        if (requestVersion !== this.listRequestVersion) {
          return of(null);
        }
        console.error('Listing products load failed:', err);
        this.listErrorMessage = 'Unable to load listing products.';
        this.paginatedProducts = [];
        this.fabricGroups = [];
        this.paginatedFabricGroups = [];
        this.selectedFabricVariantByGroup = {};
        this.hoveredFabricVariantByGroup = {};
        this.fabricColorPopupGroupKey = null;
        this.lastRenderedFabricGroupImageMap.clear();
        this.listingCardImageSrcBySlot.clear();
        this.listingCardImageLoadedBySlot.clear();
        this.totalProducts = 0;
        this.totalPages = 0;
        return of(null);
      }),
      finalize(() => {
        if (requestVersion !== this.listRequestVersion) {
          return;
        }
        this.isListLoading = false;
        this.cd.markForCheck();
      })
    ).subscribe((parsed: any) => {
      if (requestVersion !== this.listRequestVersion || !parsed) {
        return;
      }

      this.listErrorMessage = null;
      this.paginatedProducts = parsed.items;
      this.rebuildFabricGroups(this.paginatedProducts);
      if (!isFabricMode) {
        this.totalProducts = parsed.total;
        this.totalPages = parsed.totalPages;
        this.pageIndex = Math.max(parsed.currentPage - 1, 0);
        if (!isAccessoryListing) {
          this.pageSize = parsed.perPage;
          this.mergePageSizeOption(parsed.perPage);
        }
        this.paginatedFabricGroups = [];
      }
      this.prepareListingCardCompositions();
      this.restoreListingScrollPositionIfNeeded();
    });
  }

  private fetchRemainingFabricPages(
    filterData: Record<string, string>,
    sort: string,
    perPage: number,
    totalPages: number,
    requestVersion: number
  ) {
    const pagesToLoad = Array.from({ length: Math.max(totalPages - 1, 0) }, (_, index) => index + 2);
    if (!pagesToLoad.length) {
      return of([] as ListingProductItem[]);
    }

    return from(pagesToLoad).pipe(
      mergeMap((nextPage) =>
        this.apiService.getFabricListView(
          this.params,
          this.fieldscategoryid,
          {
            page: nextPage,
            filter_data: filterData,
            sort
          },
          nextPage,
          perPage
        ).pipe(
          takeUntil(this.destroy$),
          map((response: any) => {
            if (requestVersion !== this.listRequestVersion) {
              return [] as ListingProductItem[];
            }
            return this.parseListingResponse(response, nextPage, perPage).items;
          }),
          catchError((err) => {
            console.error(`Listing products load failed for page ${nextPage}:`, err);
            return of([] as ListingProductItem[]);
          })
        ),
        3
      ),
      reduce((allItems, pageItems) => {
        if (pageItems?.length) {
          allItems.push(...pageItems);
        }
        return allItems;
      }, [] as ListingProductItem[])
    );
  }

  private fetchAccessoryListingProducts(page: number, perPage: number) {
    const accessoryField = this.getAccessoryOptionField();
    const recipeId = this.listingRecipeId || this.productId || this.toNumber(this.params?.product_id);

    if (!recipeId) {
      return of(this.parseAccessoriesListingResponse([accessoryField].filter(Boolean), page, perPage));
    }

    return this.apiService.filterbasedlist(
      this.params,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      0
    ).pipe(
      switchMap((filterResponse: any) => {
        const filterData = filterResponse?.[0]?.data || {};
        this.selectedAccessorySupplierId = this.toNumber(
          filterData?.selectsupplierid || this.selectedAccessorySupplierId
        );
        const optionFields = this.getAccessoryOptionFieldsFromOptionArray(filterData?.optionarray, accessoryField);

        if (!optionFields.length) {
          return of(this.parseAccessoriesListingResponse([accessoryField].filter(Boolean), page, perPage));
        }

        return forkJoin(
          optionFields.map((field) =>
            this.apiService.getOptionlist(
              this.params,
              1,
              3,
              0,
              Number(field.fieldid),
              field.__optionFilter || '',
              recipeId,
              page,
              perPage
            ).pipe(
              map((response: any) => ({ response, field })),
              catchError((err) => {
                console.error(`Error loading accessory options for field ${field.fieldid}`, err);
                return of({ response: null, field });
              })
            )
          )
        ).pipe(
          map((fieldResponses) => this.parseAccessoryFieldResponses(fieldResponses, page, perPage))
        );
      }),
      catchError((err) => {
        console.error('Error loading accessory listing options', err);
        return of(this.parseAccessoriesListingResponse([accessoryField], page, perPage));
      })
    );
  }

  private fetchAllAccessoriesListingProducts(page: number, perPage: number) {
    const accessoryProducts = this.accessoriesCatalogProducts
      .filter((product: any) => this.toNumber(product?.pei_productid || product?.id) > 0);
    const safePerPage = Math.max(this.toPositiveInt(perPage, 0), 1);
    const currentPage = Math.max(this.toPositiveInt(page, 1), 1);

    if (!accessoryProducts.length) {
      return of(this.parseAccessoriesListingResponse([], page, perPage));
    }

    return from(accessoryProducts).pipe(
      mergeMap(
        (product: any) => this.fetchAccessoryOptionsForProduct(product, safePerPage),
        4
      ),
      reduce((allItems, productItems) => {
        if (Array.isArray(productItems) && productItems.length) {
          allItems.push(...productItems);
        }
        return allItems;
      }, [] as ListingProductItem[]),
      map((groupedItems) => {
        const items = groupedItems
          .filter((item) => item && typeof item === 'object')
          .map((item, index) => this.hydrateListingProduct(item, index));
        const totalProducts = items.length;
        const totalPages = Math.max(Math.ceil(totalProducts / safePerPage), 1);
        const safeCurrentPage = Math.min(currentPage, totalPages);
        const startIndex = (safeCurrentPage - 1) * safePerPage;
        const pagedItems = items.slice(startIndex, startIndex + safePerPage);

        return {
          items: pagedItems,
          total: totalProducts,
          totalPages,
          currentPage: safeCurrentPage,
          perPage: safePerPage
        };
      }),
      catchError((err) => {
        console.error('Error loading all accessories listing options', err);
        return of(this.parseAccessoriesListingResponse([], page, perPage));
      })
    );
  }

  private buildFilterPayload(): Record<string, string> {
    const filterData: Record<string, string> = {};

    this.categories.forEach((category) => {
      const selectedSet = this.selectedCategoryValues[this.categoryKey(category)];
      if (!selectedSet || selectedSet.size === 0) {
        return;
      }

      const selectedNames = this.getSelectedCategoryNames(category, selectedSet);
      if (!selectedNames.length) {
        return;
      }

       if (this.isAccessoriesCategory(category) && selectedNames.some((name) => this.normalize(name) === this.normalize('All Products'))) {
        return;
      }

      const key = this.normalizeFilterKey(category.name);
      const value = selectedNames.join(',');
      filterData[key === 'supplier' ? 'pricetablesupplier' : key] = value;
    });

    return filterData;
  }

  private getSelectedCategoryNames(category: ListingCategory, selectedSet: Set<string>): string[] {
    const selectedNames: string[] = [];
    category.values.forEach((value) => {
      if (selectedSet.has(this.getNormalizedCategoryValue(value))) {
        selectedNames.push(String(value.name));
      }
    });

    if (!selectedNames.length) {
      selectedSet.forEach((value) => selectedNames.push(value));
    }

    return Array.from(new Set(selectedNames));
  }

  private isAllAccessoriesRoute(): boolean {
    const candidates = [
      this.params?.product,
      this.route.snapshot.params['product'],
      this.route.snapshot.queryParams['product'],
      this.productSlug,
      this.router.url
    ];

    return candidates.some((candidate) => String(candidate || '').toLowerCase().includes('all_accessories'));
  }

  get listingHeaderDisplayTitle(): string {
    return this.isAllAccessoriesRoute() ? 'All Products' : this.productTitle;
  }

  get shouldShowListingBreadcrumb(): boolean {
    return !this.showListingBanner && !this.isAllAccessoriesRoute();
  }

  get shouldShowHeaderDescriptionLayout(): boolean {
    if (this.isAccessoriesListing && this.isAllAccessoriesRoute()) {
      return false;
    }

    return !!(this.shouldShowListingBreadcrumb || this.listingHeaderDisplayTitle || this.productDescription || this.shouldShowHeaderInlineBanner);
  }

  get shouldShowHeaderInlineBanner(): boolean {
    return !!this.inlineBannerUrl && !(this.isAccessoriesListing && this.isAllAccessoriesRoute());
  }

  private getFabricColorPreviewLimit(): number {
    if (this.isMobileViewport) {
      return this.fabricColorPreviewLimitMobile;
    }
    if (this.gridColumns === 1) {
      return this.fabricColorPreviewLimitDesktopList;
    }
    return this.fabricColorPreviewLimitDesktopGrid;
  }

  private normalizeFilterKey(name: string): string {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  private extractParametersData(response: any): any[] {
    if (Array.isArray(response?.data)) {
      return response.data;
    }
    if (Array.isArray(response?.[0]?.data)) {
      return response[0].data;
    }
    if (Array.isArray(response?.result?.data)) {
      return response.result.data;
    }
    return [];
  }

  private extractPricingSourceConfig(response: any): {
    netpricecomesfrom: string;
    costpricecomesfrom: string;
  } {
    const root = Array.isArray(response) ? response[0] : response;

    return {
      netpricecomesfrom: String(
        root?.netpricecomesfrom ??
        root?.data?.netpricecomesfrom ??
        root?.result?.netpricecomesfrom ??
        ''
      ),
      costpricecomesfrom: String(
        root?.costpricecomesfrom ??
        root?.data?.costpricecomesfrom ??
        root?.result?.costpricecomesfrom ??
        ''
      )
    };
  }

  private extractFieldLevel(field: any): number {
    const explicitLevel = this.toNumber(field?.level);
    if (explicitLevel > 0) {
      return explicitLevel;
    }

    const fieldLevel = this.toNumber(field?.fieldlevel);
    return fieldLevel > 0 ? fieldLevel : 1;
  }

  private getAccessoryOptionFieldsFromOptionArray(optionArray: any, fallbackField: any = null): any[] {
    const entries = this.getOptionArrayEntries(optionArray);
    const fields: any[] = [];
    const usedFieldIds = new Set<number>();

    entries.forEach(({ fieldId, filter }) => {
      if (!fieldId || usedFieldIds.has(fieldId)) {
        return;
      }

      const matchingField = this.listingParametersData.find((field: any) =>
        this.toNumber(field?.fieldid) === fieldId &&
        Number(field?.fieldtypeid) === 3 &&
        this.extractFieldLevel(field) === 1
      );

      if (matchingField) {
        fields.push({ ...matchingField, __optionFilter: filter });
        usedFieldIds.add(fieldId);
      }
    });

    if (!fields.length && fallbackField && this.extractFieldLevel(fallbackField) === 1) {
      const fieldId = this.toNumber(fallbackField?.fieldid);
      if (fieldId) {
        fields.push({
          ...fallbackField,
          fieldlevel: 1,
          level: 1,
          __optionFilter: optionArray?.[fieldId] ?? optionArray?.[String(fieldId)] ?? ''
        });
        usedFieldIds.add(fieldId);
      }
    }

    return fields;
  }

  private getOptionArrayEntries(optionArray: any): Array<{ fieldId: number; filter: any }> {
    if (!optionArray || typeof optionArray !== 'object') {
      return [];
    }

    return Object.keys(optionArray)
      .map((key) => ({
        fieldId: this.toNumber(key),
        filter: optionArray[key]
      }))
      .filter((entry) => entry.fieldId > 0);
  }

  private getAccessoryOptionField(): any | null {
    const topLevelField = this.listingParametersData.find((field: any) =>
      Number(field?.fieldtypeid) === 3 && this.extractFieldLevel(field) === 1
    );
    if (topLevelField) {
      return topLevelField;
    }

    return this.listingParametersData.find((field: any) => Number(field?.fieldtypeid) === 3) || null;
  }

  private getAccessoryOptionFieldFromParameters(parametersData: any[]): any | null {
    const topLevelField = parametersData.find((field: any) =>
      Number(field?.fieldtypeid) === 3 && this.extractFieldLevel(field) === 1
    );
    if (topLevelField) {
      return topLevelField;
    }

    return parametersData.find((field: any) => Number(field?.fieldtypeid) === 3) || null;
  }

  private fetchAccessoryOptionsForProduct(product: any, perPage: number = 2000): Observable<ListingProductItem[]> {
    const productId = this.toNumber(product?.pei_productid || product?.id);
    const recipeId = this.toNumber(product?.recipeid || product?.recipe_id || productId);

    if (!productId || !recipeId) {
      return of([]);
    }

    const cached = this.accessoryOptionsByProductCache.get(productId);
    if (cached) {
      return of(cached);
    }

    const requestParams = {
      ...this.params,
      product_id: productId
    };

    return this.apiService.getProductParameters(requestParams, recipeId).pipe(
      map((response: any) => this.extractParametersData(response)),
      switchMap((parametersData: any[]) => {
        const accessoryField = this.getAccessoryOptionFieldFromParameters(parametersData);
        if (!accessoryField) {
          return of([] as ListingProductItem[]);
        }

        return this.apiService.filterbasedlist(
          requestParams,
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          0
        ).pipe(
          switchMap((filterResponse: any) => {
            const filterData = filterResponse?.[0]?.data || {};
            const optionFilter = filterData?.optionarray?.[accessoryField.fieldid] || '';

            return this.apiService.getOptionlist(
              requestParams,
              1,
              3,
              0,
              Number(accessoryField.fieldid),
              optionFilter,
              recipeId,
              1,
              perPage
            );
          }),
          map((response: any) => {
            const optionFields = this.extractAccessoryOptionFields(response);
            const items = optionFields
              .flatMap((field) =>
                this.extractOptionsFromAccessoryField(field).map((option, index) =>
                  this.mapAccessoryOptionToListingProductForProduct(option, field, index, product)
                )
              )
              .filter((item) => item && String(item.fabricname || item.productname || '').trim());
            this.accessoryOptionsByProductCache.set(productId, items);
            return items;
          })
        );
      }),
      catchError((err) => {
        console.error(`Error loading accessory options for product ${productId}`, err);
        return of([]);
      })
    );
  }

  private parseListingResponse(
    response: any,
    fallbackPage: number,
    fallbackPerPage: number
  ): {
    items: ListingProductItem[];
    total: number;
    totalPages: number;
    currentPage: number;
    perPage: number;
  } {
    const nestedResult = response?.result && !Array.isArray(response.result) ? response.result : null;
    let items: ListingProductItem[] = [];

    if (Array.isArray(response?.result)) {
      items = response.result as ListingProductItem[];
    } else if (Array.isArray(nestedResult?.Ecomfabiclist)) {
      items = nestedResult.Ecomfabiclist as ListingProductItem[];
    } else if (Array.isArray(response?.Ecomfabiclist)) {
      items = response.Ecomfabiclist as ListingProductItem[];
    }

    const perPage = this.toPositiveInt(
      response?.per_page ?? nestedResult?.per_page ?? fallbackPerPage,
      fallbackPerPage
    );
    const total = this.toPositiveInt(response?.total ?? nestedResult?.total ?? items.length, items.length);

    let totalPages = this.toPositiveInt(response?.total_pages ?? nestedResult?.total_pages, 0);
    if (totalPages <= 0) {
      totalPages = perPage > 0 ? Math.ceil(total / perPage) : 0;
    }

    const currentPage = this.toPositiveInt(
      response?.current_page ?? nestedResult?.current_page ?? fallbackPage,
      fallbackPage
    );

    const hydratedItems = items
      .filter((item) => item && typeof item === 'object')
      .map((item, index) => this.hydrateListingProduct(item as ListingProductItem, index));

    return {
      items: hydratedItems,
      total,
      totalPages,
      currentPage,
      perPage
    };
  }

  private parseAccessoriesListingResponse(
    response: any,
    fallbackPage: number,
    fallbackPerPage: number,
    fallbackField: any = null
  ): {
    items: ListingProductItem[];
    total: number;
    totalPages: number;
    currentPage: number;
    perPage: number;
  } {
    const optionFields = this.extractAccessoryOptionFields(response);
    if (!optionFields.length && fallbackField) {
      optionFields.push(fallbackField);
    }
    const allItems = optionFields
      .flatMap((field) => this.extractOptionsFromAccessoryField(field)
        .map((option, index) => this.mapAccessoryOptionToListingProduct(option, field, index)))
      .filter((item) => item && String(item.fabricname || item.productname || '').trim())
      .map((item, index) => this.hydrateListingProduct(item, index));

    const root = Array.isArray(response) ? response[0] : response;
    const perPage = this.toPositiveInt(
      root?.per_page ?? root?.perpage ?? root?.perPage ?? fallbackPerPage,
      fallbackPerPage
    );
    const total = this.toPositiveInt(
      root?.totalrows ?? root?.total_rows ?? root?.total ?? allItems.length,
      allItems.length
    );
    let totalPages = this.toPositiveInt(root?.total_pages ?? root?.totalPages, 0);
    if (totalPages <= 0) {
      totalPages = perPage > 0 ? Math.ceil(total / perPage) : 0;
    }

    const currentPage = this.toPositiveInt(
      root?.currentpage ?? root?.current_page ?? fallbackPage,
      fallbackPage
    );
    const safeCurrentPage = totalPages > 0 ? Math.min(currentPage, totalPages) : currentPage;

    return {
      items: allItems,
      total: Math.max(total, allItems.length),
      totalPages,
      currentPage: safeCurrentPage,
      perPage
    };
  }

  private parseAccessoryFieldResponses(
    fieldResponses: Array<{ response: any; field: any }>,
    fallbackPage: number,
    fallbackPerPage: number
  ): {
    items: ListingProductItem[];
    total: number;
    totalPages: number;
    currentPage: number;
    perPage: number;
  } {
    const parsedResponses = fieldResponses
      .filter((entry) => !!entry?.response)
      .map((entry) => this.parseAccessoriesListingResponse(entry.response, fallbackPage, fallbackPerPage, entry.field));

    if (!parsedResponses.length) {
      return this.parseAccessoriesListingResponse([], fallbackPage, fallbackPerPage);
    }

    const items = parsedResponses.flatMap((parsed) => parsed.items);
    const perPage = Math.max(this.toPositiveInt(fallbackPerPage, 0), 1);
    const total = Math.max(
      parsedResponses.reduce((sum, parsed) => sum + this.toPositiveInt(parsed.total, 0), 0),
      items.length
    );
    const totalPages = total > 0 ? Math.max(Math.ceil(total / perPage), 1) : 0;
    const currentPage = totalPages > 0
      ? Math.min(Math.max(this.toPositiveInt(fallbackPage, 1), 1), totalPages)
      : Math.max(this.toPositiveInt(fallbackPage, 1), 1);

    return {
      items,
      total,
      totalPages,
      currentPage,
      perPage
    };
  }

  private extractAccessoryOptionFields(response: any): any[] {
    const roots = Array.isArray(response) ? response : [response];
    const fields: any[] = [];

    roots.forEach((root) => {
      const data = root?.data ?? root?.result?.data;
      if (Array.isArray(data)) {
        data.forEach((entry) => {
          if (entry && typeof entry === 'object') {
            fields.push(entry);
          }
        });
      }

      if (Array.isArray(root?.optionsvalue)) {
        fields.push(root);
      }
    });

    return fields;
  }

  private extractOptionsFromAccessoryField(field: any): any[] {
    const options = Array.isArray(field?.optionsvalue)
      ? field.optionsvalue
      : (Array.isArray(field?.options) ? field.options : []);

    return options.filter((option: any) => option && option?.availableForEcommerce !== 0);
  }

  private mapAccessoryOptionToListingProduct(option: any, field: any, fallbackIndex: number): ListingProductItem {
    const fieldId = this.toNumber(option?.fieldid || field?.fieldid);
    const optionId = this.toNumber(option?.optionid ?? option?.id ?? option?.valueid);
    const optionName = String(
      option?.optionname || option?.name || option?.label || option?.value || `Accessory ${fallbackIndex + 1}`
    ).trim();
    const optionImage = String(option?.optionimage || option?.option_image || option?.image || '').trim();
    const unitCost = option?.ecom_unitcost ?? option?.unitcost ?? option?.unit_cost;
    const resolvedPrice =
      unitCost ?? option?.minprice ?? option?.minimum_price ?? option?.price ?? option?.finalprice ?? 0;

    return {
      category: this.accessoriesProductCategoryId,
      pei_productid: this.productId || this.toNumber(this.params?.product_id),
      productname: this.productTitle,
      fabricname: optionName || this.productTitle,
      fabric_name: optionName || this.productTitle,
      colorname: '',
      color_name: '',
      fd_id: fieldId,
      fabricid: fieldId,
      cd_id: 0,
      colorid: 0,
      groupid: optionId,
      pricegroupid: optionId,
      actualPriceGroupId: this.toNumber(option?.pricegroupid || option?.actualPriceGroupId),
      supplierid: this.toNumber(option?.supplierid || option?.supplier_id || this.selectedAccessorySupplierId),
      fieldid: fieldId,
      fieldname: String(field?.fieldname || field?.labelname || 'Accessories').trim(),
      optionid: optionId,
      fieldoptionlinkid: this.toNumber(option?.fieldoptionlinkid),
      optionimage: optionImage,
      image: optionImage,
      metadescription: option?.metadescription || option?.meta_description || '',
      ecomdescription: option?.ecomdescription || option?.description || option?.metadescription || option?.meta_description || '',
      ecom_unitcost: unitCost,
      unitcost: unitCost,
      minprice: resolvedPrice,
      minimum_price: resolvedPrice,
      price: resolvedPrice,
      prices: option?.prices ?? resolvedPrice,
      finalprice: option?.finalprice ?? resolvedPrice
    };
  }

  private mapAccessoryOptionToListingProductForProduct(
    option: any,
    field: any,
    fallbackIndex: number,
    product: any
  ): ListingProductItem {
    const mapped = this.mapAccessoryOptionToListingProduct(option, field, fallbackIndex);
    const productId = this.toNumber(product?.pei_productid || product?.id);
    const productName = String(product?.pei_ecomProductName || product?.label || mapped.productname || '').trim();

    return {
      ...mapped,
      pei_productid: productId || mapped.pei_productid,
      productname: productName || mapped.productname,
      product_name: productName || mapped['product_name'],
      category: this.accessoriesProductCategoryId
    };
  }

  private mergePageSizeOption(size: number): void {
    const next = this.toPositiveInt(size, 0);
    if (!next || this.pageSizeOptions.includes(next)) {
      return;
    }
    this.pageSizeOptions = [...this.pageSizeOptions, next].sort((a, b) => a - b);
  }

  private shouldAutoLoadMoreAllAccessories(): boolean {
    return false;
  }

  private loadNextAllAccessoriesChunk(): void {
    if (!this.shouldAutoLoadMoreAllAccessories()) {
      return;
    }

    this.isLoadingMoreAllAccessories = true;
    const nextPage = this.loadedAllAccessoriesChunkPages + 1;
    this.pageIndex = nextPage - 1;
    this.fetchListingProducts(false);
  }

  private updateFabricGroupsPagination(): void {
    const safePageSize = Math.max(this.toPositiveInt(this.pageSize, 0), 1);
    this.pageSize = safePageSize;
    this.mergePageSizeOption(safePageSize);

    const totalGroups = this.fabricGroups.length;
    this.totalProducts = totalGroups;

    if (!totalGroups) {
      this.totalPages = 0;
      this.pageIndex = 0;
      this.paginatedFabricGroups = [];
      this.fabricColorPopupGroupKey = null;
      return;
    }

    const totalPages = Math.max(Math.ceil(totalGroups / safePageSize), 1);
    this.totalPages = totalPages;

    if (this.pageIndex < 0) {
      this.pageIndex = 0;
    } else if (this.pageIndex >= totalPages) {
      this.pageIndex = totalPages - 1;
    }

    const start = this.pageIndex * safePageSize;
    this.paginatedFabricGroups = this.fabricGroups.slice(start, start + safePageSize);

    if (
      this.fabricColorPopupGroupKey &&
      !this.paginatedFabricGroups.some((group) => group.key === this.fabricColorPopupGroupKey)
    ) {
      this.fabricColorPopupGroupKey = null;
    }
  }

  private toPositiveInt(value: any, fallback: number): number {
    const parsed = this.toNumber(value);
    if (!parsed || parsed < 0) {
      return fallback;
    }
    return Math.floor(parsed);
  }

  setGrid(columns: number | string): void {
    if (this.isMobileViewport) {
      if (this.gridColumns !== 1) {
        this.gridColumns = 1;
        if (this.isFabricViewMode && this.paginatedProducts.length) {
          this.rebuildFabricGroups(this.paginatedProducts);
        }
        this.cd.markForCheck();
      }
      return;
    }

    const normalizedColumns = Number(columns);
    if (![1, 2, 3, 4].includes(normalizedColumns)) {
      return;
    }
    if (this.gridColumns === normalizedColumns) {
      return;
    }
    this.gridColumns = normalizedColumns;
    this.forceListByMobileViewport = false;
    this.lastDesktopGridColumns = normalizedColumns;
    if (this.isFabricViewMode && this.paginatedProducts.length) {
      this.rebuildFabricGroups(this.paginatedProducts);
    }
    this.syncListingStateToQueryParams();
    this.cd.markForCheck();
  }

  setCatalogViewMode(mode: 'products' | 'fabrics'): void {
    if (!this.canUseFabricView) {
      this.catalogViewMode = 'products';
      this.fabricColorPopupGroupKey = null;
      return;
    }
    if (this.catalogViewMode === mode) {
      return;
    }
    this.catalogViewMode = mode;
    if (mode !== 'fabrics') {
      this.fabricColorPopupGroupKey = null;
    }
    this.syncListingStateToQueryParams({ resetPage: true });
    this.fetchListingProducts(true);
  }

  readonly paginationEllipsis = '...';

  get paginationTokens(): Array<number | string> {
    const total = Math.max(this.toPositiveInt(this.totalPages, 0), 0);
    if (total <= 0) {
      return [];
    }

    const current = Math.min(Math.max(this.pageIndex + 1, 1), total);
    const visibleCount = 5;
    if (total <= visibleCount) {
      return Array.from({ length: total }, (_, index) => index + 1);
    }

    const half = Math.floor(visibleCount / 2);
    let start = Math.max(current - half, 1);
    let end = start + visibleCount - 1;
    if (end > total) {
      end = total;
      start = Math.max(end - visibleCount + 1, 1);
    }

    const tokens: Array<number | string> = [];
    if (start > 1) {
      tokens.push(this.paginationEllipsis);
    }
    for (let page = start; page <= end; page += 1) {
      tokens.push(page);
    }
    if (end < total) {
      tokens.push(this.paginationEllipsis);
    }
    return tokens;
  }

  get canGoToNextPage(): boolean {
    return this.pageIndex < Math.max(this.totalPages - 1, 0);
  }

  get canGoToPreviousPage(): boolean {
    return this.pageIndex > 0;
  }

  isPageTokenActive(token: number | string): boolean {
    return typeof token === 'number' && token === this.pageIndex + 1;
  }

  onPaginationTokenClick(token: number | string): void {
    if (typeof token !== 'number') {
      return;
    }
    this.goToPage(token);
  }

  goToNextPage(): void {
    this.goToPage(this.pageIndex + 2);
  }

  goToPreviousPage(): void {
    this.goToPage(this.pageIndex);
  }

  readonly trackPaginationToken = (index: number, token: number | string): string => `${token}_${index}`;
  readonly trackSortOption = (index: number, option: { value: SortKey; label: string }): string => option.value;

  private goToPage(pageNumber: number): void {
    const nextPage = this.toPositiveInt(pageNumber, 1);
    const clampedPage = Math.min(Math.max(nextPage, 1), Math.max(this.totalPages, 1));
    if (clampedPage === this.pageIndex + 1) {
      return;
    }

    this.pageIndex = clampedPage - 1;
    this.syncListingStateToQueryParams();
    if (this.isFabricViewMode) {
      this.updateFabricGroupsPagination();
      this.prepareListingCardCompositions();
      this.cd.markForCheck();
      return;
    }
    this.fetchListingProducts(false);
  }

  private getListingScrollStorageKey(): string {
    const currentUrl = this.resolveCurrentListingUrlForStorage();
    return `${this.listingScrollStoragePrefix}${currentUrl}`;
  }

  private resolveCurrentListingUrlForStorage(): string {
    if (typeof window !== 'undefined') {
      const path = `${window.location.pathname || ''}${window.location.search || ''}`;
      if (path) {
        return path.split('#')[0];
      }
    }
    return this.router.url?.split('#')?.[0] || '';
  }

  private saveListingScrollPosition(): void {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      const payload = {
        x: Math.max(window.scrollX || 0, 0),
        y: Math.max(window.scrollY || 0, 0)
      };
      const key = this.getListingScrollStorageKey();
      sessionStorage.setItem(key, JSON.stringify(payload));
      sessionStorage.setItem(this.listingScrollPendingStorageKey, key);
    } catch {
      // ignore storage errors
    }
  }

  private restoreListingScrollPositionIfNeeded(): void {
    if (typeof window === 'undefined') {
      return;
    }
    this.clearListingScrollRestoreHandles();
    const hasPendingRestore = this.hasPendingScrollRestore();
    if (!this.shouldRestoreListingScroll && !hasPendingRestore) {
      return;
    }
    this.shouldRestoreListingScroll = false;

    let savedPosition: { x: number; y: number } | null = null;
    try {
      const raw = sessionStorage.getItem(this.getListingScrollStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        const x = Number(parsed?.x);
        const y = Number(parsed?.y);
        savedPosition = {
          x: Number.isFinite(x) ? Math.max(x, 0) : 0,
          y: Number.isFinite(y) ? Math.max(y, 0) : 0
        };
      }
    } catch {
      savedPosition = null;
    }

    if (!savedPosition) {
      this.clearPendingScrollRestore();
      this.clearListingScrollRestoreHandles();
      return;
    }

    let attempts = 0;
    const maxAttempts = 14;
    const restoreStep = () => {
      window.scrollTo({
        left: savedPosition!.x,
        top: savedPosition!.y,
        behavior: 'auto'
      });

      attempts += 1;
      const reached = Math.abs((window.scrollY || 0) - savedPosition!.y) <= 2;
      if (reached || attempts >= maxAttempts) {
        this.clearPendingScrollRestore();
        this.clearListingScrollRestoreHandles();
        return;
      }

      this.listingScrollRestoreTimerId = setTimeout(restoreStep, 80);
    };

    this.listingScrollRestoreRafId = requestAnimationFrame(() => restoreStep());
  }

  private hasPendingScrollRestore(): boolean {
    try {
      return sessionStorage.getItem(this.listingScrollPendingStorageKey) === this.getListingScrollStorageKey();
    } catch {
      return false;
    }
  }

  private clearPendingScrollRestore(): void {
    try {
      sessionStorage.removeItem(this.listingScrollPendingStorageKey);
    } catch {
      // ignore storage errors
    }
  }

  private clearListingScrollRestoreHandles(): void {
    if (this.listingScrollRestoreTimerId !== null) {
      clearTimeout(this.listingScrollRestoreTimerId);
      this.listingScrollRestoreTimerId = null;
    }
    if (this.listingScrollRestoreRafId !== null) {
      cancelAnimationFrame(this.listingScrollRestoreRafId);
      this.listingScrollRestoreRafId = null;
    }
  }

  private getOrderFormRoutePrefix(): any[] {
    return environment.wooproduct ? ['/', 'product'] : ['/'];
  }

  private buildOrderFormRouteCommands(
    productId: number,
    productSlug: string,
    selectionSlug: string,
    fabricId: number,
    colorId: number,
    pricingGroup: number,
    supplier: number
  ): any[] {
    return [
      ...this.getOrderFormRoutePrefix(),
      productId,
      productSlug,
      selectionSlug,
      fabricId,
      colorId,
      pricingGroup,
      supplier
    ];
  }

  openOrderForm(product: ListingProductItem): void {
    if (!this.productId) {
      return;
    }

    if (this.isAccessoriesListing && this.isAllAccessoriesRoute()) {
      const targetProductId = this.toNumber(product?.pei_productid || this.productId);
      const targetProductName = String(product?.productname || product?.['product_name'] || this.productTitle || '').trim();
      const productSlug = this.slugify(targetProductName || this.productTitle || 'product');
      const selectionLabel = this.buildSelectionLabel(product);
      const selectionSlug = this.slugify(selectionLabel || this.getProductDisplayName(product) || 'single_view');
      const fabricId = this.toNumber(product.fd_id || product.fabricid);
      const colorId = this.toNumber(product.cd_id || product.colorid);
      const pricingGroup = this.toNumber(product.groupid || product.pricegroupid);
      const supplier = this.toNumber(product.supplierid || product.supplier_id);

      this.saveListingScrollPosition();
      this.router.navigate(
        this.buildOrderFormRouteCommands(
          targetProductId,
          productSlug,
          selectionSlug,
          fabricId,
          colorId,
          pricingGroup,
          supplier
        ),
        {
          queryParams: {
            optionqty: this.getAccessoryQuantity(product)
          },
          state: {
            listingReturnUrl: this.router.url
          }
        }
      );
      return;
    }

    if (this.productDataPayload) {
      this.productPreloadService.set(this.productId, this.productDataPayload);
    }

    const productSlug = this.productSlug || this.slugify(this.productTitle);
    const selectionLabel = this.buildSelectionLabel(product);
    const selectionSlug = this.slugify(selectionLabel || 'single_view');

    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const colorId = this.toNumber(product.cd_id || product.colorid);
    const pricingGroup = this.toNumber(product.groupid || product.pricegroupid);
    const supplier = this.toNumber(product.supplierid || product.supplier_id);

    this.saveListingScrollPosition();
    this.router.navigate(
      this.buildOrderFormRouteCommands(
        this.productId,
        productSlug,
        selectionSlug,
        fabricId,
        colorId,
        pricingGroup,
        supplier
      ),
      {
        queryParams: this.isAccessoriesListing
          ? { optionqty: this.getAccessoryQuantity(product) }
          : undefined,
        state: {
          listingReturnUrl: this.router.url
        }
      }
    );
  }

  onCustomizeClick(product: ListingProductItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.openOrderForm(product);
  }

  addToCart(product: ListingProductItem): void {
    const cartProductId = this.getEffectiveCartProductId();
    if (!cartProductId) {
      console.error('No cart product ID available');
      return;
    }

    if (this.isAccessoriesListing) {
      this.addAccessoryProductToCart(product);
      return;
    }

    this.openOrderForm(product);
  }

  onAccessoryAddToCartClick(product: ListingProductItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.addAccessoryProductToCart(product);
  }

  private addAccessoryProductToCart(product: ListingProductItem): void {
    if (this.isAddingAccessoryToCart) {
      return;
    }

    const cartProductId = this.getEffectiveCartProductId();
    if (!cartProductId) {
      console.error('No cart product ID available');
      return;
    }

    this.isAddingAccessoryToCart = true;
    this.addingAccessoryCartKey = this.getAccessoryCartLoadingKey(product);
    this.buildAccessoriesPriceData(product).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (priceData) => {
        this.pricedata = priceData;
        const jsondata = this.buildAccessoriesCartFormData(product);
        this.callAddToCartAPI(product, cartProductId, jsondata);
      },
      error: (err) => {
        this.isAddingAccessoryToCart = false;
        this.addingAccessoryCartKey = null;
        console.error('Accessory price calculation failed:', err);
        Swal.fire({
          title: 'Error',
          text: 'Failed to calculate accessory price. Please try again.',
          icon: 'error'
        });
        this.cd.markForCheck();
      }
    });
  }

  private callAddToCartAPI(product: ListingProductItem, cartProductId: string, jsondata: any[]): void {
    const request = this.buildAccessoryListingCartRequest(product);

    this.buildAccessoryVisualizerImage(product).pipe(
      switchMap((visualizerImage) => this.apiService.addToCart(
        jsondata,
        cartProductId,
        request.productId,
        request.apiUrl,
        request.cartproductName,
        request.priceData,
        request.vatpercentage,
        request.vatName,
        request.currenturl,
        request.productName,
        request.categoryId,
        visualizerImage,
        'add_to_cart',
        request.colorid,
        request.fabricid,
        this.getAccessoryQuantity(product)
      )),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (response) => {
        this.isAddingAccessoryToCart = false;
        this.addingAccessoryCartKey = null;
        if (response.success) {
          Swal.fire({
            title: 'Added to Cart!',
            text: 'Your product has been added successfully.',
            icon: 'success',
            showConfirmButton: false,
            timer: 3000,
            background: '#fefefe',
            color: '#333',
            customClass: {
              popup: 'small-toast'
            }
          }).then(() => {
            window.location.href = environment.site + '/cart';
          });
        } else {
          Swal.fire({
            title: 'Error',
            text: response.message || 'Failed to add to cart.',
            icon: 'error'
          });
        }
        this.cd.markForCheck();
      },
      error: (err) => {
        this.isAddingAccessoryToCart = false;
        this.addingAccessoryCartKey = null;
        console.error('Add to cart error:', err);
        Swal.fire({
          title: 'Error',
          text: 'Failed to add product to cart. Please try again.',
          icon: 'error'
        });
        this.cd.markForCheck();
      }
    });
  }

  isAccessoryCartLoading(product: ListingProductItem): boolean {
    return this.isAddingAccessoryToCart && this.addingAccessoryCartKey === this.getAccessoryCartLoadingKey(product);
  }

  getAccessoryQuantity(product: ListingProductItem): number {
    const key = this.getAccessoryCartLoadingKey(product);
    const qty = Number(this.accessoryQuantityByKey[key]);
    return Math.max(Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1, 1);
  }

  incrementAccessoryQuantity(product: ListingProductItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.setAccessoryQuantity(product, this.getAccessoryQuantity(product) + 1);
  }

  decrementAccessoryQuantity(product: ListingProductItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.setAccessoryQuantity(product, this.getAccessoryQuantity(product) - 1);
  }

  onAccessoryQuantityInput(product: ListingProductItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const input = event.target as HTMLInputElement;
    this.setAccessoryQuantity(product, Number(input.value));
  }

  private setAccessoryQuantity(product: ListingProductItem, value: number): void {
    const normalized = Math.max(Number.isFinite(value) ? Math.floor(value) : 1, 1);
    this.accessoryQuantityByKey[this.getAccessoryCartLoadingKey(product)] = normalized;
    this.cd.markForCheck();
  }

  private getAccessoryCartLoadingKey(product: ListingProductItem): string {
    const productId = this.toNumber(product?.pei_productid || product?.['productid'] || this.productId);
    const optionId = this.toNumber(product?.['optionid'] || product?.groupid || product?.pricegroupid);
    const fieldId = this.toNumber(product?.['fieldid'] || product?.fd_id || product?.fabricid);
    return `${productId}:${fieldId}:${optionId}`;
  }

  private buildProductTitleForCart(product: ListingProductItem): string {
    const ecomproductname = String(this.productTitle || product.productname || '').trim();
    const fabricname = String(product.fabricname || product.fabric_name || '').trim();
    const colorname = String(product.colorname || product.color_name || '').trim();
    let extras = '';

    if (fabricname && colorname) {
      extras = `${fabricname} ${colorname}`;
    } else if (fabricname) {
      extras = fabricname;
    } else if (colorname) {
      extras = colorname;
    }

    if (this.isAccessoriesListing) {
      extras = this.buildSelectionLabel(product).replace(/-/g, ' ');
    }

    return extras ? `${ecomproductname} - ${extras}` : ecomproductname;
  }

  private buildAccessoryListingCartRequest(product: ListingProductItem): {
    productId: number;
    apiUrl: string;
    cartproductName: string;
    priceData: any;
    vatpercentage: number;
    vatName: string;
    currenturl: string;
    productName: string;
    categoryId: number;
    visualizerImage: string;
    colorid: number;
    fabricid: number;
  } {
    return {
      productId: Number(this.productId),
      apiUrl: environment.site,
      cartproductName: this.buildProductTitleForCart(product),
      priceData: this.pricedata,
      vatpercentage: this.vatpercentage,
      vatName: this.vatname,
      currenturl: window.location.href,
      productName: String(product.productname || this.productTitle || 'Product').trim(),
      categoryId: 0,
      visualizerImage: this.getListingCardImage(product) || this.getProductImage(product) || 'assets/no-image.jpg',
      colorid: this.toNumber(product.cd_id || product.colorid),
      fabricid: this.toNumber(product.fd_id || product.fabricid)
    };
  }

  private buildAccessoryVisualizerImage(product: ListingProductItem): Observable<string> {
    const imageSrc = this.getListingCardImage(product) || this.getProductImage(product) || 'assets/no-image.jpg';

    if (!this.isAccessoriesListing) {
      return of(imageSrc);
    }

    return from(this.convertImageSourceToJpegDataUrl(imageSrc)).pipe(
      catchError((error) => {
        console.warn('Failed to convert accessory visualizer image to JPEG data URL:', error);
        return of(imageSrc);
      })
    );
  }

  private convertImageSourceToJpegDataUrl(imageSrc: string): Promise<string> {
    const normalizedSrc = String(imageSrc || '').trim();
    const maxDimension = 700;
    const quality = 0.35;

    if (!normalizedSrc) {
      return Promise.resolve('');
    }

    if (normalizedSrc.startsWith('data:image/jpeg')) {
      return Promise.resolve(normalizedSrc);
    }

    return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';

      image.onload = () => {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (!context) {
          resolve(normalizedSrc);
          return;
        }

        const sourceWidth = image.naturalWidth || image.width;
        const sourceHeight = image.naturalHeight || image.height;
        const largestSide = Math.max(sourceWidth, sourceHeight);
        const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;

        canvas.width = Math.max(1, Math.round(sourceWidth * scale));
        canvas.height = Math.max(1, Math.round(sourceHeight * scale));
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };

      image.onerror = () => resolve(normalizedSrc);
      image.src = normalizedSrc;
    });
  }

  private buildAccessoriesCartFormData(product: ListingProductItem): any[] {
    const selectedAccessoryFieldId = this.toNumber(product['fieldid'] || product.fd_id || product.fabricid);
    const selectedAccessoryOptionId = this.toNumber(product['optionid'] || product.groupid || product.pricegroupid);
    const selectedAccessoryOptionName = String(product.fabricname || product.fabric_name || product.productname || '').trim();
    const selectedAccessoryFieldOptionLinkId = this.toNumber(product['fieldoptionlinkid']);
    const selectedAccessoryQuantity = this.getAccessoryQuantity(product);

    return this.parameters_data.map((field) => {
      const fieldOptions = this.getPayloadFieldOptions(field);
      const defaultOption = this.getDefaultPayloadOption(field, fieldOptions);
      const selectedAccessoryOption = +field.fieldtypeid === 3 && +field.fieldid === selectedAccessoryFieldId
        ? this.getAccessoryPayloadOption(fieldOptions, product, selectedAccessoryOptionId, selectedAccessoryOptionName, selectedAccessoryFieldOptionLinkId)
        : null;

      const item: any = {
        id: +field.fieldid,
        labelname: field.fieldname,
        value: field.value ?? null,
        valueid: field.valueid ?? null,
        type: field.fieldtypeid,
        optionid: field.optionid ?? null,
        optionvalue: Array.isArray(field.optionvalue) ? field.optionvalue : [],
        optionquantity: field.optionquantity ?? null,
        issubfabric: field.issubfabric ?? 0,
        labelnamecode: field.labelnamecode,
        fabricorcolor: field.fabricorcolor || 0,
        widthfraction: field.widthfraction || null,
        widthfractiontext: field.widthfractiontext || null,
        dropfraction: field.dropfraction || null,
        dropfractiontext: field.dropfractiontext || null,
        showfieldonjob: field.showfieldonjob,
        subchild: Array.isArray(field.subchild) ? field.subchild : [],
        showFieldOnCustomerPortal: field.showFieldOnCustomerPortal,
        globaledit: false,
        numberfraction: field.numberfraction || null,
        numberfractiontext: field.numberfractiontext || null,
        fieldlevel: field.fieldlevel,
        mandatory: field.mandatory,
        fieldInformation: field.fieldInformation || null,
        optiondefault: field.optiondefault || field.optionid || null,
        optionsvalue: fieldOptions,
        editruleoverride: field.editruleoverride === 1 ? 1 : 0,
        fieldtypeid: field.fieldtypeid,
        fieldid: field.fieldid,
        fieldname: field.fieldname
      };

      if (+field.fieldtypeid === 34 && defaultOption) {
        item.value = String(defaultOption.optionid);
        item.valueid = defaultOption.fieldoptionlinkid ? String(defaultOption.fieldoptionlinkid) : String(defaultOption.optionid);
        item.optionid = String(defaultOption.optionid);
        item.optionvalue = [defaultOption];
        item.optionquantity = String(defaultOption.optionqty || defaultOption.optionquantity || 1);
        item.optiondefault = String(defaultOption.optionid);
      } else if (+field.fieldtypeid === 14) {
        item.value = String(selectedAccessoryQuantity);
        item.optionquantity = String(selectedAccessoryQuantity);
      } else if (+field.fieldtypeid === 3 && +field.fieldid === selectedAccessoryFieldId && selectedAccessoryOption) {
        item.value = String(selectedAccessoryOption.optionname || selectedAccessoryOptionName || '');
        item.valueid = selectedAccessoryOption.fieldoptionlinkid ? String(selectedAccessoryOption.fieldoptionlinkid) : null;
        item.optionid = String(selectedAccessoryOption.optionid || selectedAccessoryOptionId || '');
        item.optionvalue = [selectedAccessoryOption];
        item.optionquantity = String(selectedAccessoryQuantity);
        item.optiondefault = String(selectedAccessoryOption.optionid || selectedAccessoryOptionId || '');
      } else if ([18, 29].includes(+field.fieldtypeid)) {
        item.value = null;
        item.valueid = null;
        item.optionid = null;
        item.optionvalue = [];
        item.optionquantity = null;
      }

      if (+field.fieldtypeid === 13) {
        item.value = '';
        item.optionid = '';
        item.optiondefault = '';
      }

      return item;
    });
  }

  private buildAccessoryPriceOptionData(product: ListingProductItem): any[] {
    const accessoryFieldId = this.toNumber(product['fieldid'] || product.fd_id || product.fabricid);
    const accessoryOptionId = this.toNumber(product['optionid'] || product.groupid || product.pricegroupid);
    const accessoryOptionName = String(product.fabricname || product.fabric_name || product.productname || '').trim();
    const accessoryFieldOptionLinkId = this.toNumber(product['fieldoptionlinkid']);
    const accessoryQuantity = this.getAccessoryQuantity(product);
    const unitField = this.parameters_data.find((field: any) => +field.fieldtypeid === 34);
    const qtyField = this.parameters_data.find((field: any) => +field.fieldtypeid === 14);
    const priceGroupField = this.parameters_data.find((field: any) => +field.fieldtypeid === 13);
    const supplierField = this.parameters_data.find((field: any) => +field.fieldtypeid === 17);
    const accessoryField = this.parameters_data.find(
      (field: any) => +field.fieldid === accessoryFieldId && +field.fieldtypeid === 3
    );

    const unitOption = this.getDefaultPayloadOption(unitField, this.getPayloadFieldOptions(unitField));
    const pricingOption = this.findPayloadOptionById(
      this.getPayloadFieldOptions(priceGroupField),
      this.toNumber(product['actualPriceGroupId'] || product.groupid || product.pricegroupid)
    ) || this.getDefaultPayloadOption(priceGroupField, this.getPayloadFieldOptions(priceGroupField));
    const supplierOption = this.findPayloadOptionById(
      this.getPayloadFieldOptions(supplierField),
      this.toNumber(product.supplierid || product.supplier_id)
    ) || this.getDefaultPayloadOption(supplierField, this.getPayloadFieldOptions(supplierField));
    const accessoryOption = this.getAccessoryPayloadOption(
      this.getPayloadFieldOptions(accessoryField),
      product,
      accessoryOptionId,
      accessoryOptionName,
      accessoryFieldOptionLinkId
    );

    return [
      unitField && unitOption ? this.buildSelectedOptionPayload(unitField, unitOption) : null,
      qtyField ? this.buildSyntheticSelectedOptionPayload(qtyField, 1, 1) : null,
      priceGroupField && pricingOption ? this.buildSelectedOptionPayload(priceGroupField, pricingOption) : null,
      supplierField && supplierOption ? this.buildSelectedOptionPayload(supplierField, supplierOption) : null,
      accessoryField && accessoryOption ? this.buildSelectedOptionPayload(accessoryField, { ...accessoryOption, optionqty: accessoryQuantity, optionquantity: accessoryQuantity }) : null
    ].filter((item): item is any => !!item);
  }

  isWishlisted(product: ListingProductItem): boolean {
    if (!this.enableWishlist) {
      return false;
    }
    return this.wishlistService.has(this.getWishlistKey(product));
  }

  toggleWishlist(product: ListingProductItem, event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    const wishlistItem = this.buildWishlistItem(product);
    this.wishlistService.toggle(wishlistItem);
    this.cd.markForCheck();
  }

  getWishlistAriaLabel(product: ListingProductItem): string {
    if (!this.enableWishlist) {
      return 'Wishlist is disabled';
    }
    const productName = this.getProductDisplayName(product);
    if (this.isWishlisted(product)) {
      return `Remove ${productName} from wishlist`;
    }
    return `Add ${productName} to wishlist`;
  }

  getWishlistMetaParts(item: WishlistItem): string[] {
    if (!item) {
      return [];
    }

    const display = this.normalize(String(item.displayName || ''));
    const rawParts = [item.fabricName, item.colorName]
      .map((part) => String(part || '').trim())
      .filter((part) => !!part);

    const seen = new Set<string>();
    const uniqueParts: string[] = [];
    rawParts.forEach((part) => {
      const normalizedPart = this.normalize(part);
      if (!normalizedPart || seen.has(normalizedPart)) {
        return;
      }
      seen.add(normalizedPart);
      if (display && display.includes(normalizedPart)) {
        return;
      }
      uniqueParts.push(part);
    });

    return uniqueParts;
  }

  get wishlistItems(): WishlistItem[] {
    if (!this.enableWishlist) {
      return [];
    }
    return this.wishlistService.getItems();
  }

  get wishlistCount(): number {
    return this.wishlistItems.length;
  }

  openWishlistPopup(event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    if (this.isWishlistPopupOpen) {
      return;
    }
    this.isSortMenuOpen = false;
    this.isMobileFilterDrawerOpen = false;
    this.isWishlistPopupOpen = true;
    this.wishlistRefreshError = null;
    this.refreshWishlistItemsFromApi();
    this.cd.markForCheck();
  }

  closeWishlistPopup(event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isWishlistPopupOpen) {
      return;
    }
    this.isWishlistPopupOpen = false;
    this.cd.markForCheck();
  }

  onWishlistPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  removeWishlistItem(item: WishlistItem, event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    if (!item?.key) {
      return;
    }
    this.wishlistService.remove(item.key);
    this.cd.markForCheck();
  }

  clearWishlist(event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.clear();
    this.cd.markForCheck();
  }

  openWishlistItem(item: WishlistItem, event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    if (!item) {
      return;
    }

    const productId = this.toNumber(item.productId);
    if (productId <= 0) {
      return;
    }

    const ids = this.resolveWishlistVariantIds(item);

    const productSlug = this.slugify(item.productSlug || item.productName || 'product');
    const selectionSlug = this.slugify(
      item.selectionSlug || item.displayName || `${item.fabricName || ''}-${item.colorName || ''}` || 'single_view'
    );

    this.isWishlistPopupOpen = false;
    this.saveListingScrollPosition();
    this.router.navigate(
      this.buildOrderFormRouteCommands(
        productId,
        productSlug || 'product',
        selectionSlug || 'single-view',
        ids.fabricId,
        ids.colorId,
        ids.pricingGroupId,
        ids.supplierId
      ),
      {
        state: {
          listingReturnUrl: this.router.url
        }
      }
    );
  }

  private refreshWishlistItemsFromApi(): void {
    if (!this.enableWishlist) {
      return;
    }

    const currentItems = this.wishlistService.getItems();
    if (!currentItems.length) {
      return;
    }

    const productIds = Array.from(
      new Set(
        currentItems
          .map((item) => this.toNumber(item?.productId))
          .filter((productId) => productId > 0)
      )
    );

    if (!productIds.length) {
      return;
    }

    this.wishlistRefreshSub?.unsubscribe();
    this.isWishlistRefreshing = true;
    this.wishlistRefreshError = null;
    this.cd.markForCheck();

    const refreshRequests = productIds.map((productId) => this.fetchWishlistProductData(productId));
    this.wishlistRefreshSub = forkJoin(refreshRequests).pipe(
      map((productDataBuckets) => this.mergeWishlistWithRefreshedData(currentItems, productDataBuckets)),
      catchError((error) => {
        console.error('Wishlist auto-refresh failed:', error);
        this.wishlistRefreshError = 'Unable to refresh latest wishlist values.';
        return of(currentItems);
      }),
      finalize(() => {
        this.isWishlistRefreshing = false;
        this.cd.markForCheck();
      })
    ).subscribe((nextItems) => {
      this.wishlistService.replaceItems(nextItems);
      this.cd.markForCheck();
    });
  }

  private fetchWishlistProductData(productId: number) {
    const params = this.buildWishlistApiParams(productId);
    const fallbackFieldsCategoryId = this.resolveFieldsCategoryId(this.productCategory);

    return this.apiService.getProductData(params).pipe(
      map((productData: any) => {
        const product = productData?.result?.EcomProductlist?.[0];
        return this.resolveFieldsCategoryId(product?.pi_category);
      }),
      catchError(() => of(fallbackFieldsCategoryId)),
      switchMap((fieldsCategoryId) =>
        this.apiService.getFabricListView(
          params,
          fieldsCategoryId,
          { page: 1 },
          1,
          this.fabricFetchPerPage
        ).pipe(
          map((response: any) => ({
            productId,
            items: this.extractWishlistListingItems(response)
          } as WishlistRefreshProductData)),
          catchError((error) => {
            console.error(`Wishlist refresh failed for product ${productId}:`, error);
            return of({
              productId,
              items: [] as ListingProductItem[]
            } as WishlistRefreshProductData);
          })
        )
      )
    );
  }

  private buildWishlistApiParams(productId: number): any {
    return {
      api_url: this.params?.api_url || environment.apiUrl,
      api_key: this.params?.api_key || environment.apiKey,
      api_name: this.params?.api_name || environment.apiName,
      site: this.params?.site || environment.site,
      product_id: productId
    };
  }

  private extractWishlistListingItems(response: any): ListingProductItem[] {
    const nestedResult = response?.result && !Array.isArray(response.result) ? response.result : null;
    if (Array.isArray(response?.result)) {
      return response.result.filter((item: any) => item && typeof item === 'object') as ListingProductItem[];
    }
    if (Array.isArray(nestedResult?.Ecomfabiclist)) {
      return nestedResult.Ecomfabiclist.filter((item: any) => item && typeof item === 'object') as ListingProductItem[];
    }
    if (Array.isArray(response?.Ecomfabiclist)) {
      return response.Ecomfabiclist.filter((item: any) => item && typeof item === 'object') as ListingProductItem[];
    }
    return [];
  }

  private mergeWishlistWithRefreshedData(
    currentItems: WishlistItem[],
    productDataBuckets: WishlistRefreshProductData[]
  ): WishlistItem[] {
    const bucketMap = new Map<number, ListingProductItem[]>();
    productDataBuckets.forEach((bucket) => {
      bucketMap.set(this.toNumber(bucket.productId), Array.isArray(bucket.items) ? bucket.items : []);
    });

    return currentItems.map((item) => {
      const productId = this.toNumber(item?.productId);
      const candidates = bucketMap.get(productId) || [];
      const matched = this.findMatchingWishlistVariant(item, candidates);
      if (!matched) {
        return item;
      }
      return this.buildRefreshedWishlistItem(item, matched);
    });
  }

  private findMatchingWishlistVariant(
    item: WishlistItem,
    candidates: ListingProductItem[]
  ): ListingProductItem | null {
    if (!item || !Array.isArray(candidates) || !candidates.length) {
      return null;
    }

    const ids = this.resolveWishlistVariantIds(item);
    const matched = candidates.find((candidate) => this.matchesWishlistVariantIds(ids, candidate));
    if (matched) {
      return matched;
    }

    const normalizedVariantKey = String(item.variantKey || '').trim();
    if (!normalizedVariantKey) {
      return null;
    }

    return (
      candidates.find((candidate) => this.buildWishlistVariantKeyFromProduct(candidate) === normalizedVariantKey) || null
    );
  }

  private matchesWishlistVariantIds(
    targetIds: { fabricId: number; colorId: number; pricingGroupId: number; supplierId: number; matmapId: number; },
    candidate: ListingProductItem
  ): boolean {
    const candidateIds = this.getVariantIdsFromProduct(candidate);
    if (targetIds.fabricId > 0 && targetIds.fabricId !== candidateIds.fabricId) {
      return false;
    }
    if (targetIds.colorId > 0 && targetIds.colorId !== candidateIds.colorId) {
      return false;
    }
    if (targetIds.pricingGroupId > 0 && targetIds.pricingGroupId !== candidateIds.pricingGroupId) {
      return false;
    }
    if (targetIds.supplierId > 0 && targetIds.supplierId !== candidateIds.supplierId) {
      return false;
    }
    if (targetIds.matmapId > 0 && targetIds.matmapId !== candidateIds.matmapId) {
      return false;
    }
    return true;
  }

  private buildRefreshedWishlistItem(existing: WishlistItem, latest: ListingProductItem): WishlistItem {
    const latestIds = this.getVariantIdsFromProduct(latest);
    const fabricName = String(latest?.fabricname || latest?.fabric_name || existing.fabricName || '').trim();
    const colorName = String(latest?.colorname || latest?.color_name || existing.colorName || '').trim();
    const displayName = this.resolveWishlistDisplayName(latest, existing, fabricName, colorName);
    const latestProductName = String(latest?.productname || existing.productName || '').trim();

    return {
      ...existing,
      variantKey: this.buildWishlistVariantKeyFromProduct(latest),
      productSlug: this.slugify(existing.productSlug || latestProductName || 'product'),
      selectionSlug: this.slugify(
        this.buildSelectionLabel(latest) || existing.selectionSlug || displayName || 'single_view'
      ),
      fabricId: latestIds.fabricId,
      colorId: latestIds.colorId,
      pricingGroupId: latestIds.pricingGroupId,
      supplierId: latestIds.supplierId,
      matmapId: latestIds.matmapId,
      productName: latestProductName || existing.productName,
      displayName,
      fabricName: fabricName || existing.fabricName,
      colorName: colorName || existing.colorName,
      imageUrl: this.resolveProductImageUrl(latest) || existing.imageUrl,
      price: this.resolveWishlistPrice(latest, existing.price),
      addedAt: existing.addedAt
    };
  }

  private getVariantIdsFromProduct(product: ListingProductItem): {
    fabricId: number;
    colorId: number;
    pricingGroupId: number;
    supplierId: number;
    matmapId: number;
  } {
    return {
      fabricId: this.toNumber(product?.fd_id || product?.fabricid),
      colorId: this.toNumber(product?.cd_id || product?.colorid),
      pricingGroupId: this.toNumber(product?.groupid || product?.pricegroupid),
      supplierId: this.toNumber(product?.supplierid || product?.supplier_id),
      matmapId: this.toNumber(product?.matmapid || product?.['mapid'])
    };
  }

  private buildWishlistVariantKeyFromProduct(product: ListingProductItem): string {
    const ids = this.getVariantIdsFromProduct(product);
    const colorName = String(
      product?.colorname || product?.color_name || product?.fabricname || product?.fabric_name || product?.productname || ''
    ).trim();
    return [
      ids.fabricId,
      ids.colorId,
      ids.pricingGroupId,
      ids.supplierId,
      ids.matmapId,
      this.slugify(colorName)
    ].join('_');
  }

  private resolveWishlistDisplayName(
    latest: ListingProductItem,
    existing: WishlistItem,
    fabricName: string,
    colorName: string
  ): string {
    if (fabricName && colorName) {
      return `${fabricName} ${colorName}`;
    }
    if (colorName) {
      return colorName;
    }
    if (fabricName) {
      return fabricName;
    }
    const latestName = String(latest?.productname || '').trim();
    return latestName || existing.displayName || existing.productName || 'Saved item';
  }

  private resolveWishlistPrice(latest: ListingProductItem, fallbackPrice: number): number {
    const originalPrice = this.toNumber(latest?.minprice ?? latest?.minimum_price ?? latest?.price);
    const offerPercentRaw = this.toNumber(latest?.extraoffer ?? latest?.extra_offer ?? latest?.['extra offer']);
    const offerPercent = Math.max(0, Math.min(100, offerPercentRaw));
    const discountedPrice = originalPrice > 0 && offerPercent > 0
      ? this.roundCurrency(originalPrice * (1 - (offerPercent / 100)))
      : originalPrice;
    if (discountedPrice > 0) {
      return discountedPrice;
    }
    return this.toNumber(fallbackPrice);
  }

  canShowFreeSample(product: ListingProductItem): boolean {
    if (!this.ecomFreeSample) {
      return false;
    }
    const colorId = this.toNumber(product.cd_id || product.colorid);
    return colorId > 0;
  }

  private buildListingFreeSampleData(product: ListingProductItem): Record<string, any> {
    const request = this.buildFreeSampleCartRequest(product);
    return {
      status: 1,
      cart_productid: request.cartProductId,
      product_id: request.productId,
      type: 'free_sample',
      free_sample_price: this.ecomSamplePrice,
      form_data: request.formData,
      cartproductName: request.cartProductName,
      vatpercentage: 0,
      vatname: '',
      api_url: request.siteUrl,
      current_url: window.location.href,
      productname: request.productName,
      catagory_id: request.categoryId,
      color_id: request.colorId,
      fabric_id: request.fabricId,
      pei_ecomImage: request.visualizerImage,
      currencySymbol: this.currencySymbol
    };
  }

  private buildFreeSampleCartRequest(product: ListingProductItem): {
    formData: Record<string, any>[];
    cartProductId: string;
    productId: number;
    siteUrl: string;
    cartProductName: string;
    productName: string;
    categoryId: number;
    visualizerImage: string;
    colorId: number;
    fabricId: number;
  } {
    const colorId = this.toNumber(product.cd_id || product.colorid);
    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const pricingGroupId = this.toNumber(product.groupid || product.pricegroupid);
    const supplierId = this.toNumber(product.supplierid || product.supplier_id);
    const productDisplayName = this.getProductDisplayName(product);
    const categoryId = this.fieldscategoryid || this.resolveFieldsCategoryId(this.productCategory);
    const siteUrl = this.params?.site || environment.site;
    const cartProductId = this.getEffectiveCartProductId();
    const resolvedProductId = this.productId || this.toNumber(this.params?.product_id);
    const productName = String(product.productname || this.productTitle || '').trim() || this.productTitle;

    const formData = this.buildFreeSampleFormData(product, {
      colorId,
      fabricId,
      pricingGroupId,
      supplierId
    });

    return {
      formData,
      cartProductId,
      productId: resolvedProductId,
      siteUrl,
      cartProductName: productDisplayName ? `${this.productTitle} - ${productDisplayName}` : this.productTitle,
      productName,
      categoryId,
      visualizerImage: this.getProductImage(product),
      colorId,
      fabricId
    };
  }

  private buildFreeSampleFormData(
    product: ListingProductItem,
    ids: {
      colorId: number;
      fabricId: number;
      pricingGroupId: number;
      supplierId: number;
    }
  ): Record<string, any>[] {
    const categoryId = this.toNumber(product.category || this.productCategory);
    const pricingType = String(product.prices || '').trim();
    const supplierName = String(
      product.pricetablesupplier || product.suppliername || product.supplier_name || ''
    ).trim();

    const data: Record<string, any>[] = [
      this.buildFreeSampleOrderItem(11, 'Width', '0'),
      this.buildFreeSampleOrderItem(12, 'Drop', '0'),
      this.buildFreeSampleOrderItem(13, 'Pricing Group', pricingType || '', ids.pricingGroupId || null, ids.pricingGroupId || null),
      this.buildFreeSampleOrderItem(14, 'Quantity', 1, 1, 1, 1)
    ];

    if (ids.supplierId > 0 || supplierName) {
      data.push(
        this.buildFreeSampleOrderItem(
          17,
          'Supplier',
          supplierName || String(ids.supplierId),
          ids.supplierId || null,
          ids.supplierId || null
        )
      );
    }

    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    const colorName = String(product.colorname || product.color_name || '').trim();
    if (ids.fabricId > 0 && categoryId === 3) {
      data.push(this.buildFreeSampleOrderItem(5, 'Fabric', fabricName, ids.fabricId || null, ids.fabricId || null));
      data.push(this.buildFreeSampleOrderItem(5, 'Color', colorName, ids.colorId || null, ids.colorId || null));
    } else {
      data.push(this.buildFreeSampleOrderItem(20, 'Color', colorName, ids.colorId || null, ids.colorId || null));
    }

    return data;
  }

  private buildFreeSampleOrderItem(
    fieldType: number,
    fieldName: string,
    value: string | number,
    optionId: number | null = null,
    valueId: string | number | null = null,
    optionQuantity: number | null = null
  ): Record<string, any> {
    return {
      id: fieldType,
      labelname: fieldName,
      value,
      valueid: valueId,
      type: fieldType,
      optionid: optionId,
      optionvalue: [],
      optionquantity: optionQuantity,
      issubfabric: 0,
      labelnamecode: this.slugify(fieldName),
      fabricorcolor: fieldType === 5 || fieldType === 20 ? 1 : 0,
      widthfraction: null,
      widthfractiontext: null,
      dropfraction: null,
      dropfractiontext: null,
      showfieldonjob: 1,
      subchild: [],
      showFieldOnCustomerPortal: 1,
      globaledit: false,
      numberfraction: null,
      numberfractiontext: null,
      fieldlevel: 0,
      mandatory: 0,
      fieldInformation: null,
      ruleoverride: null,
      optiondefault: optionId,
      optionsvalue: [],
      editruleoverride: 0,
      fieldtypeid: fieldType,
      fieldid: fieldType,
      fieldname: fieldName
    };
  }

  private hydrateListingProduct(product: ListingProductItem | null | undefined, fallbackIndex: number): ListingProductItem {
    if (!product || typeof product !== 'object') {
      return {} as ListingProductItem;
    }

    const colorName = this.resolveRawFabricColorName(product);
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const swatchName = colorName || fabricName || this.productTitle || 'Swatch';
    const displayName = fabricName && colorName
      ? `${fabricName} ${colorName}`
      : colorName || fabricName || this.productTitle;
    const descriptionRaw = String(
      product?.['metadescription'] ||
      product?.['meta_description'] ||
      product?.['ecomdescription'] ||
      product?.['description'] ||
      ''
    ).trim();
    const description = descriptionRaw
      ? (descriptionRaw.length > 95 ? `${descriptionRaw.slice(0, 95)}...` : descriptionRaw)
      : '';
    const originalPrice = this.resolveProductCardPrice(product);
    const offerPercentRaw = this.toNumber(
      product?.extraoffer ?? product?.extra_offer ?? product?.['extra offer']
    );
    const offerPercent = Math.max(0, Math.min(100, offerPercentRaw));
    const discountedPrice = originalPrice > 0 && offerPercent > 0
      ? this.roundCurrency(originalPrice * (1 - (offerPercent / 100)))
      : originalPrice;
    const savingsAmount = originalPrice > discountedPrice
      ? this.roundCurrency(originalPrice - discountedPrice)
      : 0;

    product.__listing = {
      imageUrl: this.resolveProductImageUrl(product),
      displayName,
      swatchName,
      colorName: colorName || swatchName,
      description,
      categoryLabel: String(product?.['productname'] || this.productTitle || '').toUpperCase(),
      price: discountedPrice,
      originalPrice,
      offerPercent,
      savingsAmount
    };
    product.__trackKey = this.buildProductTrackKey(product, fallbackIndex);
    product.__variantKey = this.computeFabricVariantKey(product);
    product.__freeSampleData = this.buildListingFreeSampleData(product);

    return product;
  }

  private resolveRawFabricColorName(product: ListingProductItem): string {
    return String(
      product?.colorname || product?.color_name || product?.['color'] || product?.['colour'] || ''
    ).trim();
  }

  private resolveProductImageUrl(product: ListingProductItem): string {
    const optionImage = product?.['optionimage'] || product?.['option_image'] || product?.['image'] || '';
    if (optionImage) {
      if (this.isAbsoluteUrl(String(optionImage))) {
        return String(optionImage);
      }
      return this.resolveStorageImageUrl(String(optionImage));
    }

    const colorImage = product?.colorimage || product?.color_image || '';
    if (!colorImage) {
      return 'assets/no-image.jpg';
    }
    if (this.isAbsoluteUrl(colorImage)) {
      return colorImage;
    }
    if (String(colorImage).includes('/')) {
      return this.resolveStorageImageUrl(String(colorImage));
    }
    return `${this.imgpath}${encodeURIComponent(String(colorImage).trim())}`;
  }

  getProductDisplayName(product: ListingProductItem): string {
    if (!product?.__listing) {
      this.hydrateListingProduct(product, 0);
    }
    return product?.__listing?.displayName || this.productTitle;
  }

  getProductSwatchName(product: ListingProductItem): string {
    if (!product?.__listing) {
      this.hydrateListingProduct(product, 0);
    }
    return product?.__listing?.swatchName || 'Swatch';
  }

  getFabricColorName(product: ListingProductItem): string {
    if (!product?.__listing) {
      this.hydrateListingProduct(product, 0);
    }
    return product?.__listing?.colorName || this.getProductSwatchName(product);
  }

  onFabricColorSelect(group: ListingFabricGroup, variant: ListingProductItem, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const previouslyRenderedImage = this.getListingCardImage(group.activeVariant);
    if (previouslyRenderedImage) {
      this.setLastRenderedFabricGroupImage(group.key, previouslyRenderedImage);
    }

    const variantKey = this.buildFabricVariantKey(variant);
    this.selectedFabricVariantByGroup[group.key] = variantKey;
    delete this.hoveredFabricVariantByGroup[group.key];
    this.fabricGroups = this.fabricGroups.map((item) =>
      item.key === group.key
        ? { ...item, activeVariant: variant }
        : item
    );
    this.updateFabricGroupsPagination();
    const updatedGroup = this.fabricGroups.find((item) => item.key === group.key) || null;
    this.prepareListingCardCompositionsForGroup(updatedGroup);
    this.cd.markForCheck();
  }

  openFabricColorPopup(group: ListingFabricGroup, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.fabricColorPopupGroupKey = group.key;
    this.prepareListingCardCompositionsForGroup(group, true);
    this.cd.markForCheck();
  }

  closeFabricColorPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.fabricColorPopupGroupKey) {
      return;
    }
    this.fabricColorPopupGroupKey = null;
    this.cd.markForCheck();
  }

  onFabricColorPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  onFabricPopupVariantSelect(variant: ListingProductItem, event: Event): void {
    const popupGroup = this.activeFabricColorPopupGroup;
    if (!popupGroup) {
      return;
    }
    this.onFabricColorSelect(popupGroup, variant, event);
    this.closeFabricColorPopup();
  }

  onFabricColorHover(group: ListingFabricGroup, variant: ListingProductItem | null): void {
    if (!group?.key) {
      return;
    }

    if (!variant) {
      if (this.hoveredFabricVariantByGroup[group.key]) {
        delete this.hoveredFabricVariantByGroup[group.key];
        this.setLastRenderedFabricGroupImage(group.key, this.getListingCardImage(group.activeVariant));
        this.cd.markForCheck();
      }
      return;
    }

    const variantKey = this.buildFabricVariantKey(variant);
    if (this.hoveredFabricVariantByGroup[group.key] === variantKey) {
      return;
    }

    this.hoveredFabricVariantByGroup[group.key] = variantKey;
    this.setLastRenderedFabricGroupImage(group.key, this.getProductImage(variant));
    this.prepareListingCardCompositionForProduct(variant);
    this.cd.markForCheck();
  }

  getDisplayedFabricVariant(group: ListingFabricGroup): ListingProductItem {
    const hoveredVariantKey = this.hoveredFabricVariantByGroup[group?.key || ''];
    if (hoveredVariantKey) {
      const hoveredVariant = group?.variants?.find(
        (variant) => this.buildFabricVariantKey(variant) === hoveredVariantKey
      );
      if (hoveredVariant) {
        return hoveredVariant;
      }
    }

    return group.activeVariant;
  }

  isFabricColorSelected(group: ListingFabricGroup, variant: ListingProductItem): boolean {
    return this.buildFabricVariantKey(group.activeVariant) === this.buildFabricVariantKey(variant);
  }

  get activeFabricColorPopupGroup(): ListingFabricGroup | null {
    const popupKey = this.fabricColorPopupGroupKey;
    if (!popupKey) {
      return null;
    }
    return this.paginatedFabricGroups.find((group) => group.key === popupKey) || null;
  }

  getProductImage(product: ListingProductItem): string {
    if (!product?.__listing) {
      this.hydrateListingProduct(product, 0);
    }
    return product?.__listing?.imageUrl || 'assets/no-image.jpg';
  }

  getListingCardSlotKeyForProduct(product: ListingProductItem, index: number): string {
    return `product::${this.trackProduct(index, product)}`;
  }

  getListingCardSlotKeyForGroup(group: ListingFabricGroup): string {
    return `fabric::${group?.key || ''}`;
  }

  onProductSwatchHover(slotKey: string, isHovered: boolean): void {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return;
    }

    if (isHovered) {
      this.hoveredProductSwatchSlots.add(normalizedSlotKey);
      this.listingCardImageLoadedBySlot.set(normalizedSlotKey, true);
    } else {
      this.hoveredProductSwatchSlots.delete(normalizedSlotKey);
      this.listingCardImageLoadedBySlot.set(normalizedSlotKey, true);
    }

    this.trimMapToSize(this.listingCardImageLoadedBySlot, this.listingCardImageStateCacheLimit);
    this.cd.markForCheck();
  }

  getProductCardImageForSlot(slotKey: string, product: ListingProductItem): string {
    if (this.hoveredProductSwatchSlots.has(String(slotKey || '').trim())) {
      return this.getListingCardImageForSlotSource(slotKey, this.getProductImage(product));
    }
    return this.getListingCardImageForSlot(slotKey, product);
  }

  getListingCardImageForSlot(slotKey: string, product: ListingProductItem): string {
    return this.getListingCardImageForSlotSource(slotKey, this.getListingCardImage(product));
  }

  private getListingCardImageForSlotSource(slotKey: string, nextImageSrc: string): string {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return nextImageSrc;
    }

    const previousImageSrc = this.listingCardImageSrcBySlot.get(normalizedSlotKey) || '';
    if (previousImageSrc !== nextImageSrc) {
      this.listingCardImageSrcBySlot.set(normalizedSlotKey, nextImageSrc);
      this.listingCardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.listingCardImageSrcBySlot, this.listingCardImageStateCacheLimit);
      this.trimMapToSize(this.listingCardImageLoadedBySlot, this.listingCardImageStateCacheLimit);
    } else if (!this.listingCardImageLoadedBySlot.has(normalizedSlotKey)) {
      this.listingCardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.listingCardImageLoadedBySlot, this.listingCardImageStateCacheLimit);
    }

    return nextImageSrc;
  }

  isListingCardImageLoading(slotKey: string): boolean {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return false;
    }
    return this.listingCardImageLoadedBySlot.get(normalizedSlotKey) !== true;
  }

  onListingCardImageLoad(slotKey: string): void {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return;
    }
    this.listingCardImageLoadedBySlot.set(normalizedSlotKey, true);
    this.trimMapToSize(this.listingCardImageLoadedBySlot, this.listingCardImageStateCacheLimit);
  }

  getListingCardImage(product: ListingProductItem): string {
    const colorUrl = this.getProductImage(product);
    if (!this.showFrameInProductListing || this.shouldHideFrameForCurrentProduct) {
      return colorUrl;
    }

    const frameUrl = this.listingFrameImageUrl;

    if (!frameUrl) {
      return colorUrl;
    }

    const key = this.composeListingImageKey(frameUrl, colorUrl);
    const composedImage = this.composedListingImageMap.get(key);
    if (composedImage) {
      if (this.isFabricViewMode) {
        this.setLastRenderedFabricGroupImage(this.buildFabricGroupKey(product), composedImage);
      }
      return composedImage;
    }

    if (!this.failedListingImageKeys.has(key)) {
      this.queueListingImageComposition(frameUrl, colorUrl);
    }

    if (this.isFabricViewMode) {
      const previousImage = this.getLastRenderedFabricGroupImage(product);
      if (previousImage) {
        return previousImage;
      }
    }

    // Use color image as fallback while composition is in flight to avoid white-frame flash.
    return colorUrl;
  }

  private prepareListingCardCompositions(): void {
    if (!this.showFrameInProductListing || this.shouldHideFrameForCurrentProduct || !this.listingFrameImageUrl) {
      return;
    }

    if (this.isFabricViewMode) {
      this.paginatedFabricGroups.forEach((group) => this.prepareListingCardCompositionsForGroup(group));
      return;
    }

    this.paginatedProducts.forEach((product) => this.prepareListingCardCompositionForProduct(product));
  }

  private prepareListingCardCompositionsForGroup(
    group: ListingFabricGroup | null | undefined,
    includeAllVariants = false
  ): void {
    if (!group) {
      return;
    }

    this.prepareListingCardCompositionForProduct(group.activeVariant);
    const variants = includeAllVariants ? group.variants : group.previewVariants;
    variants.forEach((variant) => this.prepareListingCardCompositionForProduct(variant));
  }

  private prepareListingCardCompositionForProduct(product: ListingProductItem | null | undefined): void {
    if (!this.showFrameInProductListing || this.shouldHideFrameForCurrentProduct || !product || !this.listingFrameImageUrl) {
      return;
    }
    const colorUrl = this.getProductImage(product);
    this.queueListingImageComposition(this.listingFrameImageUrl, colorUrl);
  }

  private queueListingImageComposition(frameUrl: string, colorUrl: string): void {
    if (!frameUrl || !colorUrl) {
      return;
    }

    const key = this.composeListingImageKey(frameUrl, colorUrl);
    if (
      this.composedListingImageMap.has(key) ||
      this.composingListingImageKeys.has(key) ||
      this.failedListingImageKeys.has(key)
    ) {
      return;
    }

    this.composingListingImageKeys.add(key);
    this.listingCompositionQueue.push({ key, frameUrl, colorUrl });
    this.drainListingCompositionQueue();
  }

  private drainListingCompositionQueue(): void {
    if (!this.listingCompositionQueue.length) {
      return;
    }

    while (
      this.activeListingCompositions < this.maxParallelListingCompositions &&
      this.listingCompositionQueue.length
    ) {
      const next = this.listingCompositionQueue.shift();
      if (!next) {
        return;
      }

      this.activeListingCompositions += 1;
      this.composeListingFrameAndColor(next.frameUrl, next.colorUrl)
        .then((composedUrl) => {
          if (composedUrl) {
            this.setComposedListingImage(next.key, composedUrl);
          } else {
            this.failedListingImageKeys.add(next.key);
          }
        })
        .catch(() => {
          // Keep cached previous image / color fallback when composition fails.
          this.failedListingImageKeys.add(next.key);
        })
        .finally(() => {
          this.activeListingCompositions = Math.max(this.activeListingCompositions - 1, 0);
          this.composingListingImageKeys.delete(next.key);
          this.drainListingCompositionQueue();
          this.cd.markForCheck();
          
          // Debounce change detection to prevent excessive UI cycles
          if (this.activeListingCompositions === 0) {
            this.cd.markForCheck();
          }
        });
    }
  }

  private async composeListingFrameAndColor(frameUrl: string, colorUrl: string): Promise<string | null> {
    try {
      const [frameImage, colorImage] = await Promise.all([
        this.loadImageForComposition(frameUrl),
        this.loadImageForComposition(colorUrl)
      ]);

      const holeRegion = this.getFrameTransparentRegion(frameUrl, frameImage);
      if (!holeRegion.found) {
        return null;
      }

      const frameWidth = frameImage.naturalWidth || frameImage.width;
      const frameHeight = frameImage.naturalHeight || frameImage.height;
      const colorWidth = colorImage.naturalWidth || colorImage.width;
      const colorHeight = colorImage.naturalHeight || colorImage.height;
      if (!frameWidth || !frameHeight || !colorWidth || !colorHeight) {
        return null;
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return null;
      }

      canvas.width = frameWidth;
      canvas.height = frameHeight;

      const holeWidth = Math.max(holeRegion.maxX - holeRegion.minX + 1, 1);
      const holeHeight = Math.max(holeRegion.maxY - holeRegion.minY + 1, 1);
      const holePaddingX = Math.max(Math.round(frameWidth * this.listingFrameHolePaddingRatio), 2);
      const holePaddingY = Math.max(Math.round(frameHeight * this.listingFrameHolePaddingRatio), 2);
      const paddedHoleMinX = Math.max(holeRegion.minX - holePaddingX, 0);
      const paddedHoleMinY = Math.max(holeRegion.minY - holePaddingY, 0);
      const paddedHoleMaxX = Math.min(holeRegion.maxX + holePaddingX, frameWidth - 1);
      const paddedHoleMaxY = Math.min(holeRegion.maxY + holePaddingY, frameHeight - 1);
      const paddedHoleWidth = Math.max(paddedHoleMaxX - paddedHoleMinX + 1, 1);
      const paddedHoleHeight = Math.max(paddedHoleMaxY - paddedHoleMinY + 1, 1);
      const scale =
        Math.max(paddedHoleWidth / colorWidth, paddedHoleHeight / colorHeight) * this.listingFrameColorBleedRatio;
      const drawWidth = colorWidth * scale;
      const drawHeight = colorHeight * scale;
      const dx = paddedHoleMinX + (paddedHoleWidth - drawWidth) / 2;
      const dy = paddedHoleMinY + (paddedHoleHeight - drawHeight) / 2;

      ctx.drawImage(colorImage, 0, 0, colorWidth, colorHeight, dx, dy, drawWidth, drawHeight);
      ctx.drawImage(frameImage, 0, 0, frameWidth, frameHeight);

      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private getFrameTransparentRegion(frameUrl: string, frameImage: HTMLImageElement): TransparentHoleRegion {
    const cachedRegion = this.frameTransparentRegionCache.get(frameUrl);
    if (cachedRegion) {
      return cachedRegion;
    }

    const detectedRegion = this.detectTransparentHoleRegion(frameImage, this.frameAlphaThreshold);
    this.frameTransparentRegionCache.set(frameUrl, detectedRegion);
    this.trimMapToSize(this.frameTransparentRegionCache, this.frameTransparentRegionCacheLimit);
    return detectedRegion;
  }

  private detectTransparentHoleRegion(image: HTMLImageElement, alphaThreshold = 10): TransparentHoleRegion {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) {
      return {
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
        width: 0,
        height: 0,
        found: false
      };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        minX: 0,
        minY: 0,
        maxX: width,
        maxY: height,
        width,
        height,
        found: false
      };
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(image, 0, 0, width, height);

    let pixelData: Uint8ClampedArray;
    try {
      pixelData = ctx.getImageData(0, 0, width, height).data;
    } catch {
      return {
        minX: 0,
        minY: 0,
        maxX: width,
        maxY: height,
        width,
        height,
        found: false
      };
    }

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;
    const step = 2; // Optimization: Sample every 2nd pixel to reduce iterations by 75%

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const alpha = pixelData[(y * width + x) * 4 + 3];
        if (alpha < alphaThreshold) {
          found = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!found) {
      return {
        minX: 0,
        minY: 0,
        maxX: width,
        maxY: height,
        width,
        height,
        found: false
      };
    }

    return {
      minX,
      minY,
      maxX,
      maxY,
      width,
      height,
      found: true
    };
  }

  private loadImageForComposition(url: string): Promise<HTMLImageElement> {
    const existingPromise = this.imageLoadPromiseCache.get(url);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
      image.src = url;
    }).catch((error) => {
      this.imageLoadPromiseCache.delete(url);
      throw error;
    });

    this.imageLoadPromiseCache.set(url, promise);
    this.trimMapToSize(this.imageLoadPromiseCache, this.imageLoadPromiseCacheLimit);
    return promise;
  }

  private composeListingImageKey(frameUrl: string, colorUrl: string): string {
    return `${frameUrl}::${colorUrl}`;
  }

  private setComposedListingImage(key: string, dataUrl: string): void {
    if (this.composedListingImageMap.has(key)) {
      this.composedListingImageMap.delete(key);
    }
    this.composedListingImageMap.set(key, dataUrl);

    this.trimMapToSize(this.composedListingImageMap, this.composedImageCacheLimit);
  }

  private setLastRenderedFabricGroupImage(groupKey: string, imageUrl: string | null | undefined): void {
    const normalizedGroupKey = String(groupKey || '').trim();
    const normalizedImageUrl = String(imageUrl || '').trim();
    if (!normalizedGroupKey || !normalizedImageUrl) {
      return;
    }

    if (this.lastRenderedFabricGroupImageMap.has(normalizedGroupKey)) {
      this.lastRenderedFabricGroupImageMap.delete(normalizedGroupKey);
    }
    this.lastRenderedFabricGroupImageMap.set(normalizedGroupKey, normalizedImageUrl);
    this.trimMapToSize(
      this.lastRenderedFabricGroupImageMap,
      this.lastRenderedFabricGroupImageCacheLimit
    );
  }

  private getLastRenderedFabricGroupImage(product: ListingProductItem): string {
    const groupKey = String(this.buildFabricGroupKey(product) || '').trim();
    if (!groupKey) {
      return '';
    }
    return this.lastRenderedFabricGroupImageMap.get(groupKey) || '';
  }

  private trimMapToSize<K, V>(map: Map<K, V>, limit: number): void {
    while (map.size > limit) {
      const oldestKey = map.keys().next().value as K | undefined;
      if (oldestKey === undefined) {
        break;
      }
      map.delete(oldestKey);
    }
  }

  private resetListingImageCompositionCaches(): void {
    this.composedListingImageMap.clear();
    this.composingListingImageKeys.clear();
    this.failedListingImageKeys.clear();
    this.imageLoadPromiseCache.clear();
    this.frameTransparentRegionCache.clear();
    this.lastRenderedFabricGroupImageMap.clear();
    this.listingCardImageSrcBySlot.clear();
    this.listingCardImageLoadedBySlot.clear();
    this.listingCompositionQueue = [];
    this.activeListingCompositions = 0;
  }

  getCategoryValueImage(value: ListingCategoryValue): string {
    if (!value) {
      return '';
    }
    if (value.resolvedImg !== undefined) {
      return value.resolvedImg;
    }
    const resolved = this.resolveCategoryValueImage(value.img || '');
    value.resolvedImg = resolved;
    return resolved;
  }

  getCategoryValueImageOrFallback(value: ListingCategoryValue): string {
    return this.getCategoryValueImage(value) || 'assets/no-image.jpg';
  }

  getColorFallbackLabel(value: ListingCategoryValue): string {
    if (!value || !value.name) {
      return '';
    }
    return String(value.name).trim();
  }

  private shouldDisplayCategoryValue(value: ListingCategoryValue): boolean {
    if (!value || !this.getNormalizedCategoryValue(value)) {
      return false;
    }

    return true;
  }

  private resolveCategoryValueImage(img: any): string {
    const rawValue = String(img || '').trim();
    if (!rawValue) {
      return '';
    }
    if (this.isAbsoluteUrl(rawValue)) {
      return rawValue;
    }
    return this.resolveStorageImageUrl(rawValue);
  }

  private getNormalizedCategoryValue(value: ListingCategoryValue): string {
    if (!value) {
      return '';
    }
    if (value.normalizedName !== undefined) {
      return value.normalizedName;
    }
    const normalized = this.normalize(value.name);
    value.normalizedName = normalized;
    return normalized;
  }

  private ensureListingComputed(product: ListingProductItem | null | undefined): ListingProductComputed | null {
    if (!product || typeof product !== 'object') {
      return null;
    }
    if (!product.__listing) {
      this.hydrateListingProduct(product, 0);
    }
    return product.__listing || null;
  }

  getPrice(product: ListingProductItem): number {
    const listing = this.ensureListingComputed(product);
    if (Number.isFinite(listing?.price)) {
      return Number(listing?.price);
    }
    return this.resolveProductCardPrice(product);
  }

  getOriginalPrice(product: ListingProductItem): number {
    const listing = this.ensureListingComputed(product);
    if (Number.isFinite(listing?.originalPrice)) {
      return Number(listing?.originalPrice);
    }
    return this.resolveProductCardPrice(product);
  }

  private resolveProductCardPrice(product: ListingProductItem | null | undefined): number {
    if (!product) {
      return 0;
    }

    const categoryId = this.toNumber(product?.category || this.productCategory);
    if (categoryId === this.accessoriesProductCategoryId) {
      const unitCost = this.toNumber(product?.ecom_unitcost ?? product?.unitcost);
      if (unitCost > 0) {
        return unitCost;
      }
    }

    return this.toNumber(product?.minprice ?? product?.minimum_price ?? product?.price);
  }

  getOfferPercent(product: ListingProductItem): number {
    const listing = this.ensureListingComputed(product);
    if (Number.isFinite(listing?.offerPercent)) {
      return Number(listing?.offerPercent);
    }
    return 0;
  }

  hasExtraOffer(product: ListingProductItem): boolean {
    return this.getOfferPercent(product) > 0 && this.getOriginalPrice(product) > 0;
  }

  getPriceLabel(product: ListingProductItem): string {
    const categoryId = this.toNumber(product?.category || this.productCategory);
    if (categoryId === this.accessoriesProductCategoryId) {
      return this.hasExtraOffer(product) ? 'Offer price' : 'Starting from';
    }
    return this.hasExtraOffer(product) ? 'Offer price' : 'Starting from';
  }

  getOfferBadgeLabel(product: ListingProductItem): string {
    const offerPercent = this.getOfferPercent(product);
    if (offerPercent <= 0) {
      return '';
    }
    const normalizedOffer = Number.isInteger(offerPercent)
      ? `${Math.trunc(offerPercent)}`
      : `${this.roundCurrency(offerPercent)}`;
    return `-${normalizedOffer}% OFF`;
  }

  getSavingsAmount(product: ListingProductItem): number {
    const listing = this.ensureListingComputed(product);
    if (Number.isFinite(listing?.savingsAmount)) {
      return Number(listing?.savingsAmount);
    }
    return 0;
  }

  get productDescriptionPreview(): string {
    if (!this.productDescription) {
      return '';
    }
    return this.productDescription.length > 300
      ? `${this.productDescription.slice(0, 300)}...`
      : this.productDescription;
  }

  get hasSidebar(): boolean {
    return this.visibleFilterCategories.length > 0;
  }

  get activeResultCount(): number {
    if (this.isFabricViewMode) {
      return this.fabricGroups.length;
    }
    return this.totalProducts;
  }

  get homeUrl(): string {
    return this.params?.site || '/';
  }

  get visibleResultCount(): number {
    if (this.isFabricViewMode) {
      return this.paginatedFabricGroups.length;
    }
    return this.paginatedProducts.length;
  }

  get shouldShowListingPagination(): boolean {
    if (this.isListLoading) {
      return false;
    }

    if (this.isAccessoriesListing && this.isAllAccessoriesRoute()) {
      return this.totalProducts > 0 && this.totalPages > 1;
    }

    return this.activeResultCount > 0 && this.totalPages > 1;
  }

  isColorCategory(category: ListingCategory): boolean {
    const name = this.normalize(category?.name || '');
    return name === 'color' || name === 'colour' || name.includes('color') || name.includes('colour');
  }

  isVisualTileCategory(category: ListingCategory): boolean {
    if (!this.blindsVisualFilterCategoryIds.has(this.productCategory)) {
      return false;
    }
    return !this.isAccessoriesCategory(category) && !this.isSupplierCategory(category);
  }

  isAccessoriesCategory(category: ListingCategory): boolean {
    const name = this.normalize(category?.name || '');
    return name === 'accessories' || category.id === 'accessories';
  }

  shouldShowSelectedCount(category: ListingCategory): boolean {
    return !(this.isAccessoriesListing && this.isAccessoriesCategory(category));
  }

  isSupplierCategory(category: ListingCategory): boolean {
    const name = this.normalize(category?.name || '');
    return name === 'supplier' || name === 'suppliers' || name === 'brand' || name === 'brands';
  }

  toggleColorFilter(category: ListingCategory, value: ListingCategoryValue): void {
    const selected = this.isSelected(category, value);
    this.onFilterToggle(category, value, !selected);
  }

  toggleVisualTileFilter(category: ListingCategory, value: ListingCategoryValue): void {
    const selected = this.isSelected(category, value);
    this.onFilterToggle(category, value, !selected);
  }

  onAccessorySelect(value: ListingCategoryValue): void {
    const accessoryName = String(value.name || '').trim();
    if (!accessoryName) {
      return;
    }

    // Find accessories category
    const accessoriesCategory = this.categories.find((cat) => this.isAccessoriesCategory(cat));
    if (!accessoriesCategory) {
      return;
    }

    // Add to selected values to maintain highlight
    const categoryKey = this.categoryKey(accessoriesCategory);
    const selectedSet = this.selectedCategoryValues[categoryKey];
    if (selectedSet) {
      const normalizedValue = this.getNormalizedCategoryValue(value);
      selectedSet.clear();
      selectedSet.add(normalizedValue);
      this.syncListingStateToQueryParams({ resetPage: true });
    }

    if (String(value.id) === 'all_accessories') {
      const baseProductId = this.productId || this.toNumber(this.params?.product_id);
      if (!baseProductId) {
        return;
      }
      this.router.navigate(['/product-listing', baseProductId, 'all_accessories']);
      return;
    }

    const accessoryId = this.toNumber(value.id);
    if (!accessoryId) {
      return;
    }

    // Navigate to accessory product page
    const productSlug = this.slugify(accessoryName);
    this.router.navigate(['/product-listing', accessoryId, productSlug]);
  }

  removeActiveFilter(categoryKey: string, normalizedValue: string): void {
    const selectedSet = this.selectedCategoryValues[categoryKey];
    if (!selectedSet || !selectedSet.has(normalizedValue)) {
      return;
    }
    selectedSet.delete(normalizedValue);
    this.syncListingStateToQueryParams({ resetPage: true });
    this.scheduleListingFetch(true, 80);
  }

  get activeFilterChips(): ListingActiveFilterChip[] {
    const chips: ListingActiveFilterChip[] = [];
    this.categories.forEach((category) => {
      if (this.isAccessoriesCategory(category)) {
        return;
      }

      const categoryKey = this.categoryKey(category);
      const selectedSet = this.selectedCategoryValues[categoryKey];
      if (!selectedSet || selectedSet.size === 0) {
        return;
      }

      selectedSet.forEach((normalizedValue) => {
        const matchedValue = category.values.find(
          (value) => this.getNormalizedCategoryValue(value) === normalizedValue
        );
        const valueName = String(matchedValue?.name || normalizedValue);
        chips.push({
          key: `${categoryKey}::${normalizedValue}`,
          categoryKey,
          categoryName: String(category.name || ''),
          normalizedValue,
          valueName,
          label: `${category.name}: ${valueName}`
        });
      });
    });
    return chips;
  }

  getProductCategoryLabel(product: ListingProductItem): string {
    return product?.__listing?.categoryLabel || this.hydrateListingProduct(product, 0).__listing?.categoryLabel || '';
  }

  getProductDescription(product: ListingProductItem): string {
    return product?.__listing?.description || this.hydrateListingProduct(product, 0).__listing?.description || '';
  }

  hasAnyProductDescription(products: ListingProductItem[] | null | undefined): boolean {
    return Array.isArray(products) && products.some((product) => !!this.getProductDescription(product).trim());
  }

  readonly trackCategory = (index: number, category: ListingCategory): string =>
    this.categoryKey(category);

  readonly trackFilterCategory = (index: number, categoryView: ListingFilterCategoryView): string =>
    this.categoryKey(categoryView.category);

  readonly trackCategoryValue = (index: number, value: ListingCategoryValue): string => {
    const idPart = value?.id ?? index;
    const categoryPart = value?.categoryid ?? '';
    return `${categoryPart}::${idPart}::${this.getNormalizedCategoryValue(value)}`;
  };

  readonly trackActiveFilterChip = (index: number, chip: ListingActiveFilterChip): string => chip.key;
  readonly trackWishlistItem = (index: number, item: WishlistItem): string => item?.key || `${index}`;

  readonly trackProduct = (index: number, product: ListingProductItem): string =>
    product?.__trackKey || this.buildProductTrackKey(product, index);

  trackFabricGroup(index: number, group: ListingFabricGroup): string {
    return group.key;
  }

  readonly trackFabricVariant = (index: number, variant: ListingProductItem): string =>
    this.buildFabricVariantKey(variant);

  private categoryKey(category: ListingCategory): string {
    return `${category.id}::${this.normalize(category.name)}`;
  }

  private buildSelectionLabel(product: ListingProductItem): string {
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const colorName = String(product?.colorname || product?.color_name || '').trim();
    if (fabricName && colorName) {
      return `${fabricName}-${colorName}`;
    }
    return colorName || fabricName || 'single_view';
  }

  private getWishlistKey(product: ListingProductItem): string {
    if (!product) {
      return '';
    }
    if (product.__wishlistKey) {
      return product.__wishlistKey;
    }

    const rootProductId = this.productId || this.toNumber(this.params?.product_id) || this.toNumber(product.pei_productid);
    const variantKey = this.buildFabricVariantKey(product);
    const key = `${rootProductId}_${variantKey}`;
    product.__wishlistKey = key;
    return key;
  }

  private buildWishlistItem(product: ListingProductItem): WishlistItem {
    const rootProductId = this.productId || this.toNumber(this.params?.product_id) || this.toNumber(product?.pei_productid);
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const productSlug = this.productSlug || this.slugify(this.productTitle || product?.productname || 'product');
    const selectionSlug = this.slugify(this.buildSelectionLabel(product) || 'single_view');
    return {
      key: this.getWishlistKey(product),
      productId: rootProductId,
      variantKey: this.buildFabricVariantKey(product),
      productSlug,
      selectionSlug,
      fabricId: this.toNumber(product?.fd_id || product?.fabricid),
      colorId: this.toNumber(product?.cd_id || product?.colorid),
      pricingGroupId: this.toNumber(product?.groupid || product?.pricegroupid),
      supplierId: this.toNumber(product?.supplierid || product?.supplier_id),
      matmapId: this.toNumber(product?.matmapid || product?.['mapid']),
      productName: String(this.productTitle || product?.productname || '').trim(),
      displayName: this.getProductDisplayName(product),
      fabricName,
      colorName: this.getFabricColorName(product),
      imageUrl: this.getProductImage(product),
      price: this.getPrice(product),
      addedAt: new Date().toISOString()
    };
  }

  private resolveWishlistVariantIds(item: WishlistItem): {
    fabricId: number;
    colorId: number;
    pricingGroupId: number;
    supplierId: number;
    matmapId: number;
  } {
    const fromVariantKey = this.parseVariantKeyIds(item.variantKey);
    return {
      fabricId: this.pickPositiveNumber(this.toNumber(item.fabricId), fromVariantKey.fabricId),
      colorId: this.pickPositiveNumber(this.toNumber(item.colorId), fromVariantKey.colorId),
      pricingGroupId: this.pickPositiveNumber(this.toNumber(item.pricingGroupId), fromVariantKey.pricingGroupId),
      supplierId: this.pickPositiveNumber(this.toNumber(item.supplierId), fromVariantKey.supplierId),
      matmapId: this.pickPositiveNumber(this.toNumber(item.matmapId), fromVariantKey.matmapId)
    };
  }

  private parseVariantKeyIds(variantKey: string): {
    fabricId: number;
    colorId: number;
    pricingGroupId: number;
    supplierId: number;
    matmapId: number;
  } {
    const parts = String(variantKey || '').split('_');
    return {
      fabricId: this.toNumber(parts[0]),
      colorId: this.toNumber(parts[1]),
      pricingGroupId: this.toNumber(parts[2]),
      supplierId: this.toNumber(parts[3]),
      matmapId: this.toNumber(parts[4])
    };
  }

  private pickPositiveNumber(primary: number, fallback: number): number {
    if (primary > 0) {
      return primary;
    }
    return fallback > 0 ? fallback : 0;
  }

  private rebuildFabricGroups(products: ListingProductItem[]): void {
    if (!products?.length) {
      this.fabricGroups = [];
      this.paginatedFabricGroups = [];
      this.selectedFabricVariantByGroup = {};
      this.hoveredFabricVariantByGroup = {};
      this.fabricColorPopupGroupKey = null;
      return;
    }

    const grouped = new Map<string, { fabricName: string; variants: ListingProductItem[] }>();
    products.forEach((product) => {
      const groupKey = this.buildFabricGroupKey(product);
      const fabricName = this.getFabricGroupName(product);
      const existing = grouped.get(groupKey);
      if (existing) {
        if (!existing.fabricName && fabricName) {
          existing.fabricName = fabricName;
        }
        existing.variants.push(product);
      } else {
        grouped.set(groupKey, { fabricName, variants: [product] });
      }
    });

    const nextSelected: Record<string, string> = {};
    const previewLimit = this.getFabricColorPreviewLimit();
    const groups = Array.from(grouped.entries()).map(([key, value]) => {
      const variants = [...value.variants].sort((a, b) =>
        this.getFabricColorName(a).localeCompare(this.getFabricColorName(b))
      );
      const previousKey = this.selectedFabricVariantByGroup[key];
      const activeVariant =
        variants.find((variant) => this.buildFabricVariantKey(variant) === previousKey) || variants[0];
      nextSelected[key] = this.buildFabricVariantKey(activeVariant);
      const resolvedName = String(value.fabricName || '').trim() || this.getFabricGroupName(activeVariant);
      const previewVariants = variants.slice(0, previewLimit);
      const hiddenVariantCount = Math.max(variants.length - previewLimit, 0);
      return {
        key,
        fabricName: resolvedName,
        variants,
        previewVariants,
        hiddenVariantCount,
        hasMoreVariants: hiddenVariantCount > 0,
        activeVariant
      } as ListingFabricGroup;
    });

    groups.sort((a, b) => a.fabricName.localeCompare(b.fabricName));
    this.selectedFabricVariantByGroup = nextSelected;
    this.hoveredFabricVariantByGroup = {};
    this.fabricGroups = groups;
    if (this.isFabricViewMode) {
      this.updateFabricGroupsPagination();
      return;
    }

    // Keep product-mode pagination untouched when only grid/list UI changes.
    this.paginatedFabricGroups = [];
    this.fabricColorPopupGroupKey = null;
  }

  private buildFabricGroupKey(product: ListingProductItem): string {
    const fabricCode = String(product?.['fabriccode'] || product?.['fabric_code'] || '').trim();
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    if (fabricCode || fabricName) {
      const groupedLabel = `${fabricCode || fabricName} ${fabricName || fabricCode}`.trim();
      return `fabric_label_${this.slugify(groupedLabel)}`;
    }

    const fabricId = this.toNumber(product?.fd_id || product?.fabricid);
    if (fabricId > 0) {
      return `fabric_id_${fabricId}`;
    }

    const groupId = this.toNumber(product?.groupid || product?.pricegroupid);
    if (groupId > 0) {
      return `group_${groupId}`;
    }

    const fallback = this.getFabricGroupName(product) || String(product?.productname || this.productTitle || 'fabric');
    return `fabric_fallback_${this.slugify(fallback)}`;
  }

  private getFabricGroupName(product: ListingProductItem): string {
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    if (fabricName) {
      return fabricName;
    }
    const fabricCode = String(product?.['fabriccode'] || product?.['fabric_code'] || '').trim();
    if (fabricCode) {
      return fabricCode;
    }
    const productName = String(product?.productname || '').trim();
    if (productName) {
      return productName;
    }
    const displayName = this.getProductDisplayName(product);
    if (displayName) {
      return displayName;
    }
    return this.productTitle || 'Fabric';
  }

  private buildFabricVariantKey(product: ListingProductItem): string {
    if (product?.__variantKey) {
      return product.__variantKey;
    }
    const key = this.computeFabricVariantKey(product);
    if (product) {
      product.__variantKey = key;
    }
    return key;
  }

  private computeFabricVariantKey(product: ListingProductItem): string {
    const colorName =
      this.resolveRawFabricColorName(product) ||
      String(product?.fabricname || product?.fabric_name || product?.productname || '').trim();
    return [
      this.toNumber(product?.fd_id || product?.fabricid),
      this.toNumber(product?.cd_id || product?.colorid),
      this.toNumber(product?.groupid || product?.pricegroupid),
      this.toNumber(product?.supplierid || product?.supplier_id),
      this.toNumber(product?.matmapid || product?.['mapid']),
      this.slugify(colorName || String(product?.['colorcode'] || product?.['color_code'] || ''))
    ].join('_');
  }

  private buildProductTrackKey(product: ListingProductItem | null | undefined, fallbackIndex: number): string {
    if (!product) {
      return `product_${fallbackIndex}`;
    }

    const idParts = [
      this.toNumber(product?.pei_productid),
      this.toNumber(product?.fd_id || product?.fabricid),
      this.toNumber(product?.cd_id || product?.colorid),
      this.toNumber(product?.groupid || product?.pricegroupid),
      this.toNumber(product?.supplierid || product?.supplier_id),
      this.toNumber(product?.matmapid || product?.['mapid'])
    ];

    if (idParts.some((part) => part > 0)) {
      return idParts.join('_');
    }

    const fallbackLabel = this.slugify(
      `${product?.productname || ''}-${product?.fabricname || product?.fabric_name || ''}-${product?.colorname || product?.color_name || ''}`
    );
    return fallbackLabel ? `product_${fallbackLabel}` : `product_${fallbackIndex}`;
  }

  private resolveFieldsCategoryId(categoryId: any): number {
    return Number(categoryId) === 3 ? 5 : 20;
  }

  private resolveBannerImage(product: any): string {
    const direct = this.resolveStorageImageUrl(product?.banner_url);
    if (direct) return direct;

    const parsedBanner = this.extractLastImage(product?.pi_prodbannerimage);
    if (parsedBanner) return this.resolveStorageImageUrl(parsedBanner);

    const parsedBackground = this.extractFirstImage(product?.pi_backgroundimage);
    if (parsedBackground) return this.resolveStorageImageUrl(parsedBackground);

    return '';
  }

  private resolveListingFrameImage(product: any): string {
    const direct = this.resolveStorageImageUrl(product?.frame_url);
    if (direct) {
      return direct;
    }

    const parsedFrame = this.extractFirstImage(product?.pi_frameimage);
    if (parsedFrame) {
      return this.resolveStorageImageUrl(parsedFrame);
    }

    return '';
  }

  private extractFirstImage(raw: any): string {
    if (!raw) {
      return '';
    }

    if (Array.isArray(raw) && raw.length) {
      return String(raw[0] || '');
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) {
        return '';
      }

      if ((trimmed.startsWith('[') || trimmed.startsWith('{')) && (trimmed.endsWith(']') || trimmed.endsWith('}'))) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed) && parsed.length) {
            return String(parsed[0] || '');
          }
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    }

    return '';
  }

  private extractLastImage(raw: any): string {
    if (!raw) {
      return '';
    }

    if (Array.isArray(raw) && raw.length) {
      return String(raw[raw.length - 1] || '');
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) {
        return '';
      }

      if ((trimmed.startsWith('[') || trimmed.startsWith('{')) && (trimmed.endsWith(']') || trimmed.endsWith('}'))) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed) && parsed.length) {
            return String(parsed[parsed.length - 1] || '');
          }
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    }

    return '';
  }

  private resolveStorageImageUrl(path: string): string {
    if (!path) {
      return '';
    }

    const cleaned = String(path).trim().replace(/\\/g, '/');
    if (!cleaned) {
      return '';
    }

    if (this.isAbsoluteUrl(cleaned)) {
      return cleaned;
    }

    if (cleaned.startsWith('/api/public')) {
      return `${environment.apiUrl}${this.encodePathSegments(cleaned)}`;
    }

    if (cleaned.startsWith('api/public')) {
      return `${environment.apiUrl}/${this.encodePathSegments(cleaned)}`;
    }

    if (cleaned.startsWith('/storage/')) {
      return `${environment.apiUrl}/api/public${this.encodePathSegments(cleaned)}`;
    }

    if (cleaned.startsWith('storage/')) {
      return `${environment.apiUrl}/api/public/${this.encodePathSegments(cleaned)}`;
    }

    if (cleaned.includes('/attachments/')) {
      return `${environment.apiUrl}/api/public/storage/${this.encodePathSegments(cleaned.replace(/^\/+/, ''))}`;
    }

    return `${environment.apiUrl}/api/public/${this.encodePathSegments(cleaned.replace(/^\/+/, ''))}`;
  }

  private encodePathSegments(path: string): string {
    return String(path || '')
      .split('/')
      .map((segment) => {
        if (!segment) {
          return segment;
        }
        try {
          return encodeURIComponent(decodeURIComponent(segment));
        } catch {
          return encodeURIComponent(segment);
        }
      })
      .join('/');
  }

  private isAbsoluteUrl(value: string): boolean {
    return /^https?:\/\//i.test(value);
  }

  private normalize(value: string): string {
    return String(value || '').trim().toLowerCase();
  }

  private slugify(value: string): string {
    if(this.productCategory == 2){
      // Accessories Type
      return String(value || '')
        .trim()
        .replace(/[^a-zA-Z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
    }
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  private toNumber(value: any): number {
    if (value === null || value === undefined) {
      return 0;
    }
    const numeric = Number(String(value).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(numeric) ? numeric : 0;
  }

  private extractCurrencySymbol(response: any): string {
    return (
      response?.currency_symbol ||
      response?.currencysymbol ||
      response?.currencySymbol ||
      response?.online_currency_symbol ||
      response?.homecurrencysymbol ||
      ''
    );
  }

  private getCurrencySymbol(params: any) {
    return this.apiService.getCurrencyConversion(params).pipe(
      map((response: any) => this.extractCurrencySymbol(response) || this.currencySymbol || '£'),
      catchError((error) => {
        console.error('Error getting listing currency symbol', error);
        return of(this.currencySymbol || '£');
      })
    );
  }

  private resolveCartProductId(routeParams?: any, queryParams?: any): string {
    const candidates = [
      routeParams?.['cart_productid'],
      queryParams?.['cart_productid'],
      this.route.snapshot.params['cart_productid'],
      this.route.snapshot.queryParams['cart_productid'],
      this.params?.cart_productid,
      environment.cart_productid
    ];

    for (const candidate of candidates) {
      const value = String(candidate ?? '').trim();
      if (value) {
        return value;
      }
    }

    return '';
  }

  private getEffectiveCartProductId(): string {
    const routeOrEnvironmentCartId = this.resolveCartProductId();
    if (routeOrEnvironmentCartId) {
      return routeOrEnvironmentCartId;
    }

    if (this.cartProductId > 0) {
      return String(this.cartProductId);
    }

    const fallbackProductId = this.productId || this.toNumber(this.params?.product_id);
    return fallbackProductId > 0 ? String(fallbackProductId) : '';
  }

  private buildCartProductName(product: ListingProductItem): string {
    const parts = [
      product.productname,
      product.fabricname || product.fabric_name,
      product.colorname || product.color_name
    ].filter(Boolean);
    return parts.join(' ');
  }

  private buildPriceData(product: ListingProductItem): any {
    const grossprice = this.getPrice(product);
    const vatpercentage = Number(this.vatpercentage) || 0;
    const divisor = 1 + (vatpercentage / 100);
    const netprice = divisor > 0 ? this.roundCurrency(grossprice / divisor) : grossprice;
    const vatprice = this.roundCurrency(grossprice - netprice);
    const originalGross = this.getOriginalPrice(product) || grossprice;
    const originalNet = divisor > 0 ? this.roundCurrency(originalGross / divisor) : originalGross;
    const originalVat = this.roundCurrency(originalGross - originalNet);

    return {
      "costprice": 0,
      "netprice": netprice,
      "vatprice": vatprice,
      "grossprice": grossprice,
      "overrideprice": "",
      "overridenetprice": 0,
      "overridevatprice": 0,
      "overridegrossprice": 0,
      "overridevalue": null,
      "overridetype": 1,
      "costpriceoverride": 0,
      "decimalvalue": 5,
      "netprice_original": originalNet,
      "vatprice_original": originalVat,
      "grossprice_original": originalGross,
      "costprice_original": 0
    };
  }

  private buildAccessoriesPriceData(product: ListingProductItem): Observable<any> {
    const accessoryContext = this.buildAccessoriesPricingContext(product);
    const rulesOrderItem = this.orderitemdata(product, true);

    return this.getVat().pipe(
      switchMap((vatResponse: any) => {
        const vatPercentage = vatResponse?.data ?? 0;
        const selectedTax = vatResponse?.taxlist?.find((tax: any) => tax.id === vatResponse?.vatselected);
        this.vatpercentage = Number(vatPercentage) || 0;
        this.vatname = selectedTax ? selectedTax.name : (vatResponse?.defaultsalestaxlabel || '');

        const fetchPrice = (formulaResponse?: any) => this.apiService.getPrice(
          this.params,
          accessoryContext.width,
          accessoryContext.drop,
          accessoryContext.unittype,
          accessoryContext.supplierid,
          accessoryContext.widthfieldtypeid,
          accessoryContext.dropfieldtypeid,
          accessoryContext.pricegroup,
          this.vatpercentage,
          accessoryContext.optiondata,
          accessoryContext.fabricid,
          accessoryContext.colorid,
          this.accessoryNetPriceComesFrom,
          this.accessoryCostPriceComesFrom,
          formulaResponse?.productionmaterialcostprice,
          formulaResponse?.productionmaterialnetprice,
          formulaResponse?.productionmaterialnetpricewithdiscount,
          accessoryContext.fabricFieldType
        );

        if (this.accessoryRulesCount > 0) {
          return this.apiService.calculateRules(
            this.params,
            accessoryContext.width,
            accessoryContext.drop,
            accessoryContext.unittype,
            accessoryContext.supplierid,
            accessoryContext.widthfieldtypeid,
            accessoryContext.dropfieldtypeid,
            accessoryContext.pricegroup,
            this.vatpercentage,
            accessoryContext.optiondata,
            accessoryContext.fabricid,
            accessoryContext.colorid,
            rulesOrderItem,
            0,
            accessoryContext.fabricFieldType,
            this.listingRecipeId
          ).pipe(
            switchMap(() => {
              if (this.accessoryFormulaCount > 0) {
                return this.apiService.calculateRules(
                  this.params,
                  accessoryContext.width,
                  accessoryContext.drop,
                  accessoryContext.unittype,
                  accessoryContext.supplierid,
                  accessoryContext.widthfieldtypeid,
                  accessoryContext.dropfieldtypeid,
                  accessoryContext.pricegroup,
                  this.vatpercentage,
                  accessoryContext.optiondata,
                  accessoryContext.fabricid,
                  accessoryContext.colorid,
                  rulesOrderItem,
                  1,
                  accessoryContext.fabricFieldType,
                  this.listingRecipeId
                ).pipe(
                  switchMap((formulaResponse: any) => fetchPrice(formulaResponse))
                );
              }

              return fetchPrice();
            })
          );
        }

        if (this.accessoryFormulaCount > 0) {
          return this.apiService.calculateRules(
            this.params,
            accessoryContext.width,
            accessoryContext.drop,
            accessoryContext.unittype,
            accessoryContext.supplierid,
            accessoryContext.widthfieldtypeid,
            accessoryContext.dropfieldtypeid,
            accessoryContext.pricegroup,
            this.vatpercentage,
            accessoryContext.optiondata,
            accessoryContext.fabricid,
            accessoryContext.colorid,
            rulesOrderItem,
            1,
            accessoryContext.fabricFieldType,
            this.listingRecipeId
          ).pipe(
            switchMap((formulaResponse: any) => fetchPrice(formulaResponse))
          );
        }

        return fetchPrice();
      }),
      map((response: any) => response?.fullpriceobject || this.buildPriceData(product))
    );
  }

  private buildAccessoriesPricingContext(product: ListingProductItem): {
    width: any;
    drop: any;
    unittype: any;
    supplierid: any;
    widthfieldtypeid: any;
    dropfieldtypeid: any;
    pricegroup: any;
    optiondata: any[];
    fabricid: any;
    colorid: any;
    fabricFieldType: number;
  } {
    const unitField = this.parameters_data.find((field: any) => +field.fieldtypeid === 34);
    const widthField = this.parameters_data.find((field: any) => [7, 8, 11, 31].includes(+field.fieldtypeid));
    const dropField = this.parameters_data.find((field: any) => [9, 10, 12, 32].includes(+field.fieldtypeid));
    const priceGroupField = this.parameters_data.find((field: any) => +field.fieldtypeid === 13);
    const supplierField = this.parameters_data.find((field: any) => +field.fieldtypeid === 17);
    const unitOption = this.getDefaultPayloadOption(unitField, this.getPayloadFieldOptions(unitField));
    const pricingOption = this.findPayloadOptionById(
      this.getPayloadFieldOptions(priceGroupField),
      this.toNumber(product['actualPriceGroupId'] || product.groupid || product.pricegroupid)
    ) || this.getDefaultPayloadOption(priceGroupField, this.getPayloadFieldOptions(priceGroupField));
    const supplierOption = this.findPayloadOptionById(
      this.getPayloadFieldOptions(supplierField),
      this.toNumber(product.supplierid || product.supplier_id)
    ) || this.getDefaultPayloadOption(supplierField, this.getPayloadFieldOptions(supplierField));
    const optiondata = this.buildAccessoryPriceOptionData(product);

    return {
      width: '',
      drop: '',
      unittype: this.toNumber(unitOption?.optionid),
      supplierid: this.toNumber(supplierOption?.optionid || product.supplierid || product.supplier_id),
      widthfieldtypeid: widthField?.fieldtypeid ?? '',
      dropfieldtypeid: dropField?.fieldtypeid ?? '',
      pricegroup: this.toNumber(pricingOption?.optionid || product['actualPriceGroupId'] || product.groupid || product.pricegroupid),
      optiondata,
      fabricid: '',
      colorid: '',
      fabricFieldType: 0
    };
  }

  private buildSelectedOptionPayload(field: any, option: any): any {
    const fieldTypeId = this.toNumber(field?.fieldtypeid);
    const fallbackHasPrice = [3, 13, 17, 34].includes(fieldTypeId) ? 1 : 0;
    const resolvedHasPrice = option?.hasprice === undefined || option?.hasprice === null
      ? fallbackHasPrice
      : this.toNumber(option?.hasprice);

    return {
      optionvalue: this.toNumber(option?.optionid),
      fieldtypeid: fieldTypeId,
      optionqty: this.toNumber(option?.optionqty || option?.optionquantity || 1) || 1,
      fieldoptionlinkid: this.toNumber(option?.fieldoptionlinkid),
      fieldid: this.toNumber(field?.fieldid),
      hasprice: resolvedHasPrice
    };
  }

  private buildSyntheticSelectedOptionPayload(field: any, optionId: number, qty: number): any {
    return {
      optionvalue: optionId,
      fieldtypeid: this.toNumber(field?.fieldtypeid),
      optionqty: qty,
      fieldoptionlinkid: 0,
      fieldid: this.toNumber(field?.fieldid),
      hasprice: 0
    };
  }

  private getVat(): Observable<any> {
    return this.apiService.getVat(this.params);
  }

  private orderitemdata(product: ListingProductItem, isForRulesCalculation: boolean = false, freesample: boolean = false): any[] {
    const selectedAccessoryFieldId = this.toNumber(product['fieldid'] || product.fd_id || product.fabricid);
    const selectedAccessoryOptionId = this.toNumber(product['optionid'] || product.groupid || product.pricegroupid);
    const selectedAccessoryOptionName = String(product.fabricname || product.fabric_name || product.productname || '').trim();
    const selectedAccessoryFieldOptionLinkId = this.toNumber(product['fieldoptionlinkid']);
    const accessoryPricingValue = this.toNumber(product['actualPriceGroupId'] || product.groupid || product.pricegroupid);
    const accessorySupplierValue = this.toNumber(product.supplierid || product.supplier_id);
    const accessoryQuantity = this.getAccessoryQuantity(product);

    return this.parameters_data.map(t => {
      const fieldOptions = this.getPayloadFieldOptions(t);
      const defaultOption = this.getDefaultPayloadOption(t, fieldOptions);
      const selectedAccessoryOption = this.isAccessoriesListing && +t.fieldtypeid === 3 && +t.fieldid === selectedAccessoryFieldId
        ? this.getAccessoryPayloadOption(fieldOptions, product, selectedAccessoryOptionId, selectedAccessoryOptionName, selectedAccessoryFieldOptionLinkId)
        : null;
      const pricingOption = this.isAccessoriesListing && +t.fieldtypeid === 13
        ? this.findPayloadOptionById(fieldOptions, accessoryPricingValue || this.toNumber(defaultOption?.optionid))
        : null;
      const supplierOption = this.isAccessoriesListing && +t.fieldtypeid === 17
        ? this.findPayloadOptionById(fieldOptions, accessorySupplierValue || this.toNumber(defaultOption?.optionid))
        : null;
      const isSpecialType = isForRulesCalculation && [34, 17, 13].includes(+t.fieldtypeid);
      let valueint = isSpecialType ? t.valuename || null : t.value || null;

      // Set defaults for listing add to cart
      if (!valueint) {
        if (+t.fieldtypeid === 14) { // Quantity
          valueint = '1';
        } else if (this.isAccessoriesListing && +t.fieldtypeid === 3 && +t.fieldid === selectedAccessoryFieldId) {
          valueint = selectedAccessoryOption?.optionname || selectedAccessoryOptionName || '';
        } else if (this.isAccessoriesListing && +t.fieldtypeid === 34) {
          valueint = defaultOption ? String(defaultOption.optionid) : (t.optiondefault || '');
        } else if (this.isAccessoriesListing && +t.fieldtypeid === 13) {
          valueint = pricingOption ? String(pricingOption.optionid) : (accessoryPricingValue || t.optiondefault || '');
        } else if (this.isAccessoriesListing && +t.fieldtypeid === 17) {
          valueint = supplierOption ? String(supplierOption.optionid) : (accessorySupplierValue || t.optiondefault || '');
        } else if (+t.fieldtypeid === 3) { // Fabric
          valueint = product.fd_id || product.fabricid || '';
        } else if (+t.fieldtypeid === 4) { // Color
          valueint = product.cd_id || product.colorid || '';
        } else if ([7, 8, 11, 31].includes(+t.fieldtypeid)) { // Width
          valueint = '100'; // Default width
        } else if ([9, 10, 12, 32].includes(+t.fieldtypeid)) { // Drop
          valueint = '100'; // Default drop
        }
      }

      if (freesample) {
        if ([7, 8, 11, 31, 9, 10, 12, 32].includes(+t.fieldtypeid)) {
          valueint = "0";
        } else if (+t.fieldtypeid == 3) {
          valueint = "";
        }
      }

      const i = {
        id: +t.fieldid,
        labelname: t.fieldname,
        value: valueint,
        valueid: t.valueid || null,
        type: t.fieldtypeid,
        optionid: t.optionid || null,
        optionvalue: Array.isArray(t.optionvalue) ? t.optionvalue : [],
        optionquantity: t.optionquantity || null,
        issubfabric: t.issubfabric ?? 0,
        labelnamecode: t.labelnamecode,
        fabricorcolor: t.fabricorcolor || 0,
        widthfraction: t.widthfraction || null,
        widthfractiontext: t.widthfractiontext || null,
        dropfraction: t.dropfraction || null,
        dropfractiontext: t.dropfractiontext || null,
        showfieldonjob: t.showfieldonjob,
        subchild: t.subchild || [],
        showFieldOnCustomerPortal: t.showFieldOnCustomerPortal,
        globaledit: !1,
        numberfraction: t.numberfraction || null,
        numberfractiontext: t.numberfractiontext || null,
        fieldlevel: t.fieldlevel,
        mandatory: t.mandatory,
        fieldInformation: t.fieldInformation || null,
        ruleoverride: t.ruleoverride,
        optiondefault: t.optiondefault || t.optionid || null,
        optionsvalue: fieldOptions,
        editruleoverride: 1 === t.editruleoverride ? 1 : 0,
        fieldtypeid: t.fieldtypeid,
        fieldid: t.fieldid,
        fieldname: t.fieldname
      } as any;

      if (this.isAccessoriesListing && +t.fieldtypeid === 34 && defaultOption) {
        i.labelname = t.fieldname ?? '';
        i.value = String(defaultOption.optionid);
        i.valueid = defaultOption.fieldoptionlinkid ? String(defaultOption.fieldoptionlinkid) : String(defaultOption.optionid);
        i.optionid = String(defaultOption.optionid);
        i.optiondefault = String(defaultOption.optionid);
        i.optionquantity = String(defaultOption.optionqty || defaultOption.optionquantity || 1);
        i.optionvalue = [defaultOption];
        i.valuename = String(defaultOption.optionname || defaultOption.name || defaultOption.optionid);
      }

      if (this.isAccessoriesListing && +t.fieldtypeid === 3 && +t.fieldid === selectedAccessoryFieldId && selectedAccessoryOption) {
        i.labelname = t.fieldname ?? '';
        i.value = String(selectedAccessoryOption.optionname || selectedAccessoryOptionName || '');
        i.valueid = selectedAccessoryOption.fieldoptionlinkid ? String(selectedAccessoryOption.fieldoptionlinkid) : (i.valueid || '');
        i.optionid = String(selectedAccessoryOption.optionid || selectedAccessoryOptionId || '');
        i.optiondefault = String(selectedAccessoryOption.optionid || selectedAccessoryOptionId || '');
        i.optionquantity = String(accessoryQuantity);
        i.optionvalue = [{ ...selectedAccessoryOption, optionqty: accessoryQuantity, optionquantity: accessoryQuantity }];
        i.valuename = String(selectedAccessoryOption.optionname || selectedAccessoryOptionName || '');
      }

      if (this.isAccessoriesListing && +t.fieldtypeid === 13 && pricingOption) {
        i.labelname = t.fieldname ?? '';
        i.optionid = String(pricingOption.optionid);
        i.optiondefault = String(pricingOption.optionid);
        i.valueid = pricingOption.fieldoptionlinkid ? String(pricingOption.fieldoptionlinkid) : String(pricingOption.optionid);
        i.value = String(pricingOption.optionid);
        i.optionquantity = String(pricingOption.optionqty || pricingOption.optionquantity || 1);
        i.optionvalue = [pricingOption];
        i.valuename = String(pricingOption.optionname || pricingOption.name || pricingOption.optionid);
      }

      if (this.isAccessoriesListing && +t.fieldtypeid === 13) {
        i.value = '';
        i.optionid = '';
        i.optiondefault = '';
      }

      if (this.isAccessoriesListing && +t.fieldtypeid === 17 && supplierOption) {
        i.labelname = t.fieldname ?? '';
        i.optionid = String(supplierOption.optionid);
        i.optiondefault = String(supplierOption.optionid);
        i.valueid = supplierOption.fieldoptionlinkid ? String(supplierOption.fieldoptionlinkid) : String(supplierOption.optionid);
        i.value = String(supplierOption.optionid);
        i.optionquantity = String(supplierOption.optionqty || supplierOption.optionquantity || 1);
        i.optionvalue = [supplierOption];
        i.valuename = String(supplierOption.optionname || supplierOption.name || supplierOption.optionid);
      }

      if (this.isAccessoriesListing && [18, 29].includes(+t.fieldtypeid) && !i.value) {
        i.value = null;
        i.valueid = null;
        i.optionid = null;
        i.optionvalue = [];
        i.optionquantity = null;
      }

      if (isForRulesCalculation) {
        i.quantity = this.isAccessoriesListing ? String(accessoryQuantity) : (t.optionquantity || null);
      }
      return i;
    });
  }

  private getPayloadFieldOptions(field: any): any[] {
    if (Array.isArray(field?.optionsvalue) && field.optionsvalue.length) {
      return field.optionsvalue;
    }
    if (Array.isArray(field?.optionvalue) && field.optionvalue.length) {
      return field.optionvalue;
    }
    return [];
  }

  private findPayloadOptionById(options: any[], optionId: number): any | null {
    if (!optionId || !Array.isArray(options)) {
      return null;
    }
    return options.find((opt: any) => this.toNumber(opt?.optionid) === optionId) || null;
  }

  private getDefaultPayloadOption(field: any, options: any[]): any | null {
    const defaultId = this.toNumber(field?.optiondefault || field?.optionid);
    return this.findPayloadOptionById(options, defaultId) || options[0] || null;
  }

  private getAccessoryPayloadOption(
    options: any[],
    product: ListingProductItem,
    selectedAccessoryOptionId: number,
    selectedAccessoryOptionName: string,
    selectedAccessoryFieldOptionLinkId: number
  ): any | null {
    const matched = this.findPayloadOptionById(options, selectedAccessoryOptionId);
    if (matched) {
      return matched;
    }
    if (!selectedAccessoryOptionId && !selectedAccessoryOptionName) {
      return null;
    }
    return {
      optionid: selectedAccessoryOptionId,
      optionname: selectedAccessoryOptionName,
      fieldoptionlinkid: selectedAccessoryFieldOptionLinkId,
      optionqty: 1,
      optionquantity: 1,
      optionimage: product['optionimage'] || ''
    };
  }

  private roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private toBoolean(value: any): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = String(value ?? '').trim().toLowerCase();
    return ['1', 'true', 'yes', 'on'].includes(normalized);
  }

  private toArray(value: any): any[] {
    if (Array.isArray(value)) {
      return value;
    }
    if (value && typeof value === 'object') {
      return Object.values(value);
    }
    return [];
  }
}
