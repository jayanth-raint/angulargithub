import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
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
  productname?: string;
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

interface GroupFilter {
  name: string;
  key: string;
  values: string[];
}

interface ProductGroupSection {
  name: string;
  routeSegment: string;
  productIds: number[];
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

  private readonly destroy$ = new Subject<void>();
  private readonly apiContext = {
    api_url: environment.apiUrl,
    api_key: environment.apiKey,
    api_name: environment.apiName
  };
  private listRequestSub: Subscription | null = null;
  private listRequestVersion = 0;

  isLoading = false;
  errorMessage: string | null = null;
  requestedGroup: string | null = null;
  selectedGroupName: string | null = null;
  noGroupMatch = false;

  allGroups: ProductGroupSection[] = [];
  selectedGroupProductIds: number[] = [];

  isListLoading = false;
  listErrorMessage: string | null = null;
  groupProducts: GroupedProduct[] = [];
  totalProducts = 0;
  totalPages = 0;
  currentPage = 1;
  readonly pageSize = 24;

  sortBy: SortKey = 'defaultsorting';
  isSortMenuOpen = false;

  filterCategories: GroupFilter[] = [];
  selectedFilters: Record<string, Set<string>> = {};
  collapsedFilterGroups: Record<string, boolean> = {};

  enableWishlist = true;
  isWishlistPopupOpen = false;

  currencySymbol = '£';

  readonly imgpath = `${environment.apiUrl}/api/public/storage/attachments/${environment.apiName}/material/colour/`;
  readonly skeletonCards = Array.from({ length: 6 });

  readonly sortOptions: Array<{ value: SortKey; label: string }> = [
    { value: 'defaultsorting', label: 'Featured' },
    { value: 'bestselling', label: 'Bestselling' },
    { value: 'priceasc', label: 'Price: Low to High' },
    { value: 'pricedesc', label: 'Price: High to Low' },
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private wishlistService: WishlistService,
    private cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (this.enableWishlist) {
      this.wishlistService.items$.pipe(takeUntil(this.destroy$)).subscribe(() => this.cd.markForCheck());
    }

    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.requestedGroup = this.cleanText(params.get('group'));
      this.applyGroupSelection();
      this.cd.markForCheck();
    });

    this.loadProductGroups();
  }

  ngOnDestroy(): void {
    this.listRequestSub?.unsubscribe();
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
    return Object.values(this.selectedFilters).reduce((sum, set) => sum + (set?.size || 0), 0);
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
    this.loadGroupProducts();
  }

  isFilterSelected(filterKey: string, value: string): boolean {
    return this.selectedFilters[filterKey]?.has(value.toLowerCase()) ?? false;
  }

  onFilterToggle(filterKey: string, value: string, checked: boolean): void {
    const normalized = value.toLowerCase();
    if (!this.selectedFilters[filterKey]) {
      this.selectedFilters[filterKey] = new Set();
    }
    if (checked) {
      this.selectedFilters[filterKey].add(normalized);
    } else {
      this.selectedFilters[filterKey].delete(normalized);
    }
    this.currentPage = 1;
    this.loadGroupProducts();
  }

  clearAllFilters(): void {
    this.selectedFilters = {};
    this.currentPage = 1;
    this.loadGroupProducts();
  }

  toggleFilterGroup(key: string): void {
    this.collapsedFilterGroups[key] = !this.collapsedFilterGroups[key];
    this.cd.markForCheck();
  }

  isFilterGroupCollapsed(key: string): boolean {
    return !!this.collapsedFilterGroups[key];
  }

  goToPreviousPage(): void {
    if (this.canGoToPreviousPage) {
      this.currentPage--;
      this.loadGroupProducts();
    }
  }

  goToNextPage(): void {
    if (this.canGoToNextPage) {
      this.currentPage++;
      this.loadGroupProducts();
    }
  }

  goToPage(token: number | '...'): void {
    if (token === '...' || token === this.currentPage) { return; }
    this.currentPage = token as number;
    this.loadGroupProducts();
  }

  getProductImage(product: GroupedProduct): string {
    const colorImage = String(product?.colorimage || product?.color_image || '').trim();
    if (!colorImage) { return 'assets/no-image.jpg'; }
    if (colorImage.startsWith('http') || colorImage.startsWith('//')) { return colorImage; }
    if (colorImage.includes('/')) {
      return `${this.apiContext.api_url}/api/public/storage/attachments/${this.apiContext.api_name}/${colorImage}`;
    }
    return `${this.imgpath}${encodeURIComponent(colorImage)}`;
  }

  getProductDisplayName(product: GroupedProduct): string {
    const color = String(product?.colorname || product?.color_name || '').trim();
    const fabric = String(product?.fabricname || product?.fabric_name || '').trim();
    return color || fabric || String(product?.productname || '').trim() || 'Product';
  }

  getProductTitle(product: GroupedProduct): string {
    return String(product?.productname || '').trim() || 'Product';
  }

  getPrice(product: GroupedProduct): number {
    const val = product?.minprice ?? product?.minimum_price ?? product?.price;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  hasExtraOffer(product: GroupedProduct): boolean {
    return Number(product?.extraoffer ?? product?.extra_offer ?? 0) > 0 && this.getPrice(product) > 0;
  }

  openCustomize(product: GroupedProduct): void {
    const productId = this.toNumber(product.mapid);
    if (!productId) { return; }
    const productSlug = this.slugify(this.getProductTitle(product)) || 'product';
    const selectionSlug = this.slugify(this.getProductDisplayName(product)) || 'single-view';
    this.router.navigate([
      '/', productId, productSlug, selectionSlug,
      this.toNumber(product.fd_id),
      this.toNumber(product.cd_id),
      this.toNumber(product.groupid),
      this.toNumber(product.supplierid)
    ]);
  }

  openListing(product: GroupedProduct): void {
    const productId = this.toNumber(product.mapid);
    if (!productId) { return; }
    this.router.navigate(['/product-listing', productId, this.slugify(this.getProductTitle(product)) || 'product']);
  }

  isWishlisted(product: GroupedProduct): boolean {
    if (!this.enableWishlist) { return false; }
    return this.wishlistService.has(this.getWishlistKey(product));
  }

  toggleWishlist(product: GroupedProduct, event?: Event): void {
    if (!this.enableWishlist) { return; }
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.toggle(this.buildWishlistItem(product));
    this.cd.markForCheck();
  }

  getWishlistAriaLabel(product: GroupedProduct): string {
    const name = this.getProductDisplayName(product);
    return this.isWishlisted(product) ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`;
  }

  openWishlistPopup(event: Event): void {
    event.stopPropagation();
    this.isWishlistPopupOpen = true;
    this.cd.markForCheck();
  }

  closeWishlistPopup(event?: Event): void {
    event?.stopPropagation();
    this.isWishlistPopupOpen = false;
    this.cd.markForCheck();
  }

  onWishlistPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  openWishlistItem(item: WishlistItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!item.productId) { return; }
    const slug = item.productSlug || this.slugify(item.productName) || 'product';
    const selSlug = item.selectionSlug || 'single-view';
    this.router.navigate(['/', item.productId, slug, selSlug, item.fabricId || 0, item.colorId || 0, item.pricingGroupId || 0, item.supplierId || 0]);
    this.isWishlistPopupOpen = false;
    this.cd.markForCheck();
  }

  removeWishlistItem(item: WishlistItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.remove(item.key);
    this.cd.markForCheck();
  }

  clearWishlist(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.clear();
    this.cd.markForCheck();
  }

  getWishlistMetaParts(item: WishlistItem): string[] {
    return [item.fabricName, item.colorName].filter(p => !!p && p !== item.displayName) as string[];
  }

  private loadProductGroups(): void {
    this.isLoading = true;
    this.errorMessage = null;

    this.apiService.getProductGroups(this.apiContext).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.isLoading = false;
        this.cd.markForCheck();
      })
    ).subscribe({
      next: (response: any) => {
        this.allGroups = this.mapGroupSections(response?.result);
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
    return Object.entries(result)
      .map(([groupName, products]) => {
        const ids = this.toArray(products)
          .map(p => this.toNumber(p?.id))
          .filter(id => id > 0);
        return {
          name: this.cleanText(groupName),
          routeSegment: this.cleanText(groupName),
          productIds: [...new Set(ids)]
        };
      })
      .filter(g => !!g.name && g.productIds.length > 0);
  }

  private applyGroupSelection(): void {
    if (!this.allGroups.length) {
      this.selectedGroupName = null;
      this.selectedGroupProductIds = [];
      this.noGroupMatch = false;
      return;
    }

    if (!this.requestedGroup) {
      this.selectedGroupName = null;
      this.selectedGroupProductIds = [...new Set(this.allGroups.flatMap(g => g.productIds))];
      this.noGroupMatch = false;
      this.loadGroupContent();
      return;
    }

    const requested = this.requestedGroup;
    const found = this.allGroups.find(g => this.groupMatches(requested, g.name));
    if (!found) {
      this.selectedGroupName = null;
      this.selectedGroupProductIds = [];
      this.noGroupMatch = true;
      this.groupProducts = [];
      this.filterCategories = [];
      return;
    }

    this.selectedGroupName = found.name;
    this.selectedGroupProductIds = found.productIds;
    this.noGroupMatch = false;
    this.loadGroupContent();
  }

  private loadGroupContent(): void {
    const productIds = this.selectedGroupProductIds;
    if (!productIds.length) {
      this.groupProducts = [];
      this.filterCategories = [];
      this.cd.markForCheck();
      return;
    }

    this.currentPage = 1;
    this.selectedFilters = {};
    this.sortBy = 'defaultsorting';
    this.filterCategories = [];

    this.loadGroupProducts(true);
  }

  private loadGroupProducts(includeFilters = false): void {
    const productIds = this.selectedGroupProductIds;
    if (!productIds.length) {
      this.groupProducts = [];
      this.totalProducts = 0;
      this.totalPages = 0;
      this.cd.markForCheck();
      return;
    }

    const sort = this.sortBy === 'defaultsorting' ? '' : this.sortBy;
    const filterData = this.buildFilterData();
    const requestVersion = ++this.listRequestVersion;

    this.listRequestSub?.unsubscribe();
    this.isListLoading = true;
    this.listErrorMessage = null;
    this.cd.markForCheck();

    this.listRequestSub = this.apiService.getProductFabricMaterialGrid(
      this.apiContext, productIds, filterData, sort, this.currentPage, this.pageSize, includeFilters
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
        this.groupProducts = data;
        this.totalProducts = this.toNumber(response?.total) || data.length;
        this.totalPages = this.toNumber(response?.total_pages) ||
          (this.totalProducts > 0 ? Math.ceil(this.totalProducts / this.pageSize) : 0);
        this.currentPage = this.toNumber(response?.page) || this.currentPage;
        if (includeFilters) {
          this.filterCategories = this.parseFilterCategories(response?.filters);
        }
        this.cd.markForCheck();
      },
      error: () => {
        if (requestVersion !== this.listRequestVersion) { return; }
        this.listErrorMessage = 'Unable to load products right now.';
        this.groupProducts = [];
        this.cd.markForCheck();
      }
    });
  }

  private parseFilterCategories(result: any): GroupFilter[] {
    if (!Array.isArray(result)) { return []; }
    return result
      .map((cat: any) => ({
        name: String(cat?.name || '').trim(),
        key: String(cat?.key || cat?.name || '').trim().toLowerCase().replace(/\s+/g, ''),
        values: Array.isArray(cat?.values)
          ? cat.values
              .map((v: any) => typeof v === 'object'
                ? String(v?.label || v?.value || '').trim()
                : String(v || '').trim())
              .filter(Boolean)
          : []
      }))
      .filter(cat => !!cat.name && cat.values.length > 0);
  }

  private buildFilterData(): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    Object.entries(this.selectedFilters).forEach(([key, set]) => {
      if (set && set.size > 0) { result[key] = Array.from(set); }
    });
    return result;
  }

  private getWishlistKey(product: GroupedProduct): string {
    return `${this.toNumber(product.mapid)}_${this.toNumber(product.matmapid)}`;
  }

  private buildWishlistItem(product: GroupedProduct): WishlistItem {
    const productId = this.toNumber(product.mapid);
    const productName = this.getProductTitle(product);
    const displayName = this.getProductDisplayName(product);
    return {
      key: this.getWishlistKey(product),
      productId,
      variantKey: `${this.toNumber(product.fd_id)}_${this.toNumber(product.cd_id)}_${this.toNumber(product.groupid)}_${this.toNumber(product.supplierid)}`,
      productSlug: this.slugify(productName) || 'product',
      selectionSlug: this.slugify(displayName) || 'single-view',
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

  private normalizeForMatch(value: string): string {
    return this.cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  private slugify(value: string): string {
    return this.normalizeForMatch(value);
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
