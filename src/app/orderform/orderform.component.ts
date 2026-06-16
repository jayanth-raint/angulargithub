import { Component, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy, ViewChild, ElementRef, AfterViewInit, SimpleChanges, HostListener, Inject, NgZone } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../environments/environment';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MAT_SELECT_CONFIG, MatSelectModule } from '@angular/material/select';
import { MatExpansionModule } from '@angular/material/expansion';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../services/api.service';
import { ThreeService } from '../services/three.service';;
import { LoadingService } from '../services/loading.service';
import { HttpClient } from '@angular/common/http';
import Swal from 'sweetalert2';
import { FormControl } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { Subject, forkJoin, Observable, of, from } from 'rxjs';
import { switchMap, mergeMap, map, tap, catchError, takeUntil, finalize, toArray, concatMap, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { MatTabsModule } from '@angular/material/tabs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { HtmlTooltipDirective } from '../html-tooltip.directive';
import { FreesampleComponent } from "../freesample/freesample.component";
import { ConfiguratorComponent } from "../configurator/configurator.component";
import { CarouselModule } from 'ngx-owl-carousel-o';
import { RelatedproductComponent } from '../relatedproduct/relatedproduct.component';
import { MatButtonToggleChange } from '@angular/material/button-toggle';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MatIconRegistry } from '@angular/material/icon';
import * as htmlToImage from 'html-to-image';
import { NgxMatSelectSearchModule } from 'ngx-mat-select-search';
import { ProductPreloadService } from '../services/product-preload.service';


// Interfaces (kept as you had them)
// Interfaces

interface JsonDataItem {
  id: number;
  labelname: string;
  value: any;
  valueid: any;
  type: number;
  optionid: any;
  optionvalue: any[];
  issubfabric: number;
  fieldtypeid: any;
  labelnamecode: string;
  fabricorcolor: number;
  widthfraction: any;
  widthfractiontext: any;
  dropfractiontext: any;
  dropfraction: any;
  showfieldonjob: number;
  showFieldOnCustomerPortal: number;
  optionquantity: any;
  globaledit: boolean;
  numberfraction: any;
  numberfractiontext: any;
  fieldInformation: any;
  editruleoverride: any;
  ruleoverride: any;
  fieldid: number;
  mandatory: number;
  fieldlevel?: number;
  fieldname: string;
  subchild?: ProductField[];
  optiondefault: any;
  optionsvalue?: any[];

}
interface ProductDetails {
  pei_id: number;
  pei_productid: number;
  pei_prospec: string;
  recipeid: number;
  pei_ecomProductName: string;
  pi_productdescription: string;
  pi_category: string;
  pi_producttype: string;
  pi_productgroup: string;
  pi_qtyperunit: number;
  pi_deafultimage: string;
  pi_frameimage: string;
  pi_productimage: string;
  pi_backgroundimage: string;
  pi_prodbannerimage: string;
  pei_ecommercestatus: number;
  netpricecomesfrom: string;
  costpricecomesfrom: string;
  pei_ecomFreeSample: boolean;
  pei_ecomsampleprice: number;
  label: string;
  minimum_price: number;
  single_view: boolean;
}
interface ProductField {
  fieldid: number;
  fieldname: string;
  labelnamecode: string;
  fieldtypeid: number;
  showfieldonjob: number;
  showfieldecomonjob: number;
  optiondefault?: string;
  optionsvalue?: any[];
  value?: string;
  selection?: any;
  mandatory?: any;
  valueid?: string;
  optionid?: any;
  level?: number;
  valuename?: string;
  hasprice?: boolean;
  parentFieldId?: number;
  masterparentfieldid?: number;
  allparentFieldId?: string;
  field_has_sub_option?: boolean;
  optionvalue?: any[];
  subchild?: ProductField[];
  optionquantity?: any;
  fieldlevel?: number;
  id?: number;
  labelname?: string;
  type?: number;
  // extras from PHP structure
  issubfabric?: any;
  fabricorcolor?: any;
  widthfraction?: string;
  widthfractiontext?: string;
  dropfractiontext?: string;
  dropfraction?: string;
  showFieldOnCustomerPortal?: any;
  globaledit?: boolean;
  numberfraction?: any;
  numberfractiontext?: string;
  fieldInformation?: any;
  editruleoverride?: any;
  ruleoverride?: any;
  numeric_setcondition?: any;
  numeric_minvalue?: any;
  numeric_maxvalue?: any;
  optionsselectedcolumns?: any;
}

interface ProductOption {
  subdatacount: number;
  optionid: string | number;
  optionname: string;
  optionimage: string;
  optionsvalue: any;
  fieldoptionlinkid: number;
  availableForEcommerce?: number;
  pricegroups: string;
  optionid_pricegroupid: string;
  pricegroupid: string;
  optioncode?: string;
  optionquantity?: any;
  unitcost?: any;
  ecom_unitcost?: string | number | null;
  ecomprice?: string | number | null;
  ecom_price?: string | number | null;
  unit_cost?: string | number | null;
  hasprice?: any;
  forchildfieldoptionlinkid?: string;
  optionsselectedcolumns?: any;
}
interface SelectProductOption {
  optionvalue: number;
  fieldtypeid: number;
  optionqty?: number;
  fieldoptionlinkid?: number;
  fieldid?: number;
  hasprice?: any;
}

interface FractionOption {
  decimalvalue: string;
  name: string;
  id: number;
  frac_decimalvalue: string;
}

interface RuleSelectableResolution {
  controlValue: any;
  selectedOptions: ProductOption[];
}

@Component({
  selector: 'app-orderform',
  templateUrl: './orderform.component.html',
  styleUrls: ['./orderform.component.css'],
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    CommonModule,
    RouterModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatButtonToggleModule,
    MatTabsModule,
    MatButtonModule,
    MatExpansionModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    HtmlTooltipDirective,
    FreesampleComponent,
    ConfiguratorComponent,
    CarouselModule,
    RelatedproductComponent,
    NgxMatSelectSearchModule
  ],
  providers: [
    {
      provide: MAT_SELECT_CONFIG,
      useValue: {
        disableOptionCentering: true,
        overlayPanelClass: 'orderform-select-overlay-pane'
      }
    }
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderformComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('visualizerCanvas', { static: false }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  public loaderMode: 'overlay' | 'topbar' = 'overlay';
  public loaderEnabled = true;
  @ViewChild('visualizerContainer', { static: false }) private containerRef!: ElementRef<HTMLElement>;
  @ViewChild('zoomLens', { static: false }) private zoomLensRef!: ElementRef<HTMLElement>;
  @ViewChild('stickyEl', { static: false }) stickyEl!: ElementRef<HTMLElement>;
  @ViewChild('mainImg', { static: false }) private mainImgRef!: ElementRef<HTMLElement>;

  public isLooping: boolean = false;
  public patternRepeatEnabled = false;
  public patternRepeatScale = 1;
  public patternRepeatScaleInput = '1';
  isZooming = false;
  mainframe!: string;
  background_color_image_url!: string;
  private destroy$ = new Subject<void>();
  private patternRepeatChange$ = new Subject<void>();
  private readonly MAX_NESTING_LEVEL = 8;
  private resizeRaf: number | null = null;
  private mouseMoveRaf: number | null = null;
  private wheelListener?: (event: WheelEvent) => void;
  private priceGroupField?: ProductField;
  private supplierField?: ProductField;
  private qtyField?: ProductField;
  private unitField?: ProductField;
  // Form / UI state
  public productTitle: string = '';
  public accessoriesPreviewImageUrl = 'assets/no-image.jpg';
  public related_products: any[] = [];
  isLoading = false;
  public showSkeleton = false;
  private isCanvasReady = false;
  private optionsLoaded = false;
  isSubmitting = false;
  errorMessage: string | null = null;
  jsondata: JsonDataItem[] = [];
  fullscreenColorFields: ProductField[] = [];
  colorOptionsMap: Record<number, ProductOption[]> = {};
  private derivedDirty = true;
  // Product data
  showFractions = false;
  product_details_arr: Record<string, string> = {};
  product_specs = '';
  shutter_product_details :any;
  ecomproductname = '';
  product_description = '';
  unit_type_data: any[] = [];
  parameters_arr: any[] = [];
  searchCtrl: { [key: number]: FormControl } = {};
  filteredOptions: { [key: number]: any[] } = {};
  pricedata: any[] = [];
  supplierOption: any;
  priceGroupOption: any;
  unitOption: any;
  productdescription: string = "";
  accessoriesMetaDescription = '';
  pei_prospec: string = "";
  safeProductDescription: SafeHtml | '' = '';
  safePeiProspec: SafeHtml | '' = '';
  isScrolled = false;
  unittypename = "";
  hasProspecContent = false;
hasDescriptionContent = false;
  relatedframeimage:string = ""
  netpricecomesfrom = "";
  is3DOn = false;
  recipeid: number = 0;
  category: number = 0;
  costpricecomesfrom = "";
  inchfractionselected: Number = 0;
  freesample: any;
  relatedproducts: any;
  freesameple_status!: number | boolean;
  product_id!: number | string;
  freesample_price!: number | string;
  shutterdata:any;
  colorurl: string="";
  shutter_type_name:string="";
  hinge_colorurl :  string ="";
  midrails: string="";
  no_of_panels: string="";
  slatsize : string="";
  tiltrod : string="";
  siteurl = environment.site;
  readonly frameColorKey = 'framecolour';
  readonly curtainColorKey = 'curtaincolour';
  private curtainTextureOverrideUrlFor3D = '';
  selected_img_option:number = 0;
  selected_frame_option:number = 0;
  selected_curtain_option:number = 0;
  selected_color_option: any = null;
  selected_framecolor_option: any = null;
  selected_curtaincolor_option: any = null;
  selected_list_data:any = {};
  private accessorySelectionOrderByField: Record<number, any[]> = {};
  shutter_selected_img_options:any={};
  list_value:string = "list";
  shutter_color_list_value:string="list";
  shutter_hinge_color_list_value:string="list";
  hinge_color_field_names:any[] = ['hingecolors','hingecolour','hingecolours'];
  color_field_names:any[] = ['colours','colour','color'];
  enableSelectSearch: boolean = true;
  autoSelectOptionOnQuantityChange: boolean = true;
  //disable auto-selecting options when quantity changes if user has manually selected an option (to avoid disrupting their selection)
  singleSelectQuantityUsesLastChangedOption: boolean = true;
  show_option_qty:boolean = false;
  showOptionPrices: boolean = true;
  showOrderQtyButton: boolean = false;
  showDimensionsToggle: boolean = false;
  dimensionMode: 'on' | 'off' = 'on'; 
  isFullscreen: boolean = false;
  isFullscreenMobile: boolean = false;
  private isBackgroundSelectedInCarousel = false;
  private isBackgroundZoomEnabled = false;
  public enableFrameThumbnails = true;
  public fullCanvasZoomFactor =1;
  private previousZoomFactor: number | null = null;
  private readonly frameHiddenProductIds = new Set<number>([4, 5]);
  
  private hasInitializedDefaultVisualizerMode = false;
  private prevIs3DOn: boolean = false;
  private viewInitialized = false;
  private pendingVisualizerProductName: string | null = null;
  private pendingAccessoriesPreviewUpdate = false;
  private pendingQuickQuoteMeasurements:
    | { unit: string; width: number; drop: number }
    | null = null;

  private updateShowDimensionsToggle(): void {
    try {
      // Show the toggle whenever either dimension has a value OR user turned dimensions on
      this.showDimensionsToggle = (this.dimensionMode === 'on') || (this.width > 0 || this.drop > 0);
      this.cd.markForCheck();
    } catch { /* ignore */ }
  }

  private updateSkeletonState(): void {
    this.showSkeleton = !this.optionsLoaded;
    this.cd.markForCheck();
  }

  private markCanvasReady(): void {
    if (this.isCanvasReady) return;
    this.isCanvasReady = true;
    this.updateSkeletonState();
  }

  private resolveCartProductId(params?: any): string {
    const candidates = [
      this.route.snapshot.params['cart_productid'],
      params?.cart_productid,
      this.route.snapshot.queryParams['cart_productid'],
      this.routeParams?.cart_productid,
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

  private captureQuickQuoteMeasurementParams(params?: any): void {
    const unit = String(params?.unit || '').trim().toLowerCase();
    const width = Number(params?.width);
    const drop = Number(params?.drop);

    if (!unit || !Number.isFinite(width) || width <= 0 || !Number.isFinite(drop) || drop <= 0) {
      this.pendingQuickQuoteMeasurements = null;
      return;
    }

    this.pendingQuickQuoteMeasurements = {
      unit,
      width,
      drop
    };
  }

  private resolveRequestedUnitType(unit: string): number {
    const normalized = String(unit || '').trim().toLowerCase();
    if (!normalized) {
      return 0;
    }

    if (normalized === 'inches' || normalized === 'inch' || normalized === 'in') {
      return 4;
    }
    if (normalized === 'cm') {
      return 1;
    }
    if (normalized === 'mm') {
      return 2;
    }

    const matchedOption = (this.unitOption || []).find((option: any) =>
      String(option?.optionname || '').trim().toLowerCase() === normalized
    );
    return Number(matchedOption?.optionid || 0);
  }

  private findClosestFractionValue(decimalPart: number): number {
    const target = Math.max(0, decimalPart || 0);
    const options = Array.isArray(this.inchfraction_array) ? this.inchfraction_array : [];
    if (!options.length || target <= 0) {
      return 0;
    }

    const closest = options.reduce((best: any, current: any) => {
      const bestValue = Number(best?.decimalvalue ?? best ?? 0);
      const currentValue = Number(current?.decimalvalue ?? 0);
      return Math.abs(currentValue - target) < Math.abs(bestValue - target) ? current : best;
    }, options[0]);

    return Number(closest?.decimalvalue ?? 0) || 0;
  }

  private applyPendingQuickQuoteMeasurementsToForm(): void {
    const pending = this.pendingQuickQuoteMeasurements;
    if (!pending || !this.orderForm || !this.widthField || !this.dropField) {
      return;
    }

    const widthControl = this.orderForm.get(`field_${this.widthField.fieldid}`);
    const dropControl = this.orderForm.get(`field_${this.dropField.fieldid}`);
    if (!widthControl || !dropControl) {
      return;
    }

    let widthValue = pending.width;
    let dropValue = pending.drop;
    let widthFractionValue = 0;
    let dropFractionValue = 0;

    if (this.unittype === 4) {
      const widthWhole = Math.floor(widthValue);
      const dropWhole = Math.floor(dropValue);
      widthFractionValue = this.findClosestFractionValue(widthValue - widthWhole);
      dropFractionValue = this.findClosestFractionValue(dropValue - dropWhole);
      widthValue = widthWhole;
      dropValue = dropWhole;
    }

    widthControl.setValue(widthValue, { emitEvent: false });
    dropControl.setValue(dropValue, { emitEvent: false });
    this.orderForm.get('widthfraction')?.setValue(widthFractionValue, { emitEvent: false });
    this.orderForm.get('dropfraction')?.setValue(dropFractionValue, { emitEvent: false });

    this.handleWidthChange(this.routeParams, this.widthField, widthValue);
    this.handleDropChange(this.routeParams, this.dropField, dropValue);
    this.previousFormValue = { ...this.orderForm.getRawValue() };
    this.priceUpdate.next();
    this.updateAccordionData();
    this.get_freesample();
    this.pendingQuickQuoteMeasurements = null;
  }

  private applyPendingQuickQuoteMeasurements(): void {
    const pending = this.pendingQuickQuoteMeasurements;
    if (!pending || !this.unitField || !this.orderForm) {
      return;
    }

    const requestedUnitType = this.resolveRequestedUnitType(pending.unit);
    const unitControl = this.orderForm.get(`field_${this.unitField.fieldid}`);

    if (requestedUnitType > 0 && unitControl && requestedUnitType !== this.unittype) {
      unitControl.setValue(requestedUnitType);
      return;
    }

    this.applyPendingQuickQuoteMeasurementsToForm();
  }

  get_freesample() {
    this.freesample = {
      "status": this?.freesameple_status,
      "cart_productid": this.resolveCartProductId(),
      "product_id": this.product_id,
      "type": "free_sample",
      "free_sample_price": this?.freesample_price,
      "form_data": this?.orderitemdata(false, true),
      "cartproductName": this?.buildProductTitle(this.ecomproductname, this.fabricname, this.colorname),
      "priceData": this?.pricedata,
      "vatpercentage": this?.vatpercentage ?? "",
      "vatname": this?.vatname ?? "",
      "api_url": this?.routeParams?.site,
      "current_url": window?.location.href,
      "productname": this?.productname,
      "catagory_id": this?.fabricFieldType,
      "color_id": this.colorid,
      "fabric_id": this.fabricid,
      "pei_ecomImage": this.background_color_image_url,
      "currencySymbol": this.currencySymbol
    }
  }
  get_relatedproduct_data() {
    this.hide_frame = !this.shouldShowRelatedProductFrame();
    this.relatedproducts = {
      fabricid: this.fabricid,            
      colorid: this.colorid || 0,         
      routeParams: this.routeParams,      
      fabricFieldType: this.fabricFieldType,  
      siteurl: this.siteurl,
      relatedframeimage:this.relatedframeimage,
      showframe: !this.hide_frame,
      currencySymbol:this.currencySymbol,         
      product_id: this.product_id,
      ecomproductname:this.ecomproductname        
    };
  }
  inchfraction_array: FractionOption[] = [
    {
      "name": "1/32",
      "id": 1,
      "decimalvalue": "0.03125",
      "frac_decimalvalue": "0.03125"
    },
    {
      "name": "1/16",
      "id": 2,
      "decimalvalue": "0.0625",
      "frac_decimalvalue": "0.0625"
    },
    {
      "name": "3/32",
      "id": 3,
      "decimalvalue": "0.09375",
      "frac_decimalvalue": "0.09375"
    },
    {
      "name": "1/8",
      "id": 4,
      "decimalvalue": "0.125",
      "frac_decimalvalue": "0.125"
    },
    {
      "name": "5/32",
      "id": 5,
      "decimalvalue": "0.15625",
      "frac_decimalvalue": "0.15625"
    },
    {
      "name": "3/16",
      "id": 6,
      "decimalvalue": "0.1875",
      "frac_decimalvalue": "0.1875"
    }

  ];
  color_arr: Record<string, any> = {};
  min_width: number | null = null;
  max_width: number | null = null;
  min_drop: number | null = null;
  max_drop: number | null = null;
  width = 0;
  drop = 0;
  vatpercentage = 0;
  vatname = "";
  widthField: any = 0;
  dropField: any = 0;
  fabricFieldType: any = 0;
  fabricLabelName: any = "";
  colorLabelName: any = "";
  FrameLabelName: any = "";
  CurtainLabelName: any = "";
  ecomsampleprice = 0;
  ecomFreeSample = '0';
  delivery_duration = '';
  visualizertagline = '';
  productname = '';
  product_list_page_link = '';
  fabricname = '';
  colorname = '';
  frame_default_url = "";
  private defaultBackgroundVisualizerImage = "";
  hide_frame = false;
  product_img_array: any[] = [];
  product_deafultimage: Record<string, any> = {};
  fabric_linked_color_data: Record<string, any> = {};
  productlisting_frame_url = '';
  sample_img_frame_url = '';
  v4_product_visualizer_page = '';
  fieldscategoryname = '';
  productslug = '';
  iconname= "roller-blinds";
  fabricid:any = 0;
  colorid:any = 0;
  matmapid = 0;
  rulescount = 0;
  formulacount = 0;
  pricegroup_id = 0;
  supplier_id: number | null = null;
  currencySymbol: string = '£';
  public isMobile = false;
  public skeletonRows = Array.from({ length: 6 }, (_, i) => i);
  // Form controls
  orderForm: FormGroup;
  previousFormValue: any;
  apiUrl = '';
  img_file_path_url = '';
  imgpath = environment.apiUrl+'/api/public/storage/attachments/'+environment.apiName+'/material/colour/';
  frame_path = environment.apiUrl +'/api/public/storage/';
  parameters_data: ProductField[] = [];
  option_data: Record<number, ProductOption[]> = {};
  selected_option_data: SelectProductOption[] = [];
  optionQuantityValues: Record<string, number> = {};
  accordionData: { label: string, value: any }[] = [];
  routeParams: any;
  listingReturnUrl: string = '';
  unittype: number = 1;
  pricegroup: string = "";
  show_image_icons = false;
  has3DModel = false;
  currentVisualizerType: 'rollerblinds' | 'rollershades' | 'venetian' | 'vertical' | 'wood' | 'daynight' | 'zebrashades' | 'trippleshade' | 'roman' | 'generic' | null = null;
  show3DViewPopup = false;
  private hasShown3DViewPopup = false;
  private threeDViewPopupTimer: ReturnType<typeof setTimeout> | null = null;
  chosenAccessoriesFieldId:number = 0;
  chosenAccessoriesOptionId:string = "";
  public grossPrice: string | null = null;
  public isCalculatingPrice = true;
  grossPricenum: number = 0;
  private priceUpdate = new Subject<void>();
  private rulesorderitem: any[] = [];
  public showFramesInMobile = false;
  customOptions: any = {
      loop: false,
      mouseDrag: true,
      touchDrag: true,
      autoWidth: false,
      pullDrag: true,
      dots: false,
      navSpeed: 700,
      navText: ['<', '>'],
      nav: false,
      // Explicit sizing so Owl doesn't split stage into 3 equal widths that look like autoWidth
      items: 5,
      responsive: {
        0: { items: 2 },
        480: { items: 3 },
        768: { items: 4 },
        1024: { items: 5 }
      }
    };
  constructor(
    private apiService: ApiService,
    private productPreloadService: ProductPreloadService,
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private cd: ChangeDetectorRef,
    private threeService: ThreeService,
    private http: HttpClient,
    @Inject(LoadingService) public loading: LoadingService,
    private matIconRegistry: MatIconRegistry,
    private sanitizer: DomSanitizer,
    private ngZone: NgZone
  ) {
    // initial minimal group; will be replaced in initializeFormControls
    this.orderForm = this.fb.group({
      unit: ['', Validators.required],
      widthfraction: [''],
      dropfraction: [''],
      qty: [1, [Validators.required, Validators.min(1)]]
    });
    this.previousFormValue = this.orderForm.value;
    this.updateProductTitle();
  }

  // Composed frame thumbnails cache for frame cards
  private composedFrameThumbsMap: Record<string, string> = {};
  private composingFrameKeys = new Set<string>();

  ngOnInit(): void {
    this.updateIsMobile();
    this.registerProductIcon();
    // Expose loader mode for template conditions
    this.loaderMode = environment.loaderMode;
    this.loaderEnabled = environment.loaderEnabled;
    this.patternRepeatChange$
      .pipe(debounceTime(200), takeUntil(this.destroy$))
      .subscribe(() => {
        this.threeService.setPatternRepeatEnabled(this.patternRepeatEnabled);
        this.threeService.setPatternRepeatScale(this.patternRepeatScale);

        const threeTextureUrl = this.getActiveThreeTextureUrl();
        if (this.is3DOn && threeTextureUrl) {
          this.threeService.updateTextures(threeTextureUrl);
        } else if (!this.is3DOn) {
          this.update2DTexturesForSelection();
        }
        this.cd.markForCheck();
      });
    const queryParams = this.route.snapshot.queryParams;
    const currentNavigation = this.router.getCurrentNavigation();
    const navigationState = currentNavigation?.extras?.state;
    const backLinkFromState = navigationState?.['listingReturnUrl'] || history.state?.listingReturnUrl;
    if (typeof backLinkFromState === 'string' && backLinkFromState.trim()) {
      this.listingReturnUrl = backLinkFromState.trim();
    }
    // Check if running on localhost
    const isLocalhost = window.location.hostname === 'localhost';
    const pathParams = this.route.snapshot.params;

    if (pathParams && pathParams['product_id']) {
      // WordPress path-based integration
      this.img_file_path_url = environment.apiUrl + '/api/public/';
      this.route.params.pipe(
        takeUntil(this.destroy$)
      ).subscribe(paramsFromRoute => {
        const liveQueryParams = this.route.snapshot.queryParams || {};
        const params = {
          ...liveQueryParams,
          ...paramsFromRoute,
          cart_productid: this.resolveCartProductId({ ...liveQueryParams, ...paramsFromRoute }),
          api_url: environment.apiUrl,
          api_key: environment.apiKey,
          api_name: environment.apiName,
          site: environment.site
        };
        this.fetchInitialData(params);
      });
    } else if (isLocalhost) {
      this.img_file_path_url = environment.apiUrl + '/api/public/';
      this.route.queryParams.pipe(
        takeUntil(this.destroy$)
      ).subscribe(queryParams => {
        const params = {
          ...queryParams,
          cart_productid: this.resolveCartProductId(queryParams),
          api_url: environment.apiUrl,
          api_key: environment.apiKey,
          api_name: environment.apiName,
          site: environment.site
        };
        this.fetchInitialData(params);
      });


    }
    // Price updates remain the same
    this.priceUpdate.pipe(
      debounceTime(500),
      tap(() => {
        this.grossPrice = null;
        this.cd.markForCheck();
        this.rulesorderitem = this.orderitemdata(true);
      }),
      switchMap(() => this.getPrice()),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      if (res && res.fullpriceobject) {
        this.isCalculatingPrice = true;
        const priceData = this.applyAccessoryOrderQuantityToGrossPrice(res.fullpriceobject);
        const { grossprice } = priceData;
        this.pricedata = priceData;
        this.grossPrice = `${this.currencySymbol}${Number(grossprice).toFixed(2)}`;
        this.grossPricenum = Number(grossprice);
      } else {
        this.isCalculatingPrice = false;
        this.grossPrice = null;
        this.pricedata = [];
        this.grossPricenum = 0;
      }
      this.cd.markForCheck();
    });
    this.get_freesample();
  }

  private getPriceCalculationOrderItemQuantity(): number {
    return Number(this.category) === 2 ? 1 : this.getSubmittedOrderItemQuantity();
  }

  private getRulesOptionData(): SelectProductOption[] {
    if (Number(this.category) !== 2) {
      return this.selected_option_data;
    }

    return this.selected_option_data.map(option => ({
      ...option,
      optionqty: 1
    }));
  }

  private applyAccessoryOrderQuantityToGrossPrice(fullPriceObject: any): any {
    if (Number(this.category) !== 2 || !fullPriceObject || typeof fullPriceObject !== 'object') {
      return fullPriceObject;
    }

    const orderQty = this.getSubmittedOrderItemQuantity();
    const adjusted = { ...fullPriceObject, orderitemqty: orderQty };
    const grossPrice = Number(
      typeof fullPriceObject.grossprice === 'string'
        ? fullPriceObject.grossprice.replace(/,/g, '')
        : fullPriceObject.grossprice
    );

    if (Number.isFinite(grossPrice)) {
      const totalGrossPrice = grossPrice * orderQty;
      adjusted.grossprice = typeof fullPriceObject.grossprice === 'string'
        ? totalGrossPrice.toFixed(2)
        : totalGrossPrice;
    }

    return adjusted;
  }

  ngOnDestroy(): void {
    this.clear3DViewPopupTimer();
    this.destroy$.next();
    this.destroy$.complete();
    this.patternRepeatChange$.complete();
    if (this.resizeRaf !== null) {
      cancelAnimationFrame(this.resizeRaf);
      this.resizeRaf = null;
    }
    if (this.mouseMoveRaf !== null) {
      cancelAnimationFrame(this.mouseMoveRaf);
      this.mouseMoveRaf = null;
    }
    if (this.wheelListener && this.containerRef?.nativeElement) {
      this.containerRef.nativeElement.removeEventListener('wheel', this.wheelListener);
    }
  }

  ngAfterViewInit(): void {
    this.viewInitialized = true;
    this.tryRunPendingVisualizerSetup();
    // Initialization is handled by setupVisualizer() which is called after data fetch.
    // We also need to ensure the animation loop in three.service is started.
    // A better place for this might be after the first textures are loaded.
    this.ngZone.runOutsideAngular(() => {
      const el = this.containerRef?.nativeElement;
      if (!el) return;
      const handler = (event: WheelEvent) => this.onMouseWheel(event);
      // Passive false so preventDefault stops outer page scroll when zooming in the hole
      el.addEventListener('wheel', handler, { passive: false });
      this.wheelListener = handler;
    });
  }
  
  onAnimate() {
    this.threeService.toggleAnimate();
    this.registerProductIcon();
  }
  get isAnimateOpen(): boolean {
    return this.threeService.isAnimateOpen;
  }
  get hideAnimation(): boolean{
    return this.threeService.hideAnimation;
  }
  onStopAnimate(): void {
    this.threeService.stopAll();
  }
  onLoopAnimate(): void {
   this.threeService.loopAnimate();
  }
  
  public onToggleLoopAnimate(): void {

  if (this.isLooping) {
    this.threeService.stopAll();
    this.isLooping = false;
  } else {
    this.threeService.loopAnimate();
    this.isLooping = true;
  }
}
  private tryRunPendingVisualizerSetup(): void {
    if (!this.viewInitialized || !this.pendingVisualizerProductName) {
      return;
    }
    if (!this.canvasRef || !this.containerRef) {
      return;
    }

    const productname = this.pendingVisualizerProductName;
    this.pendingVisualizerProductName = null;
    this.setupVisualizer(productname);
    if (this.pendingAccessoriesPreviewUpdate) {
      this.pendingAccessoriesPreviewUpdate = false;
      setTimeout(() => this.updateAccessoriesPreviewImage(), 0);
    }
  }

  private setupVisualizer(productname: string): void {

    if (!this.canvasRef || !this.containerRef) {
      this.pendingVisualizerProductName = productname;
      return;
    }
    const finalizeSetup = () => {
      this.ngZone.runOutsideAngular(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            this.ngZone.run(() => this.markCanvasReady());
          });
        });
      });
      setTimeout(() => this.onWindowResize(), 0);
    };

    const modelInfo = this.resolveModelInfoFromAvailableNames(productname);
    this.currentVisualizerType = modelInfo?.type || null;
    if (this.shouldHideVisualizerModesForCurrentProduct) {
      this.is3DOn = false;
    }
    this.has3DModel = !!modelInfo;

    this.show_image_icons = this.has3DModel && this.category !== 2 && !this.shouldHideVisualizerModesForCurrentProduct;

    if (!this.hasInitializedDefaultVisualizerMode) {
      this.is3DOn = this.has3DModel && !this.shouldHideVisualizerModesForCurrentProduct;
      this.hasInitializedDefaultVisualizerMode = true;
    }

    this.maybeShow3DViewPopup();


    if (this.is3DOn && this.has3DModel && modelInfo) {
      this.threeService.initialize(this.canvasRef, this.containerRef.nativeElement);
      this.applyPatternRepeatSettings();
      this.threeService.loadGltfModel(
        modelInfo.url,
        modelInfo.type,
        () => this.disable3DForMissingModel()
      );

      // Seed dimension overlays and respect current toggle (no auto-on/off)
      this.threeService.setDimensions(this.width, this.drop);
      this.threeService.setUnitLabel(this.getUnitLabel());
      this.updateShowDimensionsToggle();
      this.threeService.enableDimensions(this.dimensionMode === 'on');

    } else if (this.has3DModel && modelInfo) {
      this.setup2DVisualizer();
    } else {
      this.disable3DForMissingModel();
    }
    finalizeSetup();
  }

  private setup2DVisualizer(): void {
    this.threeService.initialize2d(this.canvasRef, this.containerRef.nativeElement);
    this.threeService.setBlindType(this.currentVisualizerType);
    this.applyPatternRepeatSettings();
    this.update2DTexturesForSelection();
    if (this.pendingAccessoriesPreviewUpdate) {
      this.pendingAccessoriesPreviewUpdate = false;
      setTimeout(() => this.updateAccessoriesPreviewImage(), 0);
    }
    this.ngZone.runOutsideAngular(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.ngZone.run(() => this.markCanvasReady());
        });
      });
    });
  }

  private disable3DForMissingModel(): void {
    this.is3DOn = false;
    this.has3DModel = false;
    this.currentVisualizerType = null;
    this.show_image_icons = false;
    this.show3DViewPopup = false;
    this.clear3DViewPopupTimer();
    this.setup2DVisualizer();
    this.cd.markForCheck();
    setTimeout(() => this.onWindowResize(), 0);
  }

  get shouldHideVisualizerModesForCurrentProduct(): boolean {
    const productNames = [
      this.productname,
      this.ecomproductname,
      this.productslug
    ]
      .map(name => String(name || '').toLowerCase().trim())
      .filter(name => name.length > 0);

    return this.currentVisualizerType === 'trippleshade'
      || productNames.some(name => name.includes('smart curtain') || name.includes('smart curtains'));
  }

  get shouldHideFrameForCurrentProduct(): boolean {
    const currentProductId = Number(
      this.route.snapshot.params['product_id']
      || this.routeParams?.product_id
      || this.product_id
      || 0
    );
    return this.frameHiddenProductIds.has(currentProductId);
  }

  private get shouldUseBackgroundOnlyPreview(): boolean {
    return this.isBackgroundSelectedInCarousel || this.shouldHideFrameForCurrentProduct;
  }

  private get hasBackgroundOnlyPreviewImage(): boolean {
    return this.shouldUseBackgroundOnlyPreview && !!this.background_color_image_url;
  }

  private get current2DPreviewImageUrl(): string {
    if (this.shouldHideFrameForCurrentProduct) {
      return this.background_color_image_url || '';
    }
    if (this.isBackgroundSelectedInCarousel) {
      return this.background_color_image_url || '';
    }
    return this.mainframe || this.background_color_image_url || '';
  }

  private resolveModelInfoFromAvailableNames(productname: string): { url: string; type: 'rollerblinds' | 'rollershades' | 'venetian' | 'vertical' | 'wood' | 'daynight' | 'zebrashades' | 'trippleshade' | 'roman' | 'generic' } | null {
    const candidates = [productname, this.productname, this.ecomproductname, this.productslug]
      .map(name => String(name || '').trim())
      .filter(name => name.length > 0);

    for (const candidate of candidates) {
      const resolved = this.resolveModelInfo(candidate);
      if (resolved) {
        return resolved;
      }
    }

    return null;
  }

  private resolveModelInfo(productname: string): { url: string; type: 'rollerblinds' | 'rollershades' | 'venetian' | 'vertical' | 'wood' | 'daynight' | 'zebrashades' | 'trippleshade' | 'roman' | 'generic' } | null {
    const name = (productname || '').toLowerCase();
    if (name.includes('perfect fit roller') || name.includes('perfect-fit roller')) {
      return { url: 'assets/perfectfitroller.glb', type: 'rollerblinds' };
    }
    if (name.includes('roller blinds') || name.includes('roller blind')) {
      return { url: 'assets/rollerblinds.glb', type: 'rollerblinds' };
    }
    if (name.includes('roller shades') || name.includes('roller shades')) {
      return { url: 'assets/rollershades.glb', type: 'rollershades' };
    }
    if (name.includes('venetian') || name.includes('fauxwood')) {
      return { url: 'assets/venetianblinds.glb', type: 'venetian' };
    }
    if (name.includes('vertical')) {
      return { url: 'assets/verticalblinds.glb', type: 'vertical' };
    }
    if (name.includes('wood') || name.includes('wooden')) {
      return { url: 'assets/woodenblinds.glb', type: 'wood' };
    }
    if (name.includes('day and night') || name.includes('day & night') || name.includes('daynight')) {
      return { url: 'assets/daynight.glb', type: 'daynight' };
    }
    if (name.includes('zebra shade') || name.includes('zebra shades')) {
      return { url: 'assets/zebrashades.glb', type: 'zebrashades' };
    }
    if (name.includes('tripple shade') || name.includes('tripple shades')) {
      return { url: 'assets/trippleshade.glb', type: 'trippleshade' };
    }
    if (name.includes('roman') || name.includes('roman blind') || name.includes('roman blinds')) {
      return { url: 'assets/romanblinds.glb', type: 'roman' };
    }
    if (name.includes('door')) {
      return { url: 'assets/rollerdoor.glb', type: 'generic' };
    }
    return null;
  }

  toggle3D() {
    if (this.shouldHideVisualizerModesForCurrentProduct) {
      this.is3DOn = false;
      return;
    }
    if (!this.has3DModel) {
      this.is3DOn = false;
      return;
    }
    // In fullscreen, enforce 3D mode and ignore 2D toggle
    if (this.isFullscreen) {
      if (!this.is3DOn) {
        this.is3DOn = true;
        this.setupVisualizer(this.productname);
        const threeTextureUrl = this.getActiveThreeTextureUrl();
        if (threeTextureUrl) {
          this.threeService.updateTextures(threeTextureUrl);
        }
      }
      return;
    }
    this.is3DOn = !this.is3DOn;
    if (this.is3DOn) {
      this.dismiss3DViewPopup();
    }
    this.setupVisualizer(this.productname);
    const threeTextureUrl = this.getActiveThreeTextureUrl();
    if (this.is3DOn && threeTextureUrl) {
      this.threeService.updateTextures(threeTextureUrl);
    }
     this.registerProductIcon();
    if (this.is3DOn) {
      if (this.mainImgRef?.nativeElement) {
        this.mainImgRef.nativeElement.style.removeProperty('height');
      }
    } else {
      this.update2DContainerHeightFromFrame();
    }
    setTimeout(() => this.onWindowResize(), 0);
  }

  get canShowVisualizerViewToggle(): boolean {
    return this.show_image_icons && this.has3DModel;
  }

  dismiss3DViewPopup(): void {
    this.show3DViewPopup = false;
    this.hasShown3DViewPopup = true;
    this.clear3DViewPopupTimer();
  }

  private maybeShow3DViewPopup(): void {
    if (
      this.hasShown3DViewPopup ||
      !this.show_image_icons ||
      !this.has3DModel ||
      this.is3DOn ||
      this.isFullscreen
    ) {
      return;
    }

    this.clear3DViewPopupTimer();
    this.threeDViewPopupTimer = setTimeout(() => {
      this.show3DViewPopup = true;
      this.hasShown3DViewPopup = true;
      this.cd.markForCheck();
      this.threeDViewPopupTimer = null;
    }, 500);
  }

  private clear3DViewPopupTimer(): void {
    if (this.threeDViewPopupTimer) {
      clearTimeout(this.threeDViewPopupTimer);
      this.threeDViewPopupTimer = null;
    }
  }

  onPatternRepeatToggle(): void {
    this.patternRepeatEnabled = !this.patternRepeatEnabled;
    this.applyPatternRepeatSettings();
    this.cd.markForCheck();
  }

  onPatternRepeatScaleChange(event: any): void {
    const rawStr = `${event?.target?.value ?? event ?? ''}`;
    if (!rawStr) {
      this.patternRepeatScale = 1;
      this.patternRepeatScaleInput = '';
      this.patternRepeatEnabled = true;
      this.applyPatternRepeatSettings();
      this.cd.markForCheck();
      return;
    }

    const parsed = parseFloat(rawStr);
    const value = Number.isFinite(parsed) ? Math.max(1, parsed) : 1;
    this.patternRepeatScale = value;
    this.patternRepeatScaleInput = `${value}`;
    this.patternRepeatEnabled = true;
    this.applyPatternRepeatSettings();
    this.cd.markForCheck();
  }

  setPatternRepeatScale(value: number): void {
    const next = !value || value <= 0 ? 1 : Math.max(1, value);
    this.patternRepeatScale = next;
    this.patternRepeatScaleInput = `${next}`;
    this.patternRepeatEnabled = true;
    this.applyPatternRepeatSettings();
    this.cd.markForCheck();
  }

  private applyPatternRepeatSettings(): void {
    this.patternRepeatChange$.next();
  }
  
  private isNativeFullscreen(): boolean {
    const d: any = document as any;
    return !!(document.fullscreenElement || d.webkitFullscreenElement || d.msFullscreenElement);
  }

  toggleFullscreen(): void {
    const entering = !this.isNativeFullscreen();
    const wrapper = this.containerRef?.nativeElement || document.getElementById('configurator-root');
    if (entering) {
      this.prevIs3DOn = this.is3DOn;
      if (!this.is3DOn) {
        this.is3DOn = true;
        this.setupVisualizer(this.productname);
        const threeTextureUrl = this.getActiveThreeTextureUrl();
        if (threeTextureUrl) {
          this.threeService.updateTextures(threeTextureUrl);
        }
      }
      const el: any = wrapper;
      if (el && el.requestFullscreen) el.requestFullscreen();
      else if (el && el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else if (el && el.msRequestFullscreen) el.msRequestFullscreen();
    } else {
      const d: any = document as any;
      if (document.exitFullscreen) document.exitFullscreen();
      else if (d.webkitExitFullscreen) d.webkitExitFullscreen();
      else if (d.msExitFullscreen) d.msExitFullscreen();
      // will sync in fullscreenchange listener
    }
    setTimeout(() => this.onWindowResize(), 0);
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.isFullscreen = this.isNativeFullscreen();
    this.isFullscreenMobile = window.matchMedia('(max-width: 768px)').matches;
    if (this.isFullscreen) {
      this.refreshFullscreenTexture();
    }
    if (!this.isFullscreen) {
      if (this.prevIs3DOn !== this.is3DOn) {
        this.is3DOn = this.prevIs3DOn;
        this.setupVisualizer(this.productname);
      }
    }
    setTimeout(() => this.onWindowResize(), 0);
  }
  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.resizeRaf !== null) return;
    this.resizeRaf = this.ngZone.runOutsideAngular(() =>
      requestAnimationFrame(() => {
        this.resizeRaf = null;
        this.ngZone.run(() => this.performResize());
      })
    ) as any;
  }

  private performResize(): void {
    this.updateIsMobile();
    if (this.containerRef) {
      this.threeService.onResize(this.containerRef.nativeElement);
    }
    if (!this.is3DOn) {
      this.update2DContainerHeightFromFrame();
    }
  }

  private updateIsMobile(): void {
    try {
      this.isMobile = window.innerWidth < 768;
    } catch {
      this.isMobile = false;
    }
  }

  private normalizeFieldName(name?: string): string {
    return (name || '').replace(/\s+/g, '').toLowerCase();
  }

  private toRouteNumber(value: any): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  private getAccessoriesRouteOptionValue(): number | string | '' {
    const rawValue = String(this.chosenAccessoriesOptionId || '').trim();
    if (!rawValue) {
      return '';
    }

    const numericValue = Number(rawValue);
    return Number.isFinite(numericValue) ? numericValue : rawValue;
  }

  private getAccessoriesRouteOptionQuantity(): number {
    const qty = Number(this.routeParams?.optionqty ?? this.route.snapshot.queryParams?.['optionqty']);
    return Math.max(Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1, 1);
  }

  private getSubmittedOrderItemQuantity(): number {
    return this.getMainQuantity();
  }

  useAccessoryDetailLayout(): boolean {
    return Number(this.category) === 2 &&
      String(this.routeParams?.fabric || '').trim().toLowerCase() !== 'single_view';
  }

  private initializeAccessoriesRouteSelections(params: any): void {
    const isAccessoriesRoute = Number(this.category) === 2 &&
      String(params?.fabric || '').trim().toLowerCase() !== 'single_view';

    if (!isAccessoriesRoute) {
      this.chosenAccessoriesFieldId = 0;
      this.chosenAccessoriesOptionId = '';
      return;
    }

    this.chosenAccessoriesFieldId = this.toRouteNumber(params?.fabric_id);
    this.chosenAccessoriesOptionId = String(params?.pricing_group || '').trim();
  }

  private isAccessoriesRouteDrivenSelection(field: ProductField | null | undefined): boolean {
    if (!field) {
      return false;
    }

    return (
      Number(this.category) === 2 &&
      String(this.routeParams?.fabric || '').trim().toLowerCase() !== 'single_view' &&
      this.chosenAccessoriesFieldId > 0 &&
      Number(field.fieldid) === this.chosenAccessoriesFieldId &&
      String(this.chosenAccessoriesOptionId || '').trim().length > 0
    );
  }

  private resolveFieldLevel(field: ProductField | null | undefined, fallback = 1): number {
    const levels = [field?.level, field?.fieldlevel]
      .map(level => Number(level))
      .filter(level => Number.isFinite(level) && level > 0);

    return levels.length ? Math.max(...levels) : fallback;
  }

  private isMaterialCurtainColorField(field: ProductField | null | undefined): boolean {
    const level = this.resolveFieldLevel(field);
    return this.normalizeFieldName(field?.fieldname) === this.curtainColorKey &&
      (Number(field?.fieldtypeid) === 20 || (Number(field?.fieldtypeid) === 5 && level === 2));
  }

  private isRouteDrivenMaterialColorField(field: ProductField | null | undefined): boolean {
    const level = this.resolveFieldLevel(field);
    return Number(field?.fieldtypeid) === 20 ||
      ((Number(field?.fieldtypeid) === 5 || Number(field?.fieldtypeid) === 21) && level === 2);
  }

  private isRouteDrivenMaterialField(field: ProductField | null | undefined): boolean {
    const level = this.resolveFieldLevel(field);
    return (Number(field?.fieldtypeid) === 5 || Number(field?.fieldtypeid) === 21) && level === 1;
  }

  private getInitialOptionValueForField(field: ProductField | null | undefined, params: any): any {
    if (!field) {
      return '';
    }

    if (this.isAccessoriesRouteDrivenSelection(field)) {
      return this.getAccessoriesRouteOptionValue();
    }

    if (this.isShutterColorSelectionField(field) || this.isRouteDrivenMaterialColorField(field)) {
      return +params.color_id || '';
    }

    if (field.fieldtypeid === 3 && field.selection == 1) {
      return field.optiondefault
        ? field.optiondefault.toString().split(',').filter((val: string) => val !== '').map(Number)
        : [];
    }

    if (this.isRouteDrivenMaterialField(field)) {
      return +params.fabric_id || '';
    }

    return (field.optiondefault !== undefined && field.optiondefault !== null && field.optiondefault !== '')
      ? Number(field.optiondefault)
      : '';
  }

  private getActiveThreeTextureUrl(fallbackUrl: string = ''): string {
    return String(this.curtainTextureOverrideUrlFor3D || '').trim() ||
      String(fallbackUrl || '').trim() ||
      String(this.background_color_image_url || '').trim();
  }

  private resolveOptionImageUrl(option?: ProductOption | null | undefined): string {
    const optionImage = String(option?.optionimage || '').trim();
    return optionImage ? `${this.apiUrl}/api/public${optionImage}` : '';
  }

  getOptionDisplayImageUrl(_field: ProductField | null | undefined, option?: ProductOption | null | undefined): string {
    if (!option) {
      return '';
    }

    return this.resolveOptionImageUrl(option);
  }

  private getSelectedOptionForField(field: ProductField | null | undefined): ProductOption | null {
    if (!field) {
      return null;
    }

    const options = this.option_data[field.fieldid] || field.optionsvalue || [];
    if (!Array.isArray(options) || options.length === 0) {
      return null;
    }

    const controlValue = this.orderForm?.get(`field_${field.fieldid}`)?.value;
    const selectedValue = Array.isArray(controlValue)
      ? controlValue[controlValue.length - 1]
      : controlValue;
    const normalizedSelectedValue = String(selectedValue ?? field.optionid ?? field.optiondefault ?? '').trim();
    if (!normalizedSelectedValue) {
      return null;
    }

    return options.find((option: any) => `${option?.optionid ?? ''}` === normalizedSelectedValue) || null;
  }

  private shouldShowRelatedProductFrame(): boolean {
    const categoryId = Number(this.category || 0);
    if ([2, 5].includes(categoryId)) {
      return false;
    }

    const nameCandidates = [this.productname, this.ecomproductname, this.productslug]
      .map(value => String(value || '').trim().toLowerCase())
      .filter(Boolean);

    if (categoryId === 4 && nameCandidates.some(name => name.includes('door'))) {
      return false;
    }

    return true;
  }
  private isShutterColorSelectionField(field: any): boolean {
    if (Number(this.category) !== 5 || Number(field?.fieldtypeid) !== 3) {
      return false;
    }
    const normalizedName = this.normalizeFieldName(field?.fieldname);
    return this.color_field_names.includes(normalizedName) || this.hinge_color_field_names.includes(normalizedName);

  }

  private markDerivedDirty(): void {
    this.derivedDirty = true;
  }

  private refreshDerivedCollections(): void {
    const fields = (this.parameters_data || []).filter((field) => {
      const level = this.resolveFieldLevel(field);
      const normalizedName = this.normalizeFieldName(field.fieldname);

      const isCurtainOrFrame =
        field.fieldtypeid === 3 &&
        (normalizedName === this.curtainColorKey || normalizedName === this.frameColorKey);

      const matchesFullscreenRule =
        (field.fieldtypeid === 5 && level === 2) ||
        field.fieldtypeid === 20 ||
        isCurtainOrFrame;

      return field.showfieldecomonjob == 1 && matchesFullscreenRule;
    });

    const map: Record<number, ProductOption[]> = {};
    (this.parameters_data || []).forEach((field) => {
      map[field.fieldid] = this.option_data[field.fieldid] || field.optionsvalue || [];
    });

    this.fullscreenColorFields = fields;
    this.colorOptionsMap = map;
    this.derivedDirty = false;
  }

  get fullscreenColorFieldsView(): ProductField[] {
    if (this.derivedDirty) {
      this.refreshDerivedCollections();
    }
    return this.fullscreenColorFields;
  }

  colorOptionsFor(field: ProductField): ProductOption[] {
    if (this.derivedDirty) {
      this.refreshDerivedCollections();
    }
    return this.colorOptionsMap[field.fieldid] || [];
  }

  isFullscreenOptionActive(field: ProductField, option: ProductOption): boolean {
    const normalizedName = this.normalizeFieldName(field.fieldname);
    if (field.fieldtypeid === 3) {
      const optionId = Number(option.optionid) || 0;
      if (normalizedName === this.frameColorKey) {
        return this.selected_frame_option === optionId;
      }
      if (normalizedName === this.curtainColorKey) {
        return this.selected_curtain_option === optionId;
      }
    }
    const level = this.resolveFieldLevel(field);
    if ((field.fieldtypeid === 5 && level === 2) || field.fieldtypeid === 20) {
      return this.selected_img_option === option.optionid;
    }
    return this.selected_img_option === option.optionid;
  }

  onFullscreenColorSelect(option: any, field: ProductField): void {
    this.onImageClick(option, field);
    const normalizedName = this.normalizeFieldName(field.fieldname);
    const url = this.resolveTextureUrl(option);

    if (!url || !this.is3DOn) {
      return;
    }

    if (field.fieldtypeid === 3 && normalizedName === this.frameColorKey) {
      this.selected_frame_option = Number(option.optionid) || 0;
      this.threeService.updateFrame(url);
      return;
    }

    if (field.fieldtypeid === 3 && normalizedName === this.curtainColorKey) {
      this.selected_curtain_option = Number(option.optionid) || 0;
      this.curtainTextureOverrideUrlFor3D = url;
    }

    const level = this.resolveFieldLevel(field);
    if ((field.fieldtypeid === 5 && level === 2) || field.fieldtypeid === 20) {
      this.selected_img_option = option.optionid;
      this.selected_color_option = option;
      if (this.isMaterialCurtainColorField(field)) {
        this.curtainTextureOverrideUrlFor3D = url;
      } else {
        this.curtainTextureOverrideUrlFor3D = '';
      }
    }

    this.threeService.updateTextures(this.getActiveThreeTextureUrl(url));
  }

  private refreshFullscreenTexture(): void {
    const url = this.getActiveThreeTextureUrl(this.resolveTextureUrl(this.selected_color_option));
    if (url) {
      this.threeService.updateTextures(url);
    }
  }

  private resolveTextureUrl(option?: any): string {
    const optionImageUrl = this.resolveOptionImageUrl(option);
    if (optionImageUrl) {
      return optionImageUrl;
    }
    if (this.background_color_image_url) {
      return this.background_color_image_url;
    }
    return '';
  }

  // Adjusts the 2D container height on mobile/tablet to match the frame image aspect ratio
  private update2DContainerHeightFromFrame(): void {
    try {

      const previewImageUrl = this.current2DPreviewImageUrl;
      if (!previewImageUrl || this.is3DOn) return;
      // Only apply on mobile/tablet
      const hostEl = this.mainImgRef?.nativeElement;
      if (!hostEl) return;

      // Accessories use a fixed preview card height; don't override it from image aspect ratio.
      if (this.category === 2) {
        hostEl.style.removeProperty('height');
        if (this.containerRef) {
          this.threeService.onResize(this.containerRef.nativeElement);
        }
        return;
      }

      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) return;
        const aspect = w / h;
        const containerWidth = hostEl.clientWidth || this.containerRef?.nativeElement?.clientWidth || 0;
        if (!containerWidth) return;
        const targetHeight = Math.max(1, Math.round(containerWidth / aspect));
        hostEl.style.height = `${targetHeight}px`;
        // Ensure renderer/camera pick up new size
        if (this.containerRef) {
          this.threeService.onResize(this.containerRef.nativeElement);
        }
        this.cd.markForCheck();
      };
      img.src = previewImageUrl;
    } catch { /* ignore */ }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  private detectTransparentRegion(
    image: HTMLImageElement,
    alphaThreshold = 10
  ) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    canvas.width = image.width;
    canvas.height = image.height;
    ctx.drawImage(image, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = 0;
    let maxY = 0;
    let foundAny = false;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        const alpha = imgData[i + 3];
        if (alpha < alphaThreshold) {
          foundAny = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!foundAny) {
      return {
        minX: 0,
        minY: 0,
        maxX: image.width,
        maxY: image.height,
        width: image.width,
        height: image.height,
        found: false,
      };
    }

    return {
      minX,
      minY,
      maxX,
      maxY,
      width: image.width,
      height: image.height,
      found: true,
    };
  }

  private async composeFrameAndBackground(
    frameUrl: string,
    backgroundUrl: string
  ): Promise<string | null> {
    try {
      const [frameImg, bgImg] = await Promise.all([
        this.loadImage(frameUrl),
        this.loadImage(backgroundUrl)
      ]);

      const hole = this.detectTransparentRegion(frameImg, 40);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      canvas.width = frameImg.width;
      canvas.height = frameImg.height;

      const holeW = (hole.maxX - hole.minX) || frameImg.width;
      const holeH = (hole.maxY - hole.minY) || frameImg.height;
      const scale = Math.max(holeW / bgImg.width, holeH / bgImg.height);
      const drawW = bgImg.width * scale;
      const drawH = bgImg.height * scale;
      const dx = hole.minX + (holeW - drawW) / 2;
      const dy = hole.minY + (holeH - drawH) / 2;

      ctx.drawImage(bgImg, 0, 0, bgImg.width, bgImg.height, dx, dy, drawW, drawH);
      ctx.drawImage(frameImg, 0, 0);

      try {
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    } catch {
      return null;
    }
  }
  zoomIn(): void {
    if (this.is3DOn) {
      this.threeService.zoomIn();
    }
  }
  openAnimate() {
    this.threeService.openAnimate();
  }

  closeAnimate() {
    this.threeService.closeAnimate();
  }
  zoomOut(): void {
    if (this.is3DOn) {
      this.threeService.zoomOut();
    }
  }

  onMouseMove(event: MouseEvent): void {
    if (!this.canUse2DZoom()) {
      if (this.isZooming) {
        this.isZooming = false;
        this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      }
      return;
    }
    const rect = this.containerRef.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    if (!this.threeService.isPointInZoomHole(x, y)) {
      if (this.isZooming) {
        this.isZooming = false;
        this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      }
      return;
    }

    if (!this.isZooming) {
      this.isZooming = true;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(true));
    }

    if (this.mouseMoveRaf !== null) return;
    this.mouseMoveRaf = this.ngZone.runOutsideAngular(() =>
      requestAnimationFrame(() => {
        this.mouseMoveRaf = null;
        this.threeService.setZoom(x, y);
      })
    ) as any;
  }

  onMouseWheel(event: WheelEvent): void {
    if (!this.canUse2DZoom()) return;
    const rect = this.containerRef.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    if (!this.threeService.isPointInZoomHole(x, y)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const direction = event.deltaY < 0 ? 1 : -1;
    this.ngZone.runOutsideAngular(() => this.threeService.adjustZoomFactor(direction));
  }

  onMouseEnter(): void {
    if (!this.canUse2DZoom()) {
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      return;
    }
    if (!this.is3DOn) {
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
    }
  }

  onMouseLeave(): void {
    if (!this.canUse2DZoom()) {
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      return;
    }
    if (!this.is3DOn) {
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
    }
  }

  public get showBackgroundZoomPrompt(): boolean {
    return !this.is3DOn && this.hasBackgroundOnlyPreviewImage && !this.isBackgroundZoomEnabled;
  }

  public get isBackgroundSelected(): boolean {
    return this.hasBackgroundOnlyPreviewImage;
  }

  enableBackgroundZoom(event?: Event): void {
    event?.stopPropagation();
    if (this.is3DOn || !this.hasBackgroundOnlyPreviewImage) return;
    this.isBackgroundZoomEnabled = true;
    this.setFullCanvasZoomState(true);
    this.cd.markForCheck();
  }

  onVisualizerClick(event: MouseEvent): void {
    if (this.is3DOn || !this.hasBackgroundOnlyPreviewImage) return;
    event.stopPropagation();
    if (this.isBackgroundZoomEnabled) {
      this.isBackgroundZoomEnabled = false;
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      this.setFullCanvasZoomState(false);
    } else {
      this.isBackgroundZoomEnabled = true;
      this.setFullCanvasZoomState(true);
    }
    this.cd.markForCheck();
  }
  private fetchInitialData(params: any): void {
    this.isLoading = true;
    this.isCanvasReady = false;
    this.optionsLoaded = false;
    this.curtainTextureOverrideUrlFor3D = '';
    this.updateSkeletonState();
    this.errorMessage = null;
    const preloadedProductData = this.productPreloadService.consume(params?.product_id);
    const productData$ = preloadedProductData
      ? of(preloadedProductData)
      : this.apiService.getProductData(params);

    productData$.pipe(
      takeUntil(this.destroy$),
      switchMap((productData: any) => {
        this.captureQuickQuoteMeasurementParams(params);
        if (productData.result?.EcomProductlist?.length > 0) {
          const data: ProductDetails = productData.result.EcomProductlist[0];
          this.shutter_product_details = productData.result.ShutterProductDetails;
          this.ecomproductname = data.pei_ecomProductName;
          this.productname = data.label;
          this.productslug = this.productname.toLowerCase().replace(/ /g, '-');
          this.updateProductTitle();
          if(this.productslug.toLowerCase().includes('roller')){
            this.iconname ="roller-blinds";
          }else if(this.productslug.toLowerCase().includes('vertical')){
            this.iconname ="vertical-blinds";
          }else if(this.productslug.toLowerCase().includes('venetian') || this.productslug.toLowerCase().includes('fauxwood')){
            this.iconname ="venetian-blinds";
          }else{
            this.iconname ="roller-blinds";
          }
          this.registerProductIcon();
            
          this.productdescription = data.pi_productdescription || '';
          this.accessoriesMetaDescription = '';
          this.pei_prospec = data.pei_prospec || '';
          this.safeProductDescription = this.toSafeHtml(this.productdescription);
          this.safePeiProspec = this.toSafeHtml(this.pei_prospec);
          this.hasProspecContent = this.hasContent(this.pei_prospec);
          this.hasDescriptionContent = this.hasContent(this.productdescription);
          this.category = Number(data.pi_category);
          if (this.category == 5) {
            this.fabricFieldType = 21
          } else if (this.category == 4) {
            this.fabricFieldType = 20;
          } else if (this.category == 3) {
            this.fabricFieldType = 5;
          }
          this.recipeid = data.recipeid;
          this.freesameple_status = data?.pei_ecomFreeSample ?? 0;
          this.product_id = params?.product_id ?? this.route.snapshot.params['product_id'],
          this.freesample_price = data?.pei_ecomsampleprice ?? 0;
          this.get_freesample();
          this.relatedframeimage =  data?.pi_frameimage ?? "";
         
          let productBgImages: string[] = [];
          try {
            productBgImages = JSON.parse(data.pi_backgroundimage || '[]');
          } catch (e) {
            console.error('Error parsing pi_backgroundimage:', e);
            productBgImages = [];
          }
          let productVisualizerImages: string[] = [];
          try {
            productVisualizerImages = JSON.parse(data.pi_productimage || '[]');
          } catch (e) {
            console.error('Error parsing pi_productimage:', e);
            productVisualizerImages = [];
          }

          let productDefaultImage: any = {};
          let ecomProductName = '';
          try {
            productDefaultImage = JSON.parse(data.pi_deafultimage || '{}');
            ecomProductName = data.pei_ecomProductName;
          } catch (e) {
            console.error('Error parsing pi_deafultimage:', e);
            productDefaultImage = {};
            ecomProductName = "";
          }
          let frameImages: string[] = [];
          try {
            frameImages = JSON.parse(data.pi_frameimage || '[]');
          } catch (e) {
            console.error('Error parsing pi_frameimage:', e);
            frameImages = [];
          }

          const defaultImageSettings = productDefaultImage?.defaultimage || {};
          const defaultFrameFilename = defaultImageSettings?.backgrounddefault || '';
          const frameDefaultFilename = defaultImageSettings?.framedefault || '';
          this.product_deafultimage = productDefaultImage;
          const visualizerImages = productBgImages;
          this.mainframe = '';
          this.frame_default_url = '';
          this.defaultBackgroundVisualizerImage = '';
          let frameFullUrl = '';
          frameImages.forEach(imgPath => {
            const isDefault = frameDefaultFilename && imgPath.includes(frameDefaultFilename);

            const pathParts = imgPath.split('/');
            const filename = pathParts.pop() || '';
            const encodedFilename = encodeURIComponent(filename);
            const encodedImgPath = [...pathParts, encodedFilename].join('/');

            const fullUrl = this.img_file_path_url + encodedImgPath;

            if (isDefault) {
              this.relatedframeimage = fullUrl;
            }
          });

          this.product_img_array = visualizerImages.map(imgFilename => {
            const isDefault = defaultFrameFilename && imgFilename.includes(defaultFrameFilename);
            const pathParts = imgFilename.split('/');
            const filename = pathParts.pop() || '';
            const encodedFilename = encodeURIComponent(filename);
            const encodedImgPath = [...pathParts, encodedFilename].join('/');
            const imageUrl = this.img_file_path_url + encodedImgPath;

            if (isDefault) {
              this.frame_default_url = imageUrl;
              this.mainframe = imageUrl;
              this.defaultBackgroundVisualizerImage = imageUrl;
            }
            return { image_url: imageUrl, is_default: isDefault };
          });

          if (!this.mainframe && this.product_img_array.length > 0) {
            const firstImage = this.product_img_array[0];
            this.frame_default_url = firstImage.image_url;
            this.mainframe = firstImage.image_url;
            this.defaultBackgroundVisualizerImage = firstImage.image_url;
            firstImage.is_default = true;
          }

          if (this.category === 2 && this.mainframe) {
            this.accessoriesPreviewImageUrl = this.mainframe;
          }

          // Precompute composed thumbnails
          this.prepareFrameThumbnails();
          this.setupVisualizer(this.productname || ecomProductName);
        }
        return this.apiService.getProductParameters(params, this.recipeid);
      }),
      switchMap((data: any) => {
        if (data && data[0]) {
          const response = data[0];
          this.parameters_data = response.data || [];
          this.markDerivedDirty();
          this.apiUrl = params.api_url;
          this.routeParams = params;
          this.initializeAccessoriesRouteSelections(params);
          this.netpricecomesfrom = response.netpricecomesfrom;
          this.costpricecomesfrom = response.costpricecomesfrom;
          this.initializeFormControls();
          this.priceGroupField = this.parameters_data.find(f => f.fieldtypeid === 13);
          this.supplierField = this.parameters_data.find(f => f.fieldtypeid === 17);
          this.qtyField = this.parameters_data.find(f => f.fieldtypeid === 14);
          this.widthField = this.parameters_data.find(f => [7, 8, 11, 31].includes(f.fieldtypeid));
          this.dropField = this.parameters_data.find(f => [9, 10, 12, 32].includes(f.fieldtypeid));
          this.unitField = this.parameters_data.find(f => f.fieldtypeid === 34);
          this.get_freesample();
		      this.show_image_icons = this.category !== 2;
          if(2 == this.category){
                this.show_image_icons = false;
          }
          return forkJoin({
            optionData: this.loadOptionData(params),
            minMaxData: this.apiService.getminandmax(
              this.routeParams,
              this.routeParams.color_id,
              this.unittype,
              this.routeParams.pricing_group,
              this.fabricFieldType
            ),
            recipeList: this.apiService.getRecipeList(params),
            FractionList: this.apiService.getFractionList(params),
            currencySymbol: this.getCurrencySymbol(params)
          });
        }

        this.errorMessage = 'Invalid product data received';
        return of(null);
      }),
      tap((results: any) => {
        if (results) {
          this.currencySymbol = results.currencySymbol || this.currencySymbol || '£';
          this.get_freesample();
          if (this.relatedproducts) {
            this.get_relatedproduct_data();
          }
          this.optionsLoaded = true;
          this.updateSkeletonState();
          this.parameters_data.forEach(field => {
            const control = this.orderForm.get(`field_${field.fieldid}`);
            if (control && field.ruleoverride === 0) {
              control.disable();
            } else if (control) {
              control.enable();
            }
            if (control && this.qtyField && field.fieldid === this.qtyField.fieldid) {
              const initialQty = 1;
              this.updateFieldValues(this.qtyField, initialQty, 'fetchInitialDataqty');
              control.setValue(initialQty, { emitEvent: false });
            }
          });
          if (Number(this.category) === 2) {
            this.orderForm.get('qty')?.setValue(1, { emitEvent: false });
          }

          const minmaxdata = results.minMaxData?.data;
          this.min_width = minmaxdata?.widthminmax?.min ?? null;
          this.min_drop = minmaxdata?.dropminmax?.min ?? null;
          this.max_width = minmaxdata?.widthminmax?.max ?? null;
          this.max_drop = minmaxdata?.dropminmax?.max ?? null;

          if (results.recipeList?.[0]?.data?.[0]) {
            const recipe = results.recipeList[0].data[0];
            this.rulescount = recipe.rulescount;
            this.formulacount = recipe.formulacount;
          }
          if (results.FractionList?.result) {
            const fraction = results.FractionList.result;
            this.unittypename = fraction.fractioname;
            this.inchfractionselected = fraction.inchfractionselected;
            this.unittype = fraction.unitypeid;
            if (fraction.inchfraction) {
              this.inchfraction_array = fraction.inchfraction;
              this.showFractions = true;
            }
            if (this.unitField && this.unitField.optionsvalue) {
              const selectedunitOption = this.unitField.optionsvalue.find(opt => `${opt.optionid}` === `${this.unittype}`);
              this.updateFieldValues(this.unitField, selectedunitOption, 'updateunittype');
            }
            this.applyPendingQuickQuoteMeasurements();
          }
        }
      }),
      catchError(err => {
        console.error('Error fetching product data:', err);
        this.optionsLoaded = true;
        this.updateSkeletonState();
        // Navigate to 404 page on product data load failure
        try {
          this.router.navigate(['/', '404']);
        } catch (e) {
          // fallback to local error message if navigation fails
          this.errorMessage = 'Failed to load product data. Please try again.';
        }
        return of(null);
      }),
      finalize(() => {
        this.isLoading = false;
        this.optionsLoaded = true;
        this.updateSkeletonState();
      })
    ).subscribe();
  }




  private initializeFormControls(): void {

    const formControls: Record<string, any> = {
      unit: ['mm', Validators.required],
      widthfraction: [0],
      dropfraction: [0],
      qty: [1, [Validators.required, Validators.min(1)]]
    };

    this.parameters_data.forEach(field => {
      field.level = this.resolveFieldLevel(field);
      if (field.showfieldecomonjob == 1) {
        const validators = [];
        if (field.mandatory == 1) {
          validators.push(Validators.required);
        }

        if (this.get_field_type_name(field.fieldtypeid) === 'number' && this.hasNumericMinMax(field)) {
          const numericRange = this.getNumericRange(field);
          if (numericRange.min !== null) {
            validators.push(Validators.min(numericRange.min));
          }
          if (numericRange.max !== null) {
            validators.push(Validators.max(numericRange.max));
          }
        }

        formControls[`field_${field.fieldid}`] = [
          field.value || '',
          validators
        ];
      }
    });

    this.orderForm = this.fb.group(formControls);
    this.previousFormValue = this.orderForm.value;
    //console.log('parameters_data after form initialization:', JSON.parse(JSON.stringify(this.parameters_data)));
    this.orderForm.valueChanges.pipe(
      takeUntil(this.destroy$)
    ).subscribe(values => {
      this.onFormChanges(values, this.routeParams);
    });
    this.parameters_data.forEach(field => {
      const typeName = this.get_field_type_name(field.fieldtypeid);
      if (["list", "materials"].includes(typeName)) {
        const id = field.fieldid;

        if (!this.searchCtrl[id]) {
          this.searchCtrl[id] = new FormControl('');
        }

        if (!this.filteredOptions[id]) {
          this.filteredOptions[id] = this.option_data[id] || [];
        }

        // Bind search to filter current option_data once it loads
        this.searchCtrl[id].valueChanges
          .pipe(
            debounceTime(150),
            map(v => (v || '').toString().toLowerCase().trim()),
            distinctUntilChanged(),
            takeUntil(this.destroy$)
          )
          .subscribe(term => {
            const all = this.option_data[id] || [];
            if (!this.enableSelectSearch) {
              this.filteredOptions[id] = [...all];
              this.cd.markForCheck();
              return;
            }
            this.filteredOptions[id] = term === '' ? [...all] : all.filter(
              opt => (opt?.optionname || '').toLowerCase().includes(term)
            );
            this.cd.markForCheck();
          });
      }
    });
  }

  hasNumericMinMax(field: ProductField): boolean {
    return this.getNumericRange(field).isConfigured;
  }

  getNumericMinValue(field: ProductField): number | null {
    const numericRange = this.getNumericRange(field);
    return numericRange.isConfigured ? numericRange.min : null;
  }

  getNumericMaxValue(field: ProductField): number | null {
    const numericRange = this.getNumericRange(field);
    return numericRange.isConfigured ? numericRange.max : null;
  }

  getNumericRangePlaceholder(field: ProductField): string | null {
    const numericRange = this.getNumericRange(field);
    if (!numericRange.isConfigured) {
      return null;
    }

    if (numericRange.min !== null && numericRange.max !== null) {
      return `Between ${numericRange.min} and ${numericRange.max}`;
    }

    if (numericRange.min !== null) {
      return `Minimum ${numericRange.min}`;
    }

    if (numericRange.max !== null) {
      return `Maximum ${numericRange.max}`;
    }

    return null;
  }

  getNumericRangeHint(field: ProductField): string | null {
    const numericRange = this.getNumericRange(field);
    if (!numericRange.isConfigured) {
      return null;
    }

    if (numericRange.min !== null && numericRange.max !== null) {
      return `Min: ${numericRange.min}, Max: ${numericRange.max}`;
    }

    if (numericRange.min !== null) {
      return `Min: ${numericRange.min}`;
    }

    if (numericRange.max !== null) {
      return `Max: ${numericRange.max}`;
    }

    return null;
  }

  private getNumericRange(field: ProductField): { min: number | null; max: number | null; isConfigured: boolean } {
    if (field.numeric_setcondition != 1) {
      return { min: null, max: null, isConfigured: false };
    }

    const min = this.parseNumericLimit(field.numeric_minvalue);
    const max = this.parseNumericLimit(field.numeric_maxvalue);
    const isZeroZeroRange = min === 0 && max === 0;

    return {
      min,
      max,
      isConfigured: !isZeroZeroRange && (min !== null || max !== null)
    };
  }

  private parseNumericLimit(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const parsedValue = Number(value);
    return Number.isFinite(parsedValue) ? parsedValue : null;
  }

  /**
   * Load top-level option data for fields that require it (3,5,20 etc.)
   */
  private loadOptionData(params: any): Observable<any> {
    return this.apiService.filterbasedlist(params, '', '', '', this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType).pipe(
      takeUntil(this.destroy$),
      switchMap((filterData: any) => {

        // if no optionarray, return empty responses
        if (!filterData?.[0]?.data?.optionarray) return of([]);

        const filterresponseData = filterData[0].data;
        const optionRequests: Observable<any>[] = [];

        this.parameters_data.forEach((field: ProductField) => {
          // top-level select-like fields that need optionlist fetch
          if ([3, 5, 20, 21, 25].includes(field.fieldtypeid)) {
            let matrial = 0;
            let filter = '';

            if (field.fieldtypeid === 3 || field.fieldtypeid === 25) {
              matrial = 0;
              filter = filterresponseData.optionarray[field.fieldid];
            } else if (field.fieldtypeid === 5) {
              console.log(field);
              this.fabricLabelName = field.fieldname;
              matrial = 1;
              filter = filterresponseData.coloridsarray;
            } else if (field.fieldtypeid === 20) {
              this.colorLabelName = field.fieldname;
              matrial = 2;
              filter = filterresponseData.coloridsarray;
            } else if (field.fieldtypeid === 21) {
              this.fabricLabelName = field.fieldname;
              matrial = 0;
              filter = filterresponseData.coloridsarray;
            }

            optionRequests.push(
              this.apiService.getOptionlist(
                params,
                1,
                field.fieldtypeid,
                matrial,
                field.fieldid,
                filter,
                this.recipeid
              ).pipe(
                map((optionData: any) => ({ fieldId: field.fieldid, optionData })),
                catchError(err => {
                  console.error(`Error loading options for field ${field.fieldid}:`, err);
                  return of(null);
                })
              )
            );
          } else if ([14, 34, 17, 13, 4].includes(field.fieldtypeid)) {
            // fields that don't need external option fetch but need default value set
            const control = this.orderForm.get(`field_${field.fieldid}`);
            if (control) {
              let valueToSet: any = '';

              if (field.fieldtypeid === 14) {
                valueToSet = 1;
              } else if (field.fieldtypeid === 17) {
                this.supplier_id = (field.optiondefault !== undefined && field.optiondefault !== null && field.optiondefault !== '')
                  ? Number(field.optiondefault)
                  : (Array.isArray(field.optionsvalue) && field.optionsvalue.length > 0 ? Number(field.optionsvalue[0].id || field.optionsvalue[0].optionid || 0) : null);
                valueToSet = this.supplier_id ?? '';
              } else {
                valueToSet = (field.optiondefault !== undefined && field.optiondefault !== null && field.optiondefault !== '')
                  ? Number(field.optiondefault)
                  : '';
              }

              control.setValue(valueToSet, { emitEvent: false });
              if (field.fieldtypeid === 34) {
                this.unittype = valueToSet;
              } else if (field.fieldtypeid === 13) {
                this.pricegroup = valueToSet;
              }
              if (field.fieldtypeid === 17) {
                this.supplierOption = field.optionsvalue;
              } else if (field.fieldtypeid === 13) {
                this.priceGroupOption = field.optionsvalue;
              } else if (field.fieldtypeid === 34) {
                this.unitOption = field.optionsvalue;
              }
              if (field && field.optionsvalue) {
                const selectedOption = field.optionsvalue.find(opt => `${opt.optionid}` === `${valueToSet}`);
                this.updateFieldValues(field, selectedOption, ' defaultunittpyeprictypesupplier');
              }
            }
          }
        });

        return optionRequests.length > 0
          ? forkJoin(optionRequests).pipe(map(responses => responses.filter(r => r !== null)))
          : of([]);
      }),
      map((responses: any[]) => {
        responses.forEach((response: { fieldId: number, optionData: any }) => {
          const field = this.parameters_data.find(f => f.fieldid === response.fieldId);
          if (!field) return;

          const optionListData = response.optionData?.[0]?.data?.[0];
          const options = optionListData?.optionsvalue;
          const filteredOptions = Array.isArray(options)
            ? options.filter((option: any) => option.availableForEcommerce !== 0)
            : [];

          if (filteredOptions.length === 0) {
            // remove control if no options available
            if (this.orderForm.contains(`field_${field.fieldid}`)) {
              this.orderForm.removeControl(`field_${field.fieldid}`);
            }
            return;
          }

          this.applyOptionListQuantityMetadata(field, optionListData, filteredOptions);
          this.option_data[field.fieldid] = filteredOptions;
          this.markDerivedDirty();
          // Recompute filteredOptions using current search term (if any)
          const existingSearch = this.enableSelectSearch
            ? (this.searchCtrl[field.fieldid]?.value || '').toString().toLowerCase().trim()
            : '';
          const all = filteredOptions || [];
          this.filteredOptions[field.fieldid] = existingSearch === ''
            ? [...all]
            : all.filter((opt: any) => (opt?.optionname || '').toLowerCase().includes(existingSearch));
          this.cd.markForCheck();
          const control = this.orderForm.get(`field_${field.fieldid}`);

          if (control) {
            // Set option default in Accessories type on page load.
            if (this.isAccessoriesRouteDrivenSelection(field)) {
              field.optiondefault = String(this.chosenAccessoriesOptionId);
            }
            const valueToSet = this.getInitialOptionValueForField(field, params);
            control.setValue(valueToSet, { emitEvent: false });
            if (valueToSet !== null && valueToSet !== '' && valueToSet !== undefined) {
              setTimeout(() => this.handleOptionSelectionChange(params, field, valueToSet, true), 0);
            }
          }
        });

        this.parameters_data = this.parameters_data.filter((field: ProductField) => {
          if ([34, 17, 13, 4].includes(field.fieldtypeid)) {
            return Array.isArray(field.optionsvalue) && field.optionsvalue.length > 0;
          } else if ([3, 5, 20, 21, 25].includes(field.fieldtypeid)) {
            return this.option_data[field.fieldid]?.length > 0;
          }
          return true;
        });
        this.markDerivedDirty();
        this.updateAccessoriesPreviewImage();

        return true;
      }),
      catchError(err => {
        console.error('Error in option data loading:', err);
        return of(null);
      })
    );
  }

  /**
   * Called whenever a field's option selection changes (top-level or subfield).
   * Responsible for clearing existing subfields and re-loading as necessary.
   */
  private handleOptionSelectionChange(params: any, field: ProductField, value: any, isInitial: boolean = false, previousValue: any = undefined): void {
    this.handleOptionSelectionChange$(params, field, value, isInitial, previousValue)
      .pipe(takeUntil(this.destroy$))
      .subscribe();
  }

  private handleOptionSelectionChange$(params: any, field: ProductField, value: any, isInitial: boolean = false, previousValue: any = undefined): Observable<any> {

    if (!field) {
      return of(null);
    }
    const normalizedFieldName = this.normalizeFieldName(field.fieldname);
    this.removeSelectedOptionData([field]);
    if (value === null || value === undefined || value === '') {
      if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
        this.fabricid = 0;
        this.colorid = 0;
        this.curtainTextureOverrideUrlFor3D = '';
        this.updateMinMaxValidators(false);
        this.background_color_image_url = "";
        this.invalidateFrameThumbnails();
        this.setupVisualizer(this.productname);
        this.syncBackgroundImageInCarousel();
      }
      if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
        this.colorid = 0;
        this.curtainTextureOverrideUrlFor3D = '';
        this.updateMinMaxValidators(false);
        this.background_color_image_url = "";
        this.invalidateFrameThumbnails();
        this.setupVisualizer(this.productname);
        this.syncBackgroundImageInCarousel();
      }
      if(field.fieldtypeid === 5 ||  field.fieldtypeid === 20){
        this.get_relatedproduct_data();
      }
      this.updateFieldValues(field, null, 'valueChangedToEmpty');
      if (Number(this.category) === 2 && Number(field.fieldtypeid) === 3) {
        this.accessorySelectionOrderByField[field.fieldid] = [];
      }

      if (field.fieldtypeid === 3 && normalizedFieldName === this.curtainColorKey) {
        this.curtainTextureOverrideUrlFor3D = '';
      }

      this.updateProductTitle();
      this.clearExistingSubfields(field.fieldid, field.allparentFieldId);
      this.get_freesample();
      this.setShutterObject(field,null);
   
      return of(null);
    }

    this.clearExistingSubfields(field.fieldid, field.allparentFieldId);

    const options = this.option_data[field.fieldid];
    if (!options || options.length === 0) {
      return of(null);
    }

    if (Array.isArray(value)) {
      const selectedOptions = value
        .map((selectedValue: any) => options.find(opt => `${opt.optionid}` === `${selectedValue}`))
        .filter((opt: ProductOption | undefined): opt is ProductOption => !!opt);
      if (selectedOptions.length === 0) {
        if (Number(this.category) === 2 && Number(field.fieldtypeid) === 3) {
          this.accessorySelectionOrderByField[field.fieldid] = [];
        }
        return of(null);
      }
      const accessoryPreviewOptions = this.orderedAccessoryPreviewOptions(field, value, previousValue, options);
      this.updateAccessory2DPreview(field, accessoryPreviewOptions.length ? accessoryPreviewOptions : selectedOptions);

      return from(selectedOptions).pipe(
        mergeMap(option => this.processSelectedOption(params, field, option)),
        toArray(),
        takeUntil(this.destroy$)
      ).pipe(
        tap(() => {
          if (this.isAccessoriesRouteDrivenSelection(field)) {
            this.updateAccessoriesPreviewImage();
          }
          if(this.category == 5){
            const chosenOptions = selectedOptions.length ? selectedOptions[selectedOptions.length - 1] : null;
            this.setShutterObject(field,chosenOptions);
          }
          this.updateFieldValues(field, selectedOptions, 'Array.isArrayOptions');
          this.cd.markForCheck();
        }),
        catchError(err => {
          console.error('Error handling option selection change:', err);
          return of(null);
        }),
        finalize(() => {
          if(2 == this.category && 'single_view' != this.routeParams?.fabric){
            this.updateProductTitle();
          }
        })
      );

    } else {
      const selectedOption = options.find(opt => `${opt.optionid}` === `${value}`);
      if (!selectedOption) {
        return of(null);
      }
      

      const canUpdate = !isInitial || (
        !!params.color_id &&
        (
          !!field.optiondefault ||
          this.isShutterColorSelectionField(field) ||
          this.isRouteDrivenMaterialColorField(field)
        )
      );
      const normalizedFieldName = this.normalizeFieldName(field.fieldname);

      if (
        this.category === 2 &&
        'single_view' !== this.routeParams?.fabric &&
        this.chosenAccessoriesFieldId == field.fieldid
      ) {
        this.chosenAccessoriesOptionId = String(selectedOption.optionid || '');
      }

      const isMaterialField = (field.fieldtypeid === 5 || field.fieldtypeid === 21) && field.level == 1;

      if (!isInitial && isMaterialField) {
        this.colorid = 0;
        this.colorname = '';
        this.curtainTextureOverrideUrlFor3D = '';
        this.background_color_image_url = '';
        this.invalidateFrameThumbnails();
        this.resetFrameToDefault();
        this.setupVisualizer(this.productname);
        this.syncBackgroundImageInCarousel();
      }

      if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
        this.fabricid = value;
        this.fabricname = selectedOption.optionname;
        this.updateProductTitle();
      }
      if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
        this.colorid = value;
        this.colorname = selectedOption.optionname;
        this.updateProductTitle();
      }

      const canUseMaterialImageForVisualizer =
        (field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20;

      if (canUpdate && canUseMaterialImageForVisualizer && selectedOption.optionimage) {
        this.background_color_image_url = this.resolveOptionImageUrl(selectedOption);
        if (this.isMaterialCurtainColorField(field)) {
          this.curtainTextureOverrideUrlFor3D = this.background_color_image_url;
        } else {
          this.curtainTextureOverrideUrlFor3D = '';
        }
        this.get_freesample();
        if (this.is3DOn) {
          this.threeService.updateTextures(this.getActiveThreeTextureUrl(this.background_color_image_url));
        } else {
          this.update2DTexturesForSelection();
        }
        this.invalidateFrameThumbnails();
        this.prepareFrameThumbnails();
        this.syncBackgroundImageInCarousel();
      }

      if (canUpdate && field.fieldtypeid === 3 && normalizedFieldName === this.curtainColorKey && selectedOption.optionimage) {
        this.selected_curtain_option = Number(selectedOption.optionid) || 0;
        const curtainImageUrl = this.resolveOptionImageUrl(selectedOption);
        this.curtainTextureOverrideUrlFor3D = curtainImageUrl;
        this.threeService.updateTextures(this.getActiveThreeTextureUrl(curtainImageUrl));
        this.CurtainLabelName = field.fieldname;
      }
      if (canUpdate && field.fieldtypeid === 3 && normalizedFieldName === this.frameColorKey && selectedOption.optionimage) {
        this.selected_frame_option = Number(selectedOption.optionid) || 0;
        this.threeService.updateFrame(this.apiUrl + '/api/public' + selectedOption.optionimage);
        this.FrameLabelName = field.fieldname;
      }
      this.updateAccessory2DPreview(field, selectedOption);
      if (this.isAccessoriesRouteDrivenSelection(field)) {
        this.updateAccessoriesPreviewImage();
      }
      const shouldUpdatePriceGroup = (field.fieldtypeid === 5 && field.level == 1 && selectedOption.pricegroupid) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 1);
      let preSublist$ = of(null);

      if (shouldUpdatePriceGroup) {
        this.pricegroup = selectedOption.pricegroupid;
        if (this.priceGroupField) {
          const control = this.orderForm.get(`field_${this.priceGroupField.fieldid}`);
          if (control) {
            control.setValue(this.pricegroup, { emitEvent: false });

            const selectedOption = this.priceGroupOption.find((opt: { optionid: any; }) => `${opt.optionid}` === `${this.pricegroup}`);
            this.updateFieldValues(this.priceGroupField, selectedOption, 'pricegrouponColor');
          } else {
            if (this.priceGroupField.optionsvalue) {
              const selectedOption = this.priceGroupField.optionsvalue.find(opt => `${opt.optionid}` === `${this.pricegroup}`)
              this.updateFieldValues(this.priceGroupField, selectedOption, 'pricegrouponColor');
            }
          }
        }
        preSublist$ = this.apiService.filterbasedlist(params, '', String(field.fieldtypeid), String(field.fieldid), this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType)
          .pipe(
            tap((filterData: any) => {
              this.supplier_id = filterData[0].data.selectsupplierid;
              if (this.supplierField) {
                const control = this.orderForm.get(`field_${this.supplierField.fieldid}`);
                if (control) {
                  control.setValue(Number(this.supplier_id), { emitEvent: false });
                  const selectedOption = this.supplierOption.find((opt: { optionid: any; }) => `${opt.optionid}` === `${this.supplier_id}`);
                  this.updateFieldValues(this.supplierField, selectedOption, 'suppieronColor');
                } else {
                  if (this.supplierField.optionsvalue) {
                    const selectedOption = this.supplierField.optionsvalue.find(opt => `${opt.optionid}` === `${this.supplier_id}`)
                    this.updateFieldValues(this.supplierField, selectedOption, 'suppieronColor');
                  }
                }
              }
            })
          );
      }

      return preSublist$
        .pipe(
          switchMap(() => this.processSelectedOption(params, field, selectedOption)),
          takeUntil(this.destroy$),
          tap(() => {
          if (!shouldUpdatePriceGroup) {
            this.updateFieldValues(field, selectedOption, 'restOption');
          }

          if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
            this.fabricid = value;
            this.fabricname = selectedOption.optionname;
            this.updateMinMaxValidators(false);
            this.updateFieldValues(field, selectedOption, 'updatefabric');
          }
          if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
            this.colorid = value;
            this.colorname = selectedOption.optionname;
            this.updateFieldValues(field, selectedOption, 'updatecolor');
            this.updateMinMaxValidators(true);
          }

          this.freesample = { ...this.freesample, fabricid: this.fabricid, color_id: this.colorid };
          if(field.fieldtypeid === 5 ||  field.fieldtypeid === 20){
             this.get_relatedproduct_data();
          }
          if(this.category == 5){
             this.setShutterObject(field,selectedOption);
             this.setShutterImage();
          }
          this.cd.markForCheck();
          }),
          catchError(err => {
            console.error('Error handling option selection change:', err);
            return of(null);
          }),
          finalize(() => {
            if(2 == this.category && 'single_view' != this.routeParams?.fabric){
              this.updateProductTitle();
            }
          })
        );
    }
  }
  buildVisualizerUrl(product: any) {
    const slug1 = product.productname.toLowerCase().replace(/ /g, '-');
    const slug2 = (product.fabricname + '-' + product.colorname)
                    .toLowerCase().replace(/ /g, '-');
    const cartProductId = this.resolveCartProductId();

    return `${this.siteurl}/visualizer/${this.product_id}/${slug1}/${slug2}/${product.fd_id}/${product.cd_id}/${product.groupid}/${product.supplierid}/${cartProductId}`;
  }
  get canGoBackToListing(): boolean {
    if (this.listingReturnUrl) return true;
    return typeof window !== 'undefined' && window.history.length > 1;
  }

  goBackToListing(): void {
    if (this.listingReturnUrl) {
      this.router.navigateByUrl(this.listingReturnUrl);
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    }
  }

  private getListingRouteCommands(): any[] {
    const productId = this.route.snapshot.params['product_id'] || this.routeParams?.product_id || this.product_id;
    const routeProductSlug = this.route.snapshot.params['product'] || this.routeParams?.product;
    const productSlug = this.toRouteSlug(routeProductSlug || this.productslug || this.productname || this.ecomproductname);
    const cartProductId = this.resolveCartProductId();

    if (productId && cartProductId) {
      return ['/product-listing', productId, productSlug, cartProductId];
    }
    if (productId) {
      return ['/product-listing', productId, productSlug];
    }
    return ['/'];
  }

  private toRouteSlug(value: string): string {
    const normalized = String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return normalized || 'product';
  }
  onImageError(event: Event) {
    const img = event.target as HTMLImageElement;
    img.src = 'assets/no-image.jpg';
  }
  private updateMinMaxValidators(color: boolean): void {
    this.min_width = null;
    this.max_width = null;
    this.min_drop = null;
    this.max_drop = null;
    if (color) {
      var colorid = String(this.colorid);
    } else {
      var colorid = "";
    }
    this.apiService.getminandmax(this.routeParams, colorid, this.unittype, Number(this.pricegroup), this.fabricFieldType)
      .pipe(takeUntil(this.destroy$))
      .subscribe(minmaxdata => {
        const data = minmaxdata?.data;
        this.min_width = data?.widthminmax?.min ?? null;
        this.min_drop = data?.dropminmax?.min ?? null;
        this.max_width = data?.widthminmax?.max ?? null;
        this.max_drop = data?.dropminmax?.max ?? null;
        if (this.widthField) {
          const widthControl = this.orderForm.get(`field_${this.widthField.fieldid}`);
          if (widthControl) {
            const widthValidators = [Validators.required];
            if (this.min_width != null) {
              widthValidators.push(Validators.min(this.min_width));
            }
            if (this.max_width != null) {
              widthValidators.push(Validators.max(this.max_width));
            }
            widthControl.setValidators(widthValidators);
            widthControl.updateValueAndValidity();
          }
        }

        if (this.dropField) {
          const dropControl = this.orderForm.get(`field_${this.dropField.fieldid}`);
          if (dropControl) {
            const dropValidators = [Validators.required];
            if (this.min_drop != null) {
              dropValidators.push(Validators.min(this.min_drop));
            }
            if (this.max_drop != null) {
              dropValidators.push(Validators.max(this.max_drop));
            }
            dropControl.setValidators(dropValidators);
            dropControl.updateValueAndValidity();
          }
        }
      });
  }
  onFrameChange(selectedFrame: any): void {
    if (!selectedFrame) return;

    if (selectedFrame?.is_background) {
      this.isBackgroundSelectedInCarousel = true;
      this.isBackgroundZoomEnabled = false;
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
      this.setFullCanvasZoomState(false);
      this.update2DTexturesForSelection();
      this.syncBackgroundImageInCarousel();
      this.cd.markForCheck();
      return;
    }

    const newFrameUrl = selectedFrame?.image_url;
    if (!newFrameUrl) return;

    this.isBackgroundSelectedInCarousel = false;
    this.isBackgroundZoomEnabled = false;
    this.isZooming = false;
    this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
    this.setFullCanvasZoomState(false);
    this.mainframe = newFrameUrl;

    this.product_img_array.forEach(img => {
      img.is_default = (img.image_url === newFrameUrl);
    });

    this.update2DTexturesForSelection();
    this.syncBackgroundImageInCarousel();
  }

  private getFrameItems(): any[] {
    return [...(this.product_img_array || [])];
  }

  private getCurrentFrameIndex(frames: any[]): number {
    if (!frames.length) return -1;
    if (this.hasBackgroundOnlyPreviewImage) {
      const backgroundIndex = frames.findIndex(frame => frame?.is_background);
      if (backgroundIndex >= 0) return backgroundIndex;
    }
    if (this.mainframe) {
      const index = frames.findIndex(frame => frame?.image_url === this.mainframe);
      if (index >= 0) return index;
    }
    const defaultIndex = frames.findIndex(frame => frame?.is_default);
    return defaultIndex >= 0 ? defaultIndex : 0;
  }

  private switchFrameByStep(step: number): void {
    const frames = this.getFrameItems();
    if (frames.length < 2) return;
    const currentIndex = this.getCurrentFrameIndex(frames);
    const startIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (startIndex + step + frames.length) % frames.length;
    this.onFrameChange(frames[nextIndex]);
  }

  onPrevFrameClick(event?: MouseEvent): void {
    event?.stopPropagation();
    this.switchFrameByStep(-1);
  }

  onNextFrameClick(event?: MouseEvent): void {
    event?.stopPropagation();
    this.switchFrameByStep(1);
  }
  public getFrameImageUrl(product_img: any): string {
    const frameUrl = product_img?.image_url || '';
    if (!frameUrl) return '';

    if (this.shouldHideFrameForCurrentProduct) {
      return this.background_color_image_url || frameUrl;
    }

    const bgUrl = this.background_color_image_url;
    if (!bgUrl) return frameUrl;

    const key = `${frameUrl}::${bgUrl}`;
    const composed = this.composedFrameThumbsMap[key];
    if (composed) return composed;

    if (!this.composingFrameKeys.has(key)) {
      this.composingFrameKeys.add(key);
      this.composeFrameAndBackground(frameUrl, bgUrl)
        .then((dataUrl) => {
          if (dataUrl) this.composedFrameThumbsMap[key] = dataUrl;
        })
        .catch(() => { /* ignore */ })
        .finally(() => {
          this.composingFrameKeys.delete(key);
          this.cd.markForCheck();
        });
    }
    return frameUrl;
  }
  public getRawFrameUrl(product_img: any): string {
    return product_img?.image_url || '';
  }
  public isSelectedFrame(product_img: any): boolean {
    if (this.isBackgroundSelectedInCarousel) {
      return !!product_img?.is_background;
    }
    return product_img?.is_default || false;
  }

  private composeKey(frameUrl: string, bgUrl: string): string {
    return `${frameUrl}::${bgUrl}`;
  }

  private invalidateFrameThumbnails(): void {
    this.composedFrameThumbsMap = {};
    this.composingFrameKeys.clear();
  }

  private prepareFrameThumbnails(): void {
    if (!this.enableFrameThumbnails || this.shouldHideFrameForCurrentProduct) return;
    if (!this.background_color_image_url || !this.product_img_array?.length) return;
    const bg = this.background_color_image_url;
    for (const img of this.product_img_array) {
      const frame = img?.image_url;
      if (!frame) continue;
      const key = this.composeKey(frame, bg);
      if (this.composedFrameThumbsMap[key] || this.composingFrameKeys.has(key)) continue;
      this.composingFrameKeys.add(key);
      this.composeFrameAndBackground(frame, bg)
        .then((dataUrl) => {
          if (dataUrl) this.composedFrameThumbsMap[key] = dataUrl;
        })
        .catch(() => { /* ignore */ })
        .finally(() => {
          this.composingFrameKeys.delete(key);
          this.cd.markForCheck();
        });
    }
  }

  private syncBackgroundImageInCarousel(): void {
    if (!this.enableFrameThumbnails) return;
    const existingIndex = this.product_img_array.findIndex(img => img?.is_background);

    if (!this.background_color_image_url) {
      this.isBackgroundSelectedInCarousel = false;
      this.isBackgroundZoomEnabled = false;
      this.setFullCanvasZoomState(false);
      if (existingIndex >= 0) {
        const updated = [...this.product_img_array];
        updated.splice(existingIndex, 1);
        this.product_img_array = updated;
        this.cd.markForCheck();
      }
      return;
    }

    const backgroundEntry = {
      image_url: this.background_color_image_url,
      is_default: false,
      is_background: true
    };

    if (existingIndex >= 0) {
      const updated = [...this.product_img_array];
      updated[existingIndex] = { ...updated[existingIndex], ...backgroundEntry };
      this.product_img_array = updated;
    } else {
      this.product_img_array = [...this.product_img_array, backgroundEntry];
    }
    this.cd.markForCheck();
  }

  private resetFrameToDefault(): void {
    const fallback = this.frame_default_url || this.product_img_array?.[0]?.image_url || '';
    if (!fallback) return;

    this.isBackgroundSelectedInCarousel = false;
    this.isBackgroundZoomEnabled = false;
    this.setFullCanvasZoomState(false);
    this.mainframe = fallback;
    this.product_img_array = (this.product_img_array || []).map(img => ({
      ...img,
      is_default: img?.image_url === fallback
    }));
  }

  private isAccessoryOrderProduct(): boolean {
    return Number(this.category) === 2;
  }

  private isAccessorySingleViewProduct(): boolean {
    return this.isAccessoryOrderProduct() && this.routeParams?.fabric === 'single_view';
  }

  private getVisualizerImageForCart(): string | undefined {
    if (this.category === 5) {
      return (document.getElementById('previewImageField') as HTMLInputElement)?.value;
    }

    if (this.isAccessorySingleViewProduct()) {
      return this.defaultBackgroundVisualizerImage || this.frame_default_url || this.mainframe;
    }

    return this.threeService.getCanvasDataURL();
  }

  private toOptionIdArray(value: any): any[] {
    if (Array.isArray(value)) {
      return value.filter(optionid => optionid !== undefined && optionid !== null && optionid !== '');
    }

    if (value !== undefined && value !== null && value !== '') {
      return [value];
    }

    return [];
  }

  private sameOptionId(a: any, b: any): boolean {
    return `${a}` === `${b}`;
  }

  private orderedAccessoryPreviewOptions(
    field: ProductField,
    currentValue: any,
    previousValue: any,
    options: ProductOption[]
  ): ProductOption[] {
    if (!this.isAccessoryOrderProduct() || Number(field?.fieldtypeid) !== 3) {
      return [];
    }

    const currentIds = this.toOptionIdArray(currentValue);
    const previousIds = this.toOptionIdArray(previousValue);
    const existingOrder = this.accessorySelectionOrderByField[field.fieldid] || previousIds;
    const retainedOrder = existingOrder.filter(id =>
      currentIds.some(currentId => this.sameOptionId(currentId, id))
    );
    const addedIds = currentIds.filter(id =>
      !previousIds.some(previousId => this.sameOptionId(previousId, id)) &&
      !retainedOrder.some(retainedId => this.sameOptionId(retainedId, id))
    );
    const nextOrder = [...retainedOrder, ...addedIds];

    this.accessorySelectionOrderByField[field.fieldid] = nextOrder;

    return nextOrder
      .map(id => options.find(option => this.sameOptionId(option.optionid, id)))
      .filter((option: ProductOption | undefined): option is ProductOption => !!option);
  }

  private selectedOptionIds(selectedOption: any): any[] {
    if (Array.isArray(selectedOption)) {
      return selectedOption
        .map(option => option?.optionid)
        .filter(optionid => optionid !== undefined && optionid !== null && optionid !== '');
    }

    if (selectedOption?.optionid !== undefined && selectedOption?.optionid !== null && selectedOption?.optionid !== '') {
      return [selectedOption.optionid];
    }

    return [];
  }

  private updateAccessory2DPreview(field: ProductField, selectedOption: any): void {
    if (!this.isAccessoryOrderProduct() || Number(field?.fieldtypeid) !== 3) return;

    const selectedOptions = Array.isArray(selectedOption)
      ? selectedOption
      : selectedOption
        ? [selectedOption]
        : [];
    const previewOption = [...selectedOptions]
      .reverse()
      .find(option => typeof option?.optionimage === 'string' && option.optionimage.trim() !== '');

    if (!previewOption) return;

    const imageUrl = this.apiUrl + '/api/public' + previewOption.optionimage;
    this.accessoriesPreviewImageUrl = imageUrl;
    this.threeService.updateTextures2d(imageUrl, '');
    this.update2DContainerHeightFromFrame();
    setTimeout(() => this.threeService.refit2d(), 0);
  }

  private update2DTexturesForSelection(): void {
    if (!this.threeService) return;

    const hasFrame = !!this.mainframe;
    const renderBackgroundOnly = this.shouldUseBackgroundOnlyPreview || !hasFrame;
    const frameUrl = renderBackgroundOnly ? this.background_color_image_url : this.mainframe;

    if (!frameUrl) return;
    const backgroundUrl = renderBackgroundOnly ? '' : this.background_color_image_url;
    this.threeService.setZoomHoleEnabled(!renderBackgroundOnly);
    this.threeService.setFullCanvasZoom(false);
    this.threeService.updateTextures2d(frameUrl, backgroundUrl || '');
    this.update2DContainerHeightFromFrame();
    // After container resizes based on frame, refit background into frame hole
    setTimeout(() => this.threeService.refit2d(), 0);
  }

  private canUse2DZoom(): boolean {
    if (this.is3DOn) return false;
    if (this.hasBackgroundOnlyPreviewImage) {
      return this.isBackgroundZoomEnabled;
    }
    return true;
  }

  private setFullCanvasZoomState(enabled: boolean): void {
    const container = this.containerRef?.nativeElement;
    if (enabled && container) {
      if (this.previousZoomFactor === null) {
        this.previousZoomFactor = this.threeService.getZoomFactor();
      }
      this.threeService.setZoomFactor(this.fullCanvasZoomFactor);
      const rect = container.getBoundingClientRect();
      this.threeService.setZoom(rect.width / 2, rect.height / 2);
      this.isZooming = true;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(true));
    } else {
      if (this.previousZoomFactor !== null) {
        this.threeService.setZoomFactor(this.previousZoomFactor);
        this.previousZoomFactor = null;
      }
      this.isZooming = false;
      this.ngZone.runOutsideAngular(() => this.threeService.enableZoom(false));
    }
    this.threeService.setFullCanvasZoom(enabled);
  }

  /**
   * If an option itself has subdata, fetch them (sublist) and add subfields.
   */
  private processSelectedOption(params: any, parentField: ProductField, option: ProductOption): Observable<any> {
    if (!option?.subdatacount || option.subdatacount <= 0) return of(null);

    const parentLevel = this.resolveFieldLevel(parentField);
    if (parentLevel >= this.MAX_NESTING_LEVEL) return of(null);
    const masterParentFieldId = parentField.masterparentfieldid || parentField.fieldid;

    return this.apiService.sublist(
      params,
      parentLevel + 1,
      parentField.fieldtypeid,
      option.fieldoptionlinkid,
      option.optionid,
      masterParentFieldId,
      this.supplier_id,
      this.recipeid
    ).pipe(
      takeUntil(this.destroy$),
      switchMap((subFieldResponse: any) => {
        const sublist = subFieldResponse?.[0]?.data;
        if (!Array.isArray(sublist)) return of(null);

        // filter to only fields that we know how to handle
        const relevant = sublist.filter((subfield: ProductField) =>
          [3, 5, 20, 21, 25, 18, 6].includes(subfield.fieldtypeid)
        );

        if (relevant.length === 0) return of(null);

        return from(relevant).pipe(
          mergeMap(subfield => this.processSubfield(params, subfield, parentField, parentLevel + 1)),
          toArray()
        );
      }),
      catchError(err => {
        console.error('Error processing selected option:', err);
        return of(null);
      })
    );
  }

  /**
   * Insert subfield into parameters_data (if not already present), add form control, and load its options.
   */
  private processSubfield(
    params: any,
    subfield: ProductField,
    parentField: ProductField,
    level: number
  ): Observable<any> {
    const apiChildren = subfield.subchild;
    const subfieldForState = { ...subfield, subchild: [] as ProductField[] };

    subfieldForState.parentFieldId = parentField.fieldid;
    subfieldForState.level = level;
    subfieldForState.masterparentfieldid = parentField.masterparentfieldid || parentField.fieldid;
    subfieldForState.allparentFieldId = parentField.allparentFieldId
      ? `${parentField.allparentFieldId},${subfieldForState.fieldid}`
      : `${parentField.fieldid},${subfieldForState.fieldid}`;

    const alreadyExistsFlat = this.parameters_data.some(f => f.fieldid === subfieldForState.fieldid && f.allparentFieldId === subfieldForState.allparentFieldId);
    if (alreadyExistsFlat) {
      return of(null); // Do not process or add if it already exists in the flat list
    }

    // Add to the flat list
    const parentIndex = this.parameters_data.findIndex(f => f.fieldid === parentField.fieldid && f.allparentFieldId === parentField.allparentFieldId);
    if (parentIndex !== -1) {
      this.parameters_data.splice(parentIndex + 1, 0, subfieldForState);
    } else {
      this.parameters_data.push(subfieldForState);
    }

    // Add to the nested subchild array of the parent, only if not already present
    if (!parentField.subchild) {
      parentField.subchild = [];
    }
    const alreadyExistsNested = parentField.subchild.some(f => f.fieldid === subfieldForState.fieldid && f.allparentFieldId === subfieldForState.allparentFieldId);
    if (!alreadyExistsNested) {
      parentField.subchild.push(subfieldForState);
    }

    this.addSubfieldFormControlSafe(subfieldForState);

    const existingResponseOptions = Array.isArray(subfieldForState.optionsvalue)
      ? subfieldForState.optionsvalue
      : [];

    const children$: Observable<any> = (Array.isArray(apiChildren) && apiChildren.length > 0)
      ? from(apiChildren).pipe(
        concatMap((child: ProductField) => this.processSubfield(params, child, subfieldForState, level + 1)),
        toArray()
      )
      : of(null);

    const shouldRefreshExistingOptions = existingResponseOptions.length > 0
      && this.shouldRefreshSubfieldOptionsForPrices(existingResponseOptions);

    const options$: Observable<any> = subfieldForState.field_has_sub_option
      && (existingResponseOptions.length === 0 || shouldRefreshExistingOptions)
      ? this.loadSubfieldOptions(params, subfieldForState)
      : existingResponseOptions.length > 0
      ? this.useExistingSubfieldOptions(params, subfieldForState, existingResponseOptions)
      : of(null);

    return children$.pipe(
      switchMap(() => options$),
      catchError(err => {
        console.error('Error in processSubfield:', err);
        this.removeFieldSafely(subfieldForState.fieldid, subfieldForState.allparentFieldId);
        return of(null);
      })
      );
  }

  private useExistingSubfieldOptions(
    params: any,
    subfield: ProductField,
    responseOptions: ProductOption[]
  ): Observable<any> {
    const filteredOptions = Array.isArray(responseOptions)
      ? responseOptions.filter((opt: any) =>
        opt?.availableForEcommerce === undefined || opt?.availableForEcommerce === 1
      )
      : [];

    if (filteredOptions.length === 0) {
      this.removeFieldSafely(subfield.fieldid, subfield.allparentFieldId);
      return of(null);
    }

    this.option_data[subfield.fieldid] = filteredOptions;
    this.filteredOptions[subfield.fieldid] = [...filteredOptions];
    this.markDerivedDirty();

    if (!this.searchCtrl[subfield.fieldid]) {
      this.searchCtrl[subfield.fieldid] = new FormControl('');
    }

    const control = this.orderForm.get(`field_${subfield.fieldid}`);
    if (control) {
      const valueToSet = this.getInitialOptionValueForField(subfield, params);

      control.setValue(valueToSet, { emitEvent: false });

      if (valueToSet !== null && valueToSet !== '' && (!Array.isArray(valueToSet) || valueToSet.length > 0)) {
        setTimeout(() => this.handleOptionSelectionChange(params, subfield, valueToSet, true), 0);
      }
    }

    this.cd.markForCheck();
    return of(filteredOptions);
  }

  private shouldRefreshSubfieldOptionsForPrices(responseOptions: ProductOption[]): boolean {
    return responseOptions.some(option =>
      Number(option?.hasprice) === 1 && this.getPositiveOptionPrice(option) === null
    );
  }

  /**
   * Load options for a subfield using filterbasedlist + getOptionlist
   */
  private loadSubfieldOptions(params: any, subfield: ProductField): Observable<any> {
    return this.apiService.filterbasedlist(params, '', String(subfield.fieldtypeid), String(subfield.fieldid), this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType).pipe(
      takeUntil(this.destroy$),
      switchMap((filterData: any) => {
        if (!filterData?.[0]?.data?.optionarray) return of(null);

        const filterresponseData = filterData[0].data;

        if ([3, 5, 20, 21, 25].includes(subfield.fieldtypeid)) {
          let matrial = 0;
          let filter = '';

          if (subfield.fieldtypeid === 3 || subfield.fieldtypeid === 25) {
            matrial = 0;
            filter = filterresponseData.optionarray[subfield.fieldid];
          } else if (subfield.fieldtypeid === 5 || subfield.fieldtypeid === 20 || subfield.fieldtypeid === 21) {
            matrial = 2;
            this.colorLabelName = subfield.labelnamecode;
            filter = filterresponseData.coloridsarray;
          }

          return this.apiService.getOptionlist(
            params,
            subfield.level,
            subfield.fieldtypeid,
            matrial,
            subfield.fieldid,
            filter,
            this.recipeid
          ).pipe(
            takeUntil(this.destroy$),
            map((optionData: any) => {
              const optionListData = optionData?.[0]?.data?.[0];
              const options = optionListData?.optionsvalue || [];
              const filteredOptions = Array.isArray(options)
                ? options.filter((opt: any) =>
                  opt.availableForEcommerce === undefined || opt.availableForEcommerce === 1
                )
                : [];

              if (filteredOptions.length === 0) {
                // If no options, remove the subfield and return null
                this.removeFieldSafely(subfield.fieldid);
                return null;
              }
              
              this.applyOptionListQuantityMetadata(subfield, optionListData, filteredOptions);
              this.option_data[subfield.fieldid] = filteredOptions;
              this.markDerivedDirty();
              // Preserve existing search control when reloading same subfield; otherwise create
              if (!this.searchCtrl[subfield.fieldid]) {
                this.searchCtrl[subfield.fieldid] = new FormControl('');
              }
              const currentTerm = this.enableSelectSearch
                ? (this.searchCtrl[subfield.fieldid].value || '').toString().toLowerCase().trim()
                : '';
              const allSub = this.option_data[subfield.fieldid] || [];
              this.filteredOptions[subfield.fieldid] = currentTerm === ''
                ? [...allSub]
                : allSub.filter((opt: any) => (opt?.optionname || '').toLowerCase().includes(currentTerm));

              this.searchCtrl[subfield.fieldid].valueChanges
                .pipe(
                  debounceTime(150),
                  map(v => (v || '').toString().toLowerCase().trim()),
                  distinctUntilChanged(),
                  takeUntil(this.destroy$)
                )
                .subscribe(term => {
                  const all = this.option_data[subfield.fieldid] || [];
                  if (!this.enableSelectSearch) {
                    this.filteredOptions[subfield.fieldid] = [...all];
                    this.cd.markForCheck();
                    return;
                  }
                  this.filteredOptions[subfield.fieldid] = term === '' ? [...all] : all.filter(opt =>
                    (opt?.optionname || '').toLowerCase().includes(term)
                  );
                  this.cd.markForCheck();
                });
              // set default value safely (without emitting)
              const control = this.orderForm.get(`field_${subfield.fieldid}`);
              if (control) {
                const valueToSet = this.getInitialOptionValueForField(subfield, params);

                control.setValue(valueToSet, { emitEvent: false });

                if (valueToSet !== null && valueToSet !== '' && valueToSet !== undefined) {
                  // small microtask to avoid synchronous reentrancy issues
                  setTimeout(() => this.handleOptionSelectionChange(params, subfield, valueToSet, true), 0);
                }
              }

              return filteredOptions;
            }),
            catchError(err => {
              console.error('Error loading subfield options:', err);
              this.removeFieldSafely(subfield.fieldid);
              return of(null);
            })
          );
        }

        // if not a handled fieldtype, just return null
        return of(null);
      }),
      catchError(err => {
        console.error('Error fetching subfield filter data:', err);
        this.removeFieldSafely(subfield.fieldid);
        return of(null);
      })
    );
  }

  /**
   * Add a control only if it doesn't already exist.
   */
  private addSubfieldFormControlSafe(subfield: ProductField): void {
    const controlName = `field_${subfield.fieldid}`;

    if (this.orderForm.get(controlName)) {
      return;
    }

    const formControl = this.fb.control(
      subfield.value || '',
      subfield.mandatory == 1 ? [Validators.required] : []
    );

    this.orderForm.addControl(controlName, formControl);
  }

  private applyOptionListQuantityMetadata(field: ProductField, optionListData: any, options: ProductOption[]): void {
    const quantityColumns = optionListData?.optionsselectedcolumns;
    field.optionsselectedcolumns = quantityColumns;

    if (!Array.isArray(options)) {
      return;
    }

    options.forEach(option => {
      option.optionsselectedcolumns = option.optionsselectedcolumns ?? quantityColumns;
    });
  }

  @HostListener('window:scroll', [])
  onWindowScroll() {
    this.checkScroll();
  }
  private checkScroll() {
    if (!this.stickyEl) return;
    // true when the top of the element is at or above the viewport top
    this.isScrolled = this.stickyEl.nativeElement.getBoundingClientRect().top <= 0;
  }
  /**
   * Remove a field from parameters_data and the form safely.
   */
  private removeFieldSafely(fieldId: number, fieldPath?: string): void {
    if (!fieldPath) {
      const field = this.parameters_data.find(f => f.fieldid === fieldId);
      if (!field) return;
      fieldPath = field.allparentFieldId || fieldId.toString();
    }

    this.parameters_data = this.parameters_data.filter(
      f => !(f.fieldid === fieldId && f.allparentFieldId === fieldPath)
    );
    this.markDerivedDirty();

    const controlName = `field_${fieldId}`;
    if (this.orderForm.contains(controlName)) {
      this.orderForm.removeControl(controlName);
    }

    if (this.option_data[fieldId]) {
      delete this.option_data[fieldId];
      this.markDerivedDirty();
    }

    this.cd.markForCheck();
  }

  private clearExistingSubfields(parentFieldId: number, parentPath?: string): void {
    // 1. Determine the parent path
    if (!parentPath) {
      const parent = this.parameters_data.find(f => f.fieldid === parentFieldId);
      if (!parent) return;
      parentPath = parent.allparentFieldId || parent.fieldid.toString();
    }

    // 2. Special handling for main field (has no parentFieldId)
    const isMainField = !this.parameters_data.some(f =>
      f.fieldid === parentFieldId && f.parentFieldId
    );

    // 3. Find fields to remove - different matching for main vs nested fields
    const fieldsToRemove = this.parameters_data.filter(f => {
      if (!f.allparentFieldId) return false;

      if (isMainField) {
        // For main field, match either:
        // - Direct children: allparentFieldId === "mainId"
        // - Descendants: allparentFieldId.startsWith("mainId,")
        return f.allparentFieldId === parentPath ||
          f.allparentFieldId.startsWith(`${parentPath},`);
      } else {
        // For nested fields, only match proper descendants
        return f.allparentFieldId.startsWith(`${parentPath},`);
      }
    });

    if (fieldsToRemove.length === 0) return;

    this.removeSelectedOptionData(fieldsToRemove);

    // 4. Remove from flat list
    this.parameters_data = this.parameters_data.filter(f =>
      !fieldsToRemove.some(toRemove =>
        toRemove.fieldid === f.fieldid &&
        toRemove.allparentFieldId === f.allparentFieldId
      )
    );
    this.markDerivedDirty();

    // 5. Clean nested structure
    this.cleanNestedStructure(parentFieldId, fieldsToRemove, isMainField);

    // 6. Remove form controls and clean up
    fieldsToRemove.forEach(field => {
      const controlName = `field_${field.fieldid}`;
      if (this.orderForm.contains(controlName)) {
        this.orderForm.removeControl(controlName);
      }
      delete this.option_data[field.fieldid];
      delete this.filteredOptions[field.fieldid];
      delete this.searchCtrl[field.fieldid];
    });

    this.markDerivedDirty();
    this.cd.markForCheck();
  }

  private cleanNestedStructure(parentFieldId: number, fieldsToRemove: ProductField[], isMainField: boolean) {
    const fieldsToRemoveSet = new Set(fieldsToRemove.map(f => f.fieldid));

    // Handle main field specially
    if (isMainField) {
      const mainField = this.parameters_data.find(f => f.fieldid === parentFieldId);
      if (mainField?.subchild) {
        mainField.subchild = mainField.subchild.filter(child =>
          !fieldsToRemoveSet.has(child.fieldid)
        );
      }
      return;
    }

    // Recursive cleaner for nested fields
    const cleanSubchild = (field: ProductField) => {
      if (!field.subchild) return;

      field.subchild = field.subchild.filter(child =>
        !fieldsToRemoveSet.has(child.fieldid)
      );

      field.subchild.forEach(cleanSubchild);
    };

    this.parameters_data.forEach(cleanSubchild);
  }

  /**
   * Update field's value, valueid and optionsvalue, used after selection processing.
   */

  private updateFieldValues(field: ProductField, selectedOption: any = [], fundebug: string = ""): void {
    const fieldInState = this.parameters_data.find(
      f => f.fieldid === field.fieldid && f.allparentFieldId === field.allparentFieldId
    );
 
    const targetField = fieldInState || field;
    const control = this.orderForm.get(`field_${targetField.fieldid}`);
    const currentValue = control ? control.value : null;

    const resetDefaults = () => {
      targetField.id = targetField.fieldid ?? '';
      targetField.labelname = targetField.fieldname ?? '';
      targetField.type = targetField.fieldtypeid ?? '';
      targetField.optionid = '';
      targetField.optionvalue = [];
      targetField.optionquantity = '';
      targetField.valueid = '';
      targetField.optiondefault = targetField.optiondefault ?? '';
      targetField.issubfabric = targetField.issubfabric ?? '';
      targetField.labelnamecode = targetField.labelnamecode ?? '';
      targetField.fabricorcolor = targetField.fabricorcolor ?? '';
      targetField.widthfraction = '';
      targetField.widthfractiontext = '';
      targetField.dropfraction = '';
      targetField.dropfractiontext = '';
      targetField.showfieldonjob = targetField.showfieldonjob ?? '';
      targetField.showFieldOnCustomerPortal = targetField.showFieldOnCustomerPortal ?? '';
      targetField.globaledit = false;
      targetField.numberfraction = targetField.numberfraction ?? '';
      targetField.numberfractiontext = '';
      targetField.mandatory = targetField.mandatory ?? '';
      targetField.fieldInformation = targetField.fieldInformation ?? '';
      targetField.editruleoverride = targetField.editruleoverride ?? '';
    };

    resetDefaults();
    if (this.hasSelectableOptionValue(selectedOption)) {
      const processOption = (opt: any) => {
        const optionQty = this.getOptionQuantity(field, opt);

        const transformedOption = {
          optionvalue: Number(opt.optionid),
          fieldtypeid: field.fieldtypeid,
          optionqty: optionQty,
          fieldoptionlinkid: opt.fieldoptionlinkid,
          fieldid: field.fieldid,
          hasprice: this.optionHasPrice(opt) ? 1 : 0
        };

        const index = this.selected_option_data.findIndex(
          o => this.sameSelectedOptionDataItem(o, transformedOption)
        );

        if (index > -1) {
          this.selected_option_data[index] = transformedOption;
        } else {
          this.selected_option_data.push(transformedOption);
        }
      };

      if (Array.isArray(selectedOption)) {
        selectedOption.forEach(opt => processOption(opt));
      } else {
        processOption(selectedOption);
      }
    }
    if (currentValue === null || currentValue === undefined || currentValue === '' ||
      (Array.isArray(currentValue) && currentValue.length === 0)) {
  
      if (field.fieldtypeid == 34 || field.fieldtypeid == 17 || field.fieldtypeid == 13) {
        targetField.labelname = targetField.fieldname ?? '';
        targetField.valueid = selectedOption?.fieldoptionlinkid ? String(selectedOption.fieldoptionlinkid) : '';
        targetField.optionid = String(selectedOption.optionid);
        targetField.value = String(selectedOption.optionid);
        targetField.optionvalue = [selectedOption];
        targetField.optionquantity = '1';
        targetField.valuename = String(selectedOption.optionname);
      } else {
        targetField.value = '';
        targetField.valueid = '';
        targetField.optionid = '';
        targetField.optionvalue = [];
        targetField.optionquantity = '';
      }

    } else if (selectedOption !== null) {
      if (Array.isArray(selectedOption)) {
        if ([14, 34, 17, 13, 4].includes(field.fieldtypeid)) {
          const ids = selectedOption.map(opt => String(opt.optionid)).join(',');
          targetField.value = ids;
          targetField.optiondefault = ids;
          targetField.optionquantity = '';
          targetField.valueid =
            field.fieldtypeid === 13
              ? selectedOption.map(opt => String(opt.id)).join(',')
              : field.fieldtypeid === 34
                ? ids
                : '';
        } else {
          targetField.value = selectedOption.map(opt => opt.optionname).join(', ');
          targetField.valueid = selectedOption.map(opt => String(opt.fieldoptionlinkid)).join(',');
          targetField.optionquantity = selectedOption.map(() => '1').join(',');
        }

        targetField.labelname = selectedOption.map(opt => opt.optionname).join(', ');
        targetField.optionid = selectedOption.map(opt => String(opt.optionid)).join(',');
        targetField.optionvalue = selectedOption;
        targetField.optionquantity = selectedOption
          .map(opt => String(this.getOptionQuantity(targetField, opt)))
          .join(',');
      }

      else if (selectedOption && selectedOption.optionname) {
        targetField.labelname = targetField.fieldname ?? '';
        targetField.valueid = selectedOption?.fieldoptionlinkid ? String(selectedOption.fieldoptionlinkid) : '';

        targetField.optionid = String(selectedOption.optionid);
        if ([17, 13,34].includes(field.fieldtypeid)) {
          targetField.value = String(selectedOption.optionid);
          targetField.valuename = String(selectedOption.optionname);
        } else {
          targetField.value = String(selectedOption.optionname);
        }
        targetField.optionvalue = [selectedOption];
        targetField.optionquantity = String(this.getOptionQuantity(targetField, selectedOption));
      }
      else {
        targetField.value = String(selectedOption) ?? '';
      }
    };

    let fractionValue: any;
    const selectedUnitOption = this.unitOption?.find(
      (opt: { optionid: any }) => `${opt.optionid}` === `${this.unittype}`
    );

    const unitName =
      (this.unitOption && selectedUnitOption?.optionname) || this.unittypename || 'unit';

    if (this.widthField && [7, 8, 11, 31, 34].includes(targetField.fieldtypeid)) {
      if (this.showFractions) {
        fractionValue = Number(this.orderForm.get('widthfraction')?.value) || 0;
        const selectedInchesOption = this.inchfraction_array.find(
          (opt) => String(opt.decimalvalue) === String(fractionValue)
        );

        if (selectedInchesOption) {
          this.widthField.widthfraction = `${selectedInchesOption?.id || 0}_${unitName}_${this.inchfractionselected}_${fractionValue}`;
          this.widthField.widthfractiontext = selectedInchesOption.name;
        } else {
          this.widthField.widthfraction = `0_${unitName}_${this.inchfractionselected}_0`;
        }
      } else {
        this.widthField.widthfraction = `0_${unitName}_${this.inchfractionselected}_0`;
      }
    }

    if (this.dropField && [9, 10, 12, 32, 34].includes(targetField.fieldtypeid)) {
      if (this.showFractions) {
        fractionValue = Number(this.orderForm.get('dropfraction')?.value) || 0;
        const selectedInchesOption = this.inchfraction_array.find(
          (opt) => String(opt.decimalvalue) === String(fractionValue)
        );

        if (selectedInchesOption) {
          this.dropField.dropfraction = `${selectedInchesOption?.id || 0}_${unitName}_${this.inchfractionselected}_${fractionValue}`;
          this.dropField.dropfractiontext = selectedInchesOption.name;
        } else {
          this.dropField.dropfraction = `0_${unitName}_${this.inchfractionselected}_0`;
        }
      } else {
        this.dropField.dropfraction = `0_${unitName}_${this.inchfractionselected}_0`;
      }
    }

    const effectiveLevel = this.resolveFieldLevel(field);
    if ((field.fieldtypeid === 5 && effectiveLevel === 2) || field.fieldtypeid === 20) {
      this.selected_img_option = targetField.optionid;
      const pickedOption = Array.isArray(selectedOption)
        ? selectedOption[selectedOption.length - 1]
        : selectedOption;
      this.selected_color_option = pickedOption || null;
    }

    if(field.fieldtypeid == 3){
      // Shutter
      if(this.category == 5){
          const chosen_field_name = this.normalizeFieldName(field.fieldname);
          if(this.hinge_color_field_names.includes(chosen_field_name)){
            this.shutter_selected_img_options.hingecolour = Number(targetField.optionid) || 0;
          }
          if(this.color_field_names.includes(chosen_field_name)){
            this.shutter_selected_img_options.color = Number(targetField.optionid) || 0;
          }
     }else{
       const chosen_field_name = this.normalizeFieldName(field.fieldname);
        if(chosen_field_name === this.frameColorKey){
          this.selected_frame_option = Number(targetField.optionid) || 0;
           const pickedOption = Array.isArray(selectedOption)
          ? selectedOption[selectedOption.length - 1]
          : selectedOption;
         this.selected_framecolor_option = pickedOption || null;
        }
        if(chosen_field_name === this.curtainColorKey){
          this.selected_curtain_option = Number(targetField.optionid) || 0;
            const pickedOption = Array.isArray(selectedOption)
          ? selectedOption[selectedOption.length - 1]
          : selectedOption;
          this.selected_curtaincolor_option = pickedOption || null;
        }
     }
    }
     // Accessories
     if(field.fieldtypeid == 3 && this.category == 2){
        this.selected_list_data[field.fieldid] = this.selectedOptionIds(selectedOption);
     }
    this.get_freesample()
  }

  private hasSelectableOptionValue(selectedOption: any): boolean {
    if (Array.isArray(selectedOption)) {
      return selectedOption.some(option => option && typeof option === 'object' && option.optionid !== undefined);
    }

    return selectedOption && typeof selectedOption === 'object' && selectedOption.optionid !== undefined;
  }

  private sameSelectedOptionDataItem(current: SelectProductOption, next: SelectProductOption): boolean {
    if (current.fieldoptionlinkid || next.fieldoptionlinkid) {
      return String(current.fieldoptionlinkid || '') === String(next.fieldoptionlinkid || '');
    }

    return Number(current.fieldid) === Number(next.fieldid) &&
      Number(current.optionvalue) === Number(next.optionvalue);
  }

  /**
   * Called on valueChanges; detects changed field_x controls and triggers handlers.
   */
  onFormChanges(values: any, params: any): void {
    this.isCalculatingPrice = false;
    if (!this.previousFormValue) {
      this.previousFormValue = { ...values };
      return;
    }
    if (values['qty'] !== this.previousFormValue['qty']) {
      this.normalizeMainQuantity();
    }
    if (values['widthfraction'] !== this.previousFormValue['widthfraction'] && this.widthField) {
      let mainWidth = Number(this.orderForm.get('field_' + this.widthField.fieldid)?.value) || 0;
      let fractionValue = Number(values['widthfraction']) || 0;
      const totalWidth = mainWidth + fractionValue;
      this.width = totalWidth;
      this.updateFieldValues(this.widthField, mainWidth, 'Totalwidth');
      this.threeService.setDimensions(this.width, this.drop);
      this.updateShowDimensionsToggle();
    }
    if (values['dropfraction'] !== this.previousFormValue['dropfraction'] && this.dropField) {
      let mainDrop = Number(this.orderForm.get('field_' + this.dropField.fieldid)?.value) || 0;
      let fractionValue = Number(values['dropfraction']) || 0;
      const totalDrop = mainDrop + fractionValue;
      this.drop = totalDrop;
      this.updateFieldValues(this.dropField, mainDrop, 'TotalDrop');
      this.threeService.setDimensions(this.width, this.drop);
      this.updateShowDimensionsToggle();
    }
    for (const key in values) {
      if (!key.startsWith('field_')) continue;

      if (values[key] !== this.previousFormValue[key]) {
        const fieldId = parseInt(key.replace('field_', ''), 10);
        const field = this.parameters_data.find(f => f.fieldid === fieldId);
   
        if (field && [3, 5, 20, 21, 25].includes(field.fieldtypeid)) {
          // Trigger selection change handler
          this.handleOptionSelectionChange(params, field, values[key], false, this.previousFormValue[key]);
        } else if (field && field.fieldtypeid === 34) {
          this.handleUnitTypeChange(values[key], params);
          this.handleRestOptionChange(params, field, values[key]);
        } else if (field && [14, 18, 6, 29].includes(field.fieldtypeid)) {
          this.handleRestChange(params, field, values[key]);
        } else if (field && [7, 8, 11, 31].includes(field.fieldtypeid)) {
          this.handleWidthChange(params, field, values[key]);
        } else if (field && [9, 10, 12, 32].includes(field.fieldtypeid)) {
          this.handleDropChange(params, field, values[key]);
        } else if (field) {
          this.handleRestOptionChange(params, field, values[key]);
        }
      }
      //console.log('parameters_data after form updated:', JSON.parse(JSON.stringify(this.parameters_data)));
    }
    this.previousFormValue = { ...values };
    this.priceUpdate.next();
    this.updateAccordionData();
  }
  private removeSelectedOptionData(fields: ProductField[]): void {
    const allLinkIdsToRemove = new Set<number>();

    fields.forEach(field => {
      if (field.fieldtypeid === 3) {
        const controlName = `field_${field.fieldid}`;
        const previousValue = this.previousFormValue ? this.previousFormValue[controlName] : undefined;

        if (previousValue !== null && previousValue !== undefined && previousValue !== '') {
          const options = this.option_data[field.fieldid];
          if (options) {
            const previousValues = Array.isArray(previousValue) ? previousValue : [previousValue];
            previousValues.forEach(val => {
              const selectedOption = options.find(opt => `${opt.optionid}` === `${val}`);
              if (selectedOption && selectedOption.fieldoptionlinkid) {
                allLinkIdsToRemove.add(selectedOption.fieldoptionlinkid);
              }
            });
          }
        }
      }
    });

    if (allLinkIdsToRemove.size > 0) {
      this.selected_option_data = this.selected_option_data.filter(
        item => !item.fieldoptionlinkid || !allLinkIdsToRemove.has(item.fieldoptionlinkid)
      );
      this.markDerivedDirty();
    }
  }
  hasContent(htmlOrText: string | undefined): boolean {
    if (!htmlOrText) return false; // empty or undefined

    // Create a temporary div to parse HTML if present
    const div = document.createElement('div');
    div.innerHTML = htmlOrText;

    // Get the text content (ignores HTML tags) and trim it
    const text = div.textContent ?? '';
    if (text.trim().length > 0) {
      return true;
    }


    // Also treat embed-only HTML (for example iframe-only content) as valid.
    return div.querySelector('iframe, img, video, audio, object, embed') !== null;
  }

  private extractPlainTextDescription(htmlOrText: string | undefined): string {
    if (!htmlOrText) {
      return '';
    }

    const div = document.createElement('div');
    div.innerHTML = htmlOrText;

    return (div.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private updateAccessoriesMetaDescriptionFromOption(option: any): void {
    if (this.category !== 2) {
      this.accessoriesMetaDescription = '';
      return;
    }

    const description = String(
      option?.metadescription ||
      option?.meta_description ||
      ''
    );

    this.accessoriesMetaDescription = this.extractPlainTextDescription(description);
  }

  private toSafeHtml(html: string | undefined): SafeHtml | '' {
    if (!html) {
      return '';
    }
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
  private handleWidthChange(params: any, field: ProductField, value: any): void {
    let fractionValue = 0;

    if (this.showFractions) {
      fractionValue = Number(this.orderForm.get('widthfraction')?.value) || 0;
    }

    const totalWidth = Number(value) + fractionValue;
    this.width = totalWidth;
    this.updateFieldValues(field, value, 'Totalwidth');
    this.threeService.setDimensions(this.width, this.drop);
    // Only update toggle visibility; do not auto-change mode
    this.updateShowDimensionsToggle();
  }
  private syncDimensionTotalsFromField(field: ProductField): void {
    const control = this.orderForm.get(`field_${field.fieldid}`);
    if (!control) {
      return;
    }

    if ([7, 8, 11, 31].includes(field.fieldtypeid)) {
      const fractionValue = this.showFractions
        ? Number(this.orderForm.get('widthfraction')?.value) || 0
        : 0;
      this.width = (Number(control.value) || 0) + fractionValue;
    } else if ([9, 10, 12, 32].includes(field.fieldtypeid)) {
      const fractionValue = this.showFractions
        ? Number(this.orderForm.get('dropfraction')?.value) || 0
        : 0;
      this.drop = (Number(control.value) || 0) + fractionValue;
    } else {
      return;
    }

    this.threeService.setDimensions(this.width, this.drop);
    this.updateShowDimensionsToggle();
  }

  private isRuleSelectableField(field: ProductField | null | undefined): boolean {
    return !!field && [3, 5, 20, 21].includes(Number(field.fieldtypeid));
  }

  private toRuleContextKey(value: any): string {
    const normalized = String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!normalized) {
      return '';
    }

    return /^[0-9]/.test(normalized) ? `_${normalized}` : normalized;
  }

  private getRuleFieldValue(field: ProductField): any {
    const control = this.orderForm.get(`field_${field.fieldid}`);
    if (control) {
      return control.value;
    }

    if (field.optionid !== undefined && field.optionid !== null && field.optionid !== '') {
      return field.optionid;
    }

    return field.value ?? '';
  }

  private getRuleFieldOptionName(field: ProductField): string {
    if (field.valuename) {
      return String(field.valuename);
    }

    const optionValues = Array.isArray(field.optionvalue) ? field.optionvalue : [];
    if (!optionValues.length) {
      return '';
    }

    return optionValues
      .map((option: any) => String(option?.optionname || '').trim())
      .filter(Boolean)
      .join(', ');
  }

  private normalizeRuleContextValue(field: ProductField, value: any): any {
    if (Array.isArray(value)) {
      return value.map(item => this.normalizeRuleContextValue(field, item));
    }

    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }

    const trimmed = String(value).trim();
    if (trimmed === '') {
      return '';
    }

    if ([7, 8, 9, 10, 11, 12, 31, 32].includes(Number(field.fieldtypeid))) {
      const numericValue = Number(trimmed);
      return Number.isFinite(numericValue) ? numericValue : trimmed;
    }

    return trimmed;
  }

  private buildRuleFormulaContext(): Record<string, any> {
    const fieldsContext: Record<string, any> = {};
    const context: Record<string, any> = {
      width: Number(this.width) || 0,
      drop: Number(this.drop) || 0,
      unittype: Number(this.unittype) || 0,
      supplier_id: Number(this.supplier_id) || 0,
      supplierid: Number(this.supplier_id) || 0,
      pricegroup: Number(this.pricegroup) || 0,
      fabricid: Number(this.fabricid) || 0,
      colorid: Number(this.colorid) || 0,
      fields: fieldsContext
    };

    (this.parameters_data || []).forEach((field) => {
      const rawValue = this.getRuleFieldValue(field);
      const normalizedValue = this.normalizeRuleContextValue(field, rawValue);
      const optionId = field.optionid ?? rawValue ?? '';
      const optionName = this.getRuleFieldOptionName(field);
      const fieldContext = {
        fieldid: field.fieldid,
        fieldtypeid: field.fieldtypeid,
        value: normalizedValue,
        rawvalue: rawValue,
        optionid: optionId,
        optionname: optionName,
        selection: field.selection ?? 0
      };

      context[`field_${field.fieldid}`] = normalizedValue;
      context[`field_${field.fieldid}_optionid`] = optionId;
      context[`field_${field.fieldid}_optionname`] = optionName;
      fieldsContext[field.fieldid] = fieldContext;

      const aliases = [
        this.toRuleContextKey(field.fieldname),
        this.toRuleContextKey(field.labelnamecode)
      ].filter(Boolean);

      aliases.forEach((alias) => {
        context[alias] = normalizedValue;
        context[`${alias}_optionid`] = optionId;
        context[`${alias}_optionname`] = optionName;
        fieldsContext[alias] = fieldContext;
      });
    });

    return context;
  }

  private evaluateRuleFormula(jsformula: any): any {
    const formula = String(jsformula || '').trim();
    if (!formula) {
      return undefined;
    }

    try {
      const body = /\breturn\b/.test(formula) ? formula : `return (${formula});`;
      return new Function('context', `with (context) { ${body} }`)(this.buildRuleFormulaContext());
    } catch (error) {
      console.warn('Failed to evaluate jsformula rule:', formula, error);
      return undefined;
    }
  }

  private collectRuleValueCandidates(value: any, candidates: any[] = []): any[] {
    if (value === null || value === undefined || value === '') {
      return candidates;
    }

    if (Array.isArray(value)) {
      value.forEach(item => this.collectRuleValueCandidates(item, candidates));
      return candidates;
    }

    if (typeof value === 'object') {
      [
        'optionid',
        'id',
        'value',
        'optionvalue',
        'optionname',
        'name',
        'label',
        'optioncode',
        'fieldoptionlinkid'
      ].forEach((key) => {
        if (Object.prototype.hasOwnProperty.call(value, key)) {
          this.collectRuleValueCandidates(value[key], candidates);
        }
      });
      return candidates;
    }

    candidates.push(value);

    if (typeof value === 'string' && value.includes(',')) {
      value
        .split(',')
        .map(item => item.trim())
        .filter(Boolean)
        .forEach(item => candidates.push(item));
    }

    return candidates;
  }

  private getSelectableOptionsForField(field: ProductField): ProductOption[] {
    const options = this.option_data[field.fieldid] || field.optionsvalue || [];
    return Array.isArray(options) ? options : [];
  }

  private findRuleOptionMatch(options: ProductOption[], candidate: any): ProductOption | null {
    if (candidate === null || candidate === undefined || candidate === '') {
      return null;
    }

    const normalizedCandidate = String(candidate).trim().toLowerCase();
    if (!normalizedCandidate) {
      return null;
    }

    const numericCandidate = Number(candidate);
    const hasNumericCandidate = normalizedCandidate !== '' && Number.isFinite(numericCandidate);

    return options.find((option: any) => {
      const optionId = String(option?.optionid ?? '').trim().toLowerCase();
      const optionName = String(option?.optionname ?? '').trim().toLowerCase();
      const optionCode = String(option?.optioncode ?? '').trim().toLowerCase();
      const fieldOptionLinkId = String(option?.fieldoptionlinkid ?? '').trim().toLowerCase();

      if (optionId && optionId === normalizedCandidate) {
        return true;
      }

      if (optionName && optionName === normalizedCandidate) {
        return true;
      }

      if (optionCode && optionCode === normalizedCandidate) {
        return true;
      }

      if (fieldOptionLinkId && fieldOptionLinkId === normalizedCandidate) {
        return true;
      }

      if (!hasNumericCandidate) {
        return false;
      }

      return Number(option?.optionid) === numericCandidate ||
        Number(option?.fieldoptionlinkid) === numericCandidate;
    }) || null;
  }

  private resolveRuleSelectableValue(field: ProductField, rule: any, evaluatedValue: any): RuleSelectableResolution | null {
    const options = this.getSelectableOptionsForField(field);
    if (!options.length) {
      return null;
    }

    const matches: ProductOption[] = [];
    const seen = new Set<string>();
    const candidates = [
      ...this.collectRuleValueCandidates(evaluatedValue),
      ...this.collectRuleValueCandidates(rule?.optionid),
      ...this.collectRuleValueCandidates(rule?.optionvalue)
    ];

    candidates.forEach((candidate) => {
      const match = this.findRuleOptionMatch(options, candidate);
      if (!match) {
        return;
      }

      const optionKey = `${match.optionid}`;
      if (seen.has(optionKey)) {
        return;
      }

      seen.add(optionKey);
      matches.push(match);
    });

    if (!matches.length) {
      return null;
    }

    const selectedOptions = field.selection == 1 ? matches : [matches[0]];
    const controlValue = field.selection == 1
      ? selectedOptions.map(option => option.optionid)
      : selectedOptions[0].optionid;

    return { controlValue, selectedOptions };
  }

  private normalizeRuleSelectionValue(value: any): string {
    if (Array.isArray(value)) {
      return value
        .map(item => String(item ?? '').trim())
        .filter(Boolean)
        .sort()
        .join(',');
    }

    return String(value ?? '').trim();
  }

  private getRenderedDescendantFields(field: ProductField): ProductField[] {
    const parentPath = field.allparentFieldId || String(field.fieldid);
    const isMainField = !this.parameters_data.some(item =>
      item.fieldid === field.fieldid && item.parentFieldId
    );

    return this.parameters_data.filter((item) => {
      if (!item.allparentFieldId) {
        return false;
      }

      if (isMainField) {
        return item.allparentFieldId === parentPath ||
          item.allparentFieldId.startsWith(`${parentPath},`);
      }

      return item.allparentFieldId.startsWith(`${parentPath},`);
    });
  }

  private isRuleSelectableWorkflowOutOfSync(field: ProductField, selectedOptions: ProductOption[]): boolean {
    const descendants = this.getRenderedDescendantFields(field);
    const expectsSubfields = selectedOptions.some(option => Number(option?.subdatacount || 0) > 0);

    if (expectsSubfields && descendants.length === 0) {
      return true;
    }

    if (!expectsSubfields && descendants.length > 0) {
      return true;
    }

    return descendants.some(descendant => !this.orderForm.contains(`field_${descendant.fieldid}`));
  }

  private shouldRerunRuleSelectableWorkflow(field: ProductField, currentValue: any, nextValue: any, selectedOptions: ProductOption[]): boolean {
    if (this.normalizeRuleSelectionValue(currentValue) !== this.normalizeRuleSelectionValue(nextValue)) {
      return true;
    }

    return this.isRuleSelectableWorkflowOutOfSync(field, selectedOptions);
  }

  private applyResolvedRuleValue(params: any, field: ProductField, rule: any): Observable<any> {
    const control = this.orderForm.get(`field_${field.fieldid}`);
    if (!control) {
      return of(null);
    }

    const evaluatedValue = this.evaluateRuleFormula(rule?.jsformula);

    if (this.isRuleSelectableField(field)) {
      const resolvedSelection = this.resolveRuleSelectableValue(field, rule, evaluatedValue);
      if (!resolvedSelection) {
        return of(null);
      }

      const currentValue = control.value;
      const shouldRerunWorkflow = this.shouldRerunRuleSelectableWorkflow(
        field,
        currentValue,
        resolvedSelection.controlValue,
        resolvedSelection.selectedOptions
      );

      control.setValue(resolvedSelection.controlValue, { emitEvent: false });

      if (shouldRerunWorkflow) {
        return this.handleOptionSelectionChange$(params, field, resolvedSelection.controlValue, false).pipe(
          tap(() => this.syncDimensionTotalsFromField(field))
        );
      }

      this.updateFieldValues(
        field,
        field.selection == 1 ? resolvedSelection.selectedOptions : resolvedSelection.selectedOptions[0],
        'rules update select stable'
      );
      this.syncDimensionTotalsFromField(field);
      return of(null);
    }

    const hasEvaluatedValue = evaluatedValue !== undefined && evaluatedValue !== null && evaluatedValue !== '';
    const controlValue = hasEvaluatedValue ? evaluatedValue : rule?.optionid;
    const fieldValue = hasEvaluatedValue ? evaluatedValue : rule?.optionvalue;
    const hasFallbackValue = fieldValue !== undefined && fieldValue !== null && fieldValue !== '' && rule?.optionid !== 0;

    if (!hasEvaluatedValue && !hasFallbackValue) {
      return of(null);
    }

    control.setValue(controlValue, { emitEvent: false });
    this.updateFieldValues(field, fieldValue, 'rules update text');
    this.syncDimensionTotalsFromField(field);
    return of(null);
  }

  private applyRuleResults(params: any, rulesResponse: any): Observable<any> {
    const results = rulesResponse?.ruleresults;
    if (!Array.isArray(results) || results.length === 0) {
      return of(null);
    }

    const ruleUpdates: Array<{ fieldid: number; rule: any }> = [];

    results.forEach((ruleObj: any) => {
      const fieldid = Number(Object.keys(ruleObj || {})[0]);
      const ruleArray = ruleObj?.[fieldid];
      if (!fieldid || !Array.isArray(ruleArray)) {
        return;
      }

      ruleArray.forEach((rule: any) => {
        ruleUpdates.push({ fieldid, rule });
      });
    });

    if (!ruleUpdates.length) {
      return of(null);
    }

    return from(ruleUpdates).pipe(
      concatMap(({ fieldid, rule }) => {
        const field = this.parameters_data.find(item => Number(item.fieldid) === fieldid);
        if (!field) {
          return of(null);
        }

        return this.applyResolvedRuleValue(params, field, rule);
      }),
      toArray(),
      tap(() => {
        this.rulesorderitem = this.orderitemdata(true);
        this.previousFormValue = { ...this.orderForm.getRawValue() };
        this.updateAccordionData();
      })
    );
  }

  getUnitLabel(): string {
    const selected = this.unitOption?.find(
      (o: { optionid: number; optionname: string }) => o.optionid === this.unittype
    );
    const label = selected?.optionname || this.unittypename || '';
    return label === 'Inches' ? 'inch' : label;
  }
  private handleDropChange(params: any, field: ProductField, value: any): void {
    let fractionValue = 0;

    if (this.showFractions) {
      fractionValue = Number(this.orderForm.get('dropfraction')?.value) || 0;
    }

    const totalDrop = Number(value) + fractionValue;
    this.drop = totalDrop;
    this.updateFieldValues(field, value, 'TotalDrop');
    this.threeService.setDimensions(this.width, this.drop);
    // Only update toggle visibility; do not auto-change mode
    this.updateShowDimensionsToggle();
  }

  toggleDimensions(event?: MatButtonToggleChange) {
    const mode = (event?.value ?? this.dimensionMode) as 'on' | 'off';
    this.dimensionMode = mode;
    this.threeService.enableDimensions(mode === 'on');
    this.updateShowDimensionsToggle();
  }
  private handleRestOptionChange(params: any, field: ProductField, value: any): void {
    if (value === null || value === undefined || value === '') {
      return;
    }

    const options = field.optionsvalue;
    if (!options || options.length === 0) return;

    const selectedOption = options.find(opt => `${opt.optionid}` === `${value}`);

    if (!selectedOption) return;

    this.updateFieldValues(field, [selectedOption], 'handleRestOptionChange');
  }
  private handleRestChange(params: any, field: ProductField, value: any): void {
    this.updateFieldValues(field, value, 'handleRestChange');
  }
  handleUnitTypeChange(value: any, params: any): void {
    const unitValue = typeof value === 'string' ? parseInt(value, 10) : value;
    // Capture current fraction contributions before changing flags/controls
    const prevWidthFraction = Number(this.orderForm.get('widthfraction')?.value) || 0;
    const prevDropFraction = Number(this.orderForm.get('dropfraction')?.value) || 0;

    this.unittype = unitValue;
    this.showFractions = (unitValue === 4);
    this.updateMinMaxValidators(true);
    if (this.is3DOn) {
      this.threeService.setUnitLabel(this.getUnitLabel());
      this.threeService.setDimensions(this.width, this.drop);
    }
    if (unitValue !== 4) {
      if (prevWidthFraction) {
        this.width = Math.max(0, (Number(this.width) || 0) - prevWidthFraction);
      }
      if (prevDropFraction) {
        this.drop = Math.max(0, (Number(this.drop) || 0) - prevDropFraction);
      }

      this.orderForm.get('widthfraction')?.setValue(0, { emitEvent: false });
      this.orderForm.get('dropfraction')?.setValue(0, { emitEvent: false });

      if (this.widthField) {
        this.widthField.widthfraction = '';
        this.widthField.widthfractiontext = '';
      }
      if (this.dropField) {
        this.dropField.dropfraction = '';
        this.dropField.dropfractiontext = '';
      }
    }
    this.apiService.getFractionData(params, unitValue).pipe(
      takeUntil(this.destroy$),
      catchError(err => {
        console.error('Error fetching fraction data:', err);
        this.inchfraction_array = [];
        return of(null);
      })
    ).subscribe((FractionData: any) => {
      this.inchfractionselected = FractionData?.result?.inchfractionselected || 0;
      if (FractionData?.result?.inchfraction) {
        this.inchfraction_array = FractionData.result.inchfraction.map((item: any) => ({
          name: item.name,
          id: item.id,
          decimalvalue: item.decimalvalue,
          frac_decimalvalue: item.decimalvalue
        }));
      } else {
        this.showFractions = false;
        this.inchfraction_array = [];
      }
      this.applyPendingQuickQuoteMeasurementsToForm();
      this.updateAccordionData();
      this.cd.markForCheck();
    });
  }
  private cleanSubchild(fields: any[]): any[] {
    return fields
      .filter(field => !!field.allparentFieldId) // keep only items with allparentFieldId
      .map(field => ({
        ...field,
        subchild: field.subchild && field.subchild.length
          ? this.cleanSubchild(field.subchild) // recurse deeper
          : []
      }));
  }
  onSubmit(): void {
    if (this.orderForm.invalid) {
      this.markFormGroupTouched(this.orderForm);
      return;
    }
    if (this.grossPricenum <= 0) {
      this.errorMessage = 'The price could not be calculated. Please review your selections.';
      this.isSubmitting = false;
      this.cd.markForCheck();
      return;
    }
    this.jsondata = this.orderitemdata(false);
    console.log(this.jsondata);
   

    const cartProductId = this.resolveCartProductId();
    if (!this.routeParams || !this.routeParams.site || !cartProductId) {
      this.errorMessage = 'Missing required route parameters for cart submission.';
      this.isSubmitting = false;
      this.cd.markForCheck();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = null;
    const visualizerImage = this.getVisualizerImageForCart();

    this.apiService.addToCart(this.jsondata, cartProductId,Number(this.product_id), environment.site,
      this.buildProductTitle(this.ecomproductname, this.fabricname, this.colorname),
      this.pricedata,
      this.vatpercentage,
      this.vatname,
      window.location.href,
      this.productname,
      this.fabricFieldType,
      visualizerImage,
      'add_to_cart',
      this.colorid,
      this.fabricid,
      this.getSubmittedOrderItemQuantity()
    ).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.isSubmitting = false;
        this.cd.markForCheck();
      })
    ).subscribe({
      next: (response) => {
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
          this.errorMessage = response.message || 'An unknown error occurred while adding to cart.';
        }
      },
      error: (err) => {
        this.errorMessage = err.message || 'Failed to add product to cart. Please try again.';
        console.error('Add to cart error:', err);
      }
    });
  }

  public buildProductTitle(
    ecomproductname: string,
    fabricname: string,
    colorname: string
  ): string {
    let extras = '';
    if (fabricname && colorname) {
      extras = `${fabricname} ${colorname}`;
    } else if (fabricname) {
      extras = fabricname;
    } else if (colorname) {
      extras = colorname;
    }
    if(2 == this.category && 'single_view' != this.routeParams?.fabric){
      extras = this.routeParams?.fabric.replace(/-/g, ' ');
    }
    return extras ? `${ecomproductname} - ${extras}` : ecomproductname;
  }

  private updateProductTitle(): void {
    this.productTitle = this.buildProductTitle(this.ecomproductname, this.fabricname, this.colorname);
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

  private getCurrencySymbol(params: any): Observable<string> {
    return this.apiService.getCurrencyConversion(params).pipe(
      map((response: any) => this.extractCurrencySymbol(response) || this.currencySymbol || '£'),
      catchError(error => {
        console.error('Error getting currency symbol', error);
        return of(this.currencySymbol || '£');
      })
    );
  }
  private getVat(): Observable<any> {
    return this.apiService.getVat(
      this.routeParams
    );
  }
  private getPrice(): Observable<any> {
    // Accessories type
    if(2 == this.category){
       this.fabricid = "";
       this.colorid = "";
    }

    return this.getVat().pipe(
      switchMap(vatResponse => {
        const vatPercentage = vatResponse?.data ?? '';
        const selectedTax = vatResponse?.taxlist?.find(
          (tax: any) => tax.id === vatResponse?.vatselected
        );
        this.vatpercentage = vatPercentage;
        this.vatname = selectedTax ? selectedTax.name : vatResponse?.defaultsalestaxlabel;

        const fetchPrice = (rulesResponse?: any, formulaResponse?: any) => {
          return this.apiService.getPrice(
            this.routeParams,
            this.width,
            this.drop,
            this.unittype,
            this.supplier_id,
            this.widthField?.fieldtypeid ?? "",
            this.dropField?.fieldtypeid ?? "",
            this.pricegroup,
            vatPercentage,
            this.selected_option_data,
            this.fabricid,
            this.colorid,
            this.netpricecomesfrom,
            this.costpricecomesfrom,
            formulaResponse?.productionmaterialcostprice,
            formulaResponse?.productionmaterialnetprice,
            formulaResponse?.productionmaterialnetpricewithdiscount,
            this.fabricFieldType,
            this.getPriceCalculationOrderItemQuantity()
          );
        };

        if (this.rulescount > 0) {
          const rulesOptionData = this.getRulesOptionData();
          return this.apiService.calculateRules(
            this.routeParams,
            this.width,
            this.drop,
            this.unittype,
            this.supplier_id,
            this.widthField?.fieldtypeid ?? "",
            this.dropField?.fieldtypeid ?? "",
            this.pricegroup,
            vatPercentage,
            rulesOptionData,
            this.fabricid,
            this.colorid,
            this.rulesorderitem,
            0,
            this.fabricFieldType,
            this.recipeid,
            this.getPriceCalculationOrderItemQuantity()
          ).pipe(
            switchMap(rulesResponse => {
              const rulesresponse = rulesResponse as any;
              return this.applyRuleResults(this.routeParams, rulesresponse).pipe(
                switchMap(() => {
                  if (this.formulacount > 0) {
                    return this.apiService.calculateRules(
                      this.routeParams,
                      this.width,
                      this.drop,
                      this.unittype,
                      this.supplier_id,
                      this.widthField?.fieldtypeid ?? "",
                      this.dropField?.fieldtypeid ?? "",
                      this.pricegroup,
                      vatPercentage,
                      rulesOptionData,
                      this.fabricid,
                      this.colorid,
                      this.rulesorderitem,
                      1,
                      this.fabricFieldType,
                      this.recipeid,
                      this.getPriceCalculationOrderItemQuantity()
                    ).pipe(
                      switchMap(formulaResponse => fetchPrice(rulesResponse, formulaResponse))
                    );
                  }

                  return fetchPrice(rulesResponse);
                })
              );
            })
          );
        }

        else if (this.formulacount > 0) {
          const rulesOptionData = this.getRulesOptionData();
          return this.apiService.calculateRules(
            this.routeParams,
            this.width,
            this.drop,
            this.unittype,
            this.supplier_id,
            this.widthField?.fieldtypeid ?? "",
            this.dropField?.fieldtypeid ?? "",
            this.pricegroup,
            vatPercentage,
            rulesOptionData,
            this.fabricid,
            this.colorid,
            this.rulesorderitem,
            1,
            this.fabricFieldType,
            this.recipeid,
            this.getPriceCalculationOrderItemQuantity()
          ).pipe(
            switchMap(formulaResponse => fetchPrice(undefined, formulaResponse))
          );
        }
        else {
          return fetchPrice();
        }
      }),
      catchError(error => {
        console.error('Error getting VAT or Price', error);
        return of({ price: 0, vat: '' });
      })
    );
  }


  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();

      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }
  public get_field_type_name(chosen_field_type_id: any): string {
    const field_types: Record<string, string> = {
      '3': 'list',
      '5': 'materials',
      '6': 'number',
      '7': 'width_with_fraction',
      '8': 'width_with_fraction',
      '9': 'drop_with_fraction',
      '10': 'drop_with_fraction',
      '11': 'width_with_fraction',
      '12': 'drop_with_fraction',
      '13': 'pricegroup',
      '14': 'qty',
      '17': 'supplier',
      '18': 'text',
      '31': 'width_with_fraction',
      '32': 'drop_with_fraction',
      '34': 'unit_type',
      '21': 'materials',
      '25': 'list',
      '20': 'materials',
      '4': 'list',
      '29': 'text'
    };

    return field_types[chosen_field_type_id] || '';
  }

  trackByFieldId(index: number, field: ProductField): number {
    return field.fieldid;
  }

  trackByOptionId(index: number, opt: any): any {
    return opt?.optionid ?? index;
  }

  trackByProductImage(index: number, img: any): any {
    return img?.id ?? img?.optionid ?? img?.pi_frameimage ?? index;
  }

  trackByAccordion(index: number, item: { label: string, value: any }): any {
    return item?.label ?? index;
  }

  trackByFraction(index: number, frac: FractionOption): any {
    return frac?.id ?? frac?.decimalvalue ?? index;
  }

  trackByIndex(index: number): number {
    return index;
  }

  optionHasPrice(option: ProductOption | null | undefined): boolean {
    return !!option && (Number(option.hasprice) === 1 || this.getPositiveOptionPrice(option) !== null);
  }

  getOptionDisplayPrice(option: ProductOption | null | undefined): number | null {
    if (!option) {
      return null;
    }

    return this.getPositiveOptionPrice(option);
  }

  getOptionFallbackPrice(option: ProductOption | null | undefined): number | null {
    if (!option || !this.optionHasPrice(option) || this.parsePositivePrice(option.unitcost) !== null) {
      return null;
    }

    return this.parsePositivePrice(option.ecom_unitcost)
      ?? this.parsePositivePrice(option.ecomprice)
      ?? this.parsePositivePrice(option.ecom_price);
  }

  private getPositiveOptionPrice(option: ProductOption): number | null {
    return this.parsePositivePrice(option.ecom_unitcost)
      ?? this.parsePositivePrice(option.ecomprice)
      ?? this.parsePositivePrice(option.ecom_price)
      ?? this.parsePositivePrice(option.unitcost)
      ?? this.parsePositivePrice(option.unit_cost);
  }

  private parsePositivePrice(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const normalizedValue = typeof value === 'string' ? value.replace(/,/g, '').trim() : value;
    const parsedValue = Number(normalizedValue);

    return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : null;
  }

  // Public API: toggle search globally
  setSearchEnabled(flag: boolean): void {
    this.enableSelectSearch = !!flag;
    // Reset current filters to full list and clear search terms without emitting
    Object.keys(this.filteredOptions || {}).forEach(k => {
      const id = Number(k);
      const all = this.option_data?.[id] || [];
      this.filteredOptions[id] = [...all];
      if (this.searchCtrl?.[id]) {
        this.searchCtrl[id].setValue('', { emitEvent: false });
      }
    });
    this.cd.markForCheck();
  }


  incrementQty(): void {
    const qtyControl = this.orderForm.get('qty');
    if (qtyControl) {
      qtyControl.setValue(this.getMainQuantity() + 1);
    }
  }

  decrementQty(): void {
    const qtyControl = this.orderForm.get('qty');
    if (qtyControl && this.getMainQuantity() > 1) {
      qtyControl.setValue(this.getMainQuantity() - 1);
    }
  }

  private getMainQuantity(): number {
    const qty = Number(this.orderForm?.get('qty')?.value);
    return Math.max(Number.isFinite(qty) ? Math.floor(qty) : 1, 1);
  }

  private normalizeMainQuantity(): void {
    const qtyControl = this.orderForm.get('qty');
    if (!qtyControl) {
      return;
    }

    const normalized = this.getMainQuantity();
    if (Number(qtyControl.value) !== normalized) {
      qtyControl.setValue(normalized, { emitEvent: false });
    }

    if (this.qtyField) {
      const fieldControl = this.orderForm.get(`field_${this.qtyField.fieldid}`);
      const submittedQty = this.getSubmittedOrderItemQuantity();
      if (fieldControl && Number(fieldControl.value) !== submittedQty) {
        fieldControl.setValue(submittedQty, { emitEvent: false });
        this.updateFieldValues(this.qtyField, submittedQty, 'main quantity');
      }
    }

  }

  private getOptionQuantityKey(field: ProductField, option: any): string {
    return `${field.fieldid}:${option?.fieldoptionlinkid || option?.optionid || ''}`;
  }

  shouldShowOptionQuantity(field: ProductField, option?: any): boolean {
    if (this.isShutterColorSelectionField(field)) {
      return false;
    }

    if(!this.show_option_qty){
      return false;
    }

    return field.fieldtypeid === 3 && this.hasQuantityColumn(option?.optionsselectedcolumns ?? field.optionsselectedcolumns);
  }

  private hasQuantityColumn(columns: any): boolean {
    if (!columns) {
      return false;
    }

    if (Array.isArray(columns)) {
      return columns.some(column => this.hasQuantityColumn(column));
    }

    if (typeof columns === 'object') {
      return Object.keys(columns).some(key => this.isQuantityColumn(key))
        || Object.values(columns).some(value => this.hasQuantityColumn(value));
    }

    return this.isQuantityColumn(String(columns));
  }

  private isQuantityColumn(value: string): boolean {
    const normalized = value.replace(/[\s_-]+/g, '').toLowerCase();
    return normalized === 'qty'
      || normalized === 'quantity'
      || normalized === 'optionqty'
      || normalized === 'optionquantity';
  }

  getOptionQuantity(field: ProductField, option: any): number {
    const key = this.getOptionQuantityKey(field, option);
    const storedQty = this.optionQuantityValues[key];
    if (storedQty) {
      return storedQty;
    }

    if (
      Number(this.category) === 2 &&
      this.isAccessoriesRouteDrivenSelection(field) &&
      String(option?.optionid || '') === String(this.chosenAccessoriesOptionId || '')
    ) {
      const routeQty = this.getAccessoriesRouteOptionQuantity();
      this.optionQuantityValues[key] = routeQty;
      option.optionqty = routeQty;
      option.optionquantity = routeQty;
      return routeQty;
    }

    const apiQty = Number(option?.optionqty ?? option?.optionquantity);
    const qty = Math.max(Number.isFinite(apiQty) && apiQty > 0 ? Math.floor(apiQty) : 1, 1);
    this.optionQuantityValues[key] = qty;
    return qty;
  }

  onOptionQuantityChange(event: Event, field: ProductField, option: any): void {
    event.stopPropagation();
    const input = event.target as HTMLInputElement;
    const qty = Math.max(Math.floor(Number(input.value) || 1), 1);
    this.setOptionQuantity(field, option, qty);
  }

  incrementOptionQuantity(field: ProductField, option: any, event?: Event): void {
    event?.stopPropagation();
    this.setOptionQuantity(field, option, this.getOptionQuantity(field, option) + 1);
  }

  decrementOptionQuantity(field: ProductField, option: any, event?: Event): void {
    event?.stopPropagation();
    this.setOptionQuantity(field, option, this.getOptionQuantity(field, option) - 1);
  }

  private setOptionQuantity(field: ProductField, option: any, value: any): void {
    const qty = Math.max(Math.floor(Number(value) || 1), 1);
    const key = this.getOptionQuantityKey(field, option);
    this.optionQuantityValues[key] = qty;
    option.optionqty = qty;
    option.optionquantity = qty;

    const control = this.orderForm.get(`field_${field.fieldid}`);
    const fieldValue = control?.value;
    const selectedValues = Array.isArray(fieldValue) ? fieldValue : [fieldValue];
    const isSelected = selectedValues.some(value => `${value}` === `${option.optionid}`);

    if (!isSelected && this.selectOptionAfterQuantityChange(field, option)) {
      this.cd.markForCheck();
      return;
    }

    if (
      isSelected &&
      field.selection != 1 &&
      this.autoSelectOptionOnQuantityChange &&
      this.singleSelectQuantityUsesLastChangedOption &&
      control &&
      `${fieldValue}` !== `${option.optionid}`
    ) {
      control.setValue(option.optionid);
      this.cd.markForCheck();
      return;
    }

    if (isSelected) {
      const selectedOption = Array.isArray(fieldValue)
        ? selectedValues
            .map(value => (this.option_data[field.fieldid] || []).find((opt: any) => `${opt.optionid}` === `${value}`))
            .filter(Boolean)
        : option;

      this.updateFieldValues(field, selectedOption, 'option quantity change');
      this.previousFormValue = { ...this.orderForm.getRawValue() };
      this.updateAccordionData();
      this.priceUpdate.next();
    }

    this.cd.markForCheck();
  }

  private selectOptionAfterQuantityChange(field: ProductField, option: any): boolean {
    if (!this.autoSelectOptionOnQuantityChange || !option) {
      return false;
    }

    const control = this.orderForm.get(`field_${field.fieldid}`);
    if (!control) {
      return false;
    }

    if (field.selection == 1) {
      const currentValue = Array.isArray(control.value) ? control.value : [];
      const alreadySelected = currentValue.some(value => `${value}` === `${option.optionid}`);
      if (!alreadySelected) {
        control.setValue([...currentValue, option.optionid]);
      }
      return !alreadySelected;
    }

    if (!this.singleSelectQuantityUsesLastChangedOption) {
      return false;
    }

    control.setValue(option.optionid);
    return true;
  }

  resetCamera(): void {
    if (this.is3DOn) {
      this.threeService.resetCamera();
    }
  }

  private updateAccordionData(): void {
    this.accordionData = [];
    this.accordionData.push({ label: 'Quantity', value: this.getMainQuantity() });
    this.parameters_data.forEach(field => {
      if (field.showfieldecomonjob == 1) {
        if (field.fieldtypeid === 14) {
          return;
        }
        const control = this.orderForm.get('field_' + field.fieldid);
        if (control && control.value && (typeof control.value !== 'string' || control.value.trim() !== '') && (!Array.isArray(control.value) || control.value.length > 0)) {
          const value = control.value;
          let displayValue: any;

          // Special handling for width and drop fields
          if (field.fieldtypeid === 11 || field.fieldtypeid === 7 || field.fieldtypeid === 31) { // width types
            const fractionControl = this.orderForm.get('widthfraction');
            if (fractionControl && fractionControl.value) {
              const fractionOption = this.inchfraction_array.find(opt => opt.decimalvalue == fractionControl.value);
              displayValue = `${value} ${fractionOption ? fractionOption.name : ''}`;
            } else {
              displayValue = value;
            }
          } else if (field.fieldtypeid === 12 || field.fieldtypeid === 9 || field.fieldtypeid === 32) { // drop types
            const fractionControl = this.orderForm.get('dropfraction');
            if (fractionControl && fractionControl.value) {
              const fractionOption = this.inchfraction_array.find(opt => opt.decimalvalue == fractionControl.value);
              displayValue = `${value} ${fractionOption ? fractionOption.name : ''}`;
            } else {
              displayValue = value;
            }
          } else {
            const allOptions = this.option_data[field.fieldid] || field.optionsvalue;

            if (allOptions && Array.isArray(allOptions) && allOptions.length > 0) {
              if (Array.isArray(value)) {
                displayValue = value
                  .map(val => {
                    const option = allOptions.find(opt => opt.optionid == val);
                    return option ? this.formatOptionSummaryValue(field, option) : val;
                  })
                  .join(', ');
              } else {
                const option = allOptions.find(opt => opt.optionid == value);
                displayValue = option ? this.formatOptionSummaryValue(field, option) : value;
              }
            } else {
              displayValue = value;
            }
          }

          if (displayValue && (typeof displayValue !== 'string' || displayValue.trim() !== '')) {
            this.accordionData.push({ label: field.fieldname, value: displayValue });
          }
        }
      }
    });
    this.cd.markForCheck();
  }

  private formatOptionSummaryValue(field: ProductField, option: any): string {
    const name = option?.optionname || option;
    if (!this.shouldShowOptionQuantity(field, option)) {
      return name;
    }

    return `${name} (Qty: ${this.getOptionQuantity(field, option)})`;
  }

  getSelectedOptionDisplayText(field: ProductField): string {
    const control = this.orderForm.get(`field_${field.fieldid}`);
    const value = control?.value;
    if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
      return '';
    }

    const selectedValues = Array.isArray(value) ? value : [value];
    const options = this.option_data[field.fieldid] || field.optionsvalue || [];

    return selectedValues
      .map(selectedValue => {
        const option = options.find((opt: any) => `${opt.optionid}` === `${selectedValue}`);
        return option?.optionname || selectedValue;
      })
      .join(', ');
  }

  private orderitemdata(isForRulesCalculation: boolean = false, freesample: boolean = false): any[] {
    return this.parameters_data.map(t => {
      const isSpecialType = isForRulesCalculation && [34, 17, 13].includes(+t.fieldtypeid);
      var valueint = isSpecialType ? t.valuename || null : t.value || null;
      const isQuantityField = +t.fieldtypeid === 14;
      if (isQuantityField) {
        valueint = String(this.getSubmittedOrderItemQuantity());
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
        optionvalue: t.optionvalue || [],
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
        optionsvalue: t.optionvalue || [],
        editruleoverride: 1 === t.editruleoverride ? 1 : 0,
        fieldtypeid: t.fieldtypeid,
        fieldid: t.fieldid,
        fieldname: t.fieldname
      } as any;;
      if (isForRulesCalculation) {
        i.quantity = isQuantityField ? this.getSubmittedOrderItemQuantity() : (t.optionquantity || null);
        i.fractionValue = 0;
      }
      if (Number(this.category) === 2 && +t.fieldtypeid === 13) {
        i.value = '';
        i.optionid = '';
        i.optiondefault = '';
      }
      i.subchild = this.cleanSubchild(i.subchild);
      return i;
    });
  }	 
  getClassNameAccessories(field: any, list_field: boolean = false): string {
    if ('single_view' === this.routeParams?.fabric || 2 != this.category) {
      return '';
    }

    const selectedRootFieldId = Number(this.chosenAccessoriesFieldId) || 0;
    if (selectedRootFieldId && list_field && Number(field?.fieldid) === selectedRootFieldId) {
      return 'hide_section';
    }
    if (selectedRootFieldId && Number(field?.fieldid) === selectedRootFieldId) {
      return '';
    }

    const fieldLevel = this.resolveFieldLevel(field);
    if (fieldLevel <= 1) {
      return 'hide_section';
    }

    const masterParentFieldId = Number(field?.masterparentfieldid) || 0;
    if (selectedRootFieldId && masterParentFieldId && masterParentFieldId !== selectedRootFieldId) {
      return 'hide_section';
    }

    const allParentFieldIds = String(field?.allparentFieldId || '')
      .split(',')
      .map((fieldId: string) => Number(fieldId.trim()))
      .filter((fieldId: number) => Number.isFinite(fieldId) && fieldId > 0);
    if (
      selectedRootFieldId &&
      allParentFieldIds.length > 0 &&
      !allParentFieldIds.includes(selectedRootFieldId)
    ) {
      return 'hide_section';
    }

    return '';
  }
  shouldRenderAccessoriesField(field: any): boolean {
    if ('single_view' === this.routeParams?.fabric || 2 != this.category) {
      return true;
    }

    const selectedRootFieldId = Number(this.chosenAccessoriesFieldId) || 0;
    if (selectedRootFieldId && Number(field?.fieldid) === selectedRootFieldId) {
      return true;
    }

    return this.getClassNameAccessories(field) !== 'hide_section';
  }
  hideFrameImage():boolean{
    if (this.shouldHideFrameForCurrentProduct) {
      return true;
    }
    if('single_view' != this.routeParams?.fabric && 2 == this.category){
      return true;
    }
    return false;
  }

  private setShutterObject(field:any,selectedOption:any): any {
    if(21 == field.fieldtypeid){
      if (Array.isArray(this.shutter_product_details)) {
          const shutter_type = this.shutter_product_details.find(
            d => String(d.shuttertypeid) === String(field.optionid)
          );
          if(shutter_type?.shuttertypes && shutter_type?.shuttertypename){
              this.shutter_type_name = shutter_type.shuttertypename;
          }
      }
    }
    const chosen_field_name = field.fieldname.replace(/\s+/g, '').toLowerCase();
    // Color URL
    if(this.color_field_names.includes(chosen_field_name)){
        this.colorurl = selectedOption ? this.apiUrl + '/api/public' + selectedOption?.optionimage:'assets/default-shutter-img.png';
    }
   // Hinge Color URL
    if(this.hinge_color_field_names.includes(chosen_field_name)){
          this.hinge_colorurl = selectedOption ? this.apiUrl + '/api/public' + selectedOption?.optionimage:'';
    }
    // Midrails
    if('midrails' == chosen_field_name){
       this.midrails = field.value;
    }
    // Number of panels
    if('noofpanel' == chosen_field_name){
       this.no_of_panels = field.value;
    }
    // Slat size
    if('slatsize' == chosen_field_name){
       this.slatsize = field.value;
    }
    // Tilt rod
    if('tiltrod' == chosen_field_name){
       this.tiltrod = field.value;
    }
    
    this.shutterdata = {
      "colorurl"             : this.colorurl,
      "shutter_type_name"    : this.shutter_type_name,
      "hinge_colorurl"       : this.hinge_colorurl,
      "no_of_panels"         : this.no_of_panels,
      "midrails"             : this.midrails,
      "slatsize"             : this.slatsize,
      "tiltrod"              : this.tiltrod,
    };
  }
  onImageClick(option: any, field: any) {
    // Accessories type
    if(this.category == 2){
        this.updateAccessory2DPreview(field, option);
        // Set list data before image selection.
        this.selected_list_data[field.fieldid] = this.accessoriesImageSelectedData(field,option);
        this.accessoriesImageSelectedData(field,option,true);
    }else{
      // Except Accessories type
      if (field.selection === 1) {
        // Multi-select → array always
        const currentValue = this.orderForm.get(`field_${field.fieldid}`)?.value || [];
        this.orderForm.get(`field_${field.fieldid}`)?.setValue([...currentValue, option.optionid]);
      } else {
        const control = this.orderForm.get(`field_${field.fieldid}`);
        if (control){
          if (control.value === option.optionid) {
              control.setValue(null);
          } else {
              control.setValue(option.optionid);
          }
        }
      }
    }
  }
  registerProductIcon() {
    if (!this.iconname) {
      return;
    }
    ['up', 'down'].forEach(state => {
      const iconName = `${this.iconname}-${state}`;
      const path = `assets/icons/${iconName}.svg`;
      this.matIconRegistry.addSvgIcon(
        iconName,
        this.sanitizer.bypassSecurityTrustResourceUrl(path)
      );
    });
  }
  accessoriesImageSelectedData(field:any,option:any,set_value = false){
    const control = this.orderForm.get(`field_${field.fieldid}`);
        if (!control) return [];
        // Initialize the changed value
        let changed_val: any[] = [];
        if (field.selection === 1) {
          // Multi-select → toggle option in array
          const currentValue: any[] = control.value || [];
          const newValue = [...currentValue]; // copy array
          const index = newValue.indexOf(option.optionid);
          if (index === -1) {
            // Add if not present
            newValue.push(option.optionid);
          } else {
            // Remove if already present
            newValue.splice(index, 1);
          }
          if(set_value){
            control.setValue(newValue);
          }
          changed_val = newValue;
        } else {
          // Single-select → toggle value
          if (control.value === option.optionid) {
            // Deselect if clicked again
            if(set_value){
              control.setValue(null);
            }
            changed_val = [];
          } else {
            if(set_value){
              control.setValue(option.optionid);
            }
            changed_val = [option.optionid]; // store as array for consistency
          }
        }
        return changed_val;
  }

  private updateAccessoriesPreviewImage(): void {
    if ('single_view' === this.routeParams?.fabric || this.category !== 2 || !this.chosenAccessoriesFieldId) {
      return;
    }

    if (!this.viewInitialized || !this.canvasRef || !this.containerRef) {
      this.pendingAccessoriesPreviewUpdate = true;
      return;
    }

    const selectedAccessoriesData = this.option_data[this.chosenAccessoriesFieldId];
    if (!Array.isArray(selectedAccessoriesData) || selectedAccessoriesData.length === 0) {
      return;
    }

    const selectedAccessory = selectedAccessoriesData.find(
      (option: any) => `${option?.optionid}` === `${this.chosenAccessoriesOptionId}`
    );
    this.updateAccessoriesMetaDescriptionFromOption(selectedAccessory);
    const imageUrl = selectedAccessory?.optionimage
      ? this.apiUrl + '/api/public' + selectedAccessory.optionimage
      : 'assets/no-image.jpg';

    this.accessoriesPreviewImageUrl = imageUrl;
    this.threeService.updateTextures2d(imageUrl, '');
    this.update2DContainerHeightFromFrame();
    setTimeout(() => this.threeService.refit2d(), 0);
  }

  isColorSection(field:any,is_color_list_toggle = false):boolean{
    if('list' == this.list_value && !is_color_list_toggle){
        return false;        
    }
    const fieldLevel = this.resolveFieldLevel(field);
    if(field.fieldtypeid == 5 && fieldLevel == 2){
      return true;
    }
    if (field.fieldtypeid === 20 && fieldLevel == 1) {
      return true;
    }
    return false;
  }
  toggle_list_view(event: MatButtonToggleChange){
    this.list_value = 'image' == event.value ? 'image' : 'list';
  }
  isShutterColorSection(field:any,is_list_toggle = false):boolean{
    if(this.category != 5){
      return false;
    }
    const chosen_field_name = field.fieldname.replace(/\s+/g, '').toLowerCase();
    if (this.color_field_names.includes(chosen_field_name)){
      if(this.shutter_color_list_value && 'list' == this.shutter_color_list_value && !is_list_toggle){
          return false;
      }
      return true;
    }
    if(this.hinge_color_field_names.includes(chosen_field_name)){
      if(this.shutter_hinge_color_list_value && 'list' == this.shutter_hinge_color_list_value && !is_list_toggle){
          return false;
      }
      return true;
    }
    return false;
  }
  toggle_shutter_color_list_view(field:any,event: MatButtonToggleChange){
    const chosen_field_name = field.fieldname.replace(/\s+/g, '').toLowerCase();
    if (this.color_field_names.includes(chosen_field_name)){
      this.shutter_color_list_value = 'image' == event.value ? 'image' : 'list';
    }
    if (this.hinge_color_field_names.includes(chosen_field_name)){
      this.shutter_hinge_color_list_value = 'image' == event.value ? 'image' : 'list';
    }
  }
  shutter_color_list_view(field:any):string{
    const chosen_field_name = field.fieldname.replace(/\s+/g, '').toLowerCase();
    if(this.shutter_color_list_value && this.color_field_names.includes(chosen_field_name)){
      return this.shutter_color_list_value;
    }

    if(this.shutter_hinge_color_list_value && this.hinge_color_field_names.includes(chosen_field_name)){
      return this.shutter_hinge_color_list_value;
    }
    return 'list';
  }
  is_shutter_color_list_view(field:any,option:any):boolean{
    if(this.category != 5){
      return false;
    }

    const chosen_field_name = field.fieldname.replace(/\s+/g, '').toLowerCase();
    if(this.shutter_selected_img_options.hingecolour && this.hinge_color_field_names.includes(chosen_field_name)){
      return this.shutter_selected_img_options.hingecolour == option.optionid;
    }
    if(this.shutter_selected_img_options.color && this.color_field_names.includes(chosen_field_name)){
      return this.shutter_selected_img_options.color == option.optionid;
    }
    return false;
  }
  is_accessories_list_view(field:any,option:any):boolean{
    if (this.category !== 2) return false;
    const value = this.selected_list_data[field.fieldid];
    // If no value, return false
    if (!value) return false;

    if (Array.isArray(value)) {
        // Ensure all elements are defined before calling toString
        return value.some(v => v != null && v.toString() === option.optionid.toString());
      } else {
        return value != null && value.toString() === option.optionid.toString();
      }
  }
  isAccessoriesListSection(field:any):boolean{
    if(2 != this.category){
      return false;
    }
    return 'image' == this.list_value;
  }
  showListViewButton():boolean{  
    if(2 == this.category){
      return true;
    }
    return false;
  }

  showGuideButtons(): boolean {
    return this.category !== 2;
  }
  setShutterImage() {
    const element = document.getElementById('shutterspreview');
    if (!element) return;
    htmlToImage.toPng(element, { pixelRatio: 2 })
      .then((dataUrl: string) => {
        const hiddenField = document.getElementById('previewImageField') as HTMLInputElement;
        if (hiddenField) {
          hiddenField.value = dataUrl;
        }

        console.log("Hidden field updated with image URL");
      })
      .catch(error => {
        console.error("Image conversion failed", error);
      });
  }
}
