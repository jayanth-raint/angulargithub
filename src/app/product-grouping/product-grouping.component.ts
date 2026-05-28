import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { forkJoin, of, Subject, Subscription } from 'rxjs';
import { catchError, finalize, takeUntil } from 'rxjs/operators';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';

import { environment } from '../../environments/environment';
import { ApiService } from '../services/api.service';
import { WishlistItem, WishlistService } from '../services/wishlist.service';

type SortKey = 'defaultsorting' | 'bestselling' | 'priceasc' | 'pricedesc';

interface GroupedProduct {
  matmapid?: any;
  mapid?: any;
  productid?: any;
  product_id?: any;
  pei_productid?: any;
  pei_ecomProductName?: string;
  productname?: string;
  ecomdescription?: string;
  frame_url?: string;
  pi_frameimage?: any;
  frameimage?: any;
  colorname?: string;
  color_name?: string;
  colorimage?: string;
  color_image?: string;
  fabricname?: string;
  fabric_name?: string;
  cd_id?: any;
  fd_id?: any;
  supplierid?: any;
  groupid?: any;
  minprice?: any;
  minimum_price?: any;
  price?: any;
  extraoffer?: any;
  extra_offer?: any;
  [key: string]: any;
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

interface GroupFilter {
  name: string;
  key: string;
  values: GroupFilterOption[];
}

interface GroupFilterOption {
  value: string;
  label: string;
  count: number | null;
  image: string;
  id: number | null;
  categoryId: number | null;
}

interface GroupFilterView {
  category: GroupFilter;
  values: GroupFilterOption[];
  visibleValues: GroupFilterOption[];
  hasExpandableValues: boolean;
  hiddenValueCount: number;
}

interface ActiveFilterChip {
  filterKey: string;
  value: string;
  label: string;
  categoryName: string;
}

interface GroupProductOption {
  id: number;
  name: string;
  categoryId: number | null;
}

interface ProductGroupSection {
  name: string;
  routeSegment: string;
  productIds: number[];
  products: GroupProductOption[];
}

interface VisibleProductGroupConfigItem {
  slug: string;
  label: string;
}

interface GroupProductMeta {
  id: number;
  name: string;
  frameImageUrl: string;
  description: string;
  descriptionHtml: string;
  inlineBannerUrl: string;
}

interface GroupProductMetaPayload {
  productid?: any;
  pei_productid?: any;
  product_id?: any;
  id?: any;
  pei_ecomProductName?: string;
  ecomproductname?: string;
  label?: string;
  product_name?: string;
  productname?: string;
  pi_productname?: string;
  name?: string;
  pi_productdescription?: string;
  ecomdescription?: string;
  metadescription?: string;
  frame_url?: string;
  frameimage?: any;
  pi_frameimage?: any;
  banner_url?: string;
  pi_prodbannerimage?: any;
  pi_backgroundimage?: any;
  pi_productimage?: any;
  pi_deafultimage?: any;
  [key: string]: any;
}

interface GroupingListingUrlState {
  sortBy: SortKey;
  currentPage: number;
  selectedFilters: Record<string, Set<string>>;
  localProductFilterDirty: boolean;
}

interface WishlistRefreshProductData {
  productId: number;
  items: GroupedProduct[];
}

@Component({
  selector: 'app-product-grouping',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatCardModule, MatButtonModule, MatCheckboxModule],
  templateUrl: './product-grouping.component.html',
  styleUrls: ['./product-grouping.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductGroupingComponent implements OnInit, OnDestroy {
  @ViewChild('sortDropdownRef') sortDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('listingResultsRef') listingResultsRef?: ElementRef<HTMLElement>;
  private readonly localProductFilterKey = '__products';
  private readonly filterQueryParamPrefix = 'f_';
  private readonly sortQueryParamKey = 'sort';
  private readonly sortLegacyQueryParamKey = 'product_sorting';
  private readonly pageQueryParamKey = 'page';
  private readonly pageLegacyQueryParamKey = 'page_no';
  private readonly groupProductQueryParamKey = 'group_product';
  private readonly groupProductLegacyQueryParamKey = 'group_products';
  private readonly emptyGroupProductSelectionQueryValue = 'none';
  private readonly filterRequestDebounceMs = 180;

  private readonly destroy$ = new Subject<void>();
  private readonly apiContext = {
    api_url: environment.apiUrl,
    api_key: environment.apiKey,
    api_name: environment.apiName
  };
  private listRequestSub: Subscription | null = null;
  private wishlistRefreshSub: Subscription | null = null;
  private queuedGroupProductsLoadTimer: ReturnType<typeof setTimeout> | null = null;
  private queuedGroupProductsLoadIncludeFilters = false;
  private listRequestVersion = 0;
  private productNameToId = new Map<string, number>();
  private productMetaById = new Map<number, GroupProductMeta>();
  private allFilterCategoriesCache: GroupFilter[] = [];
  private visibleFilterCategoriesCache: GroupFilterView[] = [];
  private mobileVisibleFilterCategoriesCache: GroupFilterView[] = [];
  private activeFilterChipsCache: ActiveFilterChip[] = [];
  private activeFilterCountCache = 0;
  private mobileDrawerActiveFilterCountCache = 0;
  private mobileDrawerHasPendingChangesCache = false;
  private defaultLocalProductFilterSelectionCache = new Set<string>();
  private effectiveLocalProductFilterSelectionCache = new Set<string>();
  private mobileDrawerEffectiveLocalProductFilterSelectionCache = new Set<string>();
  private mobileDrawerSelectedFilters: Record<string, Set<string>> | null = null;
  private mobileDrawerLocalProductFilterDirty = false;
  private filtersSupportedByApi = false;

  isLoading = false;
  errorMessage: string | null = null;
  requestedGroup: string | null = null;
  requestedProduct: string | null = null;
  selectedGroupName: string | null = null;
  noGroupMatch = false;
  scopedRouteProductId = 0;

  allGroups: ProductGroupSection[] = [];
  activeGroupProducts: GroupProductOption[] = [];
  selectedGroupProductIds: number[] = [];

  isListLoading = false;
  listErrorMessage: string | null = null;
  groupProducts: GroupedProduct[] = [];
  totalProducts = 0;
  totalPages = 0;
  currentPage = 1;
  readonly pageSize = 24;
  readonly eagerCardImageCount = 3;

  sortBy: SortKey = 'defaultsorting';
  isSortMenuOpen = false;
  isMobileViewport = false;
  isMobileFilterDrawerOpen = false;

  filterCategories: GroupFilter[] = [];
  selectedFilters: Record<string, Set<string>> = {};
  collapsedFilterGroups: Record<string, boolean> = {};
  expandedFilterGroups: Record<string, boolean> = {};
  filterSearchTerm = '';
  private localProductFilterDirty = false;

  // When false, product cards show only the color image without the frame overlay.
  readonly showFrameInGrid = true;
  // Keep hidden swatch thumbnails out of the DOM so they do not compete with main card images.
  readonly showProductSwatches = false;

  // Toggle wishlist visibility/behavior for the product-grouping page.
  readonly wishlistEnabledByDefault = true;
  readonly enableFacetedFilters = true;
  enableWishlist = this.wishlistEnabledByDefault;
  isWishlistPopupOpen = false;
  isWishlistRefreshing = false;
  wishlistRefreshError: string | null = null;

  currencySymbol = '£';
  readonly homeUrl = environment.site || '/';
  readonly filterOptionFallbackImageUrl = 'assets/no-image.jpg';

  readonly imgpath = `${environment.apiUrl}/api/public/storage/attachments/${environment.apiName}/material/colour/`;
  readonly skeletonCards = Array.from({ length: 6 });
  readonly skeletonGroupChips = Array.from({ length: 4 });
  readonly skeletonFilterBlocks = Array.from({ length: 3 });
  readonly skeletonFilterLines = Array.from({ length: 4 });
  private readonly composedImageCacheLimit = 160;
  private readonly imageLoadPromiseCacheLimit = 300;
  private readonly frameTransparentRegionCacheLimit = 200;
  private readonly cardImageStateCacheLimit = 500;
  private readonly frameAlphaThreshold = 40;
  private readonly maxParallelImageCompositions = 4;
  private readonly wishlistRefreshPerPage = 2000;
  private readonly mobileViewportMaxWidth = 860;
  private readonly filterOptionPreviewLimit = 8;
  private readonly visibleAllGroupCategoryIds = new Set<number>([3, 4, 5]);
  private readonly visibleProductGroupConfig: VisibleProductGroupConfigItem[] = [];
  private readonly visibleProductGroupSlugs = new Set(this.visibleProductGroupConfig.map((group) => group.slug));
  private readonly visibleProductGroupOrder = new Map(this.visibleProductGroupConfig.map((group, index) => [group.slug, index]));
  private readonly visibleProductGroupLabels = new Map(this.visibleProductGroupConfig.map((group) => [group.slug, group.label]));
  readonly showAllGroupsLink = true;
  private composedImageMap = new Map<string, string>();
  private composingImageKeys = new Set<string>();
  private failedImageKeys = new Set<string>();
  private imageLoadPromiseCache = new Map<string, Promise<HTMLImageElement>>();
  private frameTransparentRegionCache = new Map<string, TransparentHoleRegion>();
  private cardImageSrcBySlot = new Map<string, string>();
  private cardImageLoadedBySlot = new Map<string, boolean>();
  private hoveredSwatchSlots = new Set<string>();
  private imageCompositionQueue: Array<{ key: string; frameUrl: string; colorUrl: string }> = [];
  private activeImageCompositions = 0;

  readonly sortOptions: Array<{ value: SortKey; label: string }> = [
    { value: 'defaultsorting', label: 'Featured' },
    { value: 'bestselling', label: 'Bestselling' },
    { value: 'priceasc', label: 'Price: Low to High' },
    { value: 'pricedesc', label: 'Price: High to Low' },
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private apiService: ApiService,
    private wishlistService: WishlistService,
    private cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.applyViewportMode();
    if (this.enableWishlist) {
      this.wishlistService.items$.pipe(takeUntil(this.destroy$)).subscribe(() => this.cd.markForCheck());
    }

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.requestedGroup = this.cleanText(params.get('group'));
      this.requestedProduct = this.cleanText(params.get('product'));
      this.applyGroupSelection();
      this.cd.markForCheck();
    });

    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (!this.allGroups.length || !this.hasListingStateUrlChange()) {
        return;
      }
      this.applyGroupSelection();
      this.cd.markForCheck();
    });

    this.loadProductGroups();
  }

  ngOnDestroy(): void {
    this.cancelQueuedGroupProductsLoad();
    this.listRequestSub?.unsubscribe();
    this.wishlistRefreshSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isSortMenuOpen && this.sortDropdownRef && !this.sortDropdownRef.nativeElement.contains(event.target as Node)) {
      this.isSortMenuOpen = false;
      this.cd.markForCheck();
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.applyViewportMode();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKeydown(event: Event): void {
    if (this.isMobileFilterDrawerOpen) {
      event.preventDefault();
      this.isMobileFilterDrawerOpen = false;
      this.cd.markForCheck();
      return;
    }

    if (this.isWishlistPopupOpen) {
      event.preventDefault();
      this.isWishlistPopupOpen = false;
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

  private applyViewportMode(): void {
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const nextIsMobile = viewportWidth <= this.mobileViewportMaxWidth;
    let shouldMarkForCheck = false;

    if (this.isMobileViewport !== nextIsMobile) {
      this.isMobileViewport = nextIsMobile;
      shouldMarkForCheck = true;
    }

    if (nextIsMobile && this.isSortMenuOpen) {
      this.isSortMenuOpen = false;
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

  get totalGroupProductCount(): number {
    return this.allGroups.reduce((sum, g) => sum + g.productIds.length, 0);
  }

  get wishlistItems(): WishlistItem[] {
    return this.enableWishlist ? this.wishlistService.getItems() : [];
  }

  get wishlistCount(): number {
    return this.wishlistItems.length;
  }

  get activeFilterCount(): number {
    return this.activeFilterCountCache;
  }

  get mobileDrawerActiveFilterCount(): number {
    return this.mobileDrawerActiveFilterCountCache;
  }

  get canApplyMobileFilters(): boolean {
    return this.mobileDrawerHasPendingChangesCache;
  }

  get activeFilterChips(): ActiveFilterChip[] {
    return this.activeFilterChipsCache;
  }

  get hasSidebar(): boolean {
    return this.filtersSupportedByApi;
  }

  get isProductScopedLandingMode(): boolean {
    return this.scopedRouteProductId > 0;
  }

  get pageTitle(): string {
    if (!this.isProductScopedLandingMode) {
      return this.selectedGroupName || 'All Products';
    }

    const scopedProduct = this.activeGroupProducts.find((product) => this.toNumber(product?.id) === this.scopedRouteProductId);
    const scopedProductName = scopedProduct ? this.getGroupProductLabel(scopedProduct) : '';
    return scopedProductName || this.formatRequestedProductLabel(this.requestedProduct) || 'Product';
  }

  get productScopedHeaderDescription(): string {
    if (!this.isProductScopedLandingMode) {
      return '';
    }

    return this.productMetaById.get(this.scopedRouteProductId)?.description || '';
  }

  get productScopedHeaderInlineBannerUrl(): string {
    if (!this.isProductScopedLandingMode) {
      return '';
    }

    return this.productMetaById.get(this.scopedRouteProductId)?.inlineBannerUrl || '';
  }

  get shouldUseProductScopedHeaderLayout(): boolean {
    return this.isProductScopedLandingMode;
  }

  get shouldShowProductScopedHeaderInlineBanner(): boolean {
    return !!this.productScopedHeaderInlineBannerUrl;
  }

  get notFoundRequestLabel(): string {
    return this.formatRequestedProductLabel(this.requestedProduct || this.requestedGroup) || 'requested item';
  }

  get canGoToPreviousPage(): boolean {
    return this.currentPage > 1;
  }

  get canGoToNextPage(): boolean {
    return this.currentPage < this.totalPages;
  }

  get paginationTokens(): Array<number | '...'> {
    if (this.totalPages <= 7) {
      return Array.from({ length: this.totalPages }, (_, i) => i + 1);
    }
    const tokens: Array<number | '...'> = [1];
    if (this.currentPage > 3) { tokens.push('...'); }
    for (let p = Math.max(2, this.currentPage - 1); p <= Math.min(this.totalPages - 1, this.currentPage + 1); p++) {
      tokens.push(p);
    }
    if (this.currentPage < this.totalPages - 2) { tokens.push('...'); }
    tokens.push(this.totalPages);
    return tokens;
  }

  trackByGroupName(_: number, group: ProductGroupSection): string {
    return group.name;
  }

  trackByProductId(index: number, product: GroupedProduct): string {
    return `${product.matmapid ?? index}`;
  }

  trackByFilterCategory(_: number, cat: GroupFilter): string {
    return cat.key;
  }

  trackByFilterCategoryView(_: number, view: GroupFilterView): string {
    return view.category.key;
  }

  trackByFilterOption(_: number, option: GroupFilterOption): string {
    return String(option.id ?? option.value);
  }

  trackByActiveFilterChip(_: number, chip: ActiveFilterChip): string {
    return `${chip.filterKey}::${chip.value}`;
  }

  getFilterOptionImageUrl(option: GroupFilterOption | null | undefined): string {
    const image = String(option?.image || '').trim();
    if (!image) { return this.filterOptionFallbackImageUrl; }
    return this.resolveStorageImageUrl(image);
  }

  getFilterOptionAlternateImageUrl(option: GroupFilterOption | null | undefined): string {
    const image = String(option?.image || '').trim().replace(/\\/g, '/');
    if (!image) { return ''; }

    const directCategoryImageMatch = image.match(/^([^/]+)\/attachments\/categoryImages\/(.+)$/i);
    if (directCategoryImageMatch) {
      const [, databaseName, remainder] = directCategoryImageMatch;
      return `${environment.apiUrl}/api/public/storage/attachments/${this.encodePathSegments(databaseName)}/categoryImages/${this.encodePathSegments(remainder)}`;
    }

    const prefixedCategoryImageMatch = image.match(/^attachments\/([^/]+)\/categoryImages\/(.+)$/i);
    if (prefixedCategoryImageMatch) {
      const [, databaseName, remainder] = prefixedCategoryImageMatch;
      return `${environment.apiUrl}/api/public/storage/${this.encodePathSegments(databaseName)}/attachments/categoryImages/${this.encodePathSegments(remainder)}`;
    }

    return '';
  }

  hasFilterOptionCount(option: GroupFilterOption | null | undefined): boolean {
    return Number.isFinite(option?.count) && Number(option?.count) >= 0;
  }

  onFilterOptionImageError(event: Event): void {
    const target = event.target as HTMLImageElement | null;
    if (!target) { return; }
    const alternateSrc = String(target.getAttribute('data-alt-src') || '').trim();
    if (alternateSrc && target.getAttribute('src') !== alternateSrc) {
      target.src = alternateSrc;
      target.removeAttribute('data-alt-src');
      return;
    }
    if (target.getAttribute('src') === this.filterOptionFallbackImageUrl) { return; }
    target.src = this.filterOptionFallbackImageUrl;
  }

  onHeaderInlineBannerError(event: Event): void {
    const target = event.target as HTMLImageElement | null;
    if (!target || target.getAttribute('src') === this.filterOptionFallbackImageUrl) {
      return;
    }

    target.src = this.filterOptionFallbackImageUrl;
  }

  trackWishlistItem(_: number, item: WishlistItem): string {
    return item.key;
  }

  trackPaginationToken(_: number, token: number | '...'): string {
    return String(token);
  }

  isPageActive(page: number | '...'): boolean {
    return page === this.currentPage;
  }

  getSortLabel(key: SortKey): string {
    return this.sortOptions.find(o => o.value === key)?.label || 'Featured';
  }

  toggleSortMenu(event: Event): void {
    event.stopPropagation();
    this.isSortMenuOpen = !this.isSortMenuOpen;
    this.cd.markForCheck();
  }

  onSortOptionSelect(value: SortKey, event: Event): void {
    event.stopPropagation();
    this.isSortMenuOpen = false;
    if (this.sortBy === value) {
      this.cd.markForCheck();
      return;
    }
    this.sortBy = value;
    this.currentPage = 1;
    this.syncListingStateToUrl();
    this.queueGroupProductsLoad();
  }

  isFilterSelected(filterKey: string, value: string, useMobileDraft = false): boolean {
    if (useMobileDraft && this.mobileDrawerSelectedFilters) {
      return this.isFilterValueSelected(
        filterKey,
        value,
        this.mobileDrawerEffectiveLocalProductFilterSelectionCache,
        this.mobileDrawerSelectedFilters
      );
    }
    return this.isFilterValueSelected(filterKey, value);
  }

  onFilterToggle(filterKey: string, value: string, checked: boolean, useMobileDraft = false): void {
    if (useMobileDraft && this.mobileDrawerSelectedFilters) {
      const normalized = this.normalizeFilterValue(value);
      if (this.isLocalFilterKey(filterKey) && !this.mobileDrawerLocalProductFilterDirty) {
        this.mobileDrawerSelectedFilters[filterKey] = new Set(this.getDefaultLocalProductFilterSelection());
        this.mobileDrawerLocalProductFilterDirty = true;
      } else if (!this.mobileDrawerSelectedFilters[filterKey]) {
        this.mobileDrawerSelectedFilters[filterKey] = new Set();
      }

      if (checked) {
        this.mobileDrawerSelectedFilters[filterKey].add(normalized);
      } else {
        this.mobileDrawerSelectedFilters[filterKey].delete(normalized);
      }

      if (this.mobileDrawerSelectedFilters[filterKey]?.size === 0) {
        delete this.mobileDrawerSelectedFilters[filterKey];
      }

      if (this.isLocalFilterKey(filterKey)) {
        this.mobileDrawerLocalProductFilterDirty = this.normalizeLocalProductFilterStateFor(
          this.mobileDrawerSelectedFilters,
          this.mobileDrawerLocalProductFilterDirty
        );
      }

      this.refreshDerivedFilterState();
      return;
    }

    const normalized = this.normalizeFilterValue(value);
    if (this.isLocalFilterKey(filterKey) && !this.localProductFilterDirty) {
      this.selectedFilters[filterKey] = new Set(this.getDefaultLocalProductFilterSelection());
      this.localProductFilterDirty = true;
    } else if (!this.selectedFilters[filterKey]) {
      this.selectedFilters[filterKey] = new Set();
    }
    if (checked) {
      this.selectedFilters[filterKey].add(normalized);
    } else {
      this.selectedFilters[filterKey].delete(normalized);
    }
    if (this.selectedFilters[filterKey]?.size === 0) {
      delete this.selectedFilters[filterKey];
    }
    if (this.isLocalFilterKey(filterKey)) {
      this.normalizeLocalProductFilterState();
    }
    this.refreshDerivedFilterState();
    this.currentPage = 1;
    this.syncListingStateToUrl();
    this.scrollToListingResults();
    this.queueGroupProductsLoad(true, this.filterRequestDebounceMs);
  }

  removeActiveFilter(filterKey: string, value: string, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isFilterSelected(filterKey, value)) {
      return;
    }
    this.onFilterToggle(filterKey, value, false);
  }

  clearAllFilters(useMobileDraft = false): void {
    if (useMobileDraft && this.mobileDrawerSelectedFilters) {
      this.mobileDrawerSelectedFilters = {};
      this.mobileDrawerLocalProductFilterDirty = false;
      this.expandedFilterGroups = {};
      this.refreshDerivedFilterState();
      this.cd.markForCheck();
      return;
    }

    this.selectedFilters = {};
    this.localProductFilterDirty = false;
    this.expandedFilterGroups = {};
    this.refreshDerivedFilterState();
    this.currentPage = 1;
    this.syncListingStateToUrl();
    this.scrollToListingResults();
    this.queueGroupProductsLoad(true);
  }

  onFilterSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.filterSearchTerm = String(target?.value || '');
    this.refreshDerivedFilterState();
    this.cd.markForCheck();
  }

  clearFilterSearch(): void {
    if (!this.filterSearchTerm) { return; }
    this.filterSearchTerm = '';
    this.refreshDerivedFilterState();
    this.cd.markForCheck();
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
    this.mobileDrawerSelectedFilters = this.cloneSelectedFilters(this.selectedFilters);
    this.mobileDrawerLocalProductFilterDirty = this.localProductFilterDirty;
    this.isMobileFilterDrawerOpen = true;
    this.refreshDerivedFilterState();
    this.cd.markForCheck();
  }

  closeMobileFilterDrawer(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isMobileFilterDrawerOpen) {
      return;
    }
    this.mobileDrawerSelectedFilters = null;
    this.mobileDrawerLocalProductFilterDirty = false;
    this.isMobileFilterDrawerOpen = false;
    this.refreshDerivedFilterState();
    this.cd.markForCheck();
  }

  applyMobileFilters(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isMobileFilterDrawerOpen || !this.mobileDrawerSelectedFilters) {
      return;
    }

    if (!this.canApplyMobileFilters) {
      this.closeMobileFilterDrawer(event);
      return;
    }

    this.selectedFilters = this.cloneSelectedFilters(this.mobileDrawerSelectedFilters);
    this.localProductFilterDirty = this.mobileDrawerLocalProductFilterDirty;
    this.mobileDrawerSelectedFilters = null;
    this.mobileDrawerLocalProductFilterDirty = false;
    this.isMobileFilterDrawerOpen = false;
    this.currentPage = 1;
    this.refreshDerivedFilterState();
    this.syncListingStateToUrl();
    this.scrollToListingResults(280);
    this.queueGroupProductsLoad(true);
  }

  get hasFilterSearch(): boolean {
    return this.normalizeFilterValue(this.filterSearchTerm).length > 0;
  }

  get visibleFilterCategories(): GroupFilterView[] {
    return this.visibleFilterCategoriesCache;
  }

  get mobileVisibleFilterCategories(): GroupFilterView[] {
    return this.mobileVisibleFilterCategoriesCache;
  }

  toggleFilterGroup(key: string): void {
    if (this.hasFilterSearch) {
      return;
    }
    this.collapsedFilterGroups[key] = !this.collapsedFilterGroups[key];
    this.cd.markForCheck();
  }

  isFilterGroupCollapsed(key: string): boolean {
    if (this.hasFilterSearch) {
      return false;
    }
    return !!this.collapsedFilterGroups[key];
  }

  getSelectedFilterCount(filterKey: string, useMobileDraft = false): number {
    const selectedFilters = useMobileDraft && this.mobileDrawerSelectedFilters
      ? this.mobileDrawerSelectedFilters
      : this.selectedFilters;
    const localProductFilterDirty = useMobileDraft && this.mobileDrawerSelectedFilters
      ? this.mobileDrawerLocalProductFilterDirty
      : this.localProductFilterDirty;

    if (this.isLocalFilterKey(filterKey) && !localProductFilterDirty) {
      return 0;
    }
    return selectedFilters[filterKey]?.size || 0;
  }

  isFilterGroupExpanded(key: string): boolean {
    if (this.hasFilterSearch) {
      return true;
    }
    return !!this.expandedFilterGroups[key];
  }

  toggleFilterGroupExpanded(key: string, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.expandedFilterGroups[key] = !this.expandedFilterGroups[key];
    this.refreshDerivedFilterState();
    this.cd.markForCheck();
  }

  goToPreviousPage(): void {
    if (this.canGoToPreviousPage) {
      this.currentPage--;
      this.syncListingStateToUrl();
      this.queueGroupProductsLoad();
    }
  }

  goToNextPage(): void {
    if (this.canGoToNextPage) {
      this.currentPage++;
      this.syncListingStateToUrl();
      this.queueGroupProductsLoad();
    }
  }

  goToPage(token: number | '...'): void {
    if (token === '...' || token === this.currentPage) { return; }
    this.currentPage = token as number;
    this.syncListingStateToUrl();
    this.queueGroupProductsLoad();
  }

  getProductImage(product: GroupedProduct): string {
    const colorImage = String(product?.colorimage || product?.color_image || '').trim();
    if (!colorImage) { return 'assets/no-image.jpg'; }
    if (this.isAbsoluteUrl(colorImage) || colorImage.startsWith('//')) { return colorImage; }
    if (colorImage.includes('/')) {
      return this.resolveStorageImageUrl(colorImage) || 'assets/no-image.jpg';
    }
    return `${this.imgpath}${encodeURIComponent(colorImage)}`;
  }

  getProductCardImageForSlot(slotKey: string, product: GroupedProduct): string {
    if (this.hoveredSwatchSlots.has(String(slotKey || '').trim())) {
      return this.getCardImageForSlotSource(slotKey, this.getProductImage(product));
    }
    return this.getCardImageForSlot(slotKey, product);
  }

  getCardImageSlotKey(product: GroupedProduct, index: number): string {
    return `grouping::${product.matmapid ?? index}`;
  }

  getProductSwatchName(product: GroupedProduct): string {
    return this.getProductDisplayName(product) || 'Swatch';
  }

  getProductDescription(product: GroupedProduct): string {
    const descriptionHtml = String(product?.ecomdescription || '').trim();
    if (descriptionHtml) {
      return descriptionHtml;
    }

    const productId = this.getRootProductId(product);
    const fallbackDescriptionHtml = productId > 0
      ? String(this.productMetaById.get(productId)?.descriptionHtml || '').trim()
      : '';

    return fallbackDescriptionHtml || 'Stylish and versatile design for any space.';
  }

  onProductSwatchHover(slotKey: string, isHovered: boolean): void {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) { return; }

    if (isHovered) {
      this.hoveredSwatchSlots.add(normalizedSlotKey);
      this.cardImageLoadedBySlot.set(normalizedSlotKey, true);
    } else {
      this.hoveredSwatchSlots.delete(normalizedSlotKey);
      this.cardImageLoadedBySlot.set(normalizedSlotKey, true);
    }

    this.trimMapToSize(this.cardImageLoadedBySlot, this.cardImageStateCacheLimit);
    this.cd.markForCheck();
  }

  isCardImageLoading(slotKey: string): boolean {
    if (!this.showFrameInGrid) {
      return false;
    }

    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) { return false; }
    return this.cardImageLoadedBySlot.get(normalizedSlotKey) !== true;
  }

  onCardImageLoad(slotKey: string): void {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) { return; }
    this.cardImageLoadedBySlot.set(normalizedSlotKey, true);
    this.trimMapToSize(this.cardImageLoadedBySlot, this.cardImageStateCacheLimit);
  }

  getProductDisplayName(product: GroupedProduct): string {
    const color = String(product?.colorname || product?.color_name || '').trim();
    const fabric = String(product?.fabricname || product?.fabric_name || '').trim();
    if (fabric && color) { return `${fabric} ${color}`; }
    return this.getProductTitle(product);
  }

  getProductTitle(product: GroupedProduct): string {
    const productId = this.getRootProductId(product);
    const cachedName = productId > 0 ? this.cleanText(this.productMetaById.get(productId)?.name) : '';
    return cachedName
      || this.cleanText(product?.pei_ecomProductName)
      || this.cleanText(product?.productname)
      || 'Product';
  }

  getGroupProductLabel(product: GroupProductOption): string {
    const productId = this.toNumber(product?.id);
    const metaName = productId > 0 ? this.cleanText(this.productMetaById.get(productId)?.name) : '';
    return metaName || this.cleanText(product?.name) || 'Product';
  }

  getPrice(product: GroupedProduct): number {
    const val = product?.minprice ?? product?.minimum_price ?? product?.price;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  hasExtraOffer(product: GroupedProduct): boolean {
    return Number(product?.extraoffer ?? product?.extra_offer ?? 0) > 0 && this.getPrice(product) > 0;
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
    supplierId: number
  ): any[] {
    return [
      ...this.getOrderFormRoutePrefix(),
      productId,
      productSlug,
      selectionSlug,
      fabricId,
      colorId,
      pricingGroup,
      supplierId
    ];
  }

  openCustomize(product: GroupedProduct): void {
    const productId = this.getRootProductId(product);
    if (!productId) { return; }
    const productSlug = this.slugify(this.getProductTitle(product)) || 'product';
    const selectionSlug = this.slugify(this.getProductDisplayName(product)) || 'single-view';
    this.router.navigate(
      this.buildOrderFormRouteCommands(
        productId,
        productSlug,
        selectionSlug,
        this.toNumber(product.fd_id),
        this.toNumber(product.cd_id),
        this.toNumber(product.groupid),
        this.toNumber(product.supplierid)
      ),
      {
        state: {
          listingReturnUrl: this.router.url
        }
      }
    );
  }

  openListing(product: GroupedProduct): void {
    const productId = this.getRootProductId(product);
    if (!productId) { return; }
    this.router.navigate(['/product-listing', productId, this.slugify(this.getProductTitle(product)) || 'product']);
  }

  isWishlisted(product: GroupedProduct): boolean {
    if (!this.enableWishlist) { return false; }
    return this.findExistingWishlistKeys(product).length > 0;
  }

  toggleWishlist(product: GroupedProduct, event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    const existingKeys = this.findExistingWishlistKeys(product);
    if (existingKeys.length) {
      existingKeys.forEach((key) => this.wishlistService.remove(key));
    } else {
      this.wishlistService.add(this.buildWishlistItem(product));
    }
    this.cd.markForCheck();
  }

  getWishlistAriaLabel(product: GroupedProduct): string {
    const name = this.getProductDisplayName(product);
    return this.isWishlisted(product) ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`;
  }

  openWishlistPopup(event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    if (this.isWishlistPopupOpen) { return; }
    this.isSortMenuOpen = false;
    this.isMobileFilterDrawerOpen = false;
    this.isWishlistPopupOpen = true;
    this.wishlistRefreshError = null;
    this.refreshWishlistItemsFromApi();
    this.cd.markForCheck();
  }

  closeWishlistPopup(event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isWishlistPopupOpen) { return; }
    this.isWishlistPopupOpen = false;
    this.cd.markForCheck();
  }

  onWishlistPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  openWishlistItem(item: WishlistItem, event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    if (!item) { return; }
    const productId = this.toNumber(item.productId);
    if (productId <= 0) { return; }

    const ids = this.resolveWishlistVariantIds(item);
    const slug = this.slugify(item.productSlug || item.productName || 'product') || 'product';
    const selectionSlug = this.slugify(
      item.selectionSlug || item.displayName || `${item.fabricName || ''}-${item.colorName || ''}` || 'single_view'
    ) || 'single-view';

    this.router.navigate(
      this.buildOrderFormRouteCommands(
        productId,
        slug,
        selectionSlug,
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
    this.isWishlistPopupOpen = false;
    this.cd.markForCheck();
  }

  removeWishlistItem(item: WishlistItem, event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    if (!item?.key) { return; }
    this.wishlistService.remove(item.key);
    this.cd.markForCheck();
  }

  clearWishlist(event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.clear();
    this.cd.markForCheck();
  }

  getWishlistMetaParts(item: WishlistItem): string[] {
    if (!item) { return []; }

    const display = this.normalizeText(item.displayName || '');
    const rawParts = [item.fabricName, item.colorName]
      .map((part) => String(part || '').trim())
      .filter((part) => !!part);

    const seen = new Set<string>();
    const uniqueParts: string[] = [];
    rawParts.forEach((part) => {
      const normalizedPart = this.normalizeText(part);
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

  private scrollToListingResults(delay = 0): void {
    if (typeof window === 'undefined') { return; }
    const doScroll = () => {
      const el = this.listingResultsRef?.nativeElement;
      if (!el) { return; }
      const rect = el.getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 20), behavior: 'smooth' });
    };
    if (delay > 0) {
      setTimeout(doScroll, delay);
    } else {
      doScroll();
    }
  }

  private loadProductGroups(): void {
    this.isLoading = true;
    this.errorMessage = null;

    forkJoin({
      groups: this.apiService.getProductGroups(this.apiContext),
      productDetails: this.apiService.getAllProductData(this.apiContext).pipe(
        catchError(() => of(null))
      )
    }).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.isLoading = false;
        this.cd.markForCheck();
      })
    ).subscribe({
      next: (response: any) => {
        this.productNameToId.clear();
        this.productMetaById.clear();
        this.consumeProductDetailMetadata(response?.productDetails);
        this.allGroups = this.mapGroupSections(response?.groups?.result);
        this.applyGroupSelection();
        this.cd.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Unable to load product groups right now.';
        this.allGroups = [];
        this.cd.markForCheck();
      }
    });
  }

  private mapGroupSections(result: any): ProductGroupSection[] {
    if (!result || typeof result !== 'object') { return []; }
    const restrictVisibleGroups = this.visibleProductGroupConfig.length > 0;
    const mappedGroups = Object.entries(result)
      .map(([groupName, products]) => {
        const rawGroupName = this.cleanText(groupName);
        const normalizedGroupSlug = this.normalizeForMatch(rawGroupName);
        if (restrictVisibleGroups && (!normalizedGroupSlug || !this.visibleProductGroupSlugs.has(normalizedGroupSlug))) {
          return null;
        }

        const displayGroupName = rawGroupName.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
        const seenIds = new Set<number>();
        const items = this.toArray(products)
          .map((p): GroupProductOption | null => {
            const id = this.toNumber(p?.id);
            const name = this.cleanText(p?.product_name || p?.productname || p?.label);
            const categoryId = this.extractGroupProductCategoryId(p);
            if (id > 0 && name) {
              this.registerProductMatchKeys(id, name, rawGroupName);
            }
            if (id <= 0 || seenIds.has(id)) {
              return null;
            }

            seenIds.add(id);
            return {
              id,
              name: name || `Product ${id}`,
              categoryId
            };
          })
          .filter((item): item is GroupProductOption => item !== null);
        return {
          name: restrictVisibleGroups
            ? (this.visibleProductGroupLabels.get(normalizedGroupSlug) || displayGroupName || rawGroupName)
            : (displayGroupName || rawGroupName),
          routeSegment: rawGroupName,
          productIds: items.map((item) => item.id),
          products: items
        };
      })
      .filter((group): group is ProductGroupSection => !!group?.name && group.productIds.length > 0);

    if (!restrictVisibleGroups) {
      return mappedGroups;
    }

    return mappedGroups.sort((left, right) => {
      const leftOrder = this.visibleProductGroupOrder.get(this.normalizeForMatch(left.name)) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = this.visibleProductGroupOrder.get(this.normalizeForMatch(right.name)) ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });
  }

  private registerProductMatchKeys(productId: number, productName: string, groupName: string = ''): void {
    const normalizedProductId = this.toNumber(productId);
    const productSlug = this.normalizeForMatch(productName);
    if (normalizedProductId <= 0 || !productSlug) {
      return;
    }

    this.productNameToId.set(productSlug, normalizedProductId);

    this.buildGroupAwareProductAliases(productSlug, groupName)
      .forEach((alias) => {
        if (!this.productNameToId.has(alias)) {
          this.productNameToId.set(alias, normalizedProductId);
        }
      });
  }

  private buildGroupAwareProductAliases(productSlug: string, groupName: string): string[] {
    const normalizedProductSlug = this.normalizeForMatch(productSlug);
    const normalizedGroupSlug = this.normalizeForMatch(groupName);
    if (!normalizedProductSlug || !normalizedGroupSlug) {
      return [];
    }

    const aliases = new Set<string>();
    if (
      (normalizedGroupSlug === 'single-door' || normalizedGroupSlug === 'large-door' || normalizedGroupSlug === 'double-door') &&
      normalizedProductSlug.endsWith('-door') &&
      !normalizedProductSlug.includes(normalizedGroupSlug)
    ) {
      aliases.add(normalizedProductSlug.replace(/-door$/, `-${normalizedGroupSlug}`));
    }

    return Array.from(aliases);
  }

  private applyGroupSelection(): void {
    this.scopedRouteProductId = 0;

    if (!this.allGroups.length) {
      this.selectedGroupName = null;
      this.activeGroupProducts = [];
      this.selectedGroupProductIds = [];
      this.noGroupMatch = false;
      this.refreshDerivedFilterState();
      return;
    }

    if (this.isDirectProductRoute()) {
      const requestedProductId = this.resolveRequestedProductId(this.requestedProduct);
      if (requestedProductId > 0) {
        this.selectScopedRouteProduct(requestedProductId);
        return;
      }

      this.selectedGroupName = null;
      this.activeGroupProducts = [];
      this.selectedGroupProductIds = [];
      this.noGroupMatch = true;
      this.groupProducts = [];
      this.filterCategories = [];
      this.refreshDerivedFilterState();
      return;
    }

    if (!this.requestedGroup || this.isAllGroupsAlias(this.requestedGroup)) {
      this.selectAllGroups();
      return;
    }

    const requested = this.requestedGroup || '';
    const found = this.allGroups.find(g => this.groupMatches(requested, g.name));
    if (!found) {
      const requestedProductId = this.resolveRequestedProductId(requested);
      if (requestedProductId > 0) {
        this.selectAllGroups([requestedProductId]);
        return;
      }

      this.selectedGroupName = null;
      this.activeGroupProducts = [];
      this.selectedGroupProductIds = [];
      this.noGroupMatch = true;
      this.groupProducts = [];
      this.filterCategories = [];
      this.refreshDerivedFilterState();
      return;
    }

    this.selectedGroupName = found.name;
    this.activeGroupProducts = found.products;
    this.selectedGroupProductIds = found.productIds;
    this.noGroupMatch = false;
    const requestedProductId = this.resolveRequestedProductId(this.requestedProduct);
    const preselectedProductIds = requestedProductId > 0 && found.productIds.includes(requestedProductId)
      ? [requestedProductId]
      : [];
      this.loadGroupContent(preselectedProductIds);
  }

  private selectAllGroups(preselectedProductIds: number[] = []): void {
    const allProducts = this.buildAllGroupsSelectableProducts();
    this.selectedGroupName = null;
    this.activeGroupProducts = allProducts;
    this.selectedGroupProductIds = allProducts.map((product) => product.id);
    this.noGroupMatch = false;
    this.loadGroupContent(preselectedProductIds);
  }

  private selectScopedRouteProduct(productId: number): void {
    const normalizedProductId = this.toNumber(productId);
    const allProducts = this.buildAllGroupProducts();
    const matchedProduct = allProducts.find((product) => product.id === normalizedProductId);
    if (!matchedProduct) {
      this.selectAllGroups();
      return;
    }

    this.scopedRouteProductId = normalizedProductId;
    this.selectedGroupName = null;
    this.activeGroupProducts = [matchedProduct];
    this.selectedGroupProductIds = [normalizedProductId];
    this.noGroupMatch = false;
    this.loadGroupContent();
  }

  private loadGroupContent(preselectedProductIds: number[] = []): void {
    const productIds = this.selectedGroupProductIds;
    if (!productIds.length) {
      this.groupProducts = [];
      this.filterCategories = [];
      this.refreshDerivedFilterState();
      this.cd.markForCheck();
      return;
    }

    this.applyListingStateFromQueryParams(preselectedProductIds);
    this.collapsedFilterGroups = {
      [this.localProductFilterKey]: true
    };
    this.expandedFilterGroups = {};
    this.filterSearchTerm = '';
    this.filterCategories = [];
    this.filtersSupportedByApi = false;
    this.isMobileFilterDrawerOpen = false;
    this.isWishlistPopupOpen = false;
    this.isWishlistRefreshing = false;
    this.wishlistRefreshError = null;
    this.wishlistRefreshSub?.unsubscribe();
    this.wishlistRefreshSub = null;
    this.resetCardImageCompositionCaches();
    this.refreshDerivedFilterState();

    this.queueGroupProductsLoad(true);
  }

  private queueGroupProductsLoad(includeFilters = false, debounceMs = 0): void {
    this.queuedGroupProductsLoadIncludeFilters = this.queuedGroupProductsLoadIncludeFilters || includeFilters;

    if (this.queuedGroupProductsLoadTimer) {
      clearTimeout(this.queuedGroupProductsLoadTimer);
      this.queuedGroupProductsLoadTimer = null;
    }

    if (debounceMs <= 0) {
      const nextIncludeFilters = includeFilters || this.queuedGroupProductsLoadIncludeFilters;
      this.queuedGroupProductsLoadIncludeFilters = false;
      this.loadGroupProducts(nextIncludeFilters);
      return;
    }

    this.queuedGroupProductsLoadTimer = setTimeout(() => {
      const nextIncludeFilters = this.queuedGroupProductsLoadIncludeFilters;
      this.queuedGroupProductsLoadTimer = null;
      this.queuedGroupProductsLoadIncludeFilters = false;
      this.loadGroupProducts(nextIncludeFilters);
    }, debounceMs);
  }

  private cancelQueuedGroupProductsLoad(): void {
    if (this.queuedGroupProductsLoadTimer) {
      clearTimeout(this.queuedGroupProductsLoadTimer);
      this.queuedGroupProductsLoadTimer = null;
    }
    this.queuedGroupProductsLoadIncludeFilters = false;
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

    const refreshRequests = productIds.map((productId) =>
      this.apiService.getProductFabricMaterialGrid(
        this.apiContext,
        [productId],
        {},
        '',
        1,
        this.wishlistRefreshPerPage,
        false
      ).pipe(
        catchError((error) => {
          console.error(`Wishlist refresh failed for grouped product ${productId}:`, error);
          return of(null);
        })
      )
    );

    this.wishlistRefreshSub = forkJoin(refreshRequests).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.isWishlistRefreshing = false;
        this.cd.markForCheck();
      })
    ).subscribe({
      next: (responses) => {
        const buckets: WishlistRefreshProductData[] = productIds.map((productId, index) => ({
          productId,
          items: this.extractWishlistGroupedProducts(responses[index])
        }));

        const nextItems = this.mergeWishlistWithRefreshedData(currentItems, buckets);
        this.wishlistService.replaceItems(nextItems);
        this.cd.markForCheck();
      },
      error: (error) => {
        console.error('Wishlist auto-refresh failed:', error);
        this.wishlistRefreshError = 'Unable to refresh latest wishlist values.';
        this.cd.markForCheck();
      }
    });
  }

  private extractWishlistGroupedProducts(response: any): GroupedProduct[] {
    return Array.isArray(response?.data)
      ? response.data.filter((item: any) => item && typeof item === 'object') as GroupedProduct[]
      : [];
  }

  private mergeWishlistWithRefreshedData(
    currentItems: WishlistItem[],
    productDataBuckets: WishlistRefreshProductData[]
  ): WishlistItem[] {
    const bucketMap = new Map<number, GroupedProduct[]>();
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
      return this.buildRefreshedWishlistItem(item, matched, productId);
    });
  }

  private findMatchingWishlistVariant(item: WishlistItem, candidates: GroupedProduct[]): GroupedProduct | null {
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

    return candidates.find((candidate) => this.buildWishlistVariantKeyFromProduct(candidate) === normalizedVariantKey) || null;
  }

  private matchesWishlistVariantIds(
    targetIds: { fabricId: number; colorId: number; pricingGroupId: number; supplierId: number; matmapId: number; },
    candidate: GroupedProduct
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

  private buildRefreshedWishlistItem(existing: WishlistItem, latest: GroupedProduct, productId: number): WishlistItem {
    const latestIds = this.getVariantIdsFromProduct(latest);
    const fabricName = String(latest?.fabricname || latest?.fabric_name || existing.fabricName || '').trim();
    const colorName = String(latest?.colorname || latest?.color_name || existing.colorName || '').trim();
    const displayName = this.resolveWishlistDisplayName(latest, existing, fabricName, colorName);
    const latestProductName = this.getProductTitle(latest) || existing.productName;
    const nextProductId = productId > 0 ? productId : this.toNumber(existing.productId);
    const nextVariantKey = this.buildWishlistVariantKeyFromProduct(latest);

    return {
      ...existing,
      key: this.buildWishlistKey(nextProductId, nextVariantKey, existing.key),
      variantKey: nextVariantKey || existing.variantKey,
      productSlug: this.slugify(existing.productSlug || latestProductName || 'product'),
      selectionSlug: this.slugify(
        this.buildSelectionLabel(latest) || existing.selectionSlug || displayName || 'single_view'
      ),
      productId: nextProductId,
      fabricId: latestIds.fabricId,
      colorId: latestIds.colorId,
      pricingGroupId: latestIds.pricingGroupId,
      supplierId: latestIds.supplierId,
      matmapId: latestIds.matmapId,
      productName: latestProductName || existing.productName,
      displayName,
      fabricName: fabricName || existing.fabricName,
      colorName: colorName || existing.colorName,
      imageUrl: this.getProductImage(latest) || existing.imageUrl,
      price: this.getPrice(latest),
      addedAt: existing.addedAt
    };
  }

  private loadGroupProducts(includeFilters = false): void {
    const productIds = this.getScopedProductIds();
    if (!productIds.length) {
      this.groupProducts = [];
      this.filterCategories = [];
      this.totalProducts = 0;
      this.totalPages = 0;
      this.listErrorMessage = null;
      this.refreshDerivedFilterState();
      this.cd.markForCheck();
      return;
    }

    const sort = this.sortBy === 'defaultsorting' ? '' : this.sortBy;
    const filterData = this.buildFilterData();
    const includeProductMeta = this.hasMissingProductMeta(productIds);
    const requestVersion = ++this.listRequestVersion;

    this.listRequestSub?.unsubscribe();
    this.isListLoading = true;
    this.listErrorMessage = null;
    this.cd.markForCheck();

    this.listRequestSub = this.apiService.getProductFabricMaterialGrid(
      this.apiContext,
      productIds,
      filterData,
      sort,
      this.currentPage,
      this.pageSize,
      includeFilters,
      includeProductMeta,
      this.enableFacetedFilters
    ).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        if (requestVersion === this.listRequestVersion) {
          this.isListLoading = false;
          this.cd.markForCheck();
        }
      })
    ).subscribe({
      next: (response: any) => {
        if (requestVersion !== this.listRequestVersion) { return; }
        const data = Array.isArray(response?.data) ? response.data : [];
        this.consumeProductMetaPayload(response?.product_meta);
        this.groupProducts = data;
        this.prepareCardImageCompositions();
        this.totalProducts = this.toNumber(response?.total) || data.length;
        this.totalPages = this.toNumber(response?.total_pages) ||
          (this.totalProducts > 0 ? Math.ceil(this.totalProducts / this.pageSize) : 0);
        this.currentPage = this.toNumber(response?.page) || this.currentPage;
        this.syncListingStateToUrl({ replaceUrl: true });
        if (includeFilters) {
          this.applyFilterCategories(
            this.parseFilterCategories(Array.isArray(response?.filters) ? response.filters : []),
            response?.filters_supported !== false
          );
        } else {
          this.refreshDerivedFilterState();
        }
        this.cd.markForCheck();
      },
      error: () => {
        if (requestVersion !== this.listRequestVersion) { return; }
        this.listErrorMessage = 'Unable to load products right now.';
        this.groupProducts = [];
        this.refreshDerivedFilterState();
        this.cd.markForCheck();
      }
    });
  }

  private applyFilterCategories(categories: GroupFilter[], filtersSupported: boolean): void {
    this.filterCategories = categories;
    this.filtersSupportedByApi = filtersSupported;

    const filtersChanged = !filtersSupported
      ? this.clearNonLocalSelectedFilters(this.selectedFilters)
      : (categories.length > 0
        ? this.normalizeSelectedFiltersAgainstCategories(this.selectedFilters, categories)
        : false);
    const mobileFiltersChanged = this.mobileDrawerSelectedFilters
      ? (!filtersSupported
        ? this.clearNonLocalSelectedFilters(this.mobileDrawerSelectedFilters)
        : (categories.length > 0
          ? this.normalizeSelectedFiltersAgainstCategories(this.mobileDrawerSelectedFilters, categories)
          : false))
      : false;

    if (filtersChanged) {
      this.localProductFilterDirty = this.normalizeLocalProductFilterStateFor(
        this.selectedFilters,
        this.localProductFilterDirty
      );
      this.syncListingStateToUrl({ replaceUrl: true });
    }

    if (mobileFiltersChanged && this.mobileDrawerSelectedFilters) {
      this.mobileDrawerLocalProductFilterDirty = this.normalizeLocalProductFilterStateFor(
        this.mobileDrawerSelectedFilters,
        this.mobileDrawerLocalProductFilterDirty
      );
    }

    this.refreshDerivedFilterState();
  }

  private parseFilterCategories(result: any): GroupFilter[] {
    if (!Array.isArray(result)) { return []; }
    return result
      .map((cat: any) => {
        const rawValues = Array.isArray(cat?.options)
          ? cat.options
          : (Array.isArray(cat?.values) ? cat.values : []);
        const values = rawValues
          .map((value: any) => this.parseFilterOption(value))
          .filter((value: GroupFilterOption | null): value is GroupFilterOption => value !== null);

        return {
          name: String(cat?.name || '').trim(),
          key: String(cat?.key || cat?.name || '').trim().toLowerCase().replace(/\s+/g, ''),
          values
        };
      })
      .filter(cat => !!cat.name && cat.values.length > 0);
  }

  private parseFilterOption(rawValue: any): GroupFilterOption | null {
    const label = typeof rawValue === 'object'
      ? String(rawValue?.label || rawValue?.value || rawValue?.name || '').trim()
      : String(rawValue || '').trim();
    const value = typeof rawValue === 'object'
      ? String(rawValue?.value || rawValue?.label || rawValue?.name || '').trim()
      : String(rawValue || '').trim();

    if (!label || !value) { return null; }

    const idValue = Number(typeof rawValue === 'object' ? rawValue?.id : NaN);
    const categoryIdValue = Number(typeof rawValue === 'object' ? (rawValue?.categoryid ?? rawValue?.categoryId) : NaN);

    return {
      value,
      label,
      count: this.resolveFilterOptionCount(rawValue),
      image: typeof rawValue === 'object' ? String(rawValue?.img || rawValue?.image || rawValue?.imageUrl || '').trim() : '',
      id: Number.isFinite(idValue) ? idValue : null,
      categoryId: Number.isFinite(categoryIdValue) ? categoryIdValue : null
    };
  }

  private resolveFilterOptionCount(rawValue: any): number | null {
    if (!rawValue || typeof rawValue !== 'object') {
      return null;
    }

    const candidates = [
      rawValue.count,
      rawValue.option_count,
      rawValue.optioncount,
      rawValue.product_count,
      rawValue.productcount,
      rawValue.total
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

  private normalizeSelectedFiltersAgainstCategories(
    selectedFilters: Record<string, Set<string>>,
    categories: GroupFilter[]
  ): boolean {
    let didChange = false;
    const allowedValuesByKey = new Map(
      categories.map((category) => [
        category.key,
        new Set(
          (Array.isArray(category.values) ? category.values : [])
            .map((option) => this.normalizeFilterValue(option?.value || ''))
            .filter((value) => !!value)
        )
      ] as const)
    );

    Object.keys(selectedFilters || {}).forEach((filterKey) => {
      if (this.isLocalFilterKey(filterKey)) {
        return;
      }

      const selectedValues = selectedFilters[filterKey];
      const allowedValues = allowedValuesByKey.get(filterKey);
      if (!allowedValues) {
        delete selectedFilters[filterKey];
        didChange = true;
        return;
      }

      const normalizedValues = Array.from(selectedValues || []).filter((value) => allowedValues.has(value));
      if (normalizedValues.length !== (selectedValues?.size || 0)) {
        didChange = true;
      }

      if (!normalizedValues.length) {
        delete selectedFilters[filterKey];
        return;
      }

      selectedFilters[filterKey] = new Set(normalizedValues);
    });

    return didChange;
  }

  private clearNonLocalSelectedFilters(selectedFilters: Record<string, Set<string>>): boolean {
    let didChange = false;

    Object.keys(selectedFilters || {}).forEach((filterKey) => {
      if (this.isLocalFilterKey(filterKey)) {
        return;
      }

      delete selectedFilters[filterKey];
      didChange = true;
    });

    return didChange;
  }

  private applyListingStateFromQueryParams(preselectedProductIds: number[] = []): void {
    const nextState = this.parseListingStateFromQueryParams(preselectedProductIds);
    this.currentPage = nextState.currentPage;
    this.selectedFilters = nextState.selectedFilters;
    this.localProductFilterDirty = nextState.localProductFilterDirty;
    this.sortBy = nextState.sortBy;
  }

  private parseListingStateFromQueryParams(preselectedProductIds: number[] = []): GroupingListingUrlState {
    const selectedFilters: Record<string, Set<string>> = {};
    const normalizedPreselectedProductIds = [...new Set(
      preselectedProductIds
        .map((productId) => this.toNumber(productId))
        .filter((productId) => productId > 0)
        .map((productId) => this.normalizeFilterValue(String(productId)))
    )];

    if (normalizedPreselectedProductIds.length && !this.isProductScopedLandingMode) {
      selectedFilters[this.localProductFilterKey] = new Set(normalizedPreselectedProductIds);
    }

    let localProductFilterDirty = normalizedPreselectedProductIds.length > 0 && !this.isProductScopedLandingMode;
    const queryParams = this.route.snapshot.queryParams || {};
    const sortFromQuery = String(
      queryParams[this.sortQueryParamKey] ?? queryParams[this.sortLegacyQueryParamKey] ?? ''
    ).trim();
    const validSortKeys: SortKey[] = ['defaultsorting', 'bestselling', 'priceasc', 'pricedesc'];
    const sortBy = validSortKeys.includes(sortFromQuery as SortKey)
      ? sortFromQuery as SortKey
      : 'defaultsorting';

    const pageFromQuery = this.toNumber(queryParams[this.pageQueryParamKey] ?? queryParams[this.pageLegacyQueryParamKey]);
    const currentPage = pageFromQuery > 0 ? pageFromQuery : 1;

    Object.entries(queryParams).forEach(([rawKey, rawValue]) => {
      const queryKey = String(rawKey || '').trim();
      if (!queryKey || !queryKey.startsWith(this.filterQueryParamPrefix)) {
        return;
      }

      const filterKey = this.normalizeFilterQueryParamKey(queryKey.slice(this.filterQueryParamPrefix.length));
      if (!filterKey || this.isLocalFilterKey(filterKey)) {
        return;
      }

      const parsedValues = this.parseDelimitedQueryParamValues(rawValue);
      if (!parsedValues.length) {
        return;
      }

      selectedFilters[filterKey] = new Set(parsedValues.map((value) => this.normalizeFilterValue(value)).filter((value) => !!value));
    });

    if (!this.isProductScopedLandingMode) {
      const groupProductSelection = this.parseGroupProductSelectionFromQuery(
        queryParams[this.groupProductQueryParamKey] ?? queryParams[this.groupProductLegacyQueryParamKey]
      );

      if (groupProductSelection.mode === 'none') {
        delete selectedFilters[this.localProductFilterKey];
        localProductFilterDirty = true;
      } else if (groupProductSelection.mode === 'selection' && groupProductSelection.productIds.length) {
        selectedFilters[this.localProductFilterKey] = new Set(
          groupProductSelection.productIds.map((productId) => this.normalizeFilterValue(String(productId)))
        );
        localProductFilterDirty = true;
      }
    }

    localProductFilterDirty = this.normalizeLocalProductFilterStateFor(selectedFilters, localProductFilterDirty);

    return {
      sortBy,
      currentPage,
      selectedFilters,
      localProductFilterDirty
    };
  }

  private parseGroupProductSelectionFromQuery(rawValue: any): { mode: 'missing' | 'none' | 'selection'; productIds: number[] } {
    const tokens = this.parseDelimitedQueryParamValues(rawValue);
    if (!tokens.length) {
      return { mode: 'missing', productIds: [] };
    }

    if (tokens.length === 1 && this.normalizeForMatch(tokens[0]) === this.emptyGroupProductSelectionQueryValue) {
      return { mode: 'none', productIds: [] };
    }

    const allowedProductIds = new Set(
      this.activeGroupProducts
        .map((product) => this.toNumber(product?.id))
        .filter((productId) => productId > 0)
    );
    const seenIds = new Set<number>();
    const productIds = tokens
      .map((token) => this.resolveGroupProductQueryTokenToId(token, allowedProductIds))
      .filter((productId) => {
        if (productId <= 0 || seenIds.has(productId)) {
          return false;
        }
        seenIds.add(productId);
        return true;
      });

    return productIds.length
      ? { mode: 'selection', productIds }
      : { mode: 'missing', productIds: [] };
  }

  private resolveGroupProductQueryTokenToId(token: string, allowedProductIds: Set<number>): number {
    const numericId = this.toNumber(token);
    if (numericId > 0 && allowedProductIds.has(numericId)) {
      return numericId;
    }

    const resolvedId = this.resolveRequestedProductId(token);
    return resolvedId > 0 && allowedProductIds.has(resolvedId) ? resolvedId : 0;
  }

  private parseDelimitedQueryParamValues(rawValue: any): string[] {
    return String(rawValue ?? '')
      .split(',')
      .map((value) => String(value || '').trim())
      .filter((value) => !!value);
  }

  private normalizeFilterQueryParamKey(key: string): string {
    return String(key || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  private hasListingStateUrlChange(): boolean {
    const currentQueryParams = this.getCurrentQueryParamsForSync();
    const stateQueryParams = this.buildListingStateQueryParams(currentQueryParams);
    return !this.areQueryParamsEqual(currentQueryParams, stateQueryParams);
  }

  private syncListingStateToUrl(options: { replaceUrl?: boolean } = {}): void {
    const currentQueryParams = this.getCurrentQueryParamsForSync();
    const nextQueryParams = this.buildListingStateQueryParams(currentQueryParams);
    if (this.areQueryParamsEqual(currentQueryParams, nextQueryParams)) {
      return;
    }

    const urlTree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: nextQueryParams
    });
    this.location.replaceState(this.router.serializeUrl(urlTree));
  }

  private buildListingStateQueryParams(currentQueryParams: Record<string, string>): Record<string, string> {
    const nextQueryParams = { ...currentQueryParams };

    Object.keys(nextQueryParams).forEach((key) => {
      if (
        key === this.sortQueryParamKey ||
        key === this.sortLegacyQueryParamKey ||
        key === this.pageQueryParamKey ||
        key === this.pageLegacyQueryParamKey ||
        key === this.groupProductQueryParamKey ||
        key === this.groupProductLegacyQueryParamKey ||
        key.startsWith(this.filterQueryParamPrefix)
      ) {
        delete nextQueryParams[key];
      }
    });

    Object.entries(this.selectedFilters).forEach(([filterKey, selectedValues]) => {
      if (this.isLocalFilterKey(filterKey) || !selectedValues?.size) {
        return;
      }

      const serializedValues = Array.from(selectedValues)
        .map((value) => this.normalizeFilterValue(value))
        .filter((value) => !!value)
        .sort()
        .join(',');

      if (serializedValues) {
        nextQueryParams[`${this.filterQueryParamPrefix}${filterKey}`] = serializedValues;
      }
    });

    const serializedGroupProductSelection = this.serializeGroupProductSelectionForQuery();
    if (serializedGroupProductSelection) {
      nextQueryParams[this.groupProductQueryParamKey] = serializedGroupProductSelection;
    }

    if (this.sortBy !== 'defaultsorting') {
      nextQueryParams[this.sortQueryParamKey] = this.sortBy;
    }

    if (this.currentPage > 1) {
      nextQueryParams[this.pageQueryParamKey] = String(this.currentPage);
    }

    return nextQueryParams;
  }

  private serializeGroupProductSelectionForQuery(): string {
    if (this.isProductScopedLandingMode || !this.localProductFilterDirty) {
      return '';
    }

    const explicitSelection = new Set(
      Array.from(this.selectedFilters[this.localProductFilterKey] || [])
        .map((value) => this.toNumber(value))
        .filter((productId) => productId > 0)
    );

    if (!explicitSelection.size) {
      return this.emptyGroupProductSelectionQueryValue;
    }

    return this.activeGroupProducts
      .map((product) => this.toNumber(product?.id))
      .filter((productId) => explicitSelection.has(productId))
      .map((productId) => String(productId))
      .join(',');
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

    for (let index = 0; index < leftKeys.length; index++) {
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

  private normalizeFilterValue(value: string): string {
    return String(value || '').trim().toLowerCase();
  }

  private getActiveFilterCategoryName(categoryName: string | undefined, filterKey: string): string {
    if (this.isLocalFilterKey(filterKey)) {
      return 'Product';
    }
    return String(categoryName || 'Filter').trim() || 'Filter';
  }

  private buildFilterData(): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    Object.entries(this.selectedFilters).forEach(([key, set]) => {
      if (this.isLocalFilterKey(key)) { return; }
      if (set && set.size > 0) { result[key] = Array.from(set); }
    });
    return result;
  }

  private buildAllFilterCategories(): GroupFilter[] {
    const categories = [...this.filterCategories];
    const productFilter = this.buildLocalProductFilter();
    if (productFilter) {
      categories.unshift(productFilter);
    }
    return categories;
  }

  private buildLocalProductFilter(): GroupFilter | null {
    if (this.isProductScopedLandingMode || this.activeGroupProducts.length === 0) {
      return null;
    }

    return {
      name: 'Products',
      key: this.localProductFilterKey,
      values: this.activeGroupProducts.map((product) => ({
        value: String(product.id),
        label: this.getGroupProductLabel(product),
        count: null,
        image: '',
        id: product.id,
        categoryId: null
      }))
    };
  }

  private refreshDerivedFilterState(): void {
    this.defaultLocalProductFilterSelectionCache = this.buildDefaultLocalProductFilterSelection();
    this.effectiveLocalProductFilterSelectionCache = this.buildEffectiveLocalProductFilterSelection(
      this.selectedFilters,
      this.localProductFilterDirty
    );
    const allCategories = this.buildAllFilterCategories();
    this.allFilterCategoriesCache = allCategories;
    this.activeFilterCountCache = this.countActiveFilters(this.selectedFilters);
    this.activeFilterChipsCache = this.buildActiveFilterChips(allCategories, this.selectedFilters);
    this.visibleFilterCategoriesCache = this.buildVisibleFilterCategoryViews(
      allCategories,
      this.selectedFilters,
      this.effectiveLocalProductFilterSelectionCache
    );

    if (this.mobileDrawerSelectedFilters) {
      this.mobileDrawerEffectiveLocalProductFilterSelectionCache = this.buildEffectiveLocalProductFilterSelection(
        this.mobileDrawerSelectedFilters,
        this.mobileDrawerLocalProductFilterDirty
      );
      this.mobileVisibleFilterCategoriesCache = this.buildVisibleFilterCategoryViews(
        allCategories,
        this.mobileDrawerSelectedFilters,
        this.mobileDrawerEffectiveLocalProductFilterSelectionCache
      );
      this.mobileDrawerActiveFilterCountCache = this.countActiveFilters(this.mobileDrawerSelectedFilters);
      this.mobileDrawerHasPendingChangesCache =
        this.mobileDrawerLocalProductFilterDirty !== this.localProductFilterDirty ||
        !this.areFilterMapsEqual(this.mobileDrawerSelectedFilters, this.selectedFilters);
    } else {
      this.mobileDrawerEffectiveLocalProductFilterSelectionCache = new Set(this.effectiveLocalProductFilterSelectionCache);
      this.mobileVisibleFilterCategoriesCache = this.visibleFilterCategoriesCache;
      this.mobileDrawerActiveFilterCountCache = this.activeFilterCountCache;
      this.mobileDrawerHasPendingChangesCache = false;
    }
  }

  private buildActiveFilterChips(
    categories: GroupFilter[],
    selectedFilters: Record<string, Set<string>>
  ): ActiveFilterChip[] {
    const categoriesByKey = new Map(
      categories.map((category) => [category.key, category] as const)
    );
    const chips: ActiveFilterChip[] = [];

    Object.entries(selectedFilters).forEach(([filterKey, selectedValues]) => {
      if (!selectedValues?.size) {
        return;
      }

      const category = categoriesByKey.get(filterKey);
      const categoryName = this.getActiveFilterCategoryName(category?.name, filterKey);

      selectedValues.forEach((selectedValue) => {
        const normalizedValue = this.normalizeFilterValue(selectedValue);
        const matchedOption = category?.values?.find((option) =>
          this.normalizeFilterValue(option?.value || '') === normalizedValue
        );

        chips.push({
          filterKey,
          value: matchedOption?.value || selectedValue,
          label: matchedOption?.label || String(selectedValue || '').trim(),
          categoryName
        });
      });
    });

    return chips;
  }

  private buildVisibleFilterCategoryViews(
    categories: GroupFilter[],
    selectedFilters: Record<string, Set<string>>,
    localSelection: Set<string>
  ): GroupFilterView[] {
    const normalizedSearch = this.normalizeFilterValue(this.filterSearchTerm);
    const hasSearch = normalizedSearch.length > 0;

    return categories
      .map((category) => {
        const allValues = Array.isArray(category?.values) ? category.values : [];
        if (!allValues.length) { return null; }

        const categoryMatches = hasSearch && this.normalizeFilterValue(category.name).includes(normalizedSearch);
        const values = !hasSearch || categoryMatches
          ? allValues
          : allValues.filter((value) => {
              const label = String(value?.label || value?.value || '').trim();
              return this.normalizeFilterValue(label).includes(normalizedSearch);
            });

        if (!values.length) { return null; }

        const key = String(category?.key || '');
        let visibleValues = values;
        if (!hasSearch && values.length > this.filterOptionPreviewLimit && !this.expandedFilterGroups[key]) {
          const preview = values.slice(0, this.filterOptionPreviewLimit);
          const selectedBeyondPreview = values
            .slice(this.filterOptionPreviewLimit)
            .filter((option) => this.isFilterValueSelected(key, option.value, localSelection, selectedFilters));

          visibleValues = selectedBeyondPreview.length > 0
            ? [...preview, ...selectedBeyondPreview]
            : preview;
        }

        return {
          category,
          values,
          visibleValues,
          hasExpandableValues: !hasSearch && values.length > visibleValues.length,
          hiddenValueCount: Math.max(values.length - visibleValues.length, 0)
        } as GroupFilterView;
      })
      .filter((view): view is GroupFilterView => !!view);
  }

  private buildAllGroupProducts(): GroupProductOption[] {
    const seenIds = new Set<number>();
    return this.allGroups
      .flatMap((group) => Array.isArray(group?.products) ? group.products : [])
      .map((product) => ({
        id: this.toNumber(product?.id),
        name: this.cleanText(product?.name) || `Product ${this.toNumber(product?.id)}`,
        categoryId: this.extractGroupProductCategoryId(product)
      }))
      .filter((product) => {
        if (product.id <= 0 || seenIds.has(product.id)) {
          return false;
        }
        seenIds.add(product.id);
        return true;
      });
  }

  private buildAllGroupsSelectableProducts(): GroupProductOption[] {
    const allProducts = this.buildAllGroupProducts();
    const filteredProducts = allProducts.filter((product) => this.isVisibleAllGroupProduct(product));
    return filteredProducts.length > 0 ? filteredProducts : allProducts;
  }

  private isVisibleAllGroupProduct(product: GroupProductOption | null | undefined): boolean {
    return this.visibleAllGroupCategoryIds.has(this.toNumber(product?.categoryId));
  }

  private extractGroupProductCategoryId(product: any): number | null {
    const rawCategoryId = product?.pi_category
      ?? product?.categoryid
      ?? product?.categoryId
      ?? product?.category
      ?? product?.product_category
      ?? product?.productCategory;
    const categoryId = this.toNumber(rawCategoryId);
    return categoryId > 0 ? categoryId : null;
  }

  private buildDefaultLocalProductFilterSelection(): Set<string> {
    return new Set(
      this.activeGroupProducts
        .map((product) => this.normalizeFilterValue(String(product?.id ?? '')))
        .filter((value) => !!value)
    );
  }

  private getDefaultLocalProductFilterSelection(): Set<string> {
    return this.defaultLocalProductFilterSelectionCache;
  }

  private getEffectiveLocalProductFilterSelection(): Set<string> {
    return this.effectiveLocalProductFilterSelectionCache;
  }

  private buildEffectiveLocalProductFilterSelection(
    selectedFilters: Record<string, Set<string>>,
    localProductFilterDirty: boolean
  ): Set<string> {
    if (localProductFilterDirty) {
      return new Set(selectedFilters[this.localProductFilterKey] || []);
    }
    return new Set(this.defaultLocalProductFilterSelectionCache);
  }

  private normalizeLocalProductFilterState(): void {
    this.localProductFilterDirty = this.normalizeLocalProductFilterStateFor(
      this.selectedFilters,
      this.localProductFilterDirty
    );
  }

  private normalizeLocalProductFilterStateFor(
    selectedFilters: Record<string, Set<string>>,
    localProductFilterDirty: boolean
  ): boolean {
    if (!localProductFilterDirty) {
      return false;
    }

    const explicitSelection = selectedFilters[this.localProductFilterKey] || new Set<string>();
    if (this.areSetsEqual(explicitSelection, this.getDefaultLocalProductFilterSelection())) {
      delete selectedFilters[this.localProductFilterKey];
      return false;
    }

    if (explicitSelection.size === 0) {
      delete selectedFilters[this.localProductFilterKey];
    }

    return true;
  }

  private areSetsEqual(left: Set<string>, right: Set<string>): boolean {
    if (left.size !== right.size) {
      return false;
    }

    for (const value of left) {
      if (!right.has(value)) {
        return false;
      }
    }

    return true;
  }

  private areFilterMapsEqual(
    left: Record<string, Set<string>>,
    right: Record<string, Set<string>>
  ): boolean {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }

    for (let index = 0; index < leftKeys.length; index++) {
      const leftKey = leftKeys[index];
      const rightKey = rightKeys[index];
      if (leftKey !== rightKey) {
        return false;
      }
      if (!this.areSetsEqual(left[leftKey] || new Set<string>(), right[rightKey] || new Set<string>())) {
        return false;
      }
    }

    return true;
  }

  private cloneSelectedFilters(source: Record<string, Set<string>>): Record<string, Set<string>> {
    const clone: Record<string, Set<string>> = {};
    Object.entries(source || {}).forEach(([key, values]) => {
      clone[key] = new Set(values || []);
    });
    return clone;
  }

  private countActiveFilters(selectedFilters: Record<string, Set<string>>): number {
    return Object.values(selectedFilters).reduce((sum, set) => sum + (set?.size || 0), 0);
  }

  private getScopedProductIds(): number[] {
    const baseProductIds = [...new Set(
      this.selectedGroupProductIds
        .map((productId) => this.toNumber(productId))
        .filter((productId) => productId > 0)
    )];

    if (!this.localProductFilterDirty) {
      return baseProductIds;
    }

    const selectedProductIds = Array.from(this.selectedFilters[this.localProductFilterKey] || [])
      .map((value) => this.toNumber(value))
      .filter((productId) => productId > 0);

    if (!selectedProductIds.length) {
      return [];
    }

    const baseProductIdSet = new Set(baseProductIds);
    const scopedProductIds = selectedProductIds.filter((productId) => baseProductIdSet.has(productId));
    return scopedProductIds;
  }

  private hasMissingProductMeta(productIds: number[]): boolean {
    return productIds.some((productId) => {
      const normalizedProductId = this.toNumber(productId);
      return normalizedProductId > 0 && !this.productMetaById.has(normalizedProductId);
    });
  }

  private isFilterValueSelected(
    filterKey: string,
    value: string,
    localSelection?: Set<string>,
    selectedFilters: Record<string, Set<string>> = this.selectedFilters
  ): boolean {
    const normalizedValue = this.normalizeFilterValue(value);
    if (this.isLocalFilterKey(filterKey)) {
      return (localSelection || this.getEffectiveLocalProductFilterSelection()).has(normalizedValue);
    }
    return selectedFilters[filterKey]?.has(normalizedValue) ?? false;
  }

  private isLocalFilterKey(filterKey: string): boolean {
    return String(filterKey || '').trim() === this.localProductFilterKey;
  }

  private getCardImageForSlot(slotKey: string, product: GroupedProduct): string {
    return this.getCardImageForSlotSource(slotKey, this.getProductCardImage(product));
  }

  private getCardImageForSlotSource(slotKey: string, nextImageSrc: string): string {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) { return nextImageSrc; }

    const previousImageSrc = this.cardImageSrcBySlot.get(normalizedSlotKey) || '';
    if (previousImageSrc !== nextImageSrc) {
      this.cardImageSrcBySlot.set(normalizedSlotKey, nextImageSrc);
      this.cardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.cardImageSrcBySlot, this.cardImageStateCacheLimit);
      this.trimMapToSize(this.cardImageLoadedBySlot, this.cardImageStateCacheLimit);
    } else if (!this.cardImageLoadedBySlot.has(normalizedSlotKey)) {
      this.cardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.cardImageLoadedBySlot, this.cardImageStateCacheLimit);
    }

    return nextImageSrc;
  }

  private getProductCardImage(product: GroupedProduct): string {
    const colorUrl = this.getProductImage(product);
    if (!this.showFrameInGrid) {
      return colorUrl;
    }
    const frameUrl = this.resolveProductFrameImage(product);
    if (!frameUrl || colorUrl === 'assets/no-image.jpg') {
      return colorUrl;
    }

    const key = this.composeImageKey(frameUrl, colorUrl);
    const composedImage = this.composedImageMap.get(key);
    if (composedImage) {
      return composedImage;
    }

    if (!this.failedImageKeys.has(key)) {
      this.queueImageComposition(frameUrl, colorUrl);
    }

    return colorUrl;
  }

  private prepareCardImageCompositions(): void {
    this.groupProducts.forEach((product) => this.prepareCardImageCompositionForProduct(product));
  }

  private prepareCardImageCompositionForProduct(product: GroupedProduct | null | undefined): void {
    if (!product || !this.showFrameInGrid) { return; }
    const frameUrl = this.resolveProductFrameImage(product);
    const colorUrl = this.getProductImage(product);
    if (!frameUrl || !colorUrl || colorUrl === 'assets/no-image.jpg') { return; }
    this.queueImageComposition(frameUrl, colorUrl);
  }

  private queueImageComposition(frameUrl: string, colorUrl: string): void {
    if (!frameUrl || !colorUrl) { return; }

    const key = this.composeImageKey(frameUrl, colorUrl);
    if (
      this.composedImageMap.has(key) ||
      this.composingImageKeys.has(key) ||
      this.failedImageKeys.has(key)
    ) {
      return;
    }

    this.composingImageKeys.add(key);
    this.imageCompositionQueue.push({ key, frameUrl, colorUrl });
    this.drainImageCompositionQueue();
  }

  private drainImageCompositionQueue(): void {
    if (!this.imageCompositionQueue.length) { return; }

    while (
      this.activeImageCompositions < this.maxParallelImageCompositions &&
      this.imageCompositionQueue.length
    ) {
      const next = this.imageCompositionQueue.shift();
      if (!next) { return; }

      this.activeImageCompositions += 1;
      this.composeFrameAndColor(next.frameUrl, next.colorUrl)
        .then((composedUrl) => {
          if (composedUrl) {
            this.setComposedImage(next.key, composedUrl);
          } else {
            this.failedImageKeys.add(next.key);
          }
        })
        .catch(() => {
          this.failedImageKeys.add(next.key);
        })
        .finally(() => {
          this.activeImageCompositions = Math.max(this.activeImageCompositions - 1, 0);
          this.composingImageKeys.delete(next.key);
          this.drainImageCompositionQueue();
          this.cd.markForCheck();
        });
    }
  }

  private async composeFrameAndColor(frameUrl: string, colorUrl: string): Promise<string | null> {
    try {
      const [frameImage, colorImage] = await Promise.all([
        this.loadImageForComposition(frameUrl),
        this.loadImageForComposition(colorUrl)
      ]);

      const holeRegion = this.getFrameTransparentRegion(frameUrl, frameImage);
      if (!holeRegion.found) { return null; }

      const frameWidth = frameImage.naturalWidth || frameImage.width;
      const frameHeight = frameImage.naturalHeight || frameImage.height;
      const colorWidth = colorImage.naturalWidth || colorImage.width;
      const colorHeight = colorImage.naturalHeight || colorImage.height;
      if (!frameWidth || !frameHeight || !colorWidth || !colorHeight) { return null; }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) { return null; }

      canvas.width = frameWidth;
      canvas.height = frameHeight;

      const holeWidth = Math.max(holeRegion.maxX - holeRegion.minX, 1);
      const holeHeight = Math.max(holeRegion.maxY - holeRegion.minY, 1);
      const scale = Math.max(holeWidth / colorWidth, holeHeight / colorHeight);
      const drawWidth = colorWidth * scale;
      const drawHeight = colorHeight * scale;
      const dx = holeRegion.minX + (holeWidth - drawWidth) / 2;
      const dy = holeRegion.minY + (holeHeight - drawHeight) / 2;

      ctx.drawImage(colorImage, 0, 0, colorWidth, colorHeight, dx, dy, drawWidth, drawHeight);
      ctx.drawImage(frameImage, 0, 0, frameWidth, frameHeight);

      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private getFrameTransparentRegion(frameUrl: string, frameImage: HTMLImageElement): TransparentHoleRegion {
    const cachedRegion = this.frameTransparentRegionCache.get(frameUrl);
    if (cachedRegion) { return cachedRegion; }

    const detectedRegion = this.detectTransparentHoleRegion(frameImage, this.frameAlphaThreshold);
    this.frameTransparentRegionCache.set(frameUrl, detectedRegion);
    this.trimMapToSize(this.frameTransparentRegionCache, this.frameTransparentRegionCacheLimit);
    return detectedRegion;
  }

  private detectTransparentHoleRegion(image: HTMLImageElement, alphaThreshold = 10): TransparentHoleRegion {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, found: false };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { minX: 0, minY: 0, maxX: width, maxY: height, width, height, found: false };
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(image, 0, 0, width, height);

    let pixelData: Uint8ClampedArray;
    try {
      pixelData = ctx.getImageData(0, 0, width, height).data;
    } catch {
      return { minX: 0, minY: 0, maxX: width, maxY: height, width, height, found: false };
    }

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = pixelData[(y * width + x) * 4 + 3];
        if (alpha < alphaThreshold) {
          found = true;
          if (x < minX) { minX = x; }
          if (y < minY) { minY = y; }
          if (x > maxX) { maxX = x; }
          if (y > maxY) { maxY = y; }
        }
      }
    }

    if (!found) {
      return { minX: 0, minY: 0, maxX: width, maxY: height, width, height, found: false };
    }

    return { minX, minY, maxX, maxY, width, height, found: true };
  }

  private loadImageForComposition(url: string): Promise<HTMLImageElement> {
    const existingPromise = this.imageLoadPromiseCache.get(url);
    if (existingPromise) { return existingPromise; }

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

  private resolveProductFrameImage(product: GroupedProduct): string {
    const direct = this.resolveStorageImageUrl(String(product?.frame_url || product?.frameimage || '').trim());
    if (direct) { return direct; }

    const parsedFrame = this.selectDefaultImage(product?.pi_frameimage, product?.['pi_deafultimage'], 'framedefault');
    if (parsedFrame) {
      return this.resolveStorageImageUrl(parsedFrame);
    }

    const productId = this.getRootProductId(product);
    if (productId > 0) {
      return this.productMetaById.get(productId)?.frameImageUrl || '';
    }

    return '';
  }

  private consumeProductMetaPayload(rawMeta: any): void {
    if (!rawMeta || typeof rawMeta !== 'object') {
      return;
    }

    let didUpdate = false;

    Object.entries(rawMeta).forEach(([metaKey, rawValue]) => {
      if (!rawValue || typeof rawValue !== 'object') {
        return;
      }

      const productId = this.extractProductMetaProductId(rawValue, metaKey);
      if (productId <= 0) {
        return;
      }

      const nextMeta = this.mapGroupProductMeta(productId, rawValue as GroupProductMetaPayload);
      this.productMetaById.set(productId, nextMeta);
      this.registerProductMetaAliases(productId, rawValue as GroupProductMetaPayload);
      didUpdate = true;
    });

    if (didUpdate) {
      this.refreshDerivedFilterState();
    }
  }

  private consumeProductDetailMetadata(response: any): void {
    const productDetails = this.extractProductDetailMetadataList(response);
    if (!productDetails.length) {
      return;
    }

    productDetails.forEach((rawMeta) => {
      if (!rawMeta || typeof rawMeta !== 'object') {
        return;
      }

      const productId = this.extractProductMetaProductId(rawMeta);
      if (productId <= 0) {
        return;
      }

      this.productMetaById.set(productId, this.mapGroupProductMeta(productId, rawMeta as GroupProductMetaPayload));
      this.registerProductMetaAliases(productId, rawMeta as GroupProductMetaPayload);
    });
  }

  private extractProductDetailMetadataList(response: any): any[] {
    const result = response?.result ?? response?.data?.result ?? response?.data ?? response;
    const candidates = [
      result?.EcomProductlist,
      result?.products,
      result?.product_meta,
      result
    ];

    const list = candidates.find((candidate) => Array.isArray(candidate));
    return Array.isArray(list) ? list : [];
  }

  private registerProductMetaAliases(productId: number, rawMeta: GroupProductMetaPayload): void {
    this.extractProductMetaAliasNames(rawMeta)
      .forEach((name) => this.registerProductMatchKeys(productId, name));
  }

  private extractProductMetaAliasNames(rawMeta: GroupProductMetaPayload): string[] {
    const names = [
      rawMeta?.pei_ecomProductName,
      rawMeta?.ecomproductname,
      rawMeta?.label,
      rawMeta?.product_name,
      rawMeta?.productname,
      rawMeta?.pi_productname,
      rawMeta?.name
    ]
      .map((name) => this.cleanText(name))
      .filter((name) => !!name);

    return Array.from(new Set(names));
  }

  private extractProductMetaProductId(rawMeta: any, fallbackKey: any = ''): number {
    const candidates = [
      rawMeta?.productid,
      rawMeta?.pei_productid,
      rawMeta?.product_id,
      fallbackKey,
      rawMeta?.id
    ];

    for (const candidate of candidates) {
      const productId = this.toNumber(candidate);
      if (productId > 0) {
        return productId;
      }
    }

    return 0;
  }

  private mapGroupProductMeta(productId: number, rawMeta: GroupProductMetaPayload): GroupProductMeta {
    const name = this.cleanText(
      rawMeta?.pei_ecomProductName ||
      rawMeta?.ecomproductname ||
      rawMeta?.label ||
      rawMeta?.product_name ||
      rawMeta?.productname ||
      rawMeta?.pi_productname ||
      rawMeta?.name
    );
    const frameImageUrl = this.resolveFrameImageFromProductDetail(rawMeta);
    const descriptionHtml = this.extractProductDescriptionHtml(rawMeta);
    const description = this.extractProductDescription(rawMeta);
    const inlineBannerUrl = this.resolveInlineBannerFromProductDetail(rawMeta, frameImageUrl);

    return {
      id: productId,
      name,
      frameImageUrl,
      description,
      descriptionHtml,
      inlineBannerUrl
    };
  }

  private resolveFrameImageFromProductDetail(product: any): string {
    const direct = this.resolveStorageImageUrl(String(product?.frame_url || product?.frameimage || '').trim());
    if (direct) { return direct; }

    const parsedFrame = this.selectDefaultImage(product?.pi_frameimage, product?.['pi_deafultimage'], 'framedefault');
    return parsedFrame ? this.resolveStorageImageUrl(parsedFrame) : '';
  }

  private resolveInlineBannerFromProductDetail(product: any, fallbackFrameImageUrl: string = ''): string {
    const bannerUrl = this.resolveStorageImageUrl(String(product?.banner_url || '').trim());
    if (bannerUrl) {
      return bannerUrl;
    }

    const parsedBanner = this.selectDefaultImage(product?.pi_prodbannerimage, product?.pi_deafultimage, 'bannerdefault');
    if (parsedBanner) {
      return this.resolveStorageImageUrl(parsedBanner);
    }

    const parsedBackground = this.selectDefaultImage(product?.pi_backgroundimage, product?.pi_deafultimage, 'backgrounddefault');
    if (parsedBackground) {
      return this.resolveStorageImageUrl(parsedBackground);
    }

    const parsedProductImage = this.selectDefaultImage(product?.pi_productimage, product?.pi_deafultimage, 'productdefault');
    if (parsedProductImage) {
      return this.resolveStorageImageUrl(parsedProductImage);
    }

    return fallbackFrameImageUrl || this.resolveFrameImageFromProductDetail(product);
  }

  private selectDefaultImage(
    rawImages: any,
    rawDefaultImageData: any,
    defaultKey: 'framedefault' | 'productdefault' | 'backgrounddefault' | 'bannerdefault'
  ): string {
    const images = this.extractImageList(rawImages);
    if (!images.length) {
      return '';
    }

    const defaultFileName = this.extractDefaultImageFileName(rawDefaultImageData, defaultKey);
    if (!defaultFileName) {
      return images[0] || '';
    }

    const normalizedDefaultFileName = this.normalizeText(defaultFileName);
    const matchedImage = images.find((image) => {
      const imageFileName = this.extractImageFileName(image);
      return imageFileName && this.normalizeText(imageFileName) === normalizedDefaultFileName;
    });

    return matchedImage || images[0] || '';
  }

  private extractDefaultImageFileName(
    rawDefaultImageData: any,
    defaultKey: 'framedefault' | 'productdefault' | 'backgrounddefault' | 'bannerdefault'
  ): string {
    if (!rawDefaultImageData) {
      return '';
    }

    let parsedDefaultImageData = rawDefaultImageData;
    if (typeof rawDefaultImageData === 'string') {
      const trimmed = rawDefaultImageData.trim();
      if (!trimmed) {
        return '';
      }

      try {
        parsedDefaultImageData = JSON.parse(trimmed);
      } catch {
        return '';
      }
    }

    const defaultImageGroup = parsedDefaultImageData?.defaultimage;
    return this.cleanText(defaultImageGroup?.[defaultKey]);
  }

  private extractImageList(raw: any): string[] {
    if (!raw) {
      return [];
    }

    if (Array.isArray(raw)) {
      return raw
        .map((item) => this.cleanText(item))
        .filter((item) => !!item);
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) {
        return [];
      }

      try {
        return this.extractImageList(JSON.parse(trimmed));
      } catch {
        return [trimmed];
      }
    }

    if (typeof raw === 'object') {
      return Object.values(raw)
        .flatMap((value) => this.extractImageList(value));
    }

    return [];
  }

  private extractImageFileName(path: string): string {
    const cleaned = this.cleanText(path).replace(/\\/g, '/');
    if (!cleaned) {
      return '';
    }

    const withoutQuery = cleaned.split(/[?#]/)[0] || '';
    const rawFileName = withoutQuery.substring(withoutQuery.lastIndexOf('/') + 1);
    if (!rawFileName) {
      return '';
    }

    try {
      return decodeURIComponent(rawFileName);
    } catch {
      return rawFileName;
    }
  }

  private extractFirstImage(raw: any): string {
    if (!raw) { return ''; }
    if (Array.isArray(raw) && raw.length) { return String(raw[0] || ''); }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) { return ''; }

      try {
        const parsed = JSON.parse(trimmed);
        return this.extractFirstImage(parsed);
      } catch {
        return trimmed;
      }
    }

    if (typeof raw === 'object') {
      const values = Object.values(raw);
      return values.length ? String(values[0] || '') : '';
    }

    return '';
  }

  private resolveStorageImageUrl(path: string): string {
    if (!path) { return ''; }

    const cleaned = String(path).trim().replace(/\\/g, '/');
    if (!cleaned) { return ''; }
    if (this.isAbsoluteUrl(cleaned)) { return cleaned; }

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
        if (!segment) { return segment; }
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

  private composeImageKey(frameUrl: string, colorUrl: string): string {
    return `${frameUrl}::${colorUrl}`;
  }

  private setComposedImage(key: string, dataUrl: string): void {
    if (this.composedImageMap.has(key)) {
      this.composedImageMap.delete(key);
    }
    this.composedImageMap.set(key, dataUrl);
    this.trimMapToSize(this.composedImageMap, this.composedImageCacheLimit);
  }

  private trimMapToSize<K, V>(map: Map<K, V>, limit: number): void {
    while (map.size > limit) {
      const oldestKey = map.keys().next().value as K | undefined;
      if (oldestKey === undefined) { break; }
      map.delete(oldestKey);
    }
  }

  private resetCardImageCompositionCaches(): void {
    this.composedImageMap.clear();
    this.composingImageKeys.clear();
    this.failedImageKeys.clear();
    this.imageLoadPromiseCache.clear();
    this.frameTransparentRegionCache.clear();
    this.cardImageSrcBySlot.clear();
    this.cardImageLoadedBySlot.clear();
    this.hoveredSwatchSlots.clear();
    this.imageCompositionQueue = [];
    this.activeImageCompositions = 0;
  }

  private getVariantIdsFromProduct(product: GroupedProduct): {
    fabricId: number;
    colorId: number;
    pricingGroupId: number;
    supplierId: number;
    matmapId: number;
  } {
    return {
      fabricId: this.toNumber(product?.fd_id || product?.['fabricid']),
      colorId: this.toNumber(product?.cd_id || product?.['colorid']),
      pricingGroupId: this.toNumber(product?.groupid || product?.['pricegroupid']),
      supplierId: this.toNumber(product?.supplierid || product?.['supplier_id']),
      matmapId: this.toNumber(product?.matmapid || product?.mapid)
    };
  }

  private buildWishlistVariantKeyFromProduct(product: GroupedProduct): string {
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

  private buildSelectionLabel(product: GroupedProduct): string {
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const colorName = String(product?.colorname || product?.color_name || '').trim();
    if (fabricName && colorName) {
      return `${fabricName}-${colorName}`;
    }
    return colorName || fabricName || 'single_view';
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

  private resolveWishlistDisplayName(
    latest: GroupedProduct,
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

    const latestName = this.getProductTitle(latest);
    return latestName || existing.displayName || existing.productName || 'Saved item';
  }

  private getWishlistKey(product: GroupedProduct): string {
    const rootProductId = this.getRootProductId(product);
    return this.buildWishlistKey(rootProductId, this.buildWishlistVariantKeyFromProduct(product), this.getLegacyWishlistKey(product));
  }

  private getLegacyWishlistKey(product: GroupedProduct): string {
    return `${this.toNumber(product.mapid)}_${this.toNumber(product.matmapid)}`;
  }

  private buildWishlistKey(productId: number, variantKey: string, fallbackKey = ''): string {
    const normalizedVariantKey = String(variantKey || '').trim();
    if (productId > 0 && normalizedVariantKey) {
      return `${productId}_${normalizedVariantKey}`;
    }

    const fallback = String(fallbackKey || '').trim();
    return fallback || normalizedVariantKey;
  }

  private findExistingWishlistKeys(product: GroupedProduct): string[] {
    const keys = new Set<string>();
    const rootProductId = this.getRootProductId(product);
    const currentKey = this.getWishlistKey(product);
    const legacyKey = this.getLegacyWishlistKey(product);

    if (currentKey && this.wishlistService.has(currentKey)) {
      keys.add(currentKey);
    }
    if (legacyKey && this.wishlistService.has(legacyKey)) {
      keys.add(legacyKey);
    }

    this.wishlistService.getItems().forEach((item) => {
      if (!item?.key) {
        return;
      }

      const itemProductId = this.toNumber(item.productId);
      if (rootProductId > 0 && itemProductId > 0 && itemProductId !== rootProductId) {
        return;
      }

      if (this.matchesWishlistVariantIds(this.resolveWishlistVariantIds(item), product)) {
        keys.add(item.key);
      }
    });

    return Array.from(keys);
  }

  private getRootProductId(product: GroupedProduct): number {
    const directId = this.toNumber(product?.productid || product?.pei_productid || product?.product_id);
    if (directId > 0) { return directId; }

    const productName = this.cleanText(product?.productname);
    return productName ? (this.productNameToId.get(this.normalizeForMatch(productName)) || 0) : 0;
  }

  private buildWishlistItem(product: GroupedProduct): WishlistItem {
    const productId = this.getRootProductId(product);
    const productName = this.getProductTitle(product);
    const displayName = this.getProductDisplayName(product);
    const variantKey = this.buildWishlistVariantKeyFromProduct(product);
    return {
      key: this.buildWishlistKey(productId, variantKey, this.getLegacyWishlistKey(product)),
      productId,
      variantKey,
      productSlug: this.slugify(productName) || 'product',
      selectionSlug: this.slugify(this.buildSelectionLabel(product) || displayName || 'single_view'),
      fabricId: this.toNumber(product.fd_id),
      colorId: this.toNumber(product.cd_id),
      pricingGroupId: this.toNumber(product.groupid),
      supplierId: this.toNumber(product.supplierid),
      matmapId: this.toNumber(product.matmapid),
      productName,
      displayName,
      fabricName: String(product?.fabricname || product?.fabric_name || '').trim(),
      colorName: String(product?.colorname || product?.color_name || '').trim(),
      imageUrl: this.getProductImage(product),
      price: this.getPrice(product),
      addedAt: new Date().toISOString()
    };
  }

  private groupMatches(requested: string, actual: string): boolean {
    return this.normalizeForMatch(requested) === this.normalizeForMatch(actual);
  }

  private isDirectProductRoute(): boolean {
    return !this.cleanText(this.requestedGroup) && !!this.cleanText(this.requestedProduct);
  }

  private isAllGroupsAlias(value: string | null): boolean {
    const normalized = this.normalizeForMatch(value || '');
    return normalized === 'all' || normalized === 'all-groups';
  }

  private resolveRequestedProductId(value: string | null): number {
    const normalized = this.normalizeForMatch(value || '');
    return normalized ? (this.productNameToId.get(normalized) || 0) : 0;
  }

  private formatRequestedProductLabel(value: string | null): string {
    const cleaned = this.cleanText(value);
    if (!cleaned) {
      return '';
    }

    return cleaned
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (match) => match.toUpperCase());
  }

  private normalizeForMatch(value: string): string {
    return this.cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  private normalizeText(value: string): string {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private slugify(value: string): string {
    return this.normalizeForMatch(value);
  }

  private extractProductDescriptionHtml(product: any): string {
    return String(
      product?.pi_productdescription ||
      product?.ecomdescription ||
      product?.metadescription ||
      ''
    ).trim();
  }

  private extractProductDescription(product: any): string {
    const rawDescription = this.extractProductDescriptionHtml(product);

    return rawDescription.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  private cleanText(value: any): string {
    return String(value ?? '').trim();
  }

  private toArray(value: any): any[] {
    if (Array.isArray(value)) { return value; }
    if (value && typeof value === 'object') { return Object.values(value); }
    return [];
  }

  private toNumber(value: any): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
}
