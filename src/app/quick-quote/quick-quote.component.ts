import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of, Subject } from 'rxjs';
import { catchError, map, switchMap, takeUntil } from 'rxjs/operators';
import { ApiService } from '../services/api.service';
import { WishlistItem, WishlistService } from '../services/wishlist.service';
import { environment } from '../../environments/environment';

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
  templateUrl: './quick-quote.component.html',
  styleUrls: ['./quick-quote.component.css']
})
export class QuickQuoteComponent implements OnInit, OnDestroy {
  private readonly allFabricId = '__ALL_FABRIC__';
  private readonly quoteColorPreviewLimit = 6;
  private readonly shutterColorFieldNames = new Set(['colours', 'colour', 'color']);
  private readonly shutterHingeColorFieldNames = new Set(['hingecolors', 'hingecolour', 'hingecolours']);
  readonly skeletonProductCards = Array.from({ length: 6 });
  form: FormGroup;
  expandedSteps = new Set<number>([1]);
  selectedProductCardKey = '';
  selectedBlindCategoryFilter: 'all' | number = 'all';
  readonly unitOptions: Array<{ value: string; label: string }> = [
    { value: 'mm', label: 'mm' },
    { value: 'm', label: 'm' },
    { value: 'cm', label: 'cm' },
    { value: 'inches', label: 'Inches' }
  ];
  products: any[] = [];
  filteredProducts: any[] = [];
  blindCategoryFilters: Array<{ label: string; value: 'all' | number; count: number }> = [];
  productTypes: any[] = [];
  fabrics: any[] = [];
  quoteFabrics: any[] = [];
  relatedProductsList: any[] = [];
  quoteProductCards: any[] = [];
  fabricViewEnabled = false;
  quoteProductsRefreshing = false;
  readonly quoteProductsPerPage = 12;
  quoteProductsPage = 1;
  quoteColorPopupCardKey: string | null = null;
  isWishlistPopupOpen = false;
  quoteRequested = false;
  currencySymbol = '\u00A3';
  widthFractionOptions: Array<{ id: any; name: string; decimalvalue: number }> = [];
  heightFractionOptions: Array<{ id: any; name: string; decimalvalue: number }> = [];
  loading = false;
  private hasAutoSubmittedInitialQuote = false;
  private shouldAutoSubmitAfterProductChange = false;
  private selectedRecipeId = 0;
  private selectedParametersData: any[] = [];
  private selectedFabricFieldType = 21;
  selectedProductCategory = 0;
  private selectedSupplierId = 0;
  private rawFabricOptions: any[] = [];
  private activeFabricParentField: any = null;
  materialFieldLabel = 'Fabric';
  private destroy$ = new Subject<void>();
  // Component-level toggle: set false to skip visualizer frame composition in quote cards.
  showFrameInQuickQuote = true;
  private selectedProductFrameImageUrl = '';
  private readonly composedImageCacheLimit = 120;
  private readonly imageLoadPromiseCacheLimit = 300;
  private readonly frameTransparentRegionCacheLimit = 200;
  private readonly quoteCardImageStateCacheLimit = 500;
  private readonly frameAlphaThreshold = 40;
  private composedQuoteImageMap = new Map<string, string>();
  private composingQuoteImageKeys = new Set<string>();
  private failedQuoteImageKeys = new Set<string>();
  private imageLoadPromiseCache = new Map<string, Promise<HTMLImageElement>>();
  private frameTransparentRegionCache = new Map<string, TransparentHoleRegion>();
  private quoteCardImageSrcBySlot = new Map<string, string>();
  private quoteCardImageLoadedBySlot = new Map<string, boolean>();
  private quoteCompositionQueue: Array<{ key: string; frameUrl: string; colorUrl: string }> = [];
  private activeQuoteCompositions = 0;
  private readonly maxParallelQuoteCompositions = 4;
  private quoteCardsRefreshFrame: number | null = null;
  private quoteProductsLoaderTimer: ReturnType<typeof setTimeout> | null = null;
  private previousMeasurementUnit = 'cm';
  enableWishlist = true;

  constructor(
    private fb: FormBuilder,
    private apiService: ApiService,
    private router: Router,
    private wishlistService: WishlistService
  ) {
    this.form = this.fb.group({
      unit: ['cm'],
      product: ['', Validators.required],
      productType: ['', Validators.required],
      fabric: [''],
      width: [100, Validators.required],
      widthFraction: [0],
      height: [100, Validators.required],
      heightFraction: [0]
    });
  }

  ngOnInit(): void {
    this.previousMeasurementUnit = String(this.form.get('unit')?.value || 'cm').trim() || 'cm';
    this.loadCurrencySymbol();
    this.loadProducts();
    this.onUnitChange();
    if (this.enableWishlist) {
      this.wishlistService.items$.pipe(takeUntil(this.destroy$)).subscribe(() => undefined);
    }
    this.form.get('unit')?.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.onUnitChange();
    });
    this.form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateStepProgress();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.quoteCardsRefreshFrame !== null) {
      cancelAnimationFrame(this.quoteCardsRefreshFrame);
      this.quoteCardsRefreshFrame = null;
    }
    if (this.quoteProductsLoaderTimer) {
      clearTimeout(this.quoteProductsLoaderTimer);
      this.quoteProductsLoaderTimer = null;
    }
    this.composingQuoteImageKeys.clear();
    this.failedQuoteImageKeys.clear();
    this.imageLoadPromiseCache.clear();
    this.frameTransparentRegionCache.clear();
    this.composedQuoteImageMap.clear();
    this.quoteCardImageSrcBySlot.clear();
    this.quoteCardImageLoadedBySlot.clear();
    this.quoteCompositionQueue = [];
    this.activeQuoteCompositions = 0;
  }

  private apiContext() {
    return {
      api_url: environment.apiUrl,
      api_key: environment.apiKey,
      api_name: environment.apiName,
      site: environment.site
    };
  }

  private loadCurrencySymbol(): void {
    this.getCurrencySymbol(this.apiContext()).pipe(takeUntil(this.destroy$)).subscribe({
      next: (symbol: string) => {
        this.currencySymbol = this.normalizeCurrencySymbol(symbol);
      },
      error: (error) => {
        console.error('Error loading currency symbol', error);
      }
    });
  }

  private normalizeCurrencySymbol(symbol: unknown): string {
    const raw = String(symbol ?? '').trim();
    if (!raw) {
      return this.currencySymbol || '\u00A3';
    }

    const normalized = raw
      .replace(/&pound;?/gi, '\u00A3')
      .replace(/\u00c2\u00a3/g, '\u00A3');


    return normalized || this.currencySymbol || '\u00A3';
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
      map((response: any) => this.extractCurrencySymbol(response) || this.currencySymbol || '\u00A3'),
      catchError((error) => {
        console.error('Error getting currency symbol', error);
        return of(this.currencySymbol || '\u00A3');
      })
    );
  }

  private normalizeProducts(source: any): any[] {
    const raw =
      source?.['result']?.EcomProductlist ||
      source?.['result']?.products ||
      source?.['result'] ||
      source?.['data'] ||
      [];
    const shutterDetails = Array.isArray(source?.['result']?.ShutterProductDetails)
      ? source.result.ShutterProductDetails
      : [];

    if (!Array.isArray(raw)) {
      return [];
    }

    const normalizedBaseProducts = raw
      .map((item: any) => ({
        id: item?.pei_productid ?? item?.id ?? item?.product_id ?? item?.productid,
        sourceProductId: item?.pei_productid ?? item?.id ?? item?.product_id ?? item?.productid,
        category: Number(item?.pi_category ?? item?.category ?? 0),
        imageUrl: this.resolveProductImageUrl(item),
        frameImageUrl: this.resolveListingFrameImage(item),
        minPrice: this.roundCurrency(
          this.toNumber(
            item?.minprice ??
            item?.minimum_price ??
            item?.price ??
            item?.prices ??
            item?.finalprice ??
            0
          )
        ),
        name:
          item?.pei_ecomProductName ||
          item?.ecomproductname ||
          item?.product_name ||
          item?.label ||
          item?.name ||
          item?.productname,
        cardKey: `product:${item?.pei_productid ?? item?.id ?? item?.product_id ?? item?.productid}`
      }))
      .filter((item: any) => item.id && item.name && [2, 3, 4, 5].includes(Number(item.category)));

    const shutterBaseProducts = normalizedBaseProducts.filter((item: any) => Number(item?.category || 0) === 5);
    if (!shutterBaseProducts.length || !shutterDetails.length) {
      return normalizedBaseProducts;
    }

    const firstShutterBase = shutterBaseProducts[0];
    const shutterCards = shutterDetails
      .map((detail: any, index: number) => {
        const shutterName = String(
          detail?.productname ||
          detail?.shuttertypename ||
          detail?.name ||
          detail?.label ||
          detail?.shuttertypes ||
          ''
        ).trim();
        const shutterTypeId = this.toNumber(detail?.shuttertypeid || detail?.id || index + 1);
        if (!shutterName) {
          return null;
        }

        return {
          ...firstShutterBase,
          id: firstShutterBase.id,
          sourceProductId: firstShutterBase.sourceProductId || firstShutterBase.id,
          name: shutterName,
          imageUrl: this.resolveShutterProductImageUrl(detail) || firstShutterBase.imageUrl,
          description: this.resolveShutterDescription(detail),
          shutterTypeId,
          cardKey: `shutter:${firstShutterBase.sourceProductId || firstShutterBase.id}:${shutterTypeId || index}`
        };
      })
      .filter((item: any) => !!item);

    const uniqueShutterCards = shutterCards.filter(
      (item: any, index: number, list: any[]) =>
        index === list.findIndex((entry: any) => String(entry?.cardKey || '') === String(item?.cardKey || ''))
    );

    const nonShutterProducts = normalizedBaseProducts.filter((item: any) => Number(item?.category || 0) !== 5);
    return [...nonShutterProducts, ...(uniqueShutterCards.length ? uniqueShutterCards : shutterBaseProducts)];
  }

  private resolveProductImageUrl(item: any): string {
    const raw = String(item?.product_list_image_url || '').trim();
    if (raw) {
      if (/^https?:\/\//i.test(raw)) {
        return raw;
      }
      if (raw.startsWith('/')) {
        return `${String(environment.apiUrl || '').replace(/\/+$/, '')}${raw}`;
      }
      return raw;
    }

    let productDefault = '';
    try {
      productDefault = JSON.parse(item?.pi_deafultimage || '{}')?.defaultimage?.productdefault || '';
    } catch {
      productDefault = '';
    }

    if (productDefault) {
      return `${String(environment.apiUrl || '').replace(/\/+$/, '')}/api/public/storage/attachments/${environment.apiName}/productimages/${item?.pei_productid}/${productDefault}`;
    }

    return '';
  }

  private resolveShutterProductImageUrl(detail: any): string {
    const rawImage = Array.isArray(detail?.shuttertypeimage)
      ? String(detail.shuttertypeimage.find((item: any) => String(item || '').trim()) || '').trim()
      : String(detail?.shuttertypeimage || '').trim();

    if (!rawImage) {
      return '';
    }

    if (/^https?:\/\//i.test(rawImage)) {
      return rawImage;
    }

    if (
      rawImage.startsWith('/api/public') ||
      rawImage.startsWith('api/public') ||
      rawImage.startsWith('/storage/') ||
      rawImage.startsWith('storage/') ||
      rawImage.includes('/attachments/')
    ) {
      return this.resolveStorageImageUrl(rawImage);
    }

    const baseUrl = `${String(environment.apiUrl || '').replace(/\/+$/, '')}/api/public/storage/attachments/${environment.apiName}/material/shuttermaterial`;
    return `${baseUrl}/${this.encodePathSegments(rawImage.replace(/^\/+/, ''))}`;
  }

  private resolveShutterDescription(detail: any): string {
    const rawDescription = detail?.description;
    if (Array.isArray(rawDescription)) {
      return rawDescription
        .map((item: any) => String(item || '').trim())
        .filter((item: string) => !!item)
        .join(' | ');
    }

    return String(rawDescription || '').trim();
  }

  private setSelectedProductFrameImage(url: string): void {
    const nextUrl = String(url || '').trim();
    if (this.selectedProductFrameImageUrl === nextUrl) {
      return;
    }
    this.selectedProductFrameImageUrl = nextUrl;
    this.resetQuoteImageCompositionCaches();
  }

  private resetQuoteImageCompositionCaches(): void {
    this.composedQuoteImageMap.clear();
    this.composingQuoteImageKeys.clear();
    this.failedQuoteImageKeys.clear();
    this.frameTransparentRegionCache.clear();
    this.quoteCardImageSrcBySlot.clear();
    this.quoteCardImageLoadedBySlot.clear();
    this.quoteCompositionQueue = [];
    this.activeQuoteCompositions = 0;
  }

  private loadProductsFromProductData(productId: number, allowRetryWithZero: boolean): void {
    const context = { ...this.apiContext(), product_id: productId };
    this.apiService.getProductData(context).subscribe({
      next: (data) => {
        const products = this.normalizeProducts(data);
        if (!products.length && allowRetryWithZero && productId !== 0) {
          this.loadProductsFromProductData(0, false);
          return;
        }
        this.products = products;
        this.refreshBlindCategoryFilters();
        this.loading = false;
        if (products.length && !Number(this.form.get('product')?.value || 0)) {
          this.selectProduct(products[0]);
        }
      },
      error: (err) => {
        console.error('Error (getProductData) loading products', err);
        if (allowRetryWithZero && productId !== 0) {
          this.loadProductsFromProductData(0, false);
          return;
        }
        this.loading = false;
      }
    });
  }

  loadProducts(): void {
    this.loading = true;
    const cartProductId = Number(environment.cart_productid || 0);
    this.loadProductsFromProductData(cartProductId, true);
  }

  private getFractionProductId(): number {
    return Number(
      this.form.get('product')?.value ||
      this.products?.[0]?.id ||
      environment.cart_productid ||
      0
    );
  }

  private mapFractionOptions(source: any): Array<{ id: any; name: string; decimalvalue: number }> {
    const result = source?.['result'] || source?.['data'] || {};
    const rawFractions = result?.inchfraction || result?.fractions || [];
    const mapped = Array.isArray(rawFractions)
      ? rawFractions.map((item: any, index: number) => ({
          id: item?.id ?? item?.optionid ?? index,
          name: item?.name || item?.optionname || String(item?.decimalvalue ?? item?.value ?? ''),
          decimalvalue: Number(item?.decimalvalue ?? item?.value ?? 0)
        }))
      : [];

    const hasZero = mapped.some((item: any) => Number(item?.decimalvalue) === 0);
    if (!hasZero) {
      mapped.unshift({ id: 'zero', name: '0', decimalvalue: 0 });
    }

    return mapped;
  }

  private loadFractionDataForInches(targetWidthInches?: number | null, targetHeightInches?: number | null): void {
    const productId = this.getFractionProductId();
    const params = { ...this.apiContext(), product_id: productId };
    const inchUnitValue = 4;

    this.apiService.getFractionData(params, inchUnitValue).subscribe({
      next: (data) => {
        const options = this.mapFractionOptions(data);
        this.widthFractionOptions = options;
        this.heightFractionOptions = options;
        if (targetWidthInches !== null && targetWidthInches !== undefined && targetHeightInches !== null && targetHeightInches !== undefined) {
          this.applyInchMeasurements(targetWidthInches, targetHeightInches, options);
          return;
        }
        this.form.patchValue({ widthFraction: 0, heightFraction: 0 }, { emitEvent: false });
      },
      error: (err) => {
        console.error('Error loading inch fraction data', err);
        this.widthFractionOptions = [];
        this.heightFractionOptions = [];
        if (targetWidthInches !== null && targetWidthInches !== undefined && targetHeightInches !== null && targetHeightInches !== undefined) {
          this.applyInchMeasurements(targetWidthInches, targetHeightInches, []);
          return;
        }
        this.form.patchValue({ widthFraction: 0, heightFraction: 0 }, { emitEvent: false });
      }
    });
  }

  private getUnitTypeId(unit: string): number {
    if (unit === 'cm') return 1;
    if (unit === 'mm') return 2;
    if (unit === 'inches') return 4;
    return 2;
  }

  private pickPricingBandLabel(source: any): string {
    const directArrays = [
      source?.['result']?.pricingbandarray,
      source?.['result']?.pricingBandArray,
      source?.['data']?.pricingbandarray,
      source?.pricingbandarray,
      source?.[0]?.pricingbandarray
    ];

    for (const arr of directArrays) {
      if (Array.isArray(arr) && arr.length) {
        const item = arr[0];
        const label =
          typeof item === 'string'
            ? item
            : item?.optionname || item?.name || item?.label || item?.pricingbandname || item?.bandname;
        if (label) return String(label);
      }
    }

    const responseItem = Array.isArray(source) ? source[0] : source;
    const fields = responseItem?.data || source?.['result']?.data || [];
    if (Array.isArray(fields)) {
      const priceBandField = fields.find((field: any) => Number(field?.fieldtypeid) === 13);
      const options = priceBandField?.optionsvalue || [];
      if (Array.isArray(options) && options.length) {
        const option = options[0];
        const optionLabel = option?.optionname || option?.name || option?.label;
        if (optionLabel) return String(optionLabel);
      }
    }

    return '';
  }

  private extractRecipeList(source: any): any[] {
    if (Array.isArray(source?.result)) return source.result;
    if (Array.isArray(source?.data)) return source.data;
    if (Array.isArray(source)) {
      const fromFirstData = source?.[0]?.data;
      if (Array.isArray(fromFirstData)) return fromFirstData;
      return source;
    }
    return [];
  }

  private extractPricingBandOptions(source: any): any[] {
    const root = Array.isArray(source) ? source[0] : source;
    const fields = root?.data || root?.result?.data || [];
    if (!Array.isArray(fields)) return [];

    const pricingField = fields.find((field: any) => Number(field?.fieldtypeid) === 13);
    const options = pricingField?.optionsvalue || [];
    return Array.isArray(options) ? options : [];
  }

  private getFormUnitType(): number {
    return this.getUnitTypeId(String(this.form.get('unit')?.value || 'mm'));
  }

  private getVisualMaterialMode(fieldTypeId: number): number {
    if (fieldTypeId === 5) return 1;
    if (fieldTypeId === 20) return 2;
    return 0;
  }

  private getFabricFieldTypeFromCategory(category: number): number {
    if (category === 5) return 21;
    if (category === 4) return 20;
    if (category === 2) return 0;
    return 5;
  }

  private getAccessoryOptionField(): any | null {
    const topLevelField = this.selectedParametersData.find((field: any) =>
      Number(field?.fieldtypeid) === 3 &&
      this.extractFieldLevel(field) === 1
    );
    if (topLevelField) {
      return topLevelField;
    }

    return this.selectedParametersData.find((field: any) => Number(field?.fieldtypeid) === 3) || null;
  }

  private mapAccessoryOptionToRelatedProduct(field: any, option: any, productTypeId: number): any {
    const selectedProductName = this.getSelectedProductName();
    const fieldId = this.toNumber(field?.fieldid);
    const optionId = this.toNumber(option?.optionid ?? option?.id);
    const optionName = String(option?.optionname || option?.name || option?.label || '').trim();

    return {
      category: 2,
      productname: selectedProductName,
      fabricname: optionName || selectedProductName,
      colorname: '',
      displayName: optionName || selectedProductName,
      separateDisplayName: optionName || selectedProductName,
      fd_id: fieldId,
      fabricid: fieldId,
      cd_id: 0,
      colorid: 0,
      groupid: optionId,
      pricegroupid: optionId,
      actualPriceGroupId: this.toNumber(option?.pricegroupid || productTypeId || 0),
      supplierid: this.selectedSupplierId || 0,
      fieldid: fieldId,
      optionid: optionId,
      optionimage: option?.optionimage || '',
      image: this.getRelatedProductImage(option),
      accessoryFieldName: String(field?.fieldname || field?.labelname || '').trim(),
      minprice: option?.minprice ?? option?.minimum_price ?? option?.price ?? 0,
      prices: option?.prices ?? option?.price ?? 0,
      finalprice: option?.finalprice ?? option?.price ?? 0
    };
  }

  private getRelatedItemFabricName(item: any): string {
    return String(
      item?.fabricName ||
      item?.fabricname ||
      item?.fabric_name ||
      item?.productname ||
      this.getSelectedProductName() ||
      'Product'
    ).trim();
  }

  private getRelatedItemColorName(item: any): string {
    return String(
      item?.colorName ||
      item?.colorname ||
      item?.color_name ||
      item?.colourname ||
      item?.colour_name ||
      ''
    ).trim();
  }

  private getGroupedFabricLabel(item: any): string {
    const rawFabricName = this.getRelatedItemFabricName(item);
    const colorName = this.getRelatedItemColorName(item);
    if (!rawFabricName || !colorName) {
      return rawFabricName;
    }

    const lowerFabric = rawFabricName.toLowerCase();
    const lowerColor = colorName.toLowerCase();
    if (lowerFabric === lowerColor) {
      return rawFabricName;
    }

    const suffixPatterns = [
      ` ${lowerColor}`,
      ` - ${lowerColor}`,
      `-${lowerColor}`,
      ` / ${lowerColor}`,
      `/${lowerColor}`
    ];

    for (const suffix of suffixPatterns) {
      if (lowerFabric.endsWith(suffix)) {
        return rawFabricName.slice(0, rawFabricName.length - suffix.length).trim();
      }
    }

    return rawFabricName;
  }

  private getSeparatedFabricColorLabel(item: any): string {
    const fabricName = this.getGroupedFabricLabel(item) || this.getRelatedItemFabricName(item);
    const colorName = this.getRelatedItemColorName(item);
    return [fabricName, colorName].filter(Boolean).join(' ') || fabricName || colorName || 'Product';
  }

  private getNormalizedFabricGroupName(item: any): string {
    return String(
      item?.normalizedFabricGroupName ||
      item?.baseFabricName ||
      this.getGroupedFabricLabel(item) ||
      this.getRelatedItemFabricName(item)
    ).trim();
  }

  private getNormalizedSeparatedTitle(item: any): string {
    return String(
      item?.normalizedSeparatedTitle ||
      this.getSeparatedFabricColorLabel(item)
    ).trim();
  }

  private getNormalizedFabricId(item: any): number {
    return this.toNumber(item?.normalizedFabricId ?? this.getRelatedItemFabricId(item));
  }

  private getNormalizedColorId(item: any): number {
    return this.toNumber(item?.normalizedColorId ?? this.getRelatedItemColorId(item));
  }

  private getQuoteProductGroupName(item: any): string {
    return String(
      item?.groupFabricName ||
      item?.baseFabricName ||
      item?.normalizedFabricGroupName ||
      this.getGroupedFabricLabel(item) ||
      this.getRelatedItemFabricName(item) ||
      this.getSelectedProductName() ||
      'Product'
    ).trim();
  }

  private getQuoteProductSeparateName(item: any): string {
    return String(
      item?.separateDisplayName ||
      item?.normalizedSeparatedTitle ||
      this.getSeparatedFabricColorLabel(item)
    ).trim();
  }

  private getQuoteProductGroupKey(item: any): string {
    const fabricId = this.getNormalizedFabricId(item);
    const fabricName = this.getQuoteProductGroupName(item);
    return fabricId > 0 ? `fabric:${fabricId}` : `fabric-name:${fabricName.toLowerCase()}`;
  }

  private getRelatedItemFabricId(item: any): number {
    return this.toNumber(item?.fd_id || item?.fabricid || item?.fabric_id || item?.materialid || item?.material_id);
  }

  private getRelatedItemColorId(item: any): number {
    return this.toNumber(item?.cd_id || item?.colorid || item?.color_id || item?.colourid || item?.colour_id || item?.slatid || item?.slat_id);
  }

  private getSelectedFabricOptionName(): string {
    const selectedFabricId = this.toNumber(this.form.get('fabric')?.value);
    if (!selectedFabricId || !Array.isArray(this.fabrics)) {
      return '';
    }

    const selected = this.fabrics.find((item: any) => this.toNumber(item?.id) === selectedFabricId);
    return String(selected?.name || '').trim();
  }

  private normalizeRelatedDisplayNames(rawFabricName: string, rawColorName: string): { fabricName: string; colorName: string } {
    const fabricName = String(rawFabricName || '').trim();
    const colorName = String(rawColorName || '').trim();
    const selectedFabricName = this.getSelectedFabricOptionName();

    if (selectedFabricName) {
      const lowerSelected = selectedFabricName.toLowerCase();
      const lowerFabric = fabricName.toLowerCase();

      if (lowerFabric === lowerSelected) {
        return { fabricName: selectedFabricName, colorName };
      }

      if (lowerFabric.startsWith(`${lowerSelected} `)) {
        const derivedColor = fabricName.slice(selectedFabricName.length).trim();
        return {
          fabricName: selectedFabricName,
          colorName: colorName || derivedColor
        };
      }
    }

    return { fabricName, colorName };
  }

  canUseFabricView(): boolean {
    return this.selectedFabricFieldType !== 20 && Number(this.selectedProductCategory || 0) === 3;
  }

  private syncFabricViewAvailability(): void {
    if (!this.canUseFabricView()) {
      this.fabricViewEnabled = false;
      this.quoteColorPopupCardKey = null;
    }
  }

  private extractOptionsFromOptionListResponse(source: any): any[] {
    const options = source?.[0]?.data?.[0]?.optionsvalue || [];
    return Array.isArray(options)
      ? options.filter((option: any) => option?.availableForEcommerce !== 0)
      : [];
  }

  private extractOptionsFromField(field: any): any[] {
    const options = field?.optionsvalue || [];
    return Array.isArray(options)
      ? options.filter((option: any) => option?.availableForEcommerce !== 0)
      : [];
  }

  private extractOptionPricegroupIds(option: any): number[] {
    const ids = new Set<number>();
    const direct = Number(option?.pricegroupid);
    if (Number.isFinite(direct) && direct > 0) {
      ids.add(direct);
    }

    const composite = String(option?.optionid_pricegroupid || '').trim();
    if (composite) {
      const right = composite.includes('_') ? composite.split('_')[1] : composite;
      right
        .split(',')
        .map((part: string) => Number(String(part).trim()))
        .filter((n: number) => Number.isFinite(n) && n > 0)
        .forEach((n: number) => ids.add(n));
    }

    return Array.from(ids);
  }

  private filterFabricsByPricingBand(options: any[], pricingBandId: number): any[] {
    if (!Array.isArray(options)) return [];
    if (!pricingBandId) return options;

    const matched = options.filter((option: any) =>
      this.extractOptionPricegroupIds(option).includes(pricingBandId)
    );

    // If API does not expose pricegroup tags for some options, preserve previous behavior as fallback.
    return matched.length ? matched : options;
  }

  private mapOptionToDropdown(option: any): { id: any; name: string } {
    return {
      id: option?.optionid ?? option?.id ?? option?.fieldoptionlinkid,
      name: option?.optionname || option?.name || option?.label
    };
  }

  private getSelectedShutterTypeId(): number {
    return this.toNumber(this.getSelectedProductEntry()?.shutterTypeId);
  }

  private getSelectedRawMaterialOption(): any | null {
    const selectedShutterTypeId = this.getSelectedShutterTypeId();
    if (selectedShutterTypeId > 0) {
      const shutterTypeMatch = (this.rawFabricOptions || []).find(
        (option: any) =>
          this.toNumber(option?.shuttertypeid ?? option?.optionid ?? option?.id) === selectedShutterTypeId
      );
      if (shutterTypeMatch) {
        return shutterTypeMatch;
      }
    }

    const selectedId = this.toNumber(this.form.get('fabric')?.value);
    if (selectedId > 0) {
      const matched = (this.rawFabricOptions || []).find(
        (option: any) => this.toNumber(option?.optionid ?? option?.id ?? option?.fieldoptionlinkid) === selectedId
      );
      if (matched) {
        return matched;
      }
    }

    return (this.rawFabricOptions || []).find(
      (option: any) => this.toNumber(option?.optionid ?? option?.id ?? option?.fieldoptionlinkid) > 0
    ) || null;
  }

  private mapShutterColorOptionToRelatedProduct(rangeOption: any, colorOption: any, productTypeId: number): any {
    const selectedProductName = this.getSelectedProductName();
    const rangeId = this.toNumber(rangeOption?.optionid ?? rangeOption?.id ?? rangeOption?.fieldoptionlinkid);
    const colorId = this.toNumber(colorOption?.optionid ?? colorOption?.id ?? colorOption?.fieldoptionlinkid);
    const colorName = String(colorOption?.optionname || colorOption?.name || colorOption?.label || '').trim();
    const rangeName = String(rangeOption?.optionname || rangeOption?.name || rangeOption?.label || '').trim();
    const pricegroupId = this.toNumber(colorOption?.pricegroupid || productTypeId || 0);

    return {
      category: 5,
      productname: selectedProductName,
      fabricname: colorName || selectedProductName,
      colorname: '',
      displayName: colorName || selectedProductName,
      separateDisplayName: colorName || selectedProductName,
      fd_id: rangeId,
      fabricid: rangeId,
      cd_id: colorId,
      colorid: colorId,
      groupid: pricegroupId,
      pricegroupid: pricegroupId,
      supplierid: this.selectedSupplierId || 0,
      optionimage: colorOption?.optionimage || '',
      image: this.getRelatedProductImage(colorOption),
      shutterRangeName: rangeName,
      shutterColorName: colorName,
      optionid: colorId,
      fieldoptionlinkid: colorOption?.fieldoptionlinkid,
      subdatacount: colorOption?.subdatacount || 0,
      minprice: colorOption?.minprice ?? colorOption?.minimum_price ?? colorOption?.price ?? 0,
      prices: colorOption?.prices ?? colorOption?.price ?? 0,
      finalprice: colorOption?.finalprice ?? colorOption?.price ?? 0
    };
  }

  private collectOptionIds(source: any): number[] {
    const ids = new Set<number>();
    const add = (value: any) => {
      const numeric = this.toNumber(value);
      if (Number.isFinite(numeric) && numeric > 0) {
        ids.add(numeric);
      }
    };
    add(source?.optionid);
    add(source?.id);
    add(source?.fieldoptionlinkid);
    add(source?.colorid);
    add(source?.color_id);
    add(source?.colourid);
    add(source?.colour_id);
    add(source?.fabricid);
    add(source?.fabric_id);
    add(source?.materialid);
    add(source?.material_id);
    add(source?.slatid);
    add(source?.slat_id);
    const composite = String(source?.optionid_pricegroupid || '').trim();
    if (composite) {
      add(composite.includes('_') ? composite.split('_')[0] : composite);
    }
    return Array.from(ids);
  }

  private getAllowedRelatedOptionIds(selectedMaterialId: number): number[] {
    if (selectedMaterialId > 0) {
      return [selectedMaterialId];
    }
    const ids = new Set<number>();
    (this.rawFabricOptions || []).forEach((option: any) => {
      this.collectOptionIds(option).forEach((id: number) => ids.add(id));
    });
    return Array.from(ids);
  }

  private getRelatedProductImage(item: any): string {
    const optionImage = String(item?.optionimage || '').trim();
    if (optionImage) {
      if (/^https?:\/\//i.test(optionImage)) {
        return optionImage;
      }
      return this.resolveStorageImageUrl(optionImage);
    }

    const colorImage = String(item?.colorimage || '').trim();
    if (!colorImage) {
      return 'assets/no-image.jpg';
    }

    if (/^https?:\/\//i.test(colorImage)) {
      return colorImage;
    }

    return `${String(environment.apiUrl || '').replace(/\/+$/, '')}/api/public/storage/attachments/${environment.apiName}/material/colour/${colorImage}`;
  }

  private openQuoteOrderForm(product: any): void {
    const rootProductId = this.toNumber(this.form.get('product')?.value);
    if (!rootProductId) {
      return;
    }

    const productSlug = this.slugifyPreserveCase(this.getSelectedProductName() || 'product');
    const selectionSlug = this.slugifyPreserveCase(this.buildQuoteSelectionLabel(product) || 'single_view');
    const fabricId = this.toNumber(product?.fd_id || product?.fabricid || product?.fabric_id);
    const colorId = this.toNumber(
      product?.cd_id || product?.colorid || product?.color_id || product?.colourid || product?.slatid || product?.slat_id
    );
    const pricingGroup = this.toNumber(product?.groupid || product?.pricegroupid);
    const supplier = this.toNumber(product?.supplierid || product?.supplier_id);
    const unit = String(this.form.get('unit')?.value || '').trim();
    const width = Number(this.form.get('width')?.value || 0);
    const drop = Number(this.form.get('height')?.value || 0);
    const widthFraction = Number(this.form.get('widthFraction')?.value || 0);
    const dropFraction = Number(this.form.get('heightFraction')?.value || 0);
    const finalWidth = unit === 'inches' ? width + widthFraction : width;
    const finalDrop = unit === 'inches' ? drop + dropFraction : drop;

    this.router.navigate(this.buildOrderFormRouteCommands(
      rootProductId,
      productSlug || 'product',
      selectionSlug,
      fabricId,
      colorId,
      pricingGroup,
      supplier
    ), {
      state: {
        listingReturnUrl: this.router.url
      },
      queryParams: this.selectedProductCategory === 2
        ? undefined
        : {
            unit,
            width: finalWidth,
            drop: finalDrop,
            selected_color: String(
              product?.colorName ||
              product?.colorname ||
              product?.color_name ||
              product?.colourname ||
              product?.shutterColorName ||
              product?.displayName ||
              ''
            ).trim()
          }
    });
  }

  private buildQuoteSelectionLabel(product: any): string {
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const colorName = String(
      product?.colorname || product?.color_name || product?.colourname || product?.colour_name || ''
    ).trim();
    if (fabricName && colorName) {
      return `${fabricName} ${colorName}`;
    }
    return colorName || fabricName || String(product?.productname || this.getSelectedProductName() || '').trim();
  }

  private buildQuickQuoteFreeSampleData(product: any): Record<string, any> {
    const request = this.buildQuickQuoteFreeSampleRequest(product);
    return {
      status: 1,
      cart_productid: request.cartProductId,
      product_id: request.productId,
      type: 'free_sample',
      free_sample_price: 0,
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

  private buildQuickQuoteFreeSampleRequest(product: any): {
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
    const colorId = this.toNumber(product?.cd_id || product?.colorid);
    const fabricId = this.toNumber(product?.fd_id || product?.fabricid);
    const pricingGroupId = this.toNumber(product?.groupid || product?.pricegroupid);
    const supplierId = this.toNumber(product?.supplierid || product?.supplier_id);
    const selectedProductId = this.toNumber(this.form.get('product')?.value);
    const selectedProductName = this.getSelectedProductName();
    const productDisplayName = this.buildQuoteSelectionLabel(product);
    const categoryId = this.resolveFieldsCategoryId(this.selectedProductCategory);
    const productName = String(product?.productname || selectedProductName || '').trim() || selectedProductName;

    return {
      formData: this.buildQuickQuoteFreeSampleFormData(product, {
        colorId,
        fabricId,
        pricingGroupId,
        supplierId
      }),
      cartProductId: String(environment.cart_productid || selectedProductId || ''),
      productId: selectedProductId,
      siteUrl: String(environment.site || environment.apiUrl || '').trim(),
      cartProductName: productDisplayName ? `${selectedProductName} - ${productDisplayName}` : selectedProductName,
      productName,
      categoryId,
      visualizerImage: this.getRelatedProductImage(product),
      colorId,
      fabricId
    };
  }

  private buildQuickQuoteFreeSampleFormData(
    product: any,
    ids: {
      colorId: number;
      fabricId: number;
      pricingGroupId: number;
      supplierId: number;
    }
  ): Record<string, any>[] {
    const categoryId = this.toNumber(product?.category || this.selectedProductCategory);
    const pricingType = String(product?.prices || '').trim();
    const supplierName = String(
      product?.pricetablesupplier || product?.suppliername || product?.supplier_name || ''
    ).trim();

    const data: Record<string, any>[] = [
      this.buildQuickQuoteFreeSampleOrderItem(11, 'Width', '0'),
      this.buildQuickQuoteFreeSampleOrderItem(12, 'Drop', '0'),
      this.buildQuickQuoteFreeSampleOrderItem(13, 'Pricing Group', pricingType || '', ids.pricingGroupId || null, ids.pricingGroupId || null),
      this.buildQuickQuoteFreeSampleOrderItem(14, 'Quantity', 1, 1, 1, 1)
    ];

    if (ids.supplierId > 0 || supplierName) {
      data.push(
        this.buildQuickQuoteFreeSampleOrderItem(
          17,
          'Supplier',
          supplierName || String(ids.supplierId),
          ids.supplierId || null,
          ids.supplierId || null
        )
      );
    }

    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const colorName = String(
      product?.colorname || product?.color_name || product?.colourname || product?.colour_name || ''
    ).trim();
    if (ids.fabricId > 0 && categoryId === 3) {
      data.push(this.buildQuickQuoteFreeSampleOrderItem(5, 'Fabric', fabricName, ids.fabricId || null, ids.fabricId || null));
      data.push(this.buildQuickQuoteFreeSampleOrderItem(5, 'Color', colorName, ids.colorId || null, ids.colorId || null));
    } else if (categoryId === 5) {
      data.push(this.buildQuickQuoteFreeSampleOrderItem(21, 'Range', fabricName, ids.fabricId || null, ids.fabricId || null));
      data.push(this.buildQuickQuoteFreeSampleOrderItem(21, 'Color', colorName, ids.colorId || null, ids.colorId || null));
    } else {
      data.push(this.buildQuickQuoteFreeSampleOrderItem(20, 'Color', colorName, ids.colorId || null, ids.colorId || null));
    }

    return data;
  }

  private buildQuickQuoteFreeSampleOrderItem(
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

  private getWishlistKey(product: any): string {
    if (!product) {
      return '';
    }
    if (product.__wishlistKey) {
      return String(product.__wishlistKey);
    }
    const rootProductId = this.toNumber(this.form.get('product')?.value || product?.pei_productid || product?.productid || product?.id);
    const key = `${rootProductId}_${this.buildWishlistVariantKey(product)}`;
    product.__wishlistKey = key;
    return key;
  }

  private buildWishlistVariantKey(product: any): string {
    const fabricId = this.toNumber(product?.fd_id || product?.fabricid || product?.fabric_id);
    const colorId = this.toNumber(product?.cd_id || product?.colorid || product?.color_id || product?.slatid || product?.slat_id);
    const pricingGroupId = this.toNumber(product?.groupid || product?.pricegroupid);
    const supplierId = this.toNumber(product?.supplierid || product?.supplier_id);
    const matmapId = this.toNumber(product?.matmapid || product?.mapid);
    return [fabricId, colorId, pricingGroupId, supplierId, matmapId].join('_');
  }

  private buildWishlistItem(product: any): WishlistItem {
    const rootProductId = this.toNumber(this.form.get('product')?.value || product?.pei_productid || product?.productid || product?.id);
    const productName = this.getSelectedProductName();
    const displayName = this.buildQuoteSelectionLabel(product);
    const fabricName = String(product?.fabricname || product?.fabric_name || '').trim();
    const colorName = String(
      product?.colorname || product?.color_name || product?.colourname || product?.colour_name || ''
    ).trim();

    return {
      key: this.getWishlistKey(product),
      productId: rootProductId,
      variantKey: this.buildWishlistVariantKey(product),
      productSlug: this.slugify(productName || 'product'),
      selectionSlug: this.slugify(displayName || 'single_view'),
      fabricId: this.toNumber(product?.fd_id || product?.fabricid || product?.fabric_id),
      colorId: this.toNumber(product?.cd_id || product?.colorid || product?.color_id || product?.slatid || product?.slat_id),
      pricingGroupId: this.toNumber(product?.groupid || product?.pricegroupid),
      supplierId: this.toNumber(product?.supplierid || product?.supplier_id),
      matmapId: this.toNumber(product?.matmapid || product?.mapid),
      productName,
      displayName,
      fabricName,
      colorName,
      imageUrl: this.getRelatedProductImage(product),
      price: this.getRelatedItemPrice(product),
      addedAt: new Date().toISOString()
    };
  }

  private toNumber(value: any): number {
    if (value === null || value === undefined) return 0;
    const numeric = Number(String(value).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(numeric) ? numeric : 0;
  }

  private resolveFieldsCategoryId(categoryId: any): number {
    return Number(categoryId) === 3 ? 5 : 20;
  }

  private slugify(value: string): string {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  }

  private slugifyPreserveCase(value: string): string {
    return String(value || '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  }

  private normalizeFieldName(value: any): string {
    return String(value || '')
      .replace(/\s+/g, '')
      .toLowerCase()
      .trim();
  }

  private isPrimaryShutterColorField(field: any): boolean {
    const normalizedFieldName = this.normalizeFieldName(field?.fieldname);
    const normalizedLabelCode = this.normalizeFieldName(field?.labelnamecode);
    const normalizedLabelName = this.normalizeFieldName(field?.labelname);
    const matchesPrimaryColor =
      this.shutterColorFieldNames.has(normalizedFieldName) ||
      this.shutterColorFieldNames.has(normalizedLabelCode) ||
      this.shutterColorFieldNames.has(normalizedLabelName);
    const matchesHingeColor =
      this.shutterHingeColorFieldNames.has(normalizedFieldName) ||
      this.shutterHingeColorFieldNames.has(normalizedLabelCode) ||
      this.shutterHingeColorFieldNames.has(normalizedLabelName);

    return matchesPrimaryColor && !matchesHingeColor;
  }

  private resolveShutterColorField(subFields: any[]): any | null {
    if (!Array.isArray(subFields) || !subFields.length) {
      return null;
    }

    const explicitColorField = subFields.find((field: any) => this.isPrimaryShutterColorField(field));
    if (explicitColorField) {
      return explicitColorField;
    }

    const secondField = subFields[1];
    if (
      secondField &&
      [3, 21].includes(Number(secondField?.fieldtypeid)) &&
      !this.isPrimaryShutterColorField(secondField)
    ) {
      return secondField;
    }

    const fieldWithOptions = subFields.find((field: any) =>
      [3, 21].includes(Number(field?.fieldtypeid)) && this.extractOptionsFromField(field).length > 0
    );
    if (fieldWithOptions) {
      return fieldWithOptions;
    }

    return subFields.find((field: any) => [3, 21].includes(Number(field?.fieldtypeid))) || null;
  }

  private loadFilteredShutterColorOptions(params: any, colorField: any, rangeOptionId: number, productTypeId: number): any {
    return this.apiService.filterbasedlist(
      params,
      '',
      String(colorField.fieldtypeid),
      String(colorField.fieldid),
      productTypeId || '',
      '',
      rangeOptionId,
      this.getFormUnitType(),
      21
    ).pipe(
      switchMap((filterResponse: any) => {
        const filterData = filterResponse?.[0]?.data || {};
        const fieldTypeId = Number(colorField?.fieldtypeid);
        const filter =
          fieldTypeId === 3
            ? filterData?.optionarray?.[colorField?.fieldid] || ''
            : filterData?.coloridsarray || '';
        const materialMode = fieldTypeId === 3 ? 0 : 2;

        return this.apiService.getOptionlist(
          params,
          this.extractFieldLevel(colorField),
          fieldTypeId,
          materialMode,
          Number(colorField.fieldid),
          filter,
          this.selectedRecipeId
        );
      }),
      map((response: any) => this.extractOptionsFromOptionListResponse(response)),
      catchError((err) => {
        console.error('Error loading shutter color options', err);
        return of([]);
      })
    );
  }

  private roundCurrency(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private roundMeasurement(value: number, decimals: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    const factor = Math.pow(10, decimals);
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  private convertMeasurementValue(value: number, fromUnit: string, toUnit: string): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    const mmValue = this.convertMeasurementToMillimeters(value, fromUnit);
    return this.convertMillimetersToUnit(mmValue, toUnit);
  }

  private convertMeasurementToMillimeters(value: number, unit: string): number {
    if (unit === 'mm') return value;
    if (unit === 'cm') return value * 10;
    if (unit === 'm') return value * 1000;
    if (unit === 'inches') return value * 25.4;
    return value;
  }

  private convertMillimetersToUnit(value: number, unit: string): number {
    if (unit === 'mm') return value;
    if (unit === 'cm') return value / 10;
    if (unit === 'm') return value / 1000;
    if (unit === 'inches') return value / 25.4;
    return value;
  }

  private getCurrentMeasurementValue(controlName: 'width' | 'height', fractionControlName: 'widthFraction' | 'heightFraction', unit: string): number | null {
    const raw = this.form.get(controlName)?.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const whole = Number(raw);
    if (!Number.isFinite(whole)) {
      return null;
    }
    if (unit === 'inches') {
      return whole + Number(this.form.get(fractionControlName)?.value || 0);
    }
    return whole;
  }

  private applyConvertedMeasurements(fromUnit: string, toUnit: string): void {
    const currentWidth = this.getCurrentMeasurementValue('width', 'widthFraction', fromUnit);
    const currentHeight = this.getCurrentMeasurementValue('height', 'heightFraction', fromUnit);

    if (currentWidth === null || currentHeight === null) {
      if (toUnit === 'inches') {
        this.loadFractionDataForInches();
      } else {
        this.widthFractionOptions = [];
        this.heightFractionOptions = [];
        this.form.patchValue({ widthFraction: 0, heightFraction: 0 }, { emitEvent: false });
      }
      return;
    }

    const convertedWidth = this.convertMeasurementValue(currentWidth, fromUnit, toUnit);
    const convertedHeight = this.convertMeasurementValue(currentHeight, fromUnit, toUnit);

    if (toUnit === 'inches') {
      this.loadFractionDataForInches(convertedWidth, convertedHeight);
      return;
    }

    const nextWidth = toUnit === 'mm'
      ? Math.max(0, Math.round(convertedWidth))
      : toUnit === 'm'
        ? Math.max(0, this.roundMeasurement(convertedWidth, 3))
        : Math.max(0, this.roundMeasurement(convertedWidth, 2));
    const nextHeight = toUnit === 'mm'
      ? Math.max(0, Math.round(convertedHeight))
      : toUnit === 'm'
        ? Math.max(0, this.roundMeasurement(convertedHeight, 3))
        : Math.max(0, this.roundMeasurement(convertedHeight, 2));

    this.widthFractionOptions = [];
    this.heightFractionOptions = [];
    this.form.patchValue(
      { width: nextWidth, height: nextHeight, widthFraction: 0, heightFraction: 0 },
      { emitEvent: false }
    );
  }

  private applyInchMeasurements(widthInches: number, heightInches: number, options: Array<{ id: any; name: string; decimalvalue: number }>): void {
    const normalizedOptions = Array.isArray(options) && options.length
      ? options
      : [
          { id: 0, name: '0', decimalvalue: 0 },
          { id: 1, name: '1/8', decimalvalue: 0.125 },
          { id: 2, name: '1/4', decimalvalue: 0.25 },
          { id: 3, name: '3/8', decimalvalue: 0.375 },
          { id: 4, name: '1/2', decimalvalue: 0.5 },
          { id: 5, name: '5/8', decimalvalue: 0.625 },
          { id: 6, name: '3/4', decimalvalue: 0.75 },
          { id: 7, name: '7/8', decimalvalue: 0.875 }
        ];

    const resolveParts = (value: number) => {
      const safeValue = Math.max(0, this.roundMeasurement(value, 3));
      let whole = Math.floor(safeValue);
      const decimal = this.roundMeasurement(safeValue - whole, 3);
      let closest = normalizedOptions.reduce((best, option) => {
        const diff = Math.abs(decimal - Number(option?.decimalvalue || 0));
        return diff < best.diff ? { diff, value: Number(option?.decimalvalue || 0) } : best;
      }, { diff: Number.POSITIVE_INFINITY, value: 0 });

      if (closest.value >= 0.999) {
        whole += 1;
        closest = { diff: 0, value: 0 };
      }

      return {
        whole,
        fraction: closest.value
      };
    };

    const widthParts = resolveParts(widthInches);
    const heightParts = resolveParts(heightInches);

    this.form.patchValue({
      width: widthParts.whole,
      widthFraction: widthParts.fraction,
      height: heightParts.whole,
      heightFraction: heightParts.fraction
    }, { emitEvent: false });
  }

  private getRelatedItemPrice(item: any): number {
    const originalPrice = this.getRelatedItemOriginalPrice(item);
    const offerPercent = this.getRelatedItemOfferPercent(item);
    const discountedPrice = originalPrice > 0 && offerPercent > 0
      ? this.roundCurrency(originalPrice * (1 - (offerPercent / 100)))
      : originalPrice;
    if (discountedPrice > 0) {
      return discountedPrice;
    }
    const candidate = this.toNumber(
      item?.minprice ??
      item?.minimum_price ??
      item?.price ??
      item?.prices ??
      item?.finalprice ??
      0
    );
    return this.roundCurrency(candidate);
  }

  private getRelatedItemOriginalPrice(item: any): number {
    const candidate = this.toNumber(
      item?.minprice ??
      item?.minimum_price ??
      item?.price ??
      item?.prices ??
      item?.finalprice ??
      0
    );
    return this.roundCurrency(candidate);
  }

  private getRelatedItemOfferPercent(item: any): number {
    const offerPercentRaw = this.toNumber(
      item?.extraoffer ?? item?.extra_offer ?? item?.['extra offer']
    );
    return Math.max(0, Math.min(100, offerPercentRaw));
  }

  hasQuoteExtraOffer(card: any): boolean {
    const variant = card?.selectedVariant;
    return this.getRelatedItemOfferPercent(variant) > 0 && this.getRelatedItemOriginalPrice(variant) > 0;
  }

  getQuoteCardPrice(card: any): number {
    const variant = card?.selectedVariant;
    if (!variant) {
      return this.roundCurrency(Number(card?.startPrice || 0));
    }
    return this.getRelatedItemPrice(variant);
  }

  getQuoteCardOriginalPrice(card: any): number {
    const variant = card?.selectedVariant;
    if (!variant) {
      return this.roundCurrency(Number(card?.startPrice || 0));
    }
    return this.getRelatedItemOriginalPrice(variant);
  }

  getQuoteCardOfferBadgeLabel(card: any): string {
    const variant = card?.selectedVariant;
    const offerPercent = this.getRelatedItemOfferPercent(variant);
    if (offerPercent <= 0) {
      return '';
    }
    const normalizedOffer = Number.isInteger(offerPercent)
      ? `${Math.trunc(offerPercent)}`
      : `${this.roundCurrency(offerPercent)}`;
    return `-${normalizedOffer}% OFF`;
  }

  getQuoteCardSavingsAmount(card: any): number {
    const originalPrice = this.getQuoteCardOriginalPrice(card);
    const currentPrice = this.getQuoteCardPrice(card);
    return originalPrice > currentPrice
      ? this.roundCurrency(originalPrice - currentPrice)
      : 0;
  }

  private getSelectedProductName(): string {
    const selected = this.getSelectedProductEntry();
    return String(selected?.name || 'Blinds').trim();
  }

  private getSelectedProductEntry(): any | null {
    const selectedCardKey = String(this.selectedProductCardKey || '').trim();
    if (selectedCardKey) {
      return this.products.find((item: any) => String(item?.cardKey || '').trim() === selectedCardKey) || null;
    }

    const selectedId = Number(this.form.get('product')?.value || 0);
    return this.products.find((item: any) => Number(item?.sourceProductId || item?.id || 0) === selectedId) || null;
  }

  private getRelatedCardDescription(item: any): string {
    const raw = String(item?.ecomdescription || item?.description || '').trim();
    if (raw) {
      return raw.length > 96 ? `${raw.slice(0, 96).trim()}...` : raw;
    }
    return 'Stylish and versatile design for modern interiors.';
  }

  private buildQuoteProductCards(items: any[]): void {
    if (!Array.isArray(items) || !items.length) {
      this.quoteProductCards = [];
      this.quoteProductsPage = 1;
      return;
    }

    const selectedProductName = this.getSelectedProductName();

    if (this.selectedProductCategory === 4) {
      this.quoteProductCards = items
        .map((item: any) => {
          const fabricName = String(
            item?.colorName ||
            item?.colorname ||
            item?.color_name ||
            item?.colourname ||
            item?.colour_name ||
            item?.displayName ||
            item?.fabricName ||
            item?.fabricname ||
            item?.fabric_name ||
            item?.productname ||
            selectedProductName ||
            'Product'
          ).trim();
          const price = this.getRelatedItemPrice(item);

        return {
          key: `${fabricName}_${item?.colorid || item?.cd_id || item?.groupid || item?.pricegroupid || 0}`,
          productLabel: selectedProductName.toUpperCase(),
          fabricName,
          description: this.getRelatedCardDescription(item),
          startPrice: price > 0 ? price : 0,
          variants: [item],
          selectedVariant: item,
          previewVariants: [item],
          hiddenVariantCount: 0,
          hasMoreVariants: false,
          freeSampleData: this.buildQuickQuoteFreeSampleData(item)
        };
      })
        .filter((card: any) => !!String(card?.fabricName || '').trim())
        .sort((a: any, b: any) => String(a?.fabricName).localeCompare(String(b?.fabricName)));

      this.resetQuoteProductsPagination();
      this.prepareQuoteCardCompositions();
      return;
    }

    const normalizedItems = items
      .map((item: any) => {
        const fabricName = String(
          item?.fabricName ||
          item?.fabricname ||
          item?.fabric_name ||
          item?.productname ||
          selectedProductName ||
          'Product'
        ).trim();
        const colorName = String(
          item?.colorName ||
          item?.colorname ||
          item?.color_name ||
          item?.colourname ||
          item?.colour_name ||
          ''
        ).trim();

        return {
          ...item,
          fabricName,
          colorName,
          separateDisplayName: [fabricName, colorName].filter(Boolean).join(' ') || fabricName,
          normalizedFabricId: this.getRelatedItemFabricId(item),
          normalizedColorId: this.getRelatedItemColorId(item)
        };
      })
      .filter((item: any) => !!String(item?.fabricName || item?.separateDisplayName || '').trim());

    if (!this.fabricViewEnabled) {
      this.quoteProductCards = normalizedItems
        .map((item: any) => {
          const fabricName = String(item?.fabricName || '').trim();
          const colorName = String(item?.colorName || '').trim();
          const cardTitle = String(item?.separateDisplayName || fabricName).trim();
          const price = this.getRelatedItemPrice(item);

          return {
            key: `${item?.normalizedFabricId || fabricName}_${item?.normalizedColorId || colorName}_${item?.groupid || item?.pricegroupid || 0}`,
            productLabel: selectedProductName.toUpperCase(),
            fabricName: cardTitle,
            description: this.getRelatedCardDescription(item),
            startPrice: price > 0 ? price : 0,
            variants: [item],
            selectedVariant: item,
            previewVariants: [],
            hiddenVariantCount: 0,
            hasMoreVariants: false,
            isFabricGrouped: false,
            freeSampleData: this.buildQuickQuoteFreeSampleData(item)
          };
        })
        .filter((card: any) => !!String(card?.fabricName || '').trim())
        .sort((a: any, b: any) => String(a?.fabricName).localeCompare(String(b?.fabricName)));

      this.resetQuoteProductsPagination();
      this.prepareQuoteCardCompositions();
      return;
    }

    const grouped = new Map<string, any[]>();
    normalizedItems.forEach((item: any) => {
      const fabricLabel = String(item?.fabricName || '').trim();
      const key = item?.normalizedFabricId > 0
        ? `fabric:${item.normalizedFabricId}`
        : `fabric:${fabricLabel.toLowerCase()}`;
      const list = grouped.get(key) || [];
      list.push({ ...item, fabricName: fabricLabel });
      grouped.set(key, list);
    });

    this.quoteProductCards = Array.from(grouped.entries())
      .map(([_, variants]) => {
        const sortedVariants = [...variants].sort((a: any, b: any) =>
          String(a?.colorName || '').localeCompare(String(b?.colorName || ''))
        );
        const firstVariant = sortedVariants[0];
        const prices = sortedVariants
          .map((variant: any) => this.getRelatedItemPrice(variant))
          .filter((price: number) => price > 0);
        const startPrice = prices.length ? Math.min(...prices) : 0;
        const fabricName = String(firstVariant?.fabricName || '').trim();

        return {
          key: `${firstVariant?.normalizedFabricId || fabricName}_${firstVariant?.groupid || firstVariant?.pricegroupid || 0}`,
          productLabel: selectedProductName.toUpperCase(),
          fabricName,
          description: this.getRelatedCardDescription(firstVariant),
          startPrice,
          variants: sortedVariants,
          selectedVariant: firstVariant,
          previewVariants: sortedVariants.slice(0, this.quoteColorPreviewLimit),
          hiddenVariantCount: Math.max(sortedVariants.length - this.quoteColorPreviewLimit, 0),
          hasMoreVariants: sortedVariants.length > this.quoteColorPreviewLimit,
          isFabricGrouped: true,
          freeSampleData: this.buildQuickQuoteFreeSampleData(firstVariant)
        };
      })
      .filter((card: any) => !!String(card?.fabricName || '').trim())
      .sort((a: any, b: any) => String(a?.fabricName).localeCompare(String(b?.fabricName)));

    this.resetQuoteProductsPagination();
    this.prepareQuoteCardCompositions();
  }

  get paginatedQuoteProductCards(): any[] {
    const startIndex = (this.quoteProductsPage - 1) * this.quoteProductsPerPage;
    return this.quoteProductCards.slice(startIndex, startIndex + this.quoteProductsPerPage);
  }

  get quoteProductsTotalPages(): number {
    return Math.max(1, Math.ceil(this.quoteProductCards.length / this.quoteProductsPerPage));
  }

  get visibleQuoteProductsStart(): number {
    if (!this.quoteProductCards.length) {
      return 0;
    }
    return (this.quoteProductsPage - 1) * this.quoteProductsPerPage + 1;
  }

  get visibleQuoteProductsEnd(): number {
    return Math.min(this.quoteProductsPage * this.quoteProductsPerPage, this.quoteProductCards.length);
  }

  private resetQuoteProductsPagination(): void {
    this.quoteProductsPage = 1;
  }

  private refreshQuoteProductCards(items: any[]): void {
    if (this.quoteCardsRefreshFrame !== null) {
      cancelAnimationFrame(this.quoteCardsRefreshFrame);
      this.quoteCardsRefreshFrame = null;
    }
    if (this.quoteProductsLoaderTimer) {
      clearTimeout(this.quoteProductsLoaderTimer);
      this.quoteProductsLoaderTimer = null;
    }

    this.quoteProductsRefreshing = false;
    this.quoteProductsLoaderTimer = setTimeout(() => {
      this.quoteProductsRefreshing = true;
    }, 120);

    this.quoteCardsRefreshFrame = requestAnimationFrame(() => {
      try {
        this.buildQuoteProductCards(items);
      } finally {
        if (this.quoteProductsLoaderTimer) {
          clearTimeout(this.quoteProductsLoaderTimer);
          this.quoteProductsLoaderTimer = null;
        }
        this.quoteProductsRefreshing = false;
        this.quoteCardsRefreshFrame = null;
      }
    });
  }

  private getCurrentRelatedSelectionId(): number {
    const rawFabricId = this.form.get('fabric')?.value;
    const isAllFabric = `${rawFabricId}` === this.allFabricId;
    const firstRawOption = (this.rawFabricOptions || []).find(
      (option: any) =>
        this.toNumber(option?.optionid ?? option?.id ?? option?.fieldoptionlinkid) > 0
    );
    const firstRealFabricId = this.toNumber(
      firstRawOption?.optionid ??
      firstRawOption?.id ??
      firstRawOption?.fieldoptionlinkid ??
      this.fabrics.find((f: any) => `${f?.id}` !== this.allFabricId)?.id ??
      0
    );
    const resolvedMaterialId = this.toNumber(isAllFabric ? firstRealFabricId : rawFabricId);

    return this.selectedProductCategory === 3 || this.selectedProductCategory === 4 || this.selectedProductCategory === 5
      ? (isAllFabric ? 0 : resolvedMaterialId)
      : 0;
  }

  goToQuoteProductsPage(page: number): void {
    const nextPage = Math.max(1, Math.min(page, this.quoteProductsTotalPages));
    if (nextPage === this.quoteProductsPage) {
      return;
    }
    this.quoteProductsPage = nextPage;
    this.quoteColorPopupCardKey = null;
  }

  setFabricView(enabled: boolean): void {
    if (!this.canUseFabricView()) {
      this.fabricViewEnabled = false;
      return;
    }
    if (this.fabricViewEnabled === enabled) {
      return;
    }
    this.fabricViewEnabled = enabled;
    this.quoteColorPopupCardKey = null;
    const productId = Number(this.form.get('product')?.value || 0);
    const productTypeId = Number(this.form.get('productType')?.value || 0);
    const relatedSelectionId = this.getCurrentRelatedSelectionId();

    if (!productId || !this.quoteRequested) {
      this.refreshQuoteProductCards(this.relatedProductsList);
      return;
    }

    this.loadRelatedProductsAfterQuote(productId, productTypeId, relatedSelectionId, true);
  }

  selectQuoteCardColor(card: any, variant: any): void {
    if (!card || !variant) return;
    card.selectedVariant = variant;
    card.freeSampleData = this.buildQuickQuoteFreeSampleData(variant);
    this.prepareQuoteCardCompositionForVariant(variant);
  }

  onQuoteCustomizeClick(card: any, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const variant = card?.selectedVariant;
    if (!variant) return;
    this.openQuoteOrderForm(variant);
  }

  isWishlisted(card: any): boolean {
    if (!this.enableWishlist) {
      return false;
    }
    const variant = card?.selectedVariant;
    if (!variant) {
      return false;
    }
    return this.wishlistService.has(this.getWishlistKey(variant));
  }

  toggleWishlist(card: any, event?: Event): void {
    if (!this.enableWishlist) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    const variant = card?.selectedVariant;
    if (!variant) {
      return;
    }
    this.wishlistService.toggle(this.buildWishlistItem(variant));
  }

  getWishlistAriaLabel(card: any): string {
    if (!this.enableWishlist) {
      return 'Wishlist is disabled';
    }
    const variant = card?.selectedVariant;
    const productName = this.buildQuoteSelectionLabel(variant || card || {});
    return this.isWishlisted(card)
      ? `Remove ${productName} from wishlist`
      : `Add ${productName} to wishlist`;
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
    this.isWishlistPopupOpen = true;
  }

  closeWishlistPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.isWishlistPopupOpen = false;
  }

  onWishlistPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  removeWishlistItem(item: WishlistItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!item?.key) {
      return;
    }
    this.wishlistService.remove(item.key);
  }

  clearWishlist(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.wishlistService.clear();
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

  openWishlistItem(item: WishlistItem, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!item) {
      return;
    }
    const unit = String(this.form.get('unit')?.value || '').trim();
    const width = Number(this.form.get('width')?.value || 0);
    const height = Number(this.form.get('height')?.value || 0);
    const widthFraction = Number(this.form.get('widthFraction')?.value || 0);
    const heightFraction = Number(this.form.get('heightFraction')?.value || 0);
    const finalWidth = unit === 'inches' ? width + widthFraction : width;
    const finalDrop = unit === 'inches' ? height + heightFraction : height;

    this.router.navigate(this.buildOrderFormRouteCommands(
      this.toNumber(item.productId),
      this.slugify(item.productName || 'product'),
      item.selectionSlug || this.slugify(item.displayName || 'single_view'),
      this.toNumber(item.fabricId),
      this.toNumber(item.colorId),
      this.toNumber(item.pricingGroupId),
      this.toNumber(item.supplierId)
    ), {
      state: {
        listingReturnUrl: this.router.url
      },
      queryParams: unit ? { unit, width: finalWidth, drop: finalDrop } : undefined
    });
    this.isWishlistPopupOpen = false;
  }

  canShowQuoteFreeSample(card: any): boolean {
    if (this.selectedProductCategory === 5) {
      return false;
    }
    const variant = card?.selectedVariant;
    if (!variant) return false;
    return this.toNumber(variant?.cd_id || variant?.colorid) > 0;
  }

  openQuoteCardColorPopup(card: any, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!card?.key) return;
    this.quoteColorPopupCardKey = String(card.key);
    const variants = Array.isArray(card?.variants) ? card.variants : [];
    variants.forEach((variant: any) => this.prepareQuoteCardCompositionForVariant(variant));
  }

  closeQuoteColorPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.quoteColorPopupCardKey = null;
  }

  onQuoteColorPopupPanelClick(event: Event): void {
    event.stopPropagation();
  }

  onQuotePopupVariantSelect(card: any, variant: any, event: Event): void {
    this.selectQuoteCardColor(card, variant);
    this.closeQuoteColorPopup(event);
  }

  get activeQuoteColorPopupCard(): any | null {
    const popupKey = String(this.quoteColorPopupCardKey || '').trim();
    if (!popupKey) {
      return null;
    }
    return this.quoteProductCards.find((card: any) => String(card?.key || '').trim() === popupKey) || null;
  }

  getQuoteCardSlotKey(card: any): string {
    return `quote::${String(card?.key || card?.fabricName || '').trim()}`;
  }

  getQuoteCardImageForSlot(slotKey: string, card: any): string {
    const normalizedSlotKey = String(slotKey || '').trim();
    const nextImageSrc = this.getQuoteCardColorImage(card);
    if (!normalizedSlotKey) {
      return nextImageSrc;
    }

    const previousImageSrc = this.quoteCardImageSrcBySlot.get(normalizedSlotKey) || '';
    if (previousImageSrc !== nextImageSrc) {
      this.quoteCardImageSrcBySlot.set(normalizedSlotKey, nextImageSrc);
      this.quoteCardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.quoteCardImageSrcBySlot, this.quoteCardImageStateCacheLimit);
      this.trimMapToSize(this.quoteCardImageLoadedBySlot, this.quoteCardImageStateCacheLimit);
    } else if (!this.quoteCardImageLoadedBySlot.has(normalizedSlotKey)) {
      this.quoteCardImageLoadedBySlot.set(normalizedSlotKey, false);
      this.trimMapToSize(this.quoteCardImageLoadedBySlot, this.quoteCardImageStateCacheLimit);
    }

    return nextImageSrc;
  }

  isQuoteCardImageLoading(slotKey: string): boolean {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return false;
    }
    return this.quoteCardImageLoadedBySlot.get(normalizedSlotKey) !== true;
  }

  onQuoteCardImageLoad(slotKey: string): void {
    const normalizedSlotKey = String(slotKey || '').trim();
    if (!normalizedSlotKey) {
      return;
    }
    this.quoteCardImageLoadedBySlot.set(normalizedSlotKey, true);
    this.trimMapToSize(this.quoteCardImageLoadedBySlot, this.quoteCardImageStateCacheLimit);
  }

  private getQuoteCardImage(card: any): string {
    const colorUrl = String(card?.selectedVariant?.image || 'assets/no-image.jpg').trim() || 'assets/no-image.jpg';
    if (!this.shouldUseQuoteCardFrame()) {
      return colorUrl;
    }

    const frameUrl = this.selectedProductFrameImageUrl;
    if (!frameUrl) {
      return colorUrl;
    }

    const key = this.composeQuoteImageKey(frameUrl, colorUrl);
    const composedImage = this.composedQuoteImageMap.get(key);
    if (composedImage) {
      return composedImage;
    }

    if (!this.failedQuoteImageKeys.has(key)) {
      this.queueQuoteImageComposition(frameUrl, colorUrl);
    }

    return colorUrl;
  }

  getQuoteCardColorImage(card: any): string {
    return String(card?.selectedVariant?.image || 'assets/no-image.jpg').trim() || 'assets/no-image.jpg';
  }

  shouldUseQuoteCardFrame(): boolean {
    return this.showFrameInQuickQuote &&
      ![2, 5].includes(this.selectedProductCategory) &&
      !!this.selectedProductFrameImageUrl;
  }

  getQuoteCardFrameImage(): string {
    return this.shouldUseQuoteCardFrame()
      ? String(this.selectedProductFrameImageUrl || '').trim()
      : '';
  }

  private prepareQuoteCardCompositions(): void {
    if (!this.shouldUseQuoteCardFrame()) {
      return;
    }

    this.quoteProductCards.forEach((card: any) => {
      this.prepareQuoteCardCompositionForVariant(card?.selectedVariant);
      const variants = Array.isArray(card?.previewVariants) ? card.previewVariants : [];
      variants.forEach((variant: any) => this.prepareQuoteCardCompositionForVariant(variant));
    });
  }

  private prepareQuoteCardCompositionForVariant(variant: any): void {
    if (!this.shouldUseQuoteCardFrame() || !variant) {
      return;
    }
    const colorUrl = String(variant?.image || 'assets/no-image.jpg').trim() || 'assets/no-image.jpg';
    this.queueQuoteImageComposition(this.selectedProductFrameImageUrl, colorUrl);
  }

  private queueQuoteImageComposition(frameUrl: string, colorUrl: string): void {
    if (!frameUrl || !colorUrl) {
      return;
    }

    const key = this.composeQuoteImageKey(frameUrl, colorUrl);
    if (
      this.composedQuoteImageMap.has(key) ||
      this.composingQuoteImageKeys.has(key) ||
      this.failedQuoteImageKeys.has(key)
    ) {
      return;
    }

    this.composingQuoteImageKeys.add(key);
    this.quoteCompositionQueue.push({ key, frameUrl, colorUrl });
    this.drainQuoteCompositionQueue();
  }

  private drainQuoteCompositionQueue(): void {
    if (!this.quoteCompositionQueue.length) {
      return;
    }

    while (
      this.activeQuoteCompositions < this.maxParallelQuoteCompositions &&
      this.quoteCompositionQueue.length
    ) {
      const next = this.quoteCompositionQueue.shift();
      if (!next) {
        return;
      }

      this.activeQuoteCompositions += 1;
      this.composeFrameAndColor(next.frameUrl, next.colorUrl)
        .then((composedUrl) => {
          if (composedUrl) {
            this.setComposedQuoteImage(next.key, composedUrl);
          } else {
            this.failedQuoteImageKeys.add(next.key);
          }
        })
        .catch(() => {
          this.failedQuoteImageKeys.add(next.key);
        })
        .finally(() => {
          this.activeQuoteCompositions = Math.max(this.activeQuoteCompositions - 1, 0);
          this.composingQuoteImageKeys.delete(next.key);
          this.drainQuoteCompositionQueue();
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

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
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

  private composeQuoteImageKey(frameUrl: string, colorUrl: string): string {
    return `${frameUrl}::${colorUrl}`;
  }

  private setComposedQuoteImage(key: string, dataUrl: string): void {
    if (this.composedQuoteImageMap.has(key)) {
      this.composedQuoteImageMap.delete(key);
    }
    this.composedQuoteImageMap.set(key, dataUrl);
    this.trimMapToSize(this.composedQuoteImageMap, this.composedImageCacheLimit);
  }

  private loadRelatedProductsAfterQuote(
    productId: number,
    productTypeId: number,
    selectedMaterialId: any,
    showRefreshLoader = false
  ): void {
    if (showRefreshLoader) {
      this.quoteProductsRefreshing = true;
    }
    if (this.selectedProductCategory === 2) {
      this.loadAccessoryProductsAfterQuote(productId, productTypeId);
      return;
    }
    if (this.selectedProductCategory === 5) {
      this.loadShutterProductsAfterQuote(productId, productTypeId, selectedMaterialId, showRefreshLoader);
      return;
    }
    const params = { ...this.apiContext(), product_id: productId };
    const fabricFieldType = this.getFabricFieldTypeFromCategory(this.selectedProductCategory);
    const selectedId = Number(selectedMaterialId || 0);
    const relatedFabric = this.selectedProductCategory === 3 ? selectedId : 0;
    const relatedColor = this.selectedProductCategory === 4 ? selectedId : 0;

    this.apiService.relatedProducts(params, fabricFieldType, relatedFabric, relatedColor).subscribe({
      next: (response: any) => {
        const raw = response?.result || [];
        const selectedGroupId = Number(productTypeId || 0);

        const filteredByProductType = Array.isArray(raw)
          ? raw.filter((item: any) => {
              if (!selectedGroupId) return true;
              const direct = [
                Number(item?.groupid || 0),
                Number(item?.pricegroupid || 0),
                Number(item?.price_group_id || 0)
              ].filter((n: number) => Number.isFinite(n) && n > 0);
              if (direct.includes(selectedGroupId)) return true;

              const composite = String(item?.optionid_pricegroupid || '').trim();
              if (!composite) return false;
              const rhs = composite.includes('_') ? composite.split('_')[1] : composite;
              return rhs
                .split(',')
                .map((part: string) => Number(String(part).trim()))
                .some((n: number) => Number.isFinite(n) && n === selectedGroupId);
            })
          : [];

        this.relatedProductsList = filteredByProductType
          .map((item: any) => {
            const rawFabricName = String(
              item?.fabricname ||
              item?.fabric_name ||
              item?.productname ||
              this.getSelectedProductName() ||
              ''
            ).trim();
            const rawColorName = String(
              item?.colorname ||
              item?.color_name ||
              item?.colourname ||
              item?.colour_name ||
              ''
            ).trim();
            const normalizedNames = this.normalizeRelatedDisplayNames(rawFabricName, rawColorName);
            const fabricName = normalizedNames.fabricName;
            const colorName = normalizedNames.colorName;
            return {
              ...item,
              fabricName,
              colorName,
              separateDisplayName: [fabricName, colorName].filter(Boolean).join(' ') || fabricName,
              normalizedFabricId: this.getRelatedItemFabricId(item),
              normalizedColorId: this.getRelatedItemColorId(item),
              displayName: [fabricName, colorName].filter(Boolean).join(' - '),
              image: this.getRelatedProductImage(item)
            };
          })
          .filter((item: any) => {
            const fabric = String(item?.fabricName || '').trim().toLowerCase();
            const color = String(item?.colorName || '').trim().toLowerCase();
            const banned = new Set(['blinds that are', 'color', 'colour']);
            if ((!fabric && !color) || (banned.has(fabric) && banned.has(color))) return false;
            if (banned.has(fabric) && color) {
              item.fabricName = this.getSelectedProductName();
              item.separateDisplayName = [item.fabricName, item.colorName].filter(Boolean).join(' ');
            }
            if (banned.has(color)) return false;
            item.displayName = [item.fabricName, item.colorName].filter(Boolean).join(' - ');
            return !!item?.displayName;
          });

        this.refreshQuoteProductCards(this.relatedProductsList);
        if (!showRefreshLoader) {
          return;
        }
      },
      error: (err) => {
        console.error('Error loading related products', err);
        this.relatedProductsList = [];
        this.quoteProductCards = [];
        this.quoteProductsRefreshing = false;
      }
    });
  }

  private extractFieldLevel(field: any): number {
    return Number(field?.level || field?.fieldlevel || 1);
  }

  private loadFabricOptions(): void {
    const productId = Number(this.form.get('product')?.value || 0);
    const pricingBandId = Number(this.form.get('productType')?.value || 0);
    const requiresSpecificProductType = ![3, 4, 5].includes(this.selectedProductCategory);

    if (
      !productId ||
      !this.selectedRecipeId ||
      !Number.isFinite(pricingBandId) ||
      (requiresSpecificProductType && pricingBandId <= 0)
    ) {
      this.fabrics = [];
      this.form.patchValue({ fabric: '' }, { emitEvent: false });
      this.loading = false;
      return;
    }

    // Category 3 uses fabrics, category 4 uses slat/material options, and category 5 uses shutter range options.
    if (![3, 4, 5].includes(this.selectedProductCategory)) {
      this.fabrics = [];
      this.form.patchValue({ fabric: '' }, { emitEvent: false });
      this.loading = false;
      return;
    }

    const params = { ...this.apiContext(), product_id: productId };
    const pricingField = this.selectedParametersData.find(
      (field: any) => Number(field?.fieldtypeid) === 13
    );
    const fabricField =
      this.selectedParametersData.find(
        (field: any) =>
          Number(field?.fieldtypeid) === this.selectedFabricFieldType &&
          this.extractFieldLevel(field) === 1
      ) ||
      this.selectedParametersData.find(
        (field: any) =>
          [5, 21].includes(Number(field?.fieldtypeid)) && this.extractFieldLevel(field) === 1
      );

    if (!fabricField) {
      this.fabrics = [];
      this.form.patchValue({ fabric: '' }, { emitEvent: false });
      this.loading = false;
      return;
    }

    this.selectedFabricFieldType = this.getFabricFieldTypeFromCategory(this.selectedProductCategory);
    if (fabricField?.fieldtypeid) {
      this.selectedFabricFieldType = Number(fabricField.fieldtypeid);
    }
    this.activeFabricParentField = fabricField || null;
    this.materialFieldLabel =
      String(fabricField?.fieldname || (this.selectedProductCategory === 4 ? 'Slat' : 'Fabric')).trim() || 'Fabric';

    this.apiService
      .filterbasedlist(
        params,
        '',
        pricingField ? String(pricingField.fieldtypeid) : '',
        pricingField ? String(pricingField.fieldid) : '',
        pricingBandId > 0 ? pricingBandId : '',
        '',
        '',
        this.getFormUnitType(),
        this.selectedFabricFieldType
      )
      .pipe(
        switchMap((filterResponse: any) => {
          const filterData = filterResponse?.[0]?.data || {};
          this.selectedSupplierId = Number(
            filterData?.selectsupplierid || this.selectedSupplierId || 0
          );
          const colorIdsArray = filterData?.coloridsarray || '';
          const requests: any[] = [];

          requests.push(
            this.apiService
              .getOptionlist(
                params,
                1,
                Number(fabricField.fieldtypeid),
                this.getVisualMaterialMode(Number(fabricField.fieldtypeid)),
                Number(fabricField.fieldid),
                colorIdsArray,
                this.selectedRecipeId
              )
              .pipe(
                map((response: any) => ({
                  kind: 'fabric',
                  options: this.filterFabricsByPricingBand(
                    this.extractOptionsFromOptionListResponse(response),
                    pricingBandId
                  )
                })),
                catchError(() => of({ kind: 'fabric', options: [] }))
              )
          );

          return requests.length ? forkJoin(requests) : of([]);
        }),
        catchError((err) => {
          console.error('Error loading visualizer-style fabric/color options', err);
          return of([]);
        })
      )
      .subscribe((responses: any[]) => {
        const fabricResponse = responses.find((item: any) => item?.kind === 'fabric');
        this.rawFabricOptions = fabricResponse?.options || [];
        const mappedFabrics = (fabricResponse?.options || [])
          .map((option: any) => this.mapOptionToDropdown(option))
          .filter((item: any) => item.id && item.name);
        const selectedShutterTypeId = this.getSelectedShutterTypeId();
        const matchedShutterFabric = this.selectedProductCategory === 5
          ? mappedFabrics.find((item: any) => this.toNumber(item?.id) === selectedShutterTypeId)
          : null;
        const defaultAllLabel = this.selectedProductCategory === 4 ? 'All Colors' : 'All Fabrics';
        const shouldPrependAllOption =
          [3, 4].includes(this.selectedProductCategory) && mappedFabrics.length > 0;
        this.fabrics = shouldPrependAllOption
          ? [{ id: this.allFabricId, name: defaultAllLabel }, ...mappedFabrics]
          : mappedFabrics;
        this.form.patchValue(
          {
            fabric: this.selectedProductCategory === 4
              ? this.allFabricId
              : this.selectedProductCategory === 5
                ? matchedShutterFabric?.id || (mappedFabrics.length ? mappedFabrics[0].id : '')
              : mappedFabrics.length
                ? shouldPrependAllOption
                  ? this.allFabricId
                  : mappedFabrics[0].id
                : ''
          },
          { emitEvent: false }
        );
        this.loading = false;
        this.tryAutoSubmitInitialQuote();
        this.tryAutoSubmitAfterProductChange();
      });
  }

  private tryAutoSubmitInitialQuote(): void {
    if (this.hasAutoSubmittedInitialQuote) {
      return;
    }
    if (!this.form.valid) {
      return;
    }
    this.hasAutoSubmittedInitialQuote = true;
    this.onSubmit();
  }

  private tryAutoSubmitAfterProductChange(): void {
    if (!this.shouldAutoSubmitAfterProductChange) {
      return;
    }
    if (!this.form.valid) {
      return;
    }
    this.shouldAutoSubmitAfterProductChange = false;
    this.onSubmit();
  }

  private updateFabricVisibilityValidation(): void {
    const productTypeControl = this.form.get('productType');
    const fabricControl = this.form.get('fabric');
    if (productTypeControl) {
      if ([2, 5].includes(this.selectedProductCategory)) {
        productTypeControl.clearValidators();
        productTypeControl.setValue('', { emitEvent: false });
      } else {
        productTypeControl.setValidators([Validators.required]);
      }
      productTypeControl.updateValueAndValidity({ emitEvent: false });
    }

    if (!fabricControl) return;

    if (this.selectedProductCategory === 3) {
      fabricControl.setValidators([Validators.required]);
    } else if (this.selectedProductCategory === 4) {
      fabricControl.clearValidators();
      fabricControl.setValue(this.allFabricId, { emitEvent: false });
    } else {
      fabricControl.clearValidators();
      fabricControl.setValue('', { emitEvent: false });
      this.fabrics = [];
      this.materialFieldLabel = 'Fabric';
    }
    fabricControl.updateValueAndValidity({ emitEvent: false });
  }

  onUnitChange(): void {
    const unit = String(this.form.get('unit')?.value || '').trim() || 'cm';
    const previousUnit = this.previousMeasurementUnit || unit;
    this.applyConvertedMeasurements(previousUnit, unit);
    this.previousMeasurementUnit = unit;
  }

  selectUnit(unit: string): void {
    if (this.form.get('unit')?.value === unit) return;
    this.form.patchValue({ unit });
  }

  isChooseStepComplete(): boolean {
    return !!String(this.selectedProductCardKey || '').trim() || !!Number(this.form.get('product')?.value || 0);
  }

  isMeasurementStepComplete(): boolean {
    if (this.selectedProductCategory === 2) {
      return true;
    }
    const width = Number(this.form.get('width')?.value);
    const height = Number(this.form.get('height')?.value);
    return (
      !!this.form.get('unit')?.value &&
      Number.isFinite(width) &&
      width >= 0 &&
      Number.isFinite(height) &&
      height >= 0
    );
  }

  isProductDetailsStepComplete(): boolean {
    if ([2, 5].includes(this.selectedProductCategory)) {
      return true;
    }
    const hasProductType =
      [3, 4].includes(this.selectedProductCategory) || !!Number(this.form.get('productType')?.value || 0);
    const hasFabricWhenRequired =
      this.selectedProductCategory !== 3 || !!this.form.get('fabric')?.value;
    return hasProductType && hasFabricWhenRequired;
  }

  shouldShowProductDetailsStep(): boolean {
    return ![2, 5].includes(this.selectedProductCategory);
  }

  canAccessStep(step: number): boolean {
    if (step <= 1) return true;
    if (step === 2) return this.isChooseStepComplete();
    if (step === 3) {
      return this.isChooseStepComplete() && (this.selectedProductCategory === 2 || this.isMeasurementStepComplete());
    }
    return false;
  }

  isStepExpanded(step: number): boolean {
    return this.expandedSteps.has(step);
  }

  toggleStep(step: number): void {
    if (!this.canAccessStep(step)) {
      return;
    }
    if (this.expandedSteps.has(step)) {
      this.expandedSteps.delete(step);
      return;
    }
    this.expandedSteps.add(step);
  }

  getChooseBlindsSummary(): string {
    const selected = this.getSelectedProductEntry();
    if (!selected) return 'No blind selected';
    return selected?.name || 'Blind selected';
  }

  getQuoteProductsTitle(): string {
    const selected = this.getSelectedProductEntry();
    const selectedName = String(selected?.name || '').trim();
    if (this.selectedProductCategory === 5 && selectedName) {
      return `Shutter - ${selectedName}`;
    }
    return selectedName || 'Blinds Products';
  }

  getMeasurementSummary(): string {
    const unit = String(this.form.get('unit')?.value || '').trim();
    const width = this.form.get('width')?.value;
    const height = this.form.get('height')?.value;

    if (
      !unit ||
      width === null ||
      width === undefined ||
      height === null ||
      height === undefined ||
      width === '' ||
      height === ''
    ) {
      return 'Measurement not complete';
    }

    const widthFraction = Number(this.form.get('widthFraction')?.value || 0);
    const heightFraction = Number(this.form.get('heightFraction')?.value || 0);
    const displayWidth =
      unit === 'inches' ? `${width}${widthFraction ? ` + ${widthFraction}` : ''}` : `${width}`;
    const displayHeight =
      unit === 'inches' ? `${height}${heightFraction ? ` + ${heightFraction}` : ''}` : `${height}`;

    return `${displayWidth} x ${displayHeight} ${unit}`;
  }

  getSelectedDimensionLabel(): string {
    if (this.selectedProductCategory === 2) {
      return '';
    }
    const unit = String(this.form.get('unit')?.value || '').trim();
    const width = this.form.get('width')?.value;
    const height = this.form.get('height')?.value;

    if (
      !unit ||
      width === '' ||
      height === '' ||
      width === null ||
      height === null ||
      width === undefined ||
      height === undefined
    ) {
      return '';
    }

    const widthFraction = Number(this.form.get('widthFraction')?.value || 0);
    const heightFraction = Number(this.form.get('heightFraction')?.value || 0);
    const displayWidth =
      unit === 'inches' ? `${width}${widthFraction ? ` + ${widthFraction}` : ''}` : `${width}`;
    const displayHeight =
      unit === 'inches' ? `${height}${heightFraction ? ` + ${heightFraction}` : ''}` : `${height}`;

    return `${displayWidth} x ${displayHeight} ${unit}`;
  }

  getProductDetailsSummary(): string {
    const productTypeId = Number(this.form.get('productType')?.value || 0);
    const fabricId = this.form.get('fabric')?.value;

    const productType = this.productTypes.find((t: any) => Number(t?.id) === productTypeId);
    const fabric = this.fabrics.find((f: any) => `${f?.id}` === `${fabricId}`);

    if (!productType && ![3, 4].includes(this.selectedProductCategory)) return 'Product details not complete';
    const productTypeLabel =
      productType?.name || ([3, 4].includes(this.selectedProductCategory) ? 'All Product Types' : '');

    if ([3, 4].includes(this.selectedProductCategory)) {
      if (`${fabricId}` === this.allFabricId) {
        return this.selectedProductCategory === 4
          ? `${productTypeLabel} | All Colors`
          : `${productTypeLabel} | All ${this.materialFieldLabel}`;
      }
      if (this.selectedProductCategory === 4) {
        return `${productTypeLabel} | All Colors`;
      }
      return fabric?.name
        ? `${productTypeLabel} | ${fabric.name}`
        : `${productTypeLabel} | ${this.materialFieldLabel} pending`;
    }

    return productTypeLabel;
  }

  private updateStepProgress(): void {
    [2, 3].forEach((step) => {
      if (!this.canAccessStep(step)) {
        this.expandedSteps.delete(step);
      }
    });
    this.expandedSteps.add(1);
  }

  setBlindCategoryFilter(value: 'all' | number): void {
    if (this.selectedBlindCategoryFilter === value) {
      return;
    }

    this.selectedBlindCategoryFilter = value;
    this.updateFilteredProducts();
  }

  isBlindCategoryFilterSelected(value: 'all' | number): boolean {
    return this.selectedBlindCategoryFilter === value;
  }

  private refreshBlindCategoryFilters(): void {
    const counts = new Map<number, number>();

    this.products.forEach((product: any) => {
      const category = Number(product?.category || 0);
      if (category <= 0) {
        return;
      }
      counts.set(category, (counts.get(category) || 0) + 1);
    });

    const orderedCategories = Array.from(counts.keys()).sort((left, right) => {
      if (left === 3) return -1;
      if (right === 3) return 1;
      if (left === 4) return -1;
      if (right === 4) return 1;
      if (left === 5 && right === 2) return -1;
      if (left === 2 && right === 5) return 1;
      if (left === 2) return 1;
      if (right === 2) return -1;
      return left - right;
    });

    this.blindCategoryFilters = orderedCategories.map((category) => ({
      label: this.getBlindCategoryLabel(category),
      value: category,
      count: counts.get(category) || 0
    }));

    const preferredCategory = orderedCategories.includes(3)
      ? 3
      : (orderedCategories[0] ?? 'all');

    if (
      this.selectedBlindCategoryFilter === 'all' ||
      !orderedCategories.includes(Number(this.selectedBlindCategoryFilter))
    ) {
      this.selectedBlindCategoryFilter = preferredCategory;
    }

    this.updateFilteredProducts();
  }

  private updateFilteredProducts(): void {
    this.filteredProducts = this.products.filter((product: any) => {
      if (this.selectedBlindCategoryFilter === 'all') {
        return true;
      }
      return Number(product?.category || 0) === Number(this.selectedBlindCategoryFilter);
    });
  }

  private loadAccessoryProductsAfterQuote(productId: number, productTypeId: number): void {
    const params = { ...this.apiContext(), product_id: productId };
    const accessoryField = this.getAccessoryOptionField();

    if (!accessoryField || !this.selectedRecipeId) {
      this.relatedProductsList = [];
      this.quoteProductCards = [];
      this.quoteProductsRefreshing = false;
      return;
    }

    this.apiService.filterbasedlist(
      params,
      '',
      '',
      '',
      productTypeId || '',
      '',
      '',
      this.getFormUnitType(),
      0
    ).pipe(
      switchMap((filterResponse: any) => {
        const filterData = filterResponse?.[0]?.data || {};
        this.selectedSupplierId = Number(
          filterData?.selectsupplierid || this.selectedSupplierId || 0
        );
        const optionFilter = filterData?.optionarray?.[accessoryField.fieldid] || '';

        return this.apiService.getOptionlist(
          params,
          this.extractFieldLevel(accessoryField),
          3,
          0,
          Number(accessoryField.fieldid),
          optionFilter,
          this.selectedRecipeId
        );
      }),
      map((response: any) => this.extractOptionsFromOptionListResponse(response)),
      catchError((err) => {
        console.error('Error loading accessory options', err);
        return of([]);
      })
    ).subscribe((options: any) => {
      const normalizedOptions = Array.isArray(options) ? options : [];
      this.relatedProductsList = normalizedOptions
        .map((option: any) => this.mapAccessoryOptionToRelatedProduct(accessoryField, option, productTypeId))
        .filter((item: any) => !!String(item?.fabricname || '').trim());
      this.refreshQuoteProductCards(this.relatedProductsList);
      this.quoteProductsRefreshing = false;
    });
  }

  private loadShutterProductsAfterQuote(
    productId: number,
    productTypeId: number,
    selectedMaterialId: any,
    showRefreshLoader = false
  ): void {
    const params = { ...this.apiContext(), product_id: productId };
    const selectedShutterTypeId = this.getSelectedShutterTypeId();
    const selectedRangeOption =
      (selectedShutterTypeId > 0
        ? (this.rawFabricOptions || []).find(
            (option: any) =>
              this.toNumber(option?.shuttertypeid ?? option?.optionid ?? option?.id) === selectedShutterTypeId
          )
        : null) ||
      (this.rawFabricOptions || []).find(
        (option: any) => this.toNumber(option?.optionid ?? option?.id ?? option?.fieldoptionlinkid) === this.toNumber(selectedMaterialId)
      ) ||
      this.getSelectedRawMaterialOption();
    const parentField =
      this.activeFabricParentField ||
      this.selectedParametersData.find(
        (field: any) => Number(field?.fieldtypeid) === 21 && this.extractFieldLevel(field) === 1
      );

    if (!selectedRangeOption || !parentField || !this.selectedRecipeId) {
      this.relatedProductsList = [];
      this.quoteProductCards = [];
      this.quoteProductsRefreshing = false;
      return;
    }

    const rangeOptionId = this.toNumber(selectedRangeOption?.optionid ?? selectedRangeOption?.id);
    const rangeOptionLinkId = this.toNumber(selectedRangeOption?.fieldoptionlinkid);
    if (!rangeOptionId || !rangeOptionLinkId) {
      this.relatedProductsList = [];
      this.quoteProductCards = [];
      this.quoteProductsRefreshing = false;
      return;
    }

    this.apiService.sublist(
      params,
      this.extractFieldLevel(parentField) + 1,
      21,
      rangeOptionLinkId,
      rangeOptionId,
      parentField?.masterparentfieldid || parentField?.fieldid,
      this.selectedSupplierId || '',
      this.selectedRecipeId
    ).pipe(
      switchMap((subFieldResponse: any) => {
        const subFields = Array.isArray(subFieldResponse?.[0]?.data) ? subFieldResponse[0].data : [];
        const colorField = this.resolveShutterColorField(subFields);
        if (!colorField) {
          return of([]);
        }

        return this.loadFilteredShutterColorOptions(params, colorField, rangeOptionId, productTypeId).pipe(
          map((options: any[]) => {
            if (Array.isArray(options) && options.length) {
              return options;
            }
            return this.extractOptionsFromField(colorField);
          })
        );
      }),
      catchError((err) => {
        console.error('Error loading shutter subfields', err);
        return of([]);
      })
    ).subscribe((options: any) => {
      const normalizedOptions = Array.isArray(options) ? options : [];
      this.relatedProductsList = normalizedOptions
        .map((option: any) => this.mapShutterColorOptionToRelatedProduct(selectedRangeOption, option, productTypeId))
        .filter((item: any) => !!String(item?.fabricname || '').trim());
      this.refreshQuoteProductCards(this.relatedProductsList);
      this.quoteProductsRefreshing = false;
    });
  }

  private getBlindCategoryLabel(category: number): string {
    if (category === 2) {
      return 'Accessories';
    }
    if (category === 5) {
      return 'Shutters';
    }
    if (category === 4) {
      return 'Blinds with Slates';
    }
    if (category === 3) {
      return 'Blinds With Fabrics';
    }
    return `Category ${category}`;
  }

  selectProduct(product: any): void {
    const nextId = Number(product?.sourceProductId || product?.id || 0);
    if (!nextId) return;

    const nextCardKey = String(product?.cardKey || `product:${nextId}`).trim();
    if (this.selectedProductCardKey === nextCardKey) return;
    const currentId = Number(this.form.get('product')?.value || 0);
    this.shouldAutoSubmitAfterProductChange = currentId > 0;

    this.selectedProductCategory = Number(product?.category || 0);
    this.selectedFabricFieldType = this.getFabricFieldTypeFromCategory(this.selectedProductCategory);
    this.syncFabricViewAvailability();
    this.setSelectedProductFrameImage(String(product?.frameImageUrl || '').trim());
    this.quoteRequested = false;
    this.relatedProductsList = [];
    this.quoteProductCards = [];
    this.updateFabricVisibilityValidation();
    this.selectedProductCardKey = nextCardKey;
    this.form.patchValue({ product: nextId, productType: '', fabric: '' });
    this.productTypes = [];
    this.fabrics = [];
    this.materialFieldLabel = this.selectedProductCategory === 4 ? 'Slat' : 'Fabric';
    this.onProductChange();
  }

  onProductChange(): void {
    const productId = this.form.get('product')?.value;
    if (!productId) return;

    this.loading = true;
    this.apiService.getRecipeList({ ...this.apiContext(), product_id: productId }).subscribe({
      next: (data) => {
        const rawTypes = this.extractRecipeList(data);
        const baseTypes = (rawTypes as any[])
          .map((item: any) => ({
            id: item.recipeid || item.id,
            name: item.recipename || item.label || item.name || item.productname,
            isDefault: Number(item.default || 0) === 1
          }))
          .filter((item: any) => item.id);

        if (!baseTypes.length) {
          this.productTypes = [];
          this.form.patchValue({ productType: '', fabric: '' });
          this.fabrics = [];
          this.loading = false;
          return;
        }

        const selectedRecipe = baseTypes.find((item: any) => item.isDefault) || baseTypes[0];
        this.selectedRecipeId = Number(selectedRecipe.id || 0);

        this.apiService
          .getProductData({ ...this.apiContext(), product_id: productId })
          .subscribe({
            next: (pd: any) => {
              const list = pd?.result?.EcomProductlist || [];
              const productRow = Array.isArray(list) && list.length
                ? list.find((item: any) => this.toNumber(item?.pei_productid || item?.productid || item?.id) === Number(productId || 0)) || list[0]
                : null;
              const resolvedFrameUrl = this.resolveListingFrameImage(productRow);
              if (resolvedFrameUrl) {
                this.setSelectedProductFrameImage(resolvedFrameUrl);
              }
              this.selectedProductCategory = Number(
                productRow?.pi_category || this.selectedProductCategory || 0
              );
              this.selectedFabricFieldType = this.getFabricFieldTypeFromCategory(
                this.selectedProductCategory
              );
              this.syncFabricViewAvailability();
              this.materialFieldLabel = this.selectedProductCategory === 4 ? 'Slat' : 'Fabric';
              this.updateFabricVisibilityValidation();
            },
            error: () => {
              this.selectedProductCategory = 0;
              this.selectedFabricFieldType = this.getFabricFieldTypeFromCategory(0);
              this.syncFabricViewAvailability();
              this.materialFieldLabel = 'Fabric';
              this.updateFabricVisibilityValidation();
            }
          });

        this.apiService
          .getProductParameters(
            { ...this.apiContext(), product_id: productId },
            Number(selectedRecipe.id)
          )
          .subscribe({
            next: (paramData: any) => {
              const paramRoot = Array.isArray(paramData) ? paramData[0] : paramData;
              this.selectedParametersData = Array.isArray(paramRoot?.data) ? paramRoot.data : [];
              const pricingBands = this.extractPricingBandOptions(paramData);
              if (pricingBands.length) {
                const mappedProductTypes = pricingBands
                  .map((item: any) => ({
                    id: Number(item?.optionid),
                    name:
                      item?.optionname ||
                      item?.name ||
                      item?.label ||
                      item?.pricingbandname ||
                      this.pickPricingBandLabel(paramData)
                  }))
                  .filter(
                    (item: any) => Number.isFinite(item.id) && item.id > 0 && item.name
                  );
                this.productTypes = [3, 4].includes(this.selectedProductCategory)
                  ? [{ id: 0, name: 'All Product Types' }, ...mappedProductTypes]
                  : mappedProductTypes;
              } else {
                this.productTypes = [3, 4].includes(this.selectedProductCategory)
                  ? [{ id: 0, name: 'All Product Types' }]
                  : [];
              }

      const defaultProductTypeValue = [3, 4].includes(this.selectedProductCategory) ? 0 : '';
      const defaultFabricValue =
        [3, 4].includes(this.selectedProductCategory) ? this.allFabricId : '';
              this.form.patchValue(
                { productType: defaultProductTypeValue, fabric: defaultFabricValue },
                { emitEvent: false }
              );
              this.fabrics = [];
              this.rawFabricOptions = [];
              this.activeFabricParentField = null;
              if (this.form.get('unit')?.value === 'inches') {
                this.loadFractionDataForInches();
              }
              if ([3, 4, 5].includes(this.selectedProductCategory)) {
                this.loadFabricOptions();
              } else {
                this.loading = false;
                this.tryAutoSubmitInitialQuote();
                this.tryAutoSubmitAfterProductChange();
              }
            },
            error: (err: any) => {
              console.error('Error loading getProductParameters for pricing band', err);
              this.productTypes = [];
              this.form.patchValue({ productType: '', fabric: '' });
              this.fabrics = [];
              this.rawFabricOptions = [];
              this.activeFabricParentField = null;
              this.loading = false;
            }
          });
      },
      error: (err) => {
        console.error('Error loading product types', err);
        this.loading = false;
      }
    });
  }

  onProductTypeChange(): void {
    const productTypeId = Number(this.form.get('productType')?.value);
    const productId = this.form.get('product')?.value;
    if (!productId || !Number.isFinite(productTypeId)) return;
    if (![3, 4].includes(this.selectedProductCategory) && productTypeId <= 0) return;

    this.quoteRequested = false;
    this.relatedProductsList = [];
    this.quoteProductCards = [];
    this.loading = true;
    this.loadFabricOptions();
  }

  onShutterRangeChange(): void {
    if (this.selectedProductCategory !== 5) return;

    this.quoteRequested = false;
    this.relatedProductsList = [];
    this.quoteProductCards = [];

    if (!this.form.valid) {
      return;
    }

    this.onSubmit();
  }

  onSubmit(): void {
    if (!this.form.valid) return;

    this.quoteRequested = true;
    this.loading = true;

    const productId = this.form.get('product')?.value;
    const width = Number(this.form.get('width')?.value);
    const height = Number(this.form.get('height')?.value);
    const widthFraction = Number(this.form.get('widthFraction')?.value || 0);
    const heightFraction = Number(this.form.get('heightFraction')?.value || 0);
    const productTypeId = this.form.get('productType')?.value;
    const rawFabricId = this.form.get('fabric')?.value;
    const isAllFabric = `${rawFabricId}` === this.allFabricId;
    const unit = this.form.get('unit')?.value;
    const finalWidth = unit === 'inches' ? width + widthFraction : width;
    const finalHeight = unit === 'inches' ? height + heightFraction : height;
    const unitTypeId = this.getUnitTypeId(unit);

    const firstRawOption = (this.rawFabricOptions || []).find(
      (option: any) =>
        this.toNumber(option?.optionid ?? option?.id ?? option?.fieldoptionlinkid) > 0
    );
    const firstRealFabricId = this.toNumber(
      firstRawOption?.optionid ??
      firstRawOption?.id ??
      firstRawOption?.fieldoptionlinkid ??
      this.fabrics.find((f: any) => `${f?.id}` !== this.allFabricId)?.id ??
      0
    );
    const resolvedMaterialId = this.toNumber(isAllFabric ? firstRealFabricId : rawFabricId);
    const fabricIdForPrice = this.selectedProductCategory === 3 ? resolvedMaterialId : 0;
    const colorIdForPrice = this.selectedProductCategory === 4 ? resolvedMaterialId : 0;
    const relatedSelectionId =
      this.selectedProductCategory === 3 || this.selectedProductCategory === 4 || this.selectedProductCategory === 5
        ? isAllFabric
          ? 0
          : resolvedMaterialId
        : 0;

    if (this.selectedProductCategory === 2) {
      this.quoteFabrics = [];
      this.loadRelatedProductsAfterQuote(
        productId,
        Number(productTypeId || 0),
        relatedSelectionId
      );
      this.loading = false;
      return;
    }

    this.apiService
      .getPrice(
        { ...this.apiContext(), product_id: productId },
        finalWidth,
        finalHeight,
        unitTypeId,
        0,
        7,
        9,
        productTypeId || 0,
        0,
        [],
        fabricIdForPrice,
        colorIdForPrice,
        '',
        '',
        '',
        '',
        0,
        this.selectedFabricFieldType
      )
      .subscribe({
        next: (_data) => {
          this.quoteFabrics = [];
          this.loadRelatedProductsAfterQuote(
            productId,
            Number(productTypeId || 0),
            relatedSelectionId
          );
          this.loading = false;
        },
        error: (err) => {
          console.error('Error getting quote', err);
          this.loading = false;
        }
      });
  }

  private trimMapToSize<TKey, TValue>(map: Map<TKey, TValue>, maxSize: number): void {
    if (!map || map.size <= maxSize) {
      return;
    }
    while (map.size > maxSize) {
      const oldestKey = map.keys().next().value as TKey;
      map.delete(oldestKey);
    }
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
}
