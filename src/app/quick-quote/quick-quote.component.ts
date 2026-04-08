import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, Observable, forkJoin, from, of } from 'rxjs';
import { catchError, finalize, map, mergeMap, reduce, switchMap, takeUntil } from 'rxjs/operators';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../services/api.service';
import { environment } from '../../environments/environment';
import { ProductPreloadService } from '../services/product-preload.service';
import { FreesampleComponent } from '../freesample/freesample.component';

interface QuickQuoteListingProduct {
  pei_productid?: string | number;
  productname?: string;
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
  supplierid?: string | number;
  supplier_id?: string | number;
  groupid?: string | number;
  pricegroupid?: string | number;
  matmapid?: string | number;
  minprice?: string | number;
  minimum_price?: string | number;
  price?: string | number;
  extraoffer?: string | number;
  extra_offer?: string | number;
  colorimage?: string;
  color_image?: string;
  [key: string]: any;
}

interface QuickQuoteUnitOption {
  id: number;
  label: string;
  rawLabel: string;
}

interface QuickQuoteMaterialOption {
  key: string;
  label: string;
  itemCount: number;
}

interface QuickQuoteProductOption {
  productId: number;
  title: string;
  slug: string;
  category: number;
  cartProductId: number;
  imageUrl: string;
}

interface QuickQuoteRecipeMeta {
  rulescount: number;
  formulacount: number;
}

interface QuickQuoteVariantResult {
  product: QuickQuoteListingProduct;
  price: number;
  originalPrice: number;
  priceData: any;
  minWidth: number | null;
  maxWidth: number | null;
  minDrop: number | null;
  maxDrop: number | null;
  available: boolean;
  message: string;
}

interface QuickQuoteFractionOption {
  id: number;
  name: string;
  decimalvalue: string;
  frac_decimalvalue?: string;
}

interface QuickQuoteMeasurementState {
  unitId: number;
  widthInput: number;
  heightInput: number;
  widthFraction: number;
  heightFraction: number;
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

@Component({
  selector: 'app-quick-quote',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    FreesampleComponent
  ],
  templateUrl: './quick-quote.component.html',
  styleUrls: ['./quick-quote.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuickQuoteComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  readonly skeletonProductTiles = Array.from({ length: 8 });
  readonly skeletonResultCards = Array.from({ length: 8 });

  isLoading = false;
  isSubmitting = false;
  errorMessage: string | null = null;
  quoteError: string | null = null;

  params: any = {};
  productId = 0;
  cartProductId = 0;
  productTitle = '';
  productSlug = '';
  productDescription = '';
  productCategory = 0;
  fieldscategoryid = 0;
  fabricFieldType = 0;
  recipeid = 0;
  netpricecomesfrom = '';
  costpricecomesfrom = '';
  widthFieldTypeId = 0;
  dropFieldTypeId = 0;
  currencySymbol = '£';
  ecomFreeSample = false;
  ecomSamplePrice = 0;
  /*currentProductImageUrl = 'assets/no-image.jpg';*/
  currentProductImageUrl = ''; // will be resolved on load

  unitOptions: QuickQuoteUnitOption[] = [];
  selectedUnit = 0;
  widthInput: number | null = null;
  heightInput: number | null = null;
  widthFraction = 0;
  heightFraction = 0;
  fractionOptions: QuickQuoteFractionOption[] = [];
  showFractions = false;
  minWidthLimit = 0;
  maxWidthLimit = 3048;
  minHeightLimit = 0;
  maxHeightLimit = 3048;

  allProducts: QuickQuoteListingProduct[] = [];
  filteredProducts: QuickQuoteListingProduct[] = [];
  materialOptions: QuickQuoteMaterialOption[] = [];
  selectedMaterialKey = 'all';

  quoteResults = new Map<string, QuickQuoteVariantResult>();
  currentPageProducts: QuickQuoteListingProduct[] = [];
  pageSize = 8;
  currentPage = 1;
  totalPages = 0;
  totalQuotedItems = 0;
  hasRequestedQuote = false;
  productOptions: QuickQuoteProductOption[] = [];
  blinds_product_object: any = '';
  selectedProductId = 0;
  isLoadingProductOptions = false;
  listingFrameImageUrl = '';

  private recipeMeta: QuickQuoteRecipeMeta = { rulescount: 0, formulacount: 0 };
  private vatPercentage: any = '';
  private vatName = '';
  private readonly imgpath = `${environment.apiUrl}/api/public/storage/attachments/${environment.apiName}/material/colour/`;
  private readonly blindProductDiscoveryMaxId = 60;
  private readonly blindProductCacheKey = `quick-quote-products-v2::${environment.site}::${environment.apiName}`;
  private readonly defaultMinDimension = 0;
  private readonly defaultMaxDimension = 3048;
  private readonly imageLoadPromiseCacheLimit = 150;
  private readonly composedImageCacheLimit = 120;
  private readonly frameTransparentRegionCacheLimit = 80;
  private readonly frameAlphaThreshold = 40;
  private readonly maxParallelListingCompositions = 4;
  private composedListingImageMap = new Map<string, string>();
  private composingListingImageKeys = new Set<string>();
  private failedListingImageKeys = new Set<string>();
  private imageLoadPromiseCache = new Map<string, Promise<HTMLImageElement>>();
  private frameTransparentRegionCache = new Map<string, TransparentHoleRegion>();
  private listingCompositionQueue: Array<{ key: string; frameUrl: string; colorUrl: string }> = [];
  private activeListingCompositions = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private productPreloadService: ProductPreloadService,
    private cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe((routeParams) => {
      const queryParams = this.route.snapshot.queryParams || {};
      const productId = Number(routeParams['product_id'] ?? queryParams['product_id'] ?? 0);
      const cartProductId = String(
        routeParams['cart_productid'] ??
        queryParams['cart_productid'] ??
        environment.cart_productid ??
        ''
      ).trim();

      if (!productId) {
        this.errorMessage = 'Missing product for quick quote.';
        this.cd.markForCheck();
        return;
      }

      this.params = {
        ...queryParams,
        ...routeParams,
        product_id: productId,
        cart_productid: cartProductId,
        api_url: environment.apiUrl,
        api_key: environment.apiKey,
        api_name: environment.apiName,
        site: environment.site
      };

      this.loadQuickQuote();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadQuickQuote(): void {
    this.isLoading = true;
    this.errorMessage = null;
    this.quoteError = null;
    this.hasRequestedQuote = false;
    this.quoteResults.clear();
    this.currentPage = 1;

    this.apiService.getProductData(this.params).pipe(
      takeUntil(this.destroy$),
      switchMap((productData: any) => {
        const product = productData?.result?.EcomProductlist?.[0];
        if (!product) {
          throw new Error('Product details not found.');
        }

        this.blinds_product_object = product;
        this.productPreloadService.set(this.params.product_id, productData);
        this.productId = this.toNumber(product.pei_productid || this.params.product_id);
        this.cartProductId = this.toNumber(product.pei_id || this.params.cart_productid || this.productId);
        this.productTitle = String(product.pei_ecomProductName || product.label || '').trim();
        this.productSlug = this.slugify(product.label || this.productTitle);
        this.productDescription = String(product.pi_productdescription || '').trim();
        this.productCategory = this.toNumber(product.pi_category);
        this.recipeid = this.toNumber(product.recipeid);
        this.ecomFreeSample = this.toBoolean(product.pei_ecomFreeSample);
        this.ecomSamplePrice = this.toNumber(product.pei_ecomsampleprice);
        this.selectedProductId = this.productId;
        this.currentProductImageUrl = this.resolveProductImageUrl(product);
        const nextFrameUrl = this.resolveListingFrameImage(product);
        if (this.listingFrameImageUrl !== nextFrameUrl) {
          this.resetListingImageCompositionCaches();
        }
        this.listingFrameImageUrl = nextFrameUrl;

        if (![3, 4].includes(this.productCategory)) {
          throw new Error('Quick Quote is only available for blind products in categories 3 and 4.');
        }

        this.fieldscategoryid = this.productCategory === 3 ? 5 : 20;
        this.fabricFieldType = this.fieldscategoryid;

        return forkJoin({
          parametersResponse: this.apiService.getProductParameters(this.params, this.recipeid),
          recipeListResponse: this.apiService.getRecipeList(this.params).pipe(catchError(() => of(null))),
          fractionListResponse: this.apiService.getFractionList(this.params).pipe(catchError(() => of(null))),
          currencySymbol: this.getCurrencySymbol(this.params),
          listingResponse: this.apiService.getFabricListView(
            this.params,
            this.fieldscategoryid,
            { page: 1 },
            1,
            2000
          )
        });
      }),
      catchError((error) => {
        console.error('Quick quote load failed:', error);
        this.errorMessage = error?.message || 'Unable to load quick quote.';
        return of(null);
      }),
      finalize(() => {
        this.isLoading = false;
        this.cd.markForCheck();
      })
    ).subscribe((result: any) => {
      if (!result) {
        return;
      }

      const parameterPayload = result.parametersResponse?.[0];
      const parameters = Array.isArray(parameterPayload?.data) ? parameterPayload.data : [];
      this.netpricecomesfrom = String(parameterPayload?.netpricecomesfrom || '');
      this.costpricecomesfrom = String(parameterPayload?.costpricecomesfrom || '');
      this.widthFieldTypeId = this.toNumber(
        parameters.find((field: any) => [7, 8, 11, 31].includes(this.toNumber(field?.fieldtypeid)))?.fieldtypeid
      );
      this.dropFieldTypeId = this.toNumber(
        parameters.find((field: any) => [9, 10, 12, 32].includes(this.toNumber(field?.fieldtypeid)))?.fieldtypeid
      );

      const unitField = parameters.find((field: any) => this.toNumber(field?.fieldtypeid) === 34);
      this.unitOptions = this.normalizeUnitOptions(unitField?.optionsvalue);

      const fractionResult = result.fractionListResponse?.result;
      const selectedUnit = this.toNumber(fractionResult?.unitypeid);
      if (selectedUnit > 0) {
        this.selectedUnit = selectedUnit;
      } else if (this.unitOptions.length > 0) {
        this.selectedUnit = this.unitOptions[0].id;
      }

      if (!this.unitOptions.some((option) => option.id === this.selectedUnit) && this.unitOptions.length > 0) {
        this.selectedUnit = this.unitOptions[0].id;
      }
      this.fractionOptions = this.normalizeFractionOptions(fractionResult?.inchfraction);
      this.showFractions = this.selectedUnit === 4 && this.fractionOptions.length > 0;
      if (!this.showFractions) {
        this.widthFraction = 0;
        this.heightFraction = 0;
      }

      const recipe = result.recipeListResponse?.[0]?.data?.[0];
      this.recipeMeta = {
        rulescount: this.toNumber(recipe?.rulescount),
        formulacount: this.toNumber(recipe?.formulacount)
      };

      this.currencySymbol = result.currencySymbol || this.currencySymbol || '£';
      this.allProducts = this.extractListingItems(result.listingResponse);
      this.materialOptions = this.buildMaterialOptions(this.allProducts);
      this.selectedMaterialKey = this.materialOptions.some((option) => option.key === this.selectedMaterialKey)
        ? this.selectedMaterialKey
        : 'all';
      this.applyMaterialFilter();
      this.seedCurrentProductOption();
      this.loadProductOptions();
      this.updateDimensionLimitsForSelection();
      this.cd.markForCheck();
    });
  }

  onSubmitQuote(): void {
    if (this.isSubmitting) {
      return;
    }
    this.quoteError = null;

    if (!this.selectedUnit) {
      this.quoteError = 'Select a measurement unit before quoting.';
      this.cd.markForCheck();
      return;
    }
    if (this.hasMeasurementValidationErrors) {
      this.quoteError = 'Correct the measurement fields before quoting.';
      this.cd.markForCheck();
      return;
    }

    this.hasRequestedQuote = true;
    this.currentPage = 1;
    this.applyMaterialFilter();
    if (!this.filteredProducts.length) {
      this.quoteError = 'No fabrics available for the selected material.';
      this.cd.markForCheck();
      return;
    }

    this.quoteCurrentPage();
  }

  onMaterialChange(value: string): void {
    this.selectedMaterialKey = String(value || 'all');
    this.applyMaterialFilter();
    this.updateDimensionLimitsForSelection();
    if (this.hasRequestedQuote) {
      this.currentPage = 1;
      this.quoteCurrentPage();
      return;
    }
    this.updateCurrentPageProducts();
    this.cd.markForCheck();
  }

  onProductChange(value: string | number): void {
    const productId = this.toNumber(value);
    if (!productId || productId === this.productId) {
      return;
    }
    const selected = this.productOptions.find((option) => option.productId === productId);
    if (!selected) {
      return;
    }

    const commands = selected.cartProductId > 0
      ? ['/quick-quote', selected.productId, selected.slug, selected.cartProductId]
      : ['/quick-quote', selected.productId, selected.slug];
    this.router.navigate(commands);
  }

  selectUnit(optionId: number): void {
    const previousUnitId = this.selectedUnit;
    if (previousUnitId === optionId) {
      return;
    }

    const currentWidth = this.widthValue;
    const currentHeight = this.heightValue;
    this.selectedUnit = optionId;
    this.applyDimensionUnitChange(previousUnitId, optionId, currentWidth, currentHeight);
    this.loadFractionData(optionId);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) {
      return;
    }
    this.currentPage = page;
    this.updateCurrentPageProducts();
    if (this.hasRequestedQuote) {
      this.quoteCurrentPage();
      return;
    }
    this.cd.markForCheck();
  }

  openCustomize(product: QuickQuoteListingProduct, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const colorId = this.toNumber(product.cd_id || product.colorid);
    const pricingGroup = this.toNumber(product.groupid || product.pricegroupid);
    const supplier = this.toNumber(product.supplierid || product.supplier_id);

    this.router.navigate(
      [
        '/',
        this.productId,
        this.productSlug || this.slugify(this.productTitle),
        this.slugify(this.buildSelectionLabel(product) || 'single_view'),
        fabricId,
        colorId,
        pricingGroup,
        supplier
      ],
      {
        state: {
          listingReturnUrl: this.router.url,
          quickQuoteMeasurement: {
            unitId: this.selectedUnit,
            widthInput: Number(this.widthInput) || 0,
            heightInput: Number(this.heightInput) || 0,
            widthFraction: this.showFractions ? Number(this.widthFraction || 0) : 0,
            heightFraction: this.showFractions ? Number(this.heightFraction || 0) : 0
          } as QuickQuoteMeasurementState
        }
      }
    );
  }

  backToListing(): void {
    this.router.navigate(this.getListingRouteCommands());
  }

  canShowSample(product: QuickQuoteListingProduct): boolean {
    return this.ecomFreeSample && this.toNumber(product.cd_id || product.colorid) > 0;
  }

  getDisplayName(product: QuickQuoteListingProduct): string {
    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    const colorName = this.getColorName(product);
    if (fabricName && colorName) {
      return `${fabricName} ${colorName}`;
    }
    return colorName || fabricName || this.productTitle;
  }

  getColorName(product: QuickQuoteListingProduct): string {
    return String(product.colorname || product.color_name || '').trim();
  }

  getProductImage(product: QuickQuoteListingProduct): string {
    const colorImage = String(product.colorimage || product.color_image || '').trim();
    if (!colorImage) {
      return 'assets/no-image.jpg';
    }
    if (this.isAbsoluteUrl(colorImage)) {
      return colorImage;
    }
    if (colorImage.includes('/')) {
      return this.resolveStorageImageUrl(colorImage);
    }
    return `${this.imgpath}${encodeURIComponent(colorImage)}`;
  }

  getResultCardImage(product: QuickQuoteListingProduct): string {
    const colorUrl = this.getProductImage(product);
    const frameUrl = this.listingFrameImageUrl;

    if (!frameUrl) {
      return colorUrl;
    }

    const key = this.composeListingImageKey(frameUrl, colorUrl);
    const composedImage = this.composedListingImageMap.get(key);
    if (composedImage) {
      return composedImage;
    }

    if (!this.failedListingImageKeys.has(key)) {
      this.queueListingImageComposition(frameUrl, colorUrl);
    }

    return colorUrl;
  }

  getQuoteResult(product: QuickQuoteListingProduct): QuickQuoteVariantResult | null {
    return this.quoteResults.get(this.getVariantKey(product)) || null;
  }

  getQuotePrice(product: QuickQuoteListingProduct): number {
    return this.getQuoteResult(product)?.price ?? this.getFallbackPrice(product);
  }

  getQuoteOriginalPrice(product: QuickQuoteListingProduct): number {
    return this.getQuoteResult(product)?.originalPrice ?? this.getFallbackPrice(product);
  }

  hasExtraOffer(product: QuickQuoteListingProduct): boolean {
    return this.getOfferPercent(product) > 0 && this.getQuoteOriginalPrice(product) > 0;
  }

  getOfferBadgeLabel(product: QuickQuoteListingProduct): string {
    const offerPercent = this.getOfferPercent(product);
    if (offerPercent <= 0) {
      return '';
    }
    const normalizedOffer = Number.isInteger(offerPercent)
      ? `${Math.trunc(offerPercent)}`
      : `${this.roundCurrency(offerPercent)}`;
    return `-${normalizedOffer}% OFF`;
  }

  getSummaryLabel(): string {
    const selectedMaterial = this.materialOptions.find((option) => option.key === this.selectedMaterialKey);
    return selectedMaterial?.label || 'All materials';
  }

  get widthValue(): number {
    return this.roundDimensionValue((Number(this.widthInput) || 0) + (this.showFractions ? Number(this.widthFraction || 0) : 0));
  }

  get heightValue(): number {
    return this.roundDimensionValue((Number(this.heightInput) || 0) + (this.showFractions ? Number(this.heightFraction || 0) : 0));
  }

  get selectedUnitLabel(): string {
    return this.unitOptions.find((option) => option.id === this.selectedUnit)?.label || 'unit';
  }

  get widthFractionLabel(): string {
    return this.getFractionLabel(this.widthFraction);
  }

  get heightFractionLabel(): string {
    return this.getFractionLabel(this.heightFraction);
  }

  get widthValidationError(): string {
    return this.getDimensionValidationError(this.widthInput, this.widthValue, this.minWidthLimit, this.maxWidthLimit, 'Width');
  }

  get heightValidationError(): string {
    return this.getDimensionValidationError(this.heightInput, this.heightValue, this.minHeightLimit, this.maxHeightLimit, 'Height');
  }

  get hasMeasurementValidationErrors(): boolean {
    return !!this.widthValidationError || !!this.heightValidationError;
  }

  get showingFrom(): number {
    if (!this.filteredProducts.length) {
      return 0;
    }
    return ((this.currentPage - 1) * this.pageSize) + 1;
  }

  get showingTo(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredProducts.length);
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, index) => index + 1);
  }

  get shouldShowResults(): boolean {
    return this.currentPageProducts.length > 0;
  }

  get paginationTokens(): Array<number | string> {
    if (this.totalPages <= 7) {
      return this.pageNumbers;
    }

    const tokens: Array<number | string> = [1];
    const start = Math.max(2, this.currentPage - 1);
    const end = Math.min(this.totalPages - 1, this.currentPage + 1);

    if (start > 2) {
      tokens.push('...');
    }

    for (let page = start; page <= end; page += 1) {
      tokens.push(page);
    }

    if (end < this.totalPages - 1) {
      tokens.push('...');
    }

    tokens.push(this.totalPages);
    return tokens;
  }

  buildFreeSampleData(product: QuickQuoteListingProduct): Record<string, any> {
    const colorId = this.toNumber(product.cd_id || product.colorid);
    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const pricegroupId = this.toNumber(product.groupid || product.pricegroupid);
    const supplierId = this.toNumber(product.supplierid || product.supplier_id);
    const formData = this.buildFreeSampleFormData(product, colorId, fabricId, pricegroupId, supplierId);
    const priceData = this.quoteResults.get(this.getVariantKey(product))?.priceData;

    return {
      status: 1,
      cart_productid: String(this.cartProductId || this.params.cart_productid || ''),
      product_id: this.productId,
      type: 'free_sample',
      free_sample_price: this.ecomSamplePrice,
      form_data: formData,
      cartproductName: `${this.productTitle} - ${this.getDisplayName(product)}`,
      priceData,
      vatpercentage: this.vatPercentage,
      vatname: this.vatName,
      api_url: this.params?.site || environment.site,
      current_url: window.location.href,
      productname: product.productname || this.productTitle,
      catagory_id: this.fabricFieldType,
      color_id: colorId,
      fabric_id: fabricId,
      pei_ecomImage: this.getProductImage(product),
      currencySymbol: this.currencySymbol
    };
  }

  trackProduct = (index: number, product: QuickQuoteListingProduct): string =>
    this.getVariantKey(product);

  trackPage = (index: number, page: number | string): number | string => page;

  private applyMaterialFilter(): void {
    if (this.selectedMaterialKey === 'all') {
      this.filteredProducts = [...this.allProducts];
    } else {
      this.filteredProducts = this.allProducts.filter((product) => this.getMaterialKey(product) === this.selectedMaterialKey);
    }
    this.totalQuotedItems = this.filteredProducts.length;
    this.totalPages = Math.max(Math.ceil(this.filteredProducts.length / this.pageSize), 1);
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
    this.updateCurrentPageProducts();
  }

  private loadFractionData(unitId: number): void {
    this.showFractions = unitId === 4;
    if (!this.showFractions) {
      this.widthFraction = 0;
      this.heightFraction = 0;
    }

    this.apiService.getFractionData(this.params, unitId).pipe(
      takeUntil(this.destroy$),
      catchError(() => of(null))
    ).subscribe((fractionData: any) => {
      const nextFractions = this.normalizeFractionOptions(fractionData?.result?.inchfraction);
      this.fractionOptions = nextFractions;
      this.showFractions = unitId === 4 && nextFractions.length > 0;
      this.syncFractionValuesToAvailableOptions();
      this.updateDimensionLimitsForSelection();
      if (this.hasRequestedQuote && this.widthValue >= this.minWidthLimit && this.heightValue >= this.minHeightLimit) {
        this.quoteCurrentPage();
        return;
      }
      this.cd.markForCheck();
    });
  }

  private resetDimensionLimits(): void {
    this.minWidthLimit = this.defaultMinDimension;
    this.maxWidthLimit = this.defaultMaxDimension;
    this.minHeightLimit = this.defaultMinDimension;
    this.maxHeightLimit = this.defaultMaxDimension;
    this.applyMinimumMeasurements(true);
  }

  private seedCurrentProductOption(): void {
   
    const currentOption: QuickQuoteProductOption = {
      productId: this.productId,
      title: this.productTitle || `Product ${this.productId}`,
      slug: this.productSlug || this.slugify(this.productTitle || `product-${this.productId}`),
      category: this.productCategory,
      cartProductId: this.cartProductId,
      imageUrl: this.currentProductImageUrl || 'assets/no-image.jpg'
      
    };

    const existing = this.productOptions.findIndex((option) => option.productId === currentOption.productId);
    if (existing > -1) {
      this.productOptions[existing] = currentOption;
    } else {
      this.productOptions = [...this.productOptions, currentOption].sort((a, b) => a.title.localeCompare(b.title));
    }
  }

  private loadProductOptions(): void {
    if (this.isLoadingProductOptions) {
      return;
    }

    const cached = this.readCachedProductOptions();
    if (cached.length) {
      this.productOptions = this.mergeProductOptions(cached);
      this.cd.markForCheck();
      if (!this.hasMissingProductTileImages(cached)) {
        return;
      }
    }

    this.isLoadingProductOptions = true;
    const apiParams = {
      api_url: environment.apiUrl,
      api_key: environment.apiKey,
      api_name: environment.apiName,
      site: environment.site,
      cart_productid: this.params?.cart_productid || environment.cart_productid
    };

    this.fetchBlindProductOptions(apiParams).pipe(
      finalize(() => {
        this.isLoadingProductOptions = false;
        this.cd.markForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe((options) => {
      this.productOptions = this.mergeProductOptions(options);
      if (!this.productOptions.length) {
        this.seedCurrentProductOption();
      }
      this.writeCachedProductOptions(this.productOptions);
      this.cd.markForCheck();
    });
  }

  private fetchBlindProductOptions(params: {
    api_url: string;
    api_key: string;
    api_name: string;
    site: string;
    cart_productid: string | number;
  }): Observable<QuickQuoteProductOption[]> {
    return this.apiService.getProductsDetails(params).pipe(
      map((response: any) => this.extractProductOptions(response)),
      catchError(() => of([])),
      switchMap((options) => options.length ? of(options) : this.fetchBlindProductOptionsByDiscovery())
    );
  }

  private fetchBlindProductOptionsByDiscovery(): Observable<QuickQuoteProductOption[]> {
    const candidateIds = Array.from({ length: this.blindProductDiscoveryMaxId }, (_, index) => index + 1);
    return from(candidateIds).pipe(
      mergeMap((candidateId) => this.fetchBlindProductOption(candidateId), 4),
      reduce((all, option) => {
        if (option) {
          all.push(option);
        }
        return all;
      }, [] as QuickQuoteProductOption[])
    );
  }

  private fetchBlindProductOption(productId: number): Observable<QuickQuoteProductOption | null> {
    const params = {
      api_url: environment.apiUrl,
      api_key: environment.apiKey,
      api_name: environment.apiName,
      site: environment.site,
      product_id: productId,
      cart_productid: this.params?.cart_productid || environment.cart_productid
    };

    return this.apiService.getProductData(params).pipe(
      map((response: any) => this.buildProductOption(response?.result?.EcomProductlist?.[0], productId)),
      catchError(() => of(null))
    );
  }

  private extractProductOptions(response: any): QuickQuoteProductOption[] {
    const sources = [
      response?.result?.EcomProductlist,
      response?.result?.data,
      response?.data,
      response?.result
    ];

    const items = sources.find((source) => Array.isArray(source)) || [];
    return items
      .map((item: any) => this.buildProductOption(item))
      .filter((option: QuickQuoteProductOption | null): option is QuickQuoteProductOption => !!option);
  }

  private buildProductOption(product: any, fallbackProductId = 0): QuickQuoteProductOption | null {
    const category = this.toNumber(product?.pi_category);
    const title = String(product?.pei_ecomProductName || product?.productname || product?.label || '').trim();
    if (![3, 4].includes(category) || !title) {
      return null;
    }

    const productId = this.toNumber(product?.pei_productid || product?.product_id || product?.id || fallbackProductId);
    if (!productId) {
      return null;
    }

    return {
      productId,
      title,
      slug: this.slugify(product?.label || product?.product_slug || title),
      category,
      cartProductId: this.toNumber(product?.pei_id || product?.cart_productid || product?.cartproductid || productId),
      imageUrl: this.resolveProductImageUrl(product)
    };
  }

  private mergeProductOptions(options: QuickQuoteProductOption[]): QuickQuoteProductOption[] {
    const merged = new Map<number, QuickQuoteProductOption>();
    [...this.productOptions, ...options].forEach((option) => {
      if (!option?.productId || !option?.title) {
        return;
      }
      merged.set(option.productId, option);
    });
    return Array.from(merged.values()).sort((a, b) => a.title.localeCompare(b.title));
  }

  private hasMissingProductTileImages(options: QuickQuoteProductOption[]): boolean {
    return options.some((option) => !option?.imageUrl || option.imageUrl === 'assets/no-image.jpg');
  }

  private readCachedProductOptions(): QuickQuoteProductOption[] {
    try {
      const raw = localStorage.getItem(this.blindProductCacheKey);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeCachedProductOptions(options: QuickQuoteProductOption[]): void {
    try {
      localStorage.setItem(this.blindProductCacheKey, JSON.stringify(options));
    } catch {
      // ignore cache failures
    }
  }

  private updateCurrentPageProducts(): void {
    const start = (this.currentPage - 1) * this.pageSize;
    this.currentPageProducts = this.filteredProducts.slice(start, start + this.pageSize);
  }

  private updateDimensionLimitsForSelection(): void {
    const referenceProduct = this.filteredProducts[0];
    if (!referenceProduct) {
      this.resetDimensionLimits();
      this.cd.markForCheck();
      return;
    }

    const colorId = this.toNumber(referenceProduct.cd_id || referenceProduct.colorid);
    const pricegroup = this.toNumber(referenceProduct.groupid || referenceProduct.pricegroupid);

    this.apiService.getminandmax(
      this.params,
      String(colorId || ''),
      this.selectedUnit,
      pricegroup,
      this.fabricFieldType
    ).pipe(
      takeUntil(this.destroy$),
      catchError(() => of(null))
    ).subscribe((minMaxResponse: any) => {
      const bounds = minMaxResponse?.data || {};
      this.minWidthLimit = this.toNullableNumber(bounds?.widthminmax?.min) ?? this.defaultMinDimension;
      this.maxWidthLimit = this.toNullableNumber(bounds?.widthminmax?.max) ?? this.defaultMaxDimension;
      this.minHeightLimit = this.toNullableNumber(bounds?.dropminmax?.min) ?? this.defaultMinDimension;
      this.maxHeightLimit = this.toNullableNumber(bounds?.dropminmax?.max) ?? this.defaultMaxDimension;
      this.applyMinimumMeasurements();
      this.cd.markForCheck();
    });
  }

  private quoteCurrentPage(): void {
    if (!this.currentPageProducts.length) {
      this.quoteError = 'No quote results found for the selected material.';
      this.cd.markForCheck();
      return;
    }

    const width = this.widthValue;
    const drop = this.heightValue;
    if (!this.selectedUnit || width <= 0 || drop <= 0) {
      return;
    }

    this.isSubmitting = true;
    this.quoteError = null;

    this.resolveVatMeta().pipe(
      switchMap(() =>
        from(this.currentPageProducts).pipe(
          mergeMap((product) => this.quoteVariant(product, width, drop), 3),
          reduce((all, result) => {
            all.push(result);
            return all;
          }, [] as QuickQuoteVariantResult[])
        )
      ),
      finalize(() => {
        this.isSubmitting = false;
        this.cd.markForCheck();
      }),
      takeUntil(this.destroy$)
    ).subscribe((results) => {
      results.forEach((result) => {
        this.quoteResults.set(this.getVariantKey(result.product), result);
      });
      const availableCount = results.filter((result) => result.available).length;
      if (availableCount === 0) {
        this.quoteError = 'The selected size is outside the available range for the shown fabrics.';
      }
      this.cd.markForCheck();
    });
  }

  private quoteVariant(
    product: QuickQuoteListingProduct,
    width: number,
    drop: number
  ): Observable<QuickQuoteVariantResult> {
    const colorId = this.toNumber(product.cd_id || product.colorid);
    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const pricegroup = this.toNumber(product.groupid || product.pricegroupid);
    const supplier = this.toNumber(product.supplierid || product.supplier_id);
    const fallbackPrice = this.getFallbackPrice(product);

    return this.apiService.getminandmax(
      this.params,
      String(colorId || ''),
      this.selectedUnit,
      pricegroup,
      this.fabricFieldType
    ).pipe(
      switchMap((minMaxResponse: any) => {
        const bounds = minMaxResponse?.data || {};
        const minWidth = this.toNullableNumber(bounds?.widthminmax?.min) ?? this.defaultMinDimension;
        const maxWidth = this.toNullableNumber(bounds?.widthminmax?.max) ?? this.defaultMaxDimension;
        const minDrop = this.toNullableNumber(bounds?.dropminmax?.min) ?? this.defaultMinDimension;
        const maxDrop = this.toNullableNumber(bounds?.dropminmax?.max) ?? this.defaultMaxDimension;
        this.minWidthLimit = minWidth;
        this.maxWidthLimit = maxWidth;
        this.minHeightLimit = minDrop;
        this.maxHeightLimit = maxDrop;
        const isWidthValid = this.isWithinRange(width, minWidth, maxWidth);
        const isDropValid = this.isWithinRange(drop, minDrop, maxDrop);

        if (!isWidthValid || !isDropValid) {
          return of({
            product,
            price: fallbackPrice,
            originalPrice: fallbackPrice,
            priceData: null,
            minWidth,
            maxWidth,
            minDrop,
            maxDrop,
            available: false,
            message: 'Unavailable for selected size'
          });
        }

        return this.buildPriceRequest(
          width,
          drop,
          supplier,
          pricegroup,
          fabricId,
          colorId
        ).pipe(
          map((priceResponse: any) => {
            const priceData = priceResponse?.fullpriceobject || null;
            const grossPrice = this.toNumber(priceData?.grossprice);
            const finalPrice = grossPrice > 0 ? grossPrice : fallbackPrice;
            return {
              product,
              price: finalPrice,
              originalPrice: fallbackPrice,
              priceData,
              minWidth,
              maxWidth,
              minDrop,
              maxDrop,
              available: true,
              message: ''
            } as QuickQuoteVariantResult;
          }),
          catchError((error) => {
            console.error('Quick quote price failed', error);
            return of({
              product,
              price: fallbackPrice,
              originalPrice: fallbackPrice,
              priceData: null,
              minWidth,
              maxWidth,
              minDrop,
              maxDrop,
              available: true,
              message: 'Showing fallback price'
            } as QuickQuoteVariantResult);
          })
        );
      }),
      catchError((error) => {
        console.error('Quick quote min/max failed', error);
        return of({
          product,
          price: fallbackPrice,
          originalPrice: fallbackPrice,
          priceData: null,
          minWidth: null,
          maxWidth: null,
          minDrop: null,
          maxDrop: null,
          available: true,
          message: 'Showing fallback price'
        } as QuickQuoteVariantResult);
      })
    );
  }

  private buildPriceRequest(
    width: number,
    drop: number,
    supplier: number,
    pricegroup: number,
    fabricId: number,
    colorId: number
  ): Observable<any> {
    const getPriceRequest = (formulaResponse?: any) => this.apiService.getPrice(
      this.params,
      width,
      drop,
      this.selectedUnit,
      supplier,
      this.widthFieldTypeId,
      this.dropFieldTypeId,
      pricegroup,
      this.vatPercentage,
      [],
      fabricId,
      colorId,
      this.netpricecomesfrom,
      this.costpricecomesfrom,
      formulaResponse?.productionmaterialcostprice,
      formulaResponse?.productionmaterialnetprice,
      formulaResponse?.productionmaterialnetpricewithdiscount,
      this.fabricFieldType
    );

    if (this.recipeMeta.formulacount > 0) {
      return this.apiService.calculateRules(
        this.params,
        width,
        drop,
        this.selectedUnit,
        supplier,
        this.widthFieldTypeId,
        this.dropFieldTypeId,
        pricegroup,
        this.vatPercentage,
        [],
        fabricId,
        colorId,
        [],
        1,
        this.fabricFieldType,
        this.recipeid
      ).pipe(
        switchMap((formulaResponse) => getPriceRequest(formulaResponse)),
        catchError(() => getPriceRequest())
      );
    }

    return getPriceRequest();
  }

  private resolveVatMeta(): Observable<void> {
    if (this.vatPercentage !== '' || this.vatName) {
      return of(void 0);
    }
    return this.apiService.getVat(this.params).pipe(
      map((vatResponse: any) => {
        this.vatPercentage = vatResponse?.data ?? '';
        const selectedTax = vatResponse?.taxlist?.find((tax: any) => tax.id === vatResponse?.vatselected);
        this.vatName = String(selectedTax?.name || vatResponse?.defaultsalestaxlabel || '');
      }),
      catchError((error) => {
        console.error('Quick quote VAT lookup failed', error);
        this.vatPercentage = '';
        this.vatName = '';
        return of(void 0);
      })
    );
  }

  private buildMaterialOptions(products: QuickQuoteListingProduct[]): QuickQuoteMaterialOption[] {
    const grouped = new Map<string, QuickQuoteMaterialOption>();
    products.forEach((product) => {
      const key = this.getMaterialKey(product);
      const label = this.getMaterialLabel(product);
      const current = grouped.get(key);
      if (current) {
        current.itemCount += 1;
      } else {
        grouped.set(key, { key, label, itemCount: 1 });
      }
    });

    return [
      { key: 'all', label: 'All materials', itemCount: products.length },
      ...Array.from(grouped.values()).sort((a, b) => a.label.localeCompare(b.label))
    ];
  }

  private getMaterialKey(product: QuickQuoteListingProduct): string {
    const fabricId = this.toNumber(product.fd_id || product.fabricid);
    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    if (this.productCategory === 3 && fabricId > 0) {
      return `fabric_${fabricId}`;
    }
    if (fabricName) {
      return `label_${this.slugify(fabricName)}`;
    }
    const supplierName = String(product.suppliername || product.supplier_name || '').trim();
    if (supplierName) {
      return `supplier_${this.slugify(supplierName)}`;
    }
    return `fallback_${this.slugify(this.getDisplayName(product))}`;
  }

  private getMaterialLabel(product: QuickQuoteListingProduct): string {
    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    if (fabricName) {
      return fabricName;
    }
    const supplierName = String(product.suppliername || product.supplier_name || '').trim();
    if (supplierName) {
      return supplierName;
    }
    return this.getDisplayName(product);
  }

  private extractListingItems(response: any): QuickQuoteListingProduct[] {
    const nestedResult = response?.result && !Array.isArray(response.result) ? response.result : null;
    const items = Array.isArray(response?.result)
      ? response.result
      : Array.isArray(nestedResult?.Ecomfabiclist)
        ? nestedResult.Ecomfabiclist
        : Array.isArray(response?.Ecomfabiclist)
          ? response.Ecomfabiclist
          : [];

    return items.filter((item: any) => item && typeof item === 'object');
  }

  private normalizeUnitOptions(options: any): QuickQuoteUnitOption[] {
    const rawOptions = Array.isArray(options) ? options : [];
    const normalized = rawOptions
      .map((option: any) => {
        const id = this.toNumber(option?.optionid || option?.id);
        const rawLabel = String(option?.optionname || option?.name || '').trim();
        if (!id || !rawLabel) {
          return null;
        }
        return {
          id,
          rawLabel,
          label: this.normalizeUnitLabel(rawLabel)
        } as QuickQuoteUnitOption;
      })
      .filter((option: QuickQuoteUnitOption | null): option is QuickQuoteUnitOption => !!option);

    return normalized.length > 0
      ? normalized
      : [
          { id: 1, label: 'mm', rawLabel: 'Millimetres' },
          { id: 2, label: 'cm', rawLabel: 'Centimetres' },
          { id: 4, label: 'inches', rawLabel: 'Inches' }
        ];
  }

  private normalizeFractionOptions(options: any): QuickQuoteFractionOption[] {
    const rawOptions = Array.isArray(options) ? options : [];
    return rawOptions
      .map((item: any) => ({
        id: this.toNumber(item?.id),
        name: String(item?.name || '').trim(),
        decimalvalue: String(item?.decimalvalue || item?.frac_decimalvalue || '0'),
        frac_decimalvalue: String(item?.frac_decimalvalue || item?.decimalvalue || '0')
      }))
      .filter((item: QuickQuoteFractionOption) => item.id > 0 && !!item.name);
  }

  private normalizeUnitLabel(label: string): string {
    const normalized = String(label || '').trim().toLowerCase();
    if (normalized === 'm' || normalized.includes('meter') || normalized.includes('metre')) {
      return 'm';
    }
    if (normalized.includes('inch')) {
      return 'inches';
    }
    if (normalized.includes('cent')) {
      return 'cm';
    }
    if (normalized.includes('milli')) {
      return 'mm';
    }
    return normalized || label;
  }

  private applyDimensionUnitChange(
    previousUnitId: number,
    nextUnitId: number,
    currentWidth: number,
    currentHeight: number
  ): void {
    if (!previousUnitId || !nextUnitId) {
      return;
    }

    const widthInMillimeters = this.convertDimension(currentWidth, previousUnitId, 1);
    const heightInMillimeters = this.convertDimension(currentHeight, previousUnitId, 1);

    if (nextUnitId === 4) {
      this.applyConvertedInchValue('width', widthInMillimeters);
      this.applyConvertedInchValue('height', heightInMillimeters);
      return;
    }

    this.widthInput = this.formatConvertedValue(this.convertDimension(widthInMillimeters, 1, nextUnitId), nextUnitId);
    this.heightInput = this.formatConvertedValue(this.convertDimension(heightInMillimeters, 1, nextUnitId), nextUnitId);
    this.widthFraction = 0;
    this.heightFraction = 0;
  }

  private applyConvertedInchValue(axis: 'width' | 'height', millimetersValue: number): void {
    const inchesValue = this.convertDimension(millimetersValue, 1, 4);
    const integerPart = Math.floor(inchesValue);
    const fractionalPart = Math.max(0, inchesValue - integerPart);
    const closestFraction = this.findClosestFractionValue(fractionalPart);

    if (axis === 'width') {
      this.widthInput = integerPart;
      this.widthFraction = closestFraction;
      return;
    }

    this.heightInput = integerPart;
    this.heightFraction = closestFraction;
  }

  private findClosestFractionValue(target: number): number {
    if (!this.fractionOptions.length || !Number.isFinite(target) || target <= 0) {
      return 0;
    }

    let closest = this.fractionOptions[0];
    let smallestDistance = Math.abs(Number(closest.decimalvalue) - target);

    this.fractionOptions.forEach((option) => {
      const optionValue = Number(option.decimalvalue);
      const distance = Math.abs(optionValue - target);
      if (distance < smallestDistance) {
        closest = option;
        smallestDistance = distance;
      }
    });

    return Number(closest.decimalvalue) || 0;
  }

  private syncFractionValuesToAvailableOptions(): void {
    if (!this.showFractions) {
      this.widthFraction = 0;
      this.heightFraction = 0;
      return;
    }

    const availableValues = new Set(this.fractionOptions.map((option) => Number(option.decimalvalue)));
    if (!availableValues.has(Number(this.widthFraction))) {
      this.widthFraction = this.findClosestFractionValue(Number(this.widthFraction));
    }
    if (!availableValues.has(Number(this.heightFraction))) {
      this.heightFraction = this.findClosestFractionValue(Number(this.heightFraction));
    }
  }

  private convertDimension(value: number, fromUnitId: number, toUnitId: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }

    const mmValue = this.convertToMillimeters(value, fromUnitId);
    return this.convertFromMillimeters(mmValue, toUnitId);
  }

  private convertToMillimeters(value: number, unitId: number): number {
    switch (this.getUnitKind(unitId)) {
      case 'm':
        return value * 1000;
      case 'cm':
        return value * 10;
      case 'inches':
        return value * 25.4;
      case 'mm':
      default:
        return value;
    }
  }

  private convertFromMillimeters(value: number, unitId: number): number {
    switch (this.getUnitKind(unitId)) {
      case 'm':
        return value / 1000;
      case 'cm':
        return value / 10;
      case 'inches':
        return value / 25.4;
      case 'mm':
      default:
        return value;
    }
  }

  private getUnitKind(unitId: number): 'mm' | 'cm' | 'm' | 'inches' {
    const unitLabel = this.unitOptions.find((option) => option.id === unitId)?.label || '';
    const normalized = this.normalizeUnitLabel(unitLabel);
    if (normalized === 'm') {
      return 'm';
    }
    if (normalized === 'cm') {
      return 'cm';
    }
    if (normalized === 'inches') {
      return 'inches';
    }
    return 'mm';
  }

  private getFractionLabel(value: number): string {
    if (!this.showFractions || !value) {
      return '';
    }
    return this.fractionOptions.find((option) => Number(option.decimalvalue) === Number(value))?.name || '';
  }

  private buildFreeSampleFormData(
    product: QuickQuoteListingProduct,
    colorId: number,
    fabricId: number,
    pricegroupId: number,
    supplierId: number
  ): Record<string, any>[] {
    const supplierName = String(product.suppliername || product.supplier_name || '').trim();
    const pricingType = String(product['prices'] || '').trim();
    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    const colorName = this.getColorName(product);
    const data: Record<string, any>[] = [
      this.buildFreeSampleOrderItem(11, 'Width', '0'),
      this.buildFreeSampleOrderItem(12, 'Drop', '0'),
      this.buildFreeSampleOrderItem(13, 'Pricing Group', pricingType || '', pricegroupId || null, pricegroupId || null),
      this.buildFreeSampleOrderItem(14, 'Quantity', 1, 1, 1, 1)
    ];

    if (supplierId > 0 || supplierName) {
      data.push(this.buildFreeSampleOrderItem(17, 'Supplier', supplierName || String(supplierId), supplierId || null, supplierId || null));
    }

    if (this.productCategory === 3) {
      data.push(this.buildFreeSampleOrderItem(5, 'Fabric', fabricName, fabricId || null, fabricId || null));
      data.push(this.buildFreeSampleOrderItem(5, 'Color', colorName, colorId || null, colorId || null));
    } else {
      data.push(this.buildFreeSampleOrderItem(20, 'Color', colorName, colorId || null, colorId || null));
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
      labelnamecode: fieldName.toLowerCase().replace(/\s+/g, ''),
      fabricorcolor: 0,
      widthfraction: null,
      widthfractiontext: null,
      dropfractiontext: null,
      dropfraction: null,
      showfieldonjob: 1,
      subchild: [],
      showFieldOnCustomerPortal: 1,
      globaledit: false,
      numberfraction: null,
      numberfractiontext: null,
      fieldInformation: null,
      editruleoverride: 0,
      fieldtypeid: fieldType,
      fieldid: fieldType,
      fieldname: fieldName,
      mandatory: 0
    };
  }

  private getCurrencySymbol(params: any): Observable<string> {
    return this.apiService.getCurrencyConversion(params).pipe(
      map((response: any) => this.extractCurrencySymbol(response) || this.currencySymbol || '£'),
      catchError((error) => {
        console.error('Error getting currency symbol', error);
        return of(this.currencySymbol || '£');
      })
    );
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

  private buildSelectionLabel(product: QuickQuoteListingProduct): string {
    const fabricName = String(product.fabricname || product.fabric_name || '').trim();
    const colorName = this.getColorName(product);
    if (fabricName && colorName) {
      return `${fabricName}-${colorName}`;
    }
    return colorName || fabricName || 'single_view';
  }

  private getListingRouteCommands(): any[] {
    const productId = this.toNumber(this.route.snapshot.params['product_id'] || this.params?.product_id || this.productId);
    const routeProductSlug = String(this.route.snapshot.params['product'] || this.params?.product || '').trim();
    const productSlug = this.slugify(routeProductSlug || this.productSlug || this.productTitle || `product-${productId}`);
    const cartProductId = this.toNumber(this.route.snapshot.params['cart_productid'] || this.params?.cart_productid || this.cartProductId);

    if (productId && cartProductId > 0) {
      return ['/product-listing', productId, productSlug, cartProductId];
    }
    if (productId) {
      return ['/product-listing', productId, productSlug];
    }
    return ['/'];
  }

  private getVariantKey(product: QuickQuoteListingProduct): string {
    return [
      this.toNumber(product.fd_id || product.fabricid),
      this.toNumber(product.cd_id || product.colorid),
      this.toNumber(product.groupid || product.pricegroupid),
      this.toNumber(product.supplierid || product.supplier_id),
      this.toNumber(product.matmapid),
      this.slugify(this.getDisplayName(product))
    ].join('_');
  }

  private getFallbackPrice(product: QuickQuoteListingProduct): number {
    const originalPrice = this.toNumber(product.minprice ?? product.minimum_price ?? product.price);
    const offerPercent = this.getOfferPercent(product);
    if (originalPrice > 0 && offerPercent > 0) {
      return this.roundCurrency(originalPrice * (1 - (offerPercent / 100)));
    }
    return originalPrice;
  }

  private getOfferPercent(product: QuickQuoteListingProduct): number {
    return Math.max(0, Math.min(100, this.toNumber(product.extraoffer ?? product.extra_offer ?? product['extra offer'])));
  }

  private resolveStorageImageUrl(path: string): string {
    const cleaned = String(path || '').trim().replace(/\\/g, '/');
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
          if (parsed && typeof parsed === 'object') {
            const firstValue = Object.values(parsed).find((value) => typeof value === 'string' && String(value).trim());
            return String(firstValue || '');
          }
        } catch {
          return '';
        }
      }

      return trimmed;
    }

    return '';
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
          this.failedListingImageKeys.add(next.key);
        })
        .finally(() => {
          this.activeListingCompositions = Math.max(this.activeListingCompositions - 1, 0);
          this.composingListingImageKeys.delete(next.key);
          this.drainListingCompositionQueue();
          this.cd.markForCheck();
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

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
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
      return { minX: 0, minY: 0, maxX: width, maxY: height, width, height, found: false };
    }

    return { minX, minY, maxX, maxY, width, height, found: true };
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

  private trimMapToSize<K, V>(map: Map<K, V>, limit: number): void {
    while (map.size > limit) {
      const oldestKey = map.keys().next().value;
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
    this.listingCompositionQueue = [];
    this.activeListingCompositions = 0;
  }

  private isWithinRange(value: number, min: number | null, max: number | null): boolean {
    if (min !== null && value < min) {
      return false;
    }
    if (max !== null && max > 0 && value > max) {
      return false;
    }
    return true;
  }

  private getDimensionValidationError(
    input: number | null,
    actualValue: number,
    min: number,
    max: number,
    label: string
  ): string {
    if (input === null || input === undefined || String(input).trim() === '') {
      return `${label} is required.`;
    }

    const value = Number(actualValue);
    if (!Number.isFinite(value)) {
      return `${label} must be a valid number.`;
    }
    if (value < min) {
      return `${label} must be at least ${min}.`;
    }
    if (max > 0 && value > max) {
      return `${label} must be ${max} or less.`;
    }
    return '';
  }

  private roundDimensionValue(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return Math.round((value + Number.EPSILON) * 10000) / 10000;
  }

  private formatConvertedValue(value: number, unitId: number): number {
    const rounded = this.roundDimensionValue(value);
    switch (this.getUnitKind(unitId)) {
      case 'm':
        return Math.round((rounded + Number.EPSILON) * 100) / 100;
      case 'cm':
        return Math.round((rounded + Number.EPSILON) * 100) / 100;
      case 'mm':
        return Math.round(rounded);
      case 'inches':
      default:
        return rounded;
    }
  }

  private applyMinimumMeasurements(force = false): void {
    this.applyMinimumMeasurement('width', this.minWidthLimit, force);
    this.applyMinimumMeasurement('height', this.minHeightLimit, force);
  }

  private applyMinimumMeasurement(axis: 'width' | 'height', minValue: number, force: boolean): void {
    const currentValue = axis === 'width' ? this.widthValue : this.heightValue;
    const rawInput = axis === 'width' ? this.widthInput : this.heightInput;
    const shouldApply = force || rawInput === null || rawInput === undefined || !Number.isFinite(currentValue) || currentValue < minValue;

    if (!shouldApply) {
      return;
    }

    if (this.showFractions) {
      this.applySelectedMeasurement(axis, minValue);
      return;
    }

    const nextValue = this.formatConvertedValue(minValue, this.selectedUnit);
    if (axis === 'width') {
      this.widthInput = nextValue;
      this.widthFraction = 0;
      return;
    }

    this.heightInput = nextValue;
    this.heightFraction = 0;
  }

  private applySelectedMeasurement(axis: 'width' | 'height', value: number): void {
    const integerPart = Math.floor(value);
    const fractionalPart = Math.max(0, value - integerPart);
    const nextFraction = this.findCeilingFractionValue(fractionalPart);
    const carriesToNextWhole = nextFraction >= 1;
    const wholeValue = carriesToNextWhole ? integerPart + 1 : integerPart;
    const fractionValue = carriesToNextWhole ? 0 : nextFraction;

    if (axis === 'width') {
      this.widthInput = wholeValue;
      this.widthFraction = fractionValue;
      return;
    }

    this.heightInput = wholeValue;
    this.heightFraction = fractionValue;
  }

  private findCeilingFractionValue(target: number): number {
    if (!this.fractionOptions.length || !Number.isFinite(target) || target <= 0) {
      return 0;
    }

    const sortedValues = this.fractionOptions
      .map((option) => Number(option.decimalvalue))
      .filter((value) => Number.isFinite(value) && value > 0)
      .sort((a, b) => a - b);

    const match = sortedValues.find((value) => value >= target);
    return match ?? 1;
  }

  private toNullableNumber(value: any): number | null {
    const numeric = this.toNumber(value);
    return numeric > 0 ? numeric : null;
  }

  private roundCurrency(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private slugify(value: string): string {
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

  private toBoolean(value: any): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = String(value ?? '').trim().toLowerCase();
    return ['1', 'true', 'yes', 'on'].includes(normalized);
  }
  public resolveProductImageUrl(item: any): string {
    // 1. Check various potential image fields
    const raw = String(
      item?.product_list_image_url || item?.pei_ecomImage || item?.colorimage || item?.color_image || ''
    ).trim();

    if (raw) {
      if (this.isAbsoluteUrl(raw)) {
        return raw;
      } else if (raw.includes('/')) {
        return this.resolveStorageImageUrl(raw);
      } else {
        // Filename only
        return `${String(environment.apiUrl || '').replace(/\/+$/, '')}/api/public/storage/attachments/${environment.apiName}/productimages/${item?.pei_productid}/${this.encodePathSegments(raw)}`;
      }
    }

    // 2. Check pi_deafultimage as a fallback
    let productDefault = '';
    try {
      productDefault = JSON.parse(item?.pi_deafultimage || '{}')?.defaultimage?.productdefault || '';
    } catch {
      productDefault = '';
    }
    if (productDefault) {
      if (this.isAbsoluteUrl(productDefault)) {
        return productDefault;
      }
      if (productDefault.includes('/')) {
        return this.resolveStorageImageUrl(productDefault);
      }
      return `${String(environment.apiUrl || '').replace(/\/+$/, '')}/api/public/storage/attachments/${environment.apiName}/productimages/${item?.pei_productid}/${this.encodePathSegments(productDefault)}`;
    }

    // 3. Fallback
    return 'assets/no-image.jpg';
  }

}
