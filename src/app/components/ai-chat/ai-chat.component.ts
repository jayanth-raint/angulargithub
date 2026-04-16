import { Component, OnInit, ChangeDetectorRef, Inject, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Subject, forkJoin, of, from, Observable } from 'rxjs';
import { takeUntil, switchMap, catchError, tap, map, finalize, mergeMap, concatMap, toArray, debounceTime } from 'rxjs/operators';
import { ActivatedRoute } from '@angular/router';

interface ChatMessage {
    sender: 'user' | 'system' | 'ai';
    text: string;
    data?: any;
}

interface ProductMatch {
    product: any;
    score: number;
}

interface ConfigSummaryItem {
    label: string;
    value: string;
    image?: string;
    imageAlt?: string;
}

@Component({
    selector: 'app-ai-chat',
    standalone: true,
    imports: [CommonModule, FormsModule, ReactiveFormsModule],
    templateUrl: './ai-chat.component.html',
    styleUrls: ['./ai-chat.component.css']
})
export class AiChatComponent implements OnInit, OnDestroy, AfterViewInit {
    messages: ChatMessage[] = [];
    userInput = '';
    isLoading = false;
    destroy$ = new Subject<void>();
    @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;

    // Product State
    apiUrl: string = environment.apiUrl;
    product_id: number | null = null;
    selectedProductName: string | null = null;
    parameters_data: any[] = [];
    option_data: Record<number, any[]> = {};
    selected_option_data: any[] = []; // Stores formatted options for pricing
    orderForm: FormGroup;
    pricegroup: any = "";
    colorid: any = "";
    fabricid: any = "";
    unittype: number = 1;
    fabricFieldType: number = 0;
    productCategory: number = 0;
    recipeid: number = 0;
    supplier_id: number | null = null;
    supplierOption: any;
    priceGroupOption: any;
    unitOption: any[] = [];
    unittypename: string = '';
    guidedFields: any[] = [];
    guidedIndex = -1;
    isFullscreen = false;
    modalOpen = false;
    modalSearch = '';
    modalField: any = null;
    modalOptions: any[] = [];
    modalTitle = 'Options';
    modalSubtitle = 'Choose an option';
    currentPromptMessageIndex: number | null = null;

    // Pricing
    pricedata: any = null;
    grossPrice: string | null = null;
    isPriceRefreshing = false;
    livePriceStatus = 'Choose a product to see live pricing.';
    quoteCopyStatus = '';
    currencySymbol: string = '£';
    vatpercentage: any = 0;
    allProducts: any[] = [];
    lastProductDetails: any = null;
    private livePriceRefresh$ = new Subject<void>();
    private quoteCopyStatusTimer: ReturnType<typeof setTimeout> | null = null;

    // Helpers
    widthField: any;
    dropField: any;
    qtyField: any;
    unitField: any;
    priceGroupField: any;
    supplierField: any;
    inchfraction_array: any[] = [];
    inchfractionselected = 0;
    showFractions = false;
    rulescount = 0;
    formulacount = 0;
    rulesorderitem: any[] = [];
    min_width: number | null = null;
    max_width: number | null = null;
    min_drop: number | null = null;
    max_drop: number | null = null;
    private minMaxRequestVersion = 0;
    private userConfiguredFields = new Set<number>();
    routeParams: any = {};
    MAX_NESTING_LEVEL = 8;

    // Mappings
    netpricecomesfrom = "";
    costpricecomesfrom = "";

    constructor(
        private apiService: ApiService,
        private fb: FormBuilder,
        private cd: ChangeDetectorRef,
        private route: ActivatedRoute
    ) {
        this.orderForm = this.fb.group({});
    }

    ngOnInit(): void {
        this.routeParams = {
            api_url: environment.apiUrl,
            api_key: environment.apiKey,
            api_name: environment.apiName,
            site: environment.site
        };

        this.loadCurrencySymbol();
        this.addWelcomeMessage();
        this.initializeLivePriceRefresh();
    }

    ngOnDestroy() {
        if (this.quoteCopyStatusTimer) {
            clearTimeout(this.quoteCopyStatusTimer);
            this.quoteCopyStatusTimer = null;
        }
        this.destroy$.next();
        this.destroy$.complete();
    }

    ngAfterViewInit(): void {
        this.scrollToBottom(true);
    }

    sendMessage() {
        if (!this.userInput.trim()) return;
        const text = this.userInput.trim();
        this.addMessage('user', text);
        this.userInput = '';
        this.processUserCommand(text);
    }

    sendQuick(text: string) {
        this.userInput = text;
        this.sendMessage();
    }

    addMessage(sender: 'user' | 'system' | 'ai', text: string, data?: any): number {
        if (sender === 'user') {
            this.messages.forEach(msg => {
                if (msg.data) {
                    msg.data.disabled = true;
                }
            });
        }
        this.messages.push({ sender, text, data });
        this.cd.markForCheck();
        this.scrollToBottom();
        return this.messages.length - 1;
    }

    selectSuggestion(value: string) {
        if (this.guidedIndex >= 0) {
            const promptIndex = this.currentPromptMessageIndex;
            if (promptIndex !== null && this.messages[promptIndex]?.data?.disabled) {
                return;
            }
            const field = this.guidedFields[this.guidedIndex];
            if (!this.isMultiSelectField(field)) {
                this.disableSuggestionsAt(promptIndex);
            }
            this.trySelectOption(value);
            return;
        }
        this.sendQuick(value);
    }

    private buildModalItems(items: Array<{ label: string; value: string; image?: string; optionid?: any }>): any[] {
        return (items || []).map(item => ({
            label: item.label,
            value: item.value,
            ...(item.image ? { image: item.image } : {}),
            ...(item.optionid !== undefined ? { optionid: item.optionid } : {})
        }));
    }

    openOptionModal(field: any, options: any[]) {
        this.modalField = field;
        this.modalTitle = field?.fieldname || 'Options';
        this.modalSubtitle = this.isMultiSelectField(field) ? 'Choose one or more options' : 'Choose an option';
        this.modalOptions = this.buildModalItems(
            (options || []).map((option: any) => ({
                label: option?.optionname || '',
                value: option?.optionname || '',
                optionid: option?.optionid
            })).filter((item: { label: string; value: string }) => !!item.label)
        );
        this.modalSearch = '';
        this.modalOpen = true;
    }

    openMessageModal(messageData: any) {
        if (!messageData?.modalItems?.length) {
            return;
        }

        this.modalField = messageData.field || null;
        this.modalTitle = messageData.modalTitle || 'Options';
        this.modalSubtitle = messageData.modalSubtitle || 'Choose an option';
        this.modalOptions = this.buildModalItems(messageData.modalItems);
        this.modalSearch = '';
        this.modalOpen = true;
        this.cd.markForCheck();
    }

    closeOptionModal() {
        this.modalOpen = false;
        this.modalField = null;
        this.modalOptions = [];
        this.modalTitle = 'Options';
        this.modalSubtitle = 'Choose an option';
        this.modalSearch = '';
    }

    get filteredModalOptions(): any[] {
        const q = this.modalSearch.toLowerCase().trim();
        if (!q) return this.modalOptions;
        return this.modalOptions.filter(o => this.getModalOptionLabel(o).toLowerCase().includes(q));
    }

    getModalOptionLabel(option: any): string {
        return option?.label || option?.optionname || '';
    }

    get canCopyQuote(): boolean {
        return !!this.pricedata && Number(this.pricedata.grossprice) > 0;
    }

    private buildConfigSummaryItem(field: any, value: string, option?: any): ConfigSummaryItem {
        const image = this.getSummaryOptionImage(field, option);
        return {
            label: field.fieldname as string,
            value,
            ...(image ? { image, imageAlt: `${field.fieldname} ${value}` } : {})
        };
    }

    private getSummaryOptionImage(field: any, option?: any): string {
        if (!this.isMaterialSelectionField(field)) {
            return '';
        }

        const candidates = [
            option,
            ...(Array.isArray(field?.optionvalue)
                ? field.optionvalue
                : field?.optionvalue
                    ? [field.optionvalue]
                    : [])
        ].filter(Boolean);

        for (const candidate of candidates) {
            const imageUrl = this.getOptionImageUrl(candidate);
            if (imageUrl) {
                return imageUrl;
            }
        }

        return '';
    }

    trackBySummaryItem(_index: number, item: ConfigSummaryItem): string {
        return item.label + item.value;
    }

    get configSummary(): ConfigSummaryItem[] {
        const configured = this.parameters_data.filter(f => {
            if (!f.fieldname || f.fieldtypeid === 17) return false;
            if (!this.userConfiguredFields.has(Number(f.fieldid))) return false;
            // Respect the "Show On Ecom" flag — same rule used in shouldIncludeInGuided
            const isWidthDrop = this.isWidthField(f) || this.isDropField(f);
            if (!isWidthDrop && f.showfieldecomonjob !== undefined && Number(f.showfieldecomonjob) !== 1) return false;
            return true;
        });

        // When parameters_data holds duplicate entries for the same fieldid (the original
        // top-level field from getProductParameters AND a subfield added by processSubfield),
        // keep exactly one entry per fieldid using this priority:
        //   1. The entry that updateFieldValues populated (has valuename set)
        //   2. The dynamically-added subfield (has allparentFieldId)
        //   3. The last occurrence (fallback)
        const bestByFieldId = new Map<number, any>();
        configured.forEach(f => {
            const fid = Number(f.fieldid);
            const existing = bestByFieldId.get(fid);
            if (!existing) {
                bestByFieldId.set(fid, f);
                return;
            }
            // Prefer the entry with valuename set
            if (f.valuename && !existing.valuename) {
                bestByFieldId.set(fid, f);
                return;
            }
            // Both or neither have valuename — prefer the subfield (has allparentFieldId)
            if (!existing.valuename && f.allparentFieldId && !existing.allparentFieldId) {
                bestByFieldId.set(fid, f);
            }
        });

        const deduped = configured.filter(f => bestByFieldId.get(Number(f.fieldid)) === f);

        return deduped
            .map(f => {
                // valuename is set by updateFieldValues when an option is selected
                if (f.valuename) {
                    return this.buildConfigSummaryItem(f, f.valuename);
                }

                const controlVal = this.orderForm.get(`field_${f.fieldid}`)?.value;
                if (controlVal === '' || controlVal === null || controlVal === undefined) {
                    return this.buildConfigSummaryItem(f, '');
                }

                // Look up option name from option_data by matching the stored option id
                const options = this.option_data[f.fieldid];
                if (Array.isArray(controlVal)) {
                    const selectedOptions = Array.isArray(options)
                        ? options.filter((o: any) => controlVal.some((selected: any) => `${selected}` === `${o.optionid}`))
                        : [];
                    const selectedNames = selectedOptions.map((o: any) => o?.optionname).filter(Boolean).join(', ');
                    if (selectedNames) {
                        return this.buildConfigSummaryItem(f, selectedNames);
                    }
                }
                if (options && options.length > 0) {
                    const matched = options.find((o: any) => String(o.optionid) === String(controlVal));
                    if (matched?.optionname) {
                        return this.buildConfigSummaryItem(f, matched.optionname, matched);
                    }
                }

                return this.buildConfigSummaryItem(f, String(controlVal));
            })
            .filter(item => item.value !== '');
    }

    formatPrice(val: any): string {
        const n = Number(val);
        return isNaN(n) ? '—' : n.toFixed(2);
    }

    selectModalOption(option: any) {
        if (!option) return;
        const name = option.value || option.optionname || option.label || '';
        if (!this.isModalMultiSelect()) {
            this.closeOptionModal();
        }
        this.selectSuggestion(name);
    }

    completeModalMultiSelect() {
        this.finishCurrentMultiSelect();
    }

    private scrollToBottom(initial: boolean = false) {
        const el = this.messagesContainer?.nativeElement;
        if (!el) return;
        setTimeout(() => {
            el.scrollTo({
                top: el.scrollHeight,
                behavior: initial ? 'auto' : 'smooth'
            });
        }, 0);
    }

    private initializeLivePriceRefresh(): void {
        this.livePriceRefresh$
            .pipe(
                takeUntil(this.destroy$),
                debounceTime(350),
                switchMap(() => this.refreshLivePrice())
            )
            .subscribe();
    }

    private queueLivePriceRefresh(): void {
        this.livePriceRefresh$.next();
    }

    private setLivePriceStatus(message: string): void {
        this.livePriceStatus = message;
        this.cd.markForCheck();
    }

    private clearPricingState(message: string): void {
        this.pricedata = null;
        this.grossPrice = null;
        this.setLivePriceStatus(message);
    }

    private buildPendingPriceMessage(missingFields: string[]): string {
        if (!missingFields.length) {
            return 'Complete the required selections to see live pricing.';
        }

        const visibleFields = missingFields.slice(0, 3);
        const suffix = missingFields.length > visibleFields.length ? ' and more' : '';
        return `Complete ${visibleFields.join(', ')}${suffix} to see live pricing.`;
    }

    private buildQuoteSummaryText(): string {
        const lines: string[] = ['Quote Summary'];

        if (this.selectedProductName) {
            lines.push(`Product: ${this.selectedProductName}`);
        }

        if (this.configSummary.length > 0) {
            lines.push('');
            this.configSummary.forEach(item => {
                lines.push(`${item.label}: ${item.value}`);
            });
        }

        lines.push('');
        if (this.pricedata) {
            lines.push(`Net: ${this.currencySymbol}${this.formatPrice(this.pricedata.netprice)}`);
            lines.push(`VAT: ${this.currencySymbol}${this.formatPrice(this.pricedata.vatprice)}`);
            lines.push(`Total: ${this.currencySymbol}${this.formatPrice(this.pricedata.grossprice)}`);
        } else {
            lines.push(`Pricing Status: ${this.livePriceStatus}`);
        }

        return lines.join('\n');
    }

    private updateQuoteCopyStatus(message: string): void {
        this.quoteCopyStatus = message;
        if (this.quoteCopyStatusTimer) {
            clearTimeout(this.quoteCopyStatusTimer);
        }
        this.quoteCopyStatusTimer = setTimeout(() => {
            this.quoteCopyStatus = '';
            this.quoteCopyStatusTimer = null;
            this.cd.markForCheck();
        }, 2200);
        this.cd.markForCheck();
    }

    private writeTextToClipboard(text: string): Promise<void> {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            return navigator.clipboard.writeText(text);
        }

        if (typeof document === 'undefined') {
            return Promise.reject(new Error('Clipboard API unavailable.'));
        }

        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();

        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);

        return copied ? Promise.resolve() : Promise.reject(new Error('Copy command failed.'));
    }

    copyQuote(): void {
        if (!this.canCopyQuote) {
            this.updateQuoteCopyStatus('Nothing to copy');
            return;
        }

        this.writeTextToClipboard(this.buildQuoteSummaryText())
            .then(() => this.updateQuoteCopyStatus('Copied'))
            .catch((error) => {
                console.error('Error copying quote summary:', error);
                this.updateQuoteCopyStatus('Copy failed');
            });
    }

    toggleFullscreen(): void {
        this.isFullscreen = !this.isFullscreen;
        this.cd.markForCheck();
    }

    private disableSuggestionsAt(index: number | null) {
        if (index === null || index === undefined) return;
        const msg = this.messages[index];
        if (msg?.data) {
            msg.data.disabled = true;
        }
    }

    private getCurrentRouteParams(extra: Record<string, any> = {}): any {
        return {
            ...this.routeParams,
            ...(this.product_id ? { product_id: this.product_id } : {}),
            ...extra
        };
    }

    private addWelcomeMessage(): void {
        this.addMessage(
            'ai',
            'Hi, I can help customers find a product, choose the right options, and get a quote. You can type naturally, for example "I need roller blinds" or "Tell me about wooden venetian blinds".',
            {
                suggestions: [
                    { label: 'Browse products', value: 'show products' },
                    { label: 'I need roller blinds', value: 'I need roller blinds' },
                    { label: 'Tell me about wooden venetian blinds', value: 'Tell me about wooden venetian blinds' }
                ]
            }
        );
    }

    private cleanupExtractedQuery(value: string): string {
        return value
            .replace(/^(?:a|an|the|some)\s+/i, '')
            .replace(/[?.!]+$/g, '')
            .trim();
    }

    private extractNaturalLanguageQuery(text: string, patterns: RegExp[]): string | null {
        for (const pattern of patterns) {
            const match = text.match(pattern);
            if (match?.[1]) {
                const query = this.cleanupExtractedQuery(match[1]);
                if (query) {
                    return query;
                }
            }
        }
        return null;
    }

    private extractDetailQuery(text: string): string | null {
        return this.extractNaturalLanguageQuery(text.trim(), [
            /^(?:details|product)\s+(.+)$/i,
            /^(?:tell me about|show me details for|show details for|more about|describe)\s+(.+)$/i
        ]);
    }

    private extractProductSearchQuery(text: string): string | null {
        return this.extractNaturalLanguageQuery(text.trim(), [
            /^(?:i need|i want|i would like|i'd like|i am looking for|i'm looking for|looking for|show me|find|search for|help me find|quote me for|price me for|can you show me|can you find)\s+(.+)$/i
        ]);
    }

    private isProductListIntent(lower: string): boolean {
        return lower === 'list products'
            || lower === 'products'
            || lower === 'list all products'
            || lower === 'show products'
            || lower === 'browse products'
            || lower === 'show me products'
            || lower === 'show me all products'
            || lower === 'what products do you have'
            || lower === 'what products do you offer';
    }

    private isGuidedQuoteIntent(lower: string): boolean {
        return lower.includes('one by one')
            || lower.includes('step by step')
            || lower.includes('guide me')
            || lower.includes('help me choose')
            || lower.includes('start guided quote')
            || lower.includes('start quote');
    }

    private isOptionsIntent(lower: string): boolean {
        return lower.includes('ask options')
            || lower.includes('options')
            || lower.includes('available options')
            || lower.includes('show options')
            || lower.includes('choices')
            || lower.includes('what can i choose');
    }

    private isPriceIntent(lower: string): boolean {
        return lower === 'price'
            || lower.includes('show price')
            || lower.includes('get price')
            || lower.includes('calculate price')
            || lower.includes('quote')
            || lower.includes('how much')
            || lower.includes("what's the price")
            || lower.includes('what is the price');
    }

    private isCurrentProductDetailsIntent(lower: string): boolean {
        return lower === 'details'
            || lower === 'product details'
            || lower === 'more details'
            || lower === 'tell me about this'
            || lower === 'tell me about this product'
            || lower === 'describe this';
    }

    private isCurrentProductQuestion(lower: string): boolean {
        return lower.includes('minimum price')
            || lower.includes('starting price')
            || lower.includes('free sample')
            || lower.includes('sample')
            || lower.includes('description')
            || lower.includes('describe')
            || lower.includes('summary')
            || lower.includes('overview')
            || lower.includes('tell me more');
    }

    private detectRoom(text: string): string | null {
        const roomPatterns: Array<{ pattern: RegExp; room: string }> = [
            { pattern: /\b(bathroom|bath room)\b/, room: 'bathroom' },
            { pattern: /\b(kitchen)\b/, room: 'kitchen' },
            { pattern: /\b(living room|lounge|sitting room)\b/, room: 'living room' },
            { pattern: /\b(bedroom|bed room)\b/, room: 'bedroom' },
            { pattern: /\b(office|study|workspace|home office)\b/, room: 'office' },
            { pattern: /\b(dining room|dining)\b/, room: 'dining room' },
            { pattern: /\b(conservatory)\b/, room: 'conservatory' },
        ];
        for (const { pattern, room } of roomPatterns) {
            if (pattern.test(text)) {
                return room;
            }
        }
        return null;
    }

    private getRoomSuggestions(room: string): Array<{ label: string; value: string }> {
        const roomMap: Record<string, Array<{ label: string; value: string }>> = {
            'bathroom': [
                { label: 'Roller Blinds', value: 'I need roller blinds' },
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
                { label: 'Waterproof Blinds', value: 'I need waterproof blinds' },
            ],
            'kitchen': [
                { label: 'Roller Blinds', value: 'I need roller blinds' },
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
                { label: 'Roman Blinds', value: 'I need roman blinds' },
            ],
            'living room': [
                { label: 'Roman Blinds', value: 'I need roman blinds' },
                { label: 'Vertical Blinds', value: 'I need vertical blinds' },
                { label: 'Roller Blinds', value: 'I need roller blinds' },
                { label: 'Curtains', value: 'I need curtains' },
            ],
            'bedroom': [
                { label: 'Blackout Roller Blinds', value: 'I need blackout roller blinds' },
                { label: 'Roman Blinds', value: 'I need roman blinds' },
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
            ],
            'office': [
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
                { label: 'Vertical Blinds', value: 'I need vertical blinds' },
                { label: 'Roller Blinds', value: 'I need roller blinds' },
            ],
            'dining room': [
                { label: 'Roman Blinds', value: 'I need roman blinds' },
                { label: 'Roller Blinds', value: 'I need roller blinds' },
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
            ],
            'conservatory': [
                { label: 'Roller Blinds', value: 'I need roller blinds' },
                { label: 'Venetian Blinds', value: 'I need venetian blinds' },
                { label: 'Vertical Blinds', value: 'I need vertical blinds' },
            ],
        };
        return roomMap[room] ?? [
            { label: 'Roller Blinds', value: 'I need roller blinds' },
            { label: 'Venetian Blinds', value: 'I need venetian blinds' },
            { label: 'Roman Blinds', value: 'I need roman blinds' },
        ];
    }

    private showRoomSuggestions(room: string): void {
        const suggestions = this.getRoomSuggestions(room);
        this.addMessage(
            'ai',
            `Great choice! Here are some popular window treatment options for a ${room}. Which one interests you?`,
            {
                suggestions,
                roomContext: room
            }
        );
    }

    processUserCommand(text: string) {
        if (this.handleBasicChat(text)) return;

        const trimmed = text.trim();
        const lower = trimmed.toLowerCase();
        const detailQuery = this.extractDetailQuery(trimmed);
        const searchQuery = this.extractProductSearchQuery(trimmed);

        if (lower === 'back' || lower === 'go back') {
            this.goBackGuidedField();
            return;
        }

        if (lower === 'skip') {
            this.skipCurrentGuidedField();
            return;
        }

        if (this.isProductListIntent(lower)) {
            this.listProducts();
            return;
        }

        if (detailQuery) {
            const val = detailQuery;
            if (!val) {
                this.addMessage('ai', 'Tell me which product you want to learn about, for example "Tell me about roller blinds".');
                return;
            }
            if (/^\d+$/.test(val)) {
                this.addMessage('ai', 'Please use the product name rather than the product ID. Example: "Tell me about roller blinds".');
                return;
            }
            this.loadProductDetails(val);
            return;
        }

        if (this.selectedProductName && this.isCurrentProductDetailsIntent(lower)) {
            this.loadProductDetails(this.selectedProductName);
            return;
        }

        if (lower.startsWith('ask ')) {
            const question = text.substring(4).trim();
            this.answerProductQuestion(question);
            return;
        }

        if (this.lastProductDetails && this.isCurrentProductQuestion(lower)) {
            this.answerProductQuestion(trimmed);
            return;
        }

        if (lower.startsWith('load ')) {
            const val = trimmed.substring(5).trim();
            if (!val) {
                this.addMessage('ai', 'Tell me which product you want to open, for example "load roller blinds".');
                return;
            }
            if (/^\d+$/.test(val)) {
                this.addMessage('ai', 'Please use the product name rather than the product ID. Example: "load roller blinds".');
                return;
            }
            this.searchProducts(val, true);
            return;
        }

        if (this.isGuidedQuoteIntent(lower)) {
            this.startGuidedOptions();
            return;
        }

        if (this.isOptionsIntent(lower)) {
            this.listAvailableOptions();
            return;
        }

        if (this.isPriceIntent(lower)) {
            this.calculatePrice();
            return;
        }

        if (this.guidedIndex >= 0) {
            this.trySelectOption(text);
            return;
        }

        if (!this.product_id) {
            const room = this.detectRoom(lower);
            if (room) {
                const productKeywords = ['blind', 'curtain', 'shutter', 'roman', 'roller', 'venetian', 'vertical', 'pleated', 'fabric'];
                const hasProductKeyword = productKeywords.some(kw => lower.includes(kw));
                if (!hasProductKeyword) {
                    this.showRoomSuggestions(room);
                    return;
                }
            }
            this.searchProducts(searchQuery || trimmed, true);
            return;
        }

        // Width X Drop parsing
        if (lower.includes('x') && /\d/.test(lower)) {
            const dims = lower.split('x');
            if (dims.length === 2) {
                const w = parseFloat(dims[0]);
                const d = parseFloat(dims[1]);
                if (!isNaN(w) && !isNaN(d)) {
                    if (!this.widthField || !this.dropField) {
                        this.addMessage('ai', 'This product does not have configurable width and drop fields.');
                        return;
                    }

                    const widthError = this.getDimensionValidationMessage(this.widthField, w);
                    if (widthError) {
                        this.addMessage('ai', widthError);
                        return;
                    }

                    const dropError = this.getDimensionValidationMessage(this.dropField, d);
                    if (dropError) {
                        this.addMessage('ai', dropError);
                        return;
                    }

                    const widthControl = this.orderForm.get(`field_${this.widthField.fieldid}`);
                    if (widthControl) {
                        widthControl.setValue(w, { emitEvent: false });
                        widthControl.updateValueAndValidity({ emitEvent: false });
                        widthControl.markAsDirty();
                        this.userConfiguredFields.add(Number(this.widthField.fieldid));
                    }

                    const dropControl = this.orderForm.get(`field_${this.dropField.fieldid}`);
                    if (dropControl) {
                        dropControl.setValue(d, { emitEvent: false });
                        dropControl.updateValueAndValidity({ emitEvent: false });
                        dropControl.markAsDirty();
                        this.userConfiguredFields.add(Number(this.dropField.fieldid));
                    }

                    this.handleWidthChange(w);
                    this.handleDropChange(d);
                    this.queueLivePriceRefresh();
                    this.addMessage('system', `Dimensions updated: width ${w}, drop ${d}.`);
                    return;
                }
            }
        }

        if (lower.startsWith('select ')) {
            const val = text.substring(7); // "select ".length
            this.trySelectOption(val);
            return;
        }

        this.searchProducts(searchQuery || trimmed, true);
    }

    handleBasicChat(text: string): boolean {
        const lower = text.toLowerCase().trim();
        const isGreeting = /\b(hi|hello|hey|greetings|good morning|good afternoon|good evening)\b/.test(lower);
        const isHelp = lower === 'help'
            || lower.includes('what can you do')
            || lower.includes('how can you help')
            || lower.includes('how does this work');
        const isIdentity = lower.includes('who are you')
            || lower.includes('your name')
            || lower.includes('are you ai');

        if (isGreeting) {
            this.addMessage('ai', 'Hello. I can help you find the right product, guide you through the choices, and give you a clear quote. You can start with something simple like "I need roller blinds".');
            return true;
        }

        if (isHelp) {
            this.addMessage(
                'ai',
                'You can type naturally. For example:\n- "I need roller blinds"\n- "Tell me about wooden venetian blinds"\n- "Guide me step by step"\n- "1000x1200"\n- "Show price"',
                {
                    suggestions: [
                        { label: 'Browse products', value: 'show products' },
                        { label: 'Guide me step by step', value: 'guide me step by step' },
                        { label: 'Show price', value: 'show price' }
                    ]
                }
            );
            return true;
        }

        if (isIdentity) {
            this.addMessage('ai', 'I am the BlindMatrix shopping assistant. I help customers explore products, choose options, and get a quote.');
            return true;
        }

        return false;
    }

    searchProducts(query: string, autoLoad: boolean = false) {
        const trimmed = query.trim();
        if (!trimmed) {
            this.addMessage('ai', 'Please tell me which product you want, for example "roller blinds" or "wooden venetian blinds".');
            return;
        }

        this.isLoading = true;
        this.addMessage('system', `${autoLoad ? 'Looking for the best match for' : 'Searching for'} "${trimmed}"...`);

        this.ensureProductCatalog().pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isLoading = false)
        ).subscribe({
            next: (products: any[]) => {
                const matches = this.findProductMatches(products, trimmed);
                if (matches.length === 0) {
                    this.addMessage('ai', `I couldn't find a product matching "${trimmed}". Try a broader search like "roller", "venetian", or "wood".`);
                } else {
                    const best = matches[0]?.product;
                    const bestName = best ? this.getProductName(best) : '';
                    if (autoLoad && best && this.shouldAutoSelectProduct(matches, trimmed)) {
                        const productId = this.getNumericProductId(best);
                        if (productId !== null) {
                            this.addMessage('system', `I found a close match: ${bestName}.`);
                            this.loadProduct(productId, bestName);
                            return;
                        }
                    }
                    this.presentProductMatches(trimmed, matches, 'load');
                }
            },
            error: (err) => {
                this.addMessage('system', 'I could not search products right now. Please try again.');
                console.error(err);
            }
        });
    }

    private normalizeProducts(res: any): any[] {
        const result = res?.result ?? res?.data?.result ?? res?.data ?? [];
        if (Array.isArray(result)) return result;
        if (Array.isArray(result?.EcomProductlist)) return result.EcomProductlist;
        if (Array.isArray(res?.result?.EcomProductlist)) return res.result.EcomProductlist;
        return [];
    }

    private ensureProductCatalog(): Observable<any[]> {
        if (this.allProducts.length) {
            return of(this.allProducts);
        }

        const params = { ...this.routeParams };
        return this.apiService.getAllProductData(params).pipe(
            map((res: any) => {
                const products = this.normalizeProducts(res);
                this.allProducts = [...products].sort((a: any, b: any) =>
                    this.getProductName(a).localeCompare(this.getProductName(b))
                );
                return this.allProducts;
            })
        );
    }

    private getProductName(product: any): string {
        const value = product?.label || product?.productname || product?.pei_ecomProductName || '';
        return `${value}`.trim() || 'Unnamed product';
    }

    private getNumericProductId(product: any): number | null {
        const value = Number(this.getProductId(product));
        return Number.isFinite(value) && value > 0 ? value : null;
    }

    private normalizeSearchValue(value: string): string {
        return value
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    private getSearchTokens(value: string): string[] {
        const normalized = this.normalizeSearchValue(value);
        return normalized ? normalized.split(' ') : [];
    }

    private scoreProductMatch(product: any, query: string): number {
        const normalizedQuery = this.normalizeSearchValue(query);
        if (!normalizedQuery) return 0;

        const queryTokens = this.getSearchTokens(query);
        const names = [product?.label, product?.productname, product?.pei_ecomProductName]
            .filter((value: any, index: number, items: any[]) =>
                typeof value === 'string' && value.trim() && items.indexOf(value) === index
            )
            .map((value: string) => this.normalizeSearchValue(value));

        let score = 0;

        names.forEach((name: string) => {
            if (!name) return;

            if (name === normalizedQuery) {
                score = Math.max(score, 1000);
                return;
            }

            if (name.startsWith(normalizedQuery)) {
                score = Math.max(score, 850);
            }

            if (name.includes(normalizedQuery)) {
                score = Math.max(score, 700);
            }

            const nameTokens = name.split(' ');
            const matchedTokens = queryTokens.filter(token =>
                nameTokens.some(nameToken => nameToken.includes(token))
            );

            if (matchedTokens.length > 0) {
                let tokenScore = matchedTokens.length * 120;
                if (matchedTokens.length === queryTokens.length) {
                    tokenScore += 250;
                }
                score = Math.max(score, tokenScore);
            }
        });

        return score;
    }

    private findProductMatches(products: any[], query: string): ProductMatch[] {
        return products
            .map((product: any) => ({
                product,
                score: this.scoreProductMatch(product, query)
            }))
            .filter((match: ProductMatch) => match.score > 0)
            .sort((a: ProductMatch, b: ProductMatch) =>
                b.score - a.score || this.getProductName(a.product).localeCompare(this.getProductName(b.product))
            );
    }

    private shouldAutoSelectProduct(matches: ProductMatch[], query: string): boolean {
        if (!matches.length) return false;

        const normalizedQuery = this.normalizeSearchValue(query);
        const topName = this.normalizeSearchValue(this.getProductName(matches[0].product));
        if (topName === normalizedQuery) return true;

        if (matches.length === 1) return true;

        return matches[0].score >= 850 && (matches[0].score - matches[1].score) >= 120;
    }

    private describeProduct(product: any): string {
        return this.getProductName(product) || 'Unnamed product';
    }

    private presentProductMatches(query: string, matches: ProductMatch[], action: 'load' | 'details'): void {
        const topMatches = matches.slice(0, 6);
        let msg = `I found ${matches.length} close match${matches.length === 1 ? '' : 'es'} for "${query}":\n`;

        topMatches.forEach(({ product }) => {
            msg += `- ${this.describeProduct(product)}\n`;
        });

        if (matches.length > topMatches.length) {
            msg += `...and ${matches.length - topMatches.length} more.\n`;
        }

        msg += action === 'details'
            ? 'Choose one below to see a quick product summary.'
            : 'Choose one below to start the guided quote.';

        const suggestions = topMatches.map(({ product }) => {
            const name = this.getProductName(product);
            return {
                label: name,
                value: `${action} ${name}`
            };
        });

        const modalItems = matches.map(({ product }) => {
            const name = this.getProductName(product);
            return {
                label: name,
                value: `${action} ${name}`
            };
        });

        this.addMessage('ai', msg, {
            suggestions,
            showAll: matches.length > topMatches.length,
            modalTitle: 'Products',
            modalSubtitle: action === 'details' ? 'Choose a product to see details' : 'Choose a product to start the quote',
            modalItems
        });
    }

    private getProductId(p: any): any {
        return p.productid ?? p.id ?? p.pei_productid ?? p.pei_id ?? null;
    }

    listProducts() {
        this.isLoading = true;
        this.addMessage('system', 'Loading available products...');
        this.ensureProductCatalog().pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isLoading = false)
        ).subscribe({
            next: (products: any[]) => {
                if (!products.length) {
                    this.addMessage('ai', 'I could not find any products right now.');
                    return;
                }
                let msg = `Here are some products you can explore (${products.length} total):\n`;
                products.slice(0, 15).forEach((p: any) => {
                    msg += `- ${this.describeProduct(p)}\n`;
                });
                if (products.length > 15) msg += `...and ${products.length - 15} more.\n`;
                msg += 'Choose a product below, or type a product name to start.';
                const suggestions = products.slice(0, 6).map((p: any) => {
                    const name = this.getProductName(p);
                    return {
                        label: name,
                        value: `load ${name}`
                    };
                });
                const modalItems = products.map((p: any) => {
                    const name = this.getProductName(p);
                    return {
                        label: name,
                        value: `load ${name}`
                    };
                });
                this.addMessage('ai', msg, {
                    suggestions,
                    showAll: products.length > suggestions.length,
                    modalTitle: 'Products',
                    modalSubtitle: 'Choose a product to start the quote',
                    modalItems
                });
            },
            error: (err) => {
                this.addMessage('system', 'I could not load products right now.');
                console.error(err);
            }
        });
    }

    loadProductDetails(productQuery: string) {
        const trimmed = productQuery.trim();
        if (!trimmed) {
            this.addMessage('ai', 'Tell me which product you want to learn about.');
            return;
        }

        this.isLoading = true;
        this.addMessage('system', `Getting product details for "${trimmed}"...`);

        this.ensureProductCatalog().pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isLoading = false)
        ).subscribe({
            next: (products: any[]) => {
                const matches = this.findProductMatches(products, trimmed);
                if (!matches.length) {
                    this.addMessage('ai', `I couldn't find a product called "${trimmed}". Try a broader name like "roller" or "venetian".`);
                    return;
                }

                if (!this.shouldAutoSelectProduct(matches, trimmed)) {
                    this.presentProductMatches(trimmed, matches, 'details');
                    return;
                }

                const product = matches[0].product;
                const productId = this.getNumericProductId(product);
                if (productId === null) {
                    this.addMessage('ai', 'I found the product, but I could not open its details.');
                    return;
                }

                this.fetchProductDetailsById(productId, this.getProductName(product));
            },
            error: (err) => {
                this.addMessage('system', 'I could not load product details right now.');
                console.error(err);
            }
        });
    }

    private fetchProductDetailsById(productId: number, productNameHint: string = '') {
        this.isLoading = true;
        const label = productNameHint || 'the selected product';
        this.addMessage('system', `Opening a quick summary for ${label}...`);
        const params = { ...this.routeParams, product_id: productId };
        this.apiService.getProductData(params).pipe(
            takeUntil(this.destroy$),
            finalize(() => this.isLoading = false)
        ).subscribe({
            next: (res: any) => {
                const product = this.normalizeProducts(res)[0];
                if (!product) {
                    this.addMessage('ai', 'I could not find a summary for that product.');
                    return;
                }
                this.lastProductDetails = product;
                this.selectedProductName = this.getProductName(product) || productNameHint;
                const productName = this.selectedProductName || 'Product';
                const minPrice = this.formatOptionalCurrencyValue(product.minimum_price);
                const hasFreeSample = this.hasFreeSample(product);
                const description = this.stripHtml(product.pi_productdescription || '');
                const summaryLines = [
                    `Here is a quick summary for ${productName}:`,
                    `- Starting price: ${minPrice}`,
                    ...this.getFreeSampleSummaryLines(product),
                    `- Description: ${description || 'No description available.'}`
                ];
                this.addMessage(
                    'ai',
                    summaryLines.join('\n'),
                    {
                        suggestions: [
                            { label: 'Starting price', value: 'starting price' },
                            ...(hasFreeSample ? [{ label: 'Free sample', value: 'free sample' }] : []),
                            { label: 'Guide me step by step', value: 'guide me step by step' }
                        ]
                    }
                );
            },
            error: (err) => {
                this.addMessage('system', 'I could not load the product summary right now.');
                console.error(err);
            }
        });
    }

    answerProductQuestion(question: string) {
        if (!this.lastProductDetails) {
            this.addMessage('ai', 'Ask me about a product first, for example "Tell me about roller blinds".');
            return;
        }
        if (!question.trim()) {
            this.addMessage('ai', 'Ask about something specific, like the starting price, free sample, or product description.');
            return;
        }
        const q = question.toLowerCase();
        const p = this.lastProductDetails;
        const productName = this.getProductName(p) || 'Product';
        const minPrice = this.formatOptionalCurrencyValue(p.minimum_price);
        const hasFreeSample = this.hasFreeSample(p);
        const freeSamplePrice = this.formatOptionalCurrencyValue(p.pei_ecomsampleprice);
        const description = this.stripHtml(p.pi_productdescription || '');

        if (q.includes('minimum') || q.includes('min price') || q.includes('starting price')) {
            this.addMessage('ai', `${productName} starts from ${minPrice}.`);
            return;
        }
        if (q.includes('free sample') || q.includes('sample')) {
            this.addMessage(
                'ai',
                hasFreeSample
                    ? `Free sample for ${productName}: Yes. Sample price: ${freeSamplePrice}.`
                    : `Free sample is not available for ${productName}.`
            );
            return;
        }
        if (q.includes('description') || q.includes('describe')) {
            this.addMessage('ai', `Description for ${productName}: ${description || 'No description available.'}`);
            return;
        }
        if (q.includes('recipe')) {
            this.addMessage('ai', `Internal recipe ID: ${p.recipeid ?? 'N/A'}.`);
            return;
        }

        const keyMatch = this.findProductKeyMatch(q, p);
        if (keyMatch) {
            const value = this.formatProductValue(keyMatch.value);
            this.addMessage('ai', `${this.humanizeLabel(keyMatch.key)}: ${value}`);
            return;
        }

        const summary = [
            `Product: ${productName}`,
            `Starting price: ${minPrice}`,
            ...this.getFreeSampleSummaryLines(p),
            `Description: ${description || 'No description available.'}`
        ].join('\n');
        this.addMessage('ai', summary);
    }

    private hasFreeSample(product: any): boolean {
        return String(product?.pei_ecomFreeSample) === '1';
    }

    private getFreeSampleSummaryLines(product: any): string[] {
        if (!this.hasFreeSample(product)) {
            return [];
        }

        return [
            '- Free sample: Yes',
            `- Free sample price: ${this.formatOptionalCurrencyValue(product?.pei_ecomsampleprice)}`
        ];
    }

    private stripHtml(value: string): string {
        return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    }

    private shortenText(value: string, maxLength: number = 180): string {
        const clean = this.stripHtml(value || '');
        if (clean.length <= maxLength) {
            return clean;
        }

        const truncated = clean.slice(0, maxLength).trimEnd();
        const lastSpace = truncated.lastIndexOf(' ');
        return `${(lastSpace > 60 ? truncated.slice(0, lastSpace) : truncated).trimEnd()}...`;
    }

    private humanizeLabel(value: string): string {
        return value
            .replace(/_/g, ' ')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/\b\w/g, char => char.toUpperCase());
    }

    private normalizeCurrencySymbol(symbol: string | null | undefined): string {
        const value = `${symbol || ''}`.trim();
        if (!value) {
            return this.currencySymbol || '£';
        }

        return value.replace(/^Â/, '');
    }

    private extractCurrencySymbol(response: any): string {
        return this.normalizeCurrencySymbol(
            response?.currency_symbol ||
            response?.currencysymbol ||
            response?.currencySymbol ||
            response?.online_currency_symbol ||
            response?.homecurrencysymbol ||
            ''
        );
    }

    private loadCurrencySymbol(): void {
        this.apiService.getCurrencyConversion(this.routeParams).pipe(
            takeUntil(this.destroy$),
            map((response: any) => this.extractCurrencySymbol(response)),
            catchError((error) => {
                console.error('Error getting currency symbol in chat:', error);
                return of(this.normalizeCurrencySymbol(this.currencySymbol || '£'));
            })
        ).subscribe((symbol: string) => {
            this.currencySymbol = this.normalizeCurrencySymbol(symbol || this.currencySymbol || '£');
        });
    }

    private formatCurrencyValue(value: any): string {
        if (!this.isNumericLike(value)) {
            return `${value}`;
        }

        return `${this.normalizeCurrencySymbol(this.currencySymbol || '£')}${Number(value).toFixed(2)}`;
    }

    private formatOptionalCurrencyValue(value: any): string {
        if (value === null || value === undefined || value === '') {
            return 'N/A';
        }

        return this.formatCurrencyValue(value);
    }

    private findProductKeyMatch(query: string, product: any): { key: string; value: any } | null {
        const keys = Object.keys(product || {});
        const direct = keys.find(k => k.toLowerCase() === query);
        if (direct) return { key: direct, value: product[direct] };

        const normalized = query.replace(/\s+/g, '_');
        const underscored = keys.find(k => k.toLowerCase() === normalized);
        if (underscored) return { key: underscored, value: product[underscored] };

        const contains = keys.find(k => k.toLowerCase().includes(query));
        if (contains) return { key: contains, value: product[contains] };

        return null;
    }

    private formatProductValue(value: any): string {
        if (value === null || value === undefined) return 'N/A';
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    return JSON.stringify(parsed);
                } catch {
                    return this.stripHtml(trimmed);
                }
            }
            return this.stripHtml(trimmed);
        }
        return JSON.stringify(value);
    }

    loadProduct(productId: number, productNameHint: string = '') {
        this.isLoading = true;
        this.addMessage('system', `Loading ${productNameHint || 'product'}...`);
        this.resetProductState();
        this.product_id = productId;
        this.selectedProductName = productNameHint || null;

        const params = { ...this.routeParams, product_id: this.product_id };

        this.apiService.getProductData(params).pipe(
            takeUntil(this.destroy$),
            switchMap((res: any) => {
                if (res.result?.EcomProductlist?.length > 0) {
                    const data = res.result.EcomProductlist[0];
                    this.lastProductDetails = data;
                    this.selectedProductName = this.getProductName(data) || this.selectedProductName;
                    this.addMessage('system', `Selected product: ${this.selectedProductName || 'Product'}`);
                    this.productCategory = Number(data.pi_category) || 0;
                    this.recipeid = data.recipeid;
                    this.fabricFieldType = this.getCategoryFieldType(this.productCategory);

                    return this.apiService.getProductParameters(params, this.recipeid);
                }
                throw new Error('Product not found');
            }),
            switchMap((data: any) => {
                if (data && data[0]) {
                    const response = data[0];
                    this.parameters_data = response.data || [];
                    this.netpricecomesfrom = response.netpricecomesfrom;
                    this.costpricecomesfrom = response.costpricecomesfrom;

                    this.initializeFormControls();
                    this.identifySpecialFields();

                    return forkJoin({
                        optionData: this.loadOptionData(params),
                        recipeList: this.apiService.getRecipeList(params),
                        FractionList: this.apiService.getFractionList(params)
                    });
                }
                return of(null);
            }),
            tap((results: any) => {
                if (results) {
                    this.processInitialResults(results);
                    this.addMessage('ai', `Great choice${this.selectedProductName ? `: ${this.selectedProductName}` : ''}. I will guide you through the options step by step.`);
                    this.applyDefaults(() => {
                        this.queueLivePriceRefresh();
                        this.startGuidedOptions();
                    });
                }
            }),
            finalize(() => this.isLoading = false)
        ).subscribe({
            error: (err: any) => this.addMessage('system', `I could not load that product. ${err.message}`)
        });
    }

    private resetProductState() {
        this.product_id = null;
        this.selectedProductName = null;
        this.parameters_data = [];
        this.option_data = {};
        this.selected_option_data = [];
        this.userConfiguredFields.clear();
        this.guidedFields = [];
        this.guidedIndex = -1;
        this.currentPromptMessageIndex = null;
        this.modalOpen = false;
        this.modalSearch = '';
        this.modalField = null;
        this.modalOptions = [];
        this.pricedata = null;
        this.grossPrice = null;
        this.isPriceRefreshing = false;
        this.livePriceStatus = 'Choose a product to see live pricing.';
        this.quoteCopyStatus = '';
        if (this.quoteCopyStatusTimer) {
            clearTimeout(this.quoteCopyStatusTimer);
            this.quoteCopyStatusTimer = null;
        }
        this.pricegroup = '';
        this.colorid = '';
        this.fabricid = '';
        this.unittype = 1;
        this.fabricFieldType = 0;
        this.productCategory = 0;
        this.recipeid = 0;
        this.supplier_id = null;
        this.supplierOption = null;
        this.priceGroupOption = null;
        this.unitOption = [];
        this.unittypename = '';
        this.lastProductDetails = null;
        this.widthField = null;
        this.dropField = null;
        this.qtyField = null;
        this.unitField = null;
        this.priceGroupField = null;
        this.supplierField = null;
        this.inchfraction_array = [];
        this.inchfractionselected = 0;
        this.showFractions = false;
        this.rulescount = 0;
        this.formulacount = 0;
        this.rulesorderitem = [];
        this.min_width = null;
        this.max_width = null;
        this.min_drop = null;
        this.max_drop = null;
        this.netpricecomesfrom = '';
        this.costpricecomesfrom = '';
        this.orderForm = this.fb.group({});
    }

    getCategoryFieldType(cat: number) {
        if (cat === 5) return 21;
        if (cat === 4) return 20;
        if (cat === 3) return 5;
        return 0;
    }

    identifySpecialFields() {
        this.priceGroupField = this.parameters_data.find(f => f.fieldtypeid === 13);
        this.supplierField = this.parameters_data.find(f => f.fieldtypeid === 17);
        this.qtyField = this.parameters_data.find(f => f.fieldtypeid === 14);
        this.widthField = this.parameters_data.find(f => [7, 8, 11, 31].includes(f.fieldtypeid));
        this.dropField = this.parameters_data.find(f => [9, 10, 12, 32].includes(f.fieldtypeid));
        this.unitField = this.parameters_data.find(f => f.fieldtypeid === 34);
    }

    applyDefaults(onReady?: () => void) {
        this.parameters_data.forEach(field => {
            const control = this.orderForm.get(`field_${field.fieldid}`);
            if (control && control.value !== '') {
                // Logic from initializeFormControls in original component
                // If value is set (e.g. supplier/unit defaults), ensure updateFieldValues is called
                const val = control.value;
                if (field.fieldtypeid === 34) { // Unit
                    this.unittype = Number(val);
                    this.unitOption = field.optionsvalue || [];
                    const opt = this.unitOption.find((o: any) => o.optionid == val);
                    if (opt) this.updateFieldValues(field, opt);
                }
                if (field.fieldtypeid === 17) { // Supplier
                    this.supplier_id = Number(val);
                    this.supplierOption = field.optionsvalue || [];
                    const opt = this.supplierOption.find((o: any) => o.optionid == val);
                    if (opt) this.updateFieldValues(field, opt);
                }
                if (field.fieldtypeid === 13) { // Price Group
                    this.pricegroup = val;
                    this.priceGroupOption = field.optionsvalue || [];
                    const opt = this.priceGroupOption.find((o: any) => o.optionid == val);
                    if (opt) this.updateFieldValues(field, opt);
                }
            }
        });

        if (this.qtyField) {
            const qtyControl = this.orderForm.get(`field_${this.qtyField.fieldid}`);
            if (qtyControl) {
                qtyControl.setValue(1, { emitEvent: false });
                this.updateFieldValues(this.qtyField, 1, 'defaultQty');
                this.hideField(this.qtyField);
            }
        }
        if (this.priceGroupField) {
            this.hideField(this.priceGroupField);
        }
        if (this.supplierField) {
            this.hideField(this.supplierField);
        }

        if (this.unittype) {
            this.handleUnitTypeChange(this.unittype, false);
        }
        this.updateMinMaxValidators(!!this.colorid, onReady);
    }

    initializeFormControls() {
        this.parameters_data.forEach(field => {
            if (!field.level) field.level = 1;
            const validators = [];
            if (this.hasMandatoryRequirement(field)) validators.push(Validators.required);
            if (field.fieldtypeid === 6 && field.numeric_setcondition == 1) {
                if (field.numeric_minvalue !== null && field.numeric_minvalue !== undefined) {
                    validators.push(Validators.min(field.numeric_minvalue));
                }
                if (field.numeric_maxvalue !== null && field.numeric_maxvalue !== undefined) {
                    validators.push(Validators.max(field.numeric_maxvalue));
                }
            }
            const initialValue = this.getInitialFieldControlValue(field);
            this.orderForm.addControl(`field_${field.fieldid}`, this.fb.control(initialValue, validators));
        });
        // Add standard controls
        this.orderForm.addControl('unit', this.fb.control('mm'));
        this.orderForm.addControl('width', this.fb.control(''));
        this.orderForm.addControl('drop', this.fb.control(''));
        this.orderForm.addControl('widthfraction', this.fb.control(0));
        this.orderForm.addControl('dropfraction', this.fb.control(0));
        this.orderForm.addControl('qty', this.fb.control(1));
    }

    private ensureFieldControl(field: any): void {
        const controlName = `field_${field.fieldid}`;
        if (this.orderForm.contains(controlName)) return;

        const validators = [];
        if (this.hasMandatoryRequirement(field)) validators.push(Validators.required);
        if (field.fieldtypeid === 6 && field.numeric_setcondition == 1) {
            if (field.numeric_minvalue !== null && field.numeric_minvalue !== undefined) {
                validators.push(Validators.min(field.numeric_minvalue));
            }
            if (field.numeric_maxvalue !== null && field.numeric_maxvalue !== undefined) {
                validators.push(Validators.max(field.numeric_maxvalue));
            }
        }

        this.orderForm.addControl(controlName, this.fb.control(this.getInitialFieldControlValue(field), validators));
    }

    private shouldIncludeInGuided(field: any): boolean {
        if (field.hidden || field.ruleoverride === 0) return false;
        const isWidthDrop = this.isWidthField(field) || this.isDropField(field);
        if (!isWidthDrop && field.showfieldecomonjob !== undefined && Number(field.showfieldecomonjob) !== 1) return false;
        const opts = this.option_data[field.fieldid] || field.optionsvalue;
        if (Array.isArray(opts) && opts.length > 0) return true;
        return [7, 8, 11, 31, 9, 10, 12, 32, 14, 6, 18, 29].includes(field.fieldtypeid);
    }

    private rebuildGuidedFields(preserveCurrent: boolean = true): void {
        const currentField = preserveCurrent && this.guidedIndex >= 0 ? this.guidedFields[this.guidedIndex] : null;
        const currentKey = currentField ? `${currentField.fieldid}|${currentField.allparentFieldId || ''}` : null;

        this.guidedFields = this.reorderGuidedFields(
            this.parameters_data.filter((field: any) => this.shouldIncludeInGuided(field))
        );

        if (!currentKey) return;

        const nextIndex = this.guidedFields.findIndex(
            (field: any) => `${field.fieldid}|${field.allparentFieldId || ''}` === currentKey
        );

        if (nextIndex >= 0) {
            this.guidedIndex = nextIndex;
            return;
        }

        if (!this.guidedFields.length) {
            this.guidedIndex = -1;
            return;
        }

        this.guidedIndex = Math.min(this.guidedIndex, this.guidedFields.length - 1);
    }

    loadOptionData(params: any): Observable<any> {
        return this.apiService.filterbasedlist({ ...params, product_id: this.product_id }, '', '', '', this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType).pipe(
            switchMap((filterData: any) => {
                if (!filterData?.[0]?.data?.optionarray) return of([]);
                const filterresponseData = filterData[0].data;
                const requests: Observable<any>[] = [];

                this.parameters_data.forEach(field => {
                    if ([3, 5, 20, 21].includes(field.fieldtypeid)) {
                        let matrial = 0;
                        let filter = '';
                        if (field.fieldtypeid === 3) { filter = filterresponseData.optionarray[field.fieldid]; }
                        else if (field.fieldtypeid === 5) { matrial = 1; filter = filterresponseData.coloridsarray; }
                        else if (field.fieldtypeid === 20) { matrial = 2; filter = filterresponseData.coloridsarray; }
                        else if (field.fieldtypeid === 21) { filter = filterresponseData.coloridsarray; }

                        requests.push(
                            this.apiService.getOptionlist(params, 1, field.fieldtypeid, matrial, field.fieldid, filter, this.recipeid)
                                .pipe(map(res => ({ fieldId: field.fieldid, data: res })))
                        );
                    } else if ([14, 34, 17, 13, 4].includes(field.fieldtypeid)) {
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
                                const selectedOption = field.optionsvalue.find((opt: any) => `${opt.optionid}` === `${valueToSet}`);
                                if (selectedOption) this.updateFieldValues(field, selectedOption, 'default');
                            }
                        }
                    }
                });
                return requests.length ? forkJoin(requests) : of([]);
            }),
            tap((responses: any[]) => {
                responses.forEach(r => {
                    const opts = r.data?.[0]?.data?.[0]?.optionsvalue || [];
                    const filtered = Array.isArray(opts)
                        ? opts.filter((opt: any) => opt.availableForEcommerce !== 0)
                        : [];
                    const field = this.parameters_data.find(f => f.fieldid === r.fieldId);
                    if (!field) return;

                    if (filtered.length === 0) {
                        field.hidden = true;
                        delete this.option_data[r.fieldId];
                        return;
                    }

                    field.hidden = false;
                    this.ensureFieldControl(field);
                    this.option_data[r.fieldId] = filtered;

                    const control = this.orderForm.get(`field_${field.fieldid}`);
                    if (!control) return;

                    let valueToSet: any;
                    if (field.fieldtypeid === 3 && field.selection == 1) {
                        valueToSet = field.optiondefault
                            ? field.optiondefault.toString().split(',').filter((val: string) => val !== '').map(Number)
                            : [];
                    } else if (field.fieldtypeid === 20) {
                        valueToSet = +params.color_id || '';
                    } else if (field.fieldtypeid === 5 || field.fieldtypeid === 21) {
                        valueToSet = +params.fabric_id || '';
                    } else {
                        valueToSet = (field.optiondefault !== undefined && field.optiondefault !== null && field.optiondefault !== '')
                            ? Number(field.optiondefault)
                            : '';
                    }

                    control.setValue(valueToSet, { emitEvent: false });
                    if (valueToSet !== null && valueToSet !== '' && valueToSet !== undefined) {
                        setTimeout(() => {
                            this.applyFieldValue(params, field, valueToSet, true)
                                .pipe(takeUntil(this.destroy$))
                                .subscribe();
                        }, 0);
                    }
                });
                if (this.guidedIndex >= 0) {
                    this.rebuildGuidedFields(true);
                }
            })
        );
    }

    processInitialResults(results: any) {
        if (results.recipeList?.[0]?.data?.[0]) {
            const recipe = results.recipeList[0].data[0];
            this.rulescount = recipe.rulescount;
            this.formulacount = recipe.formulacount;
        }
        if (results.FractionList?.result) {
            const fraction = results.FractionList.result;
            this.unittypename = fraction.fractioname;
            this.unittype = fraction.unitypeid;
            this.showFractions = this.unittype === 4;
            this.inchfraction_array = Array.isArray(fraction.inchfraction) ? fraction.inchfraction : [];
        }
    }

    listAvailableOptions() {
        if (!this.parameters_data.length) {
            this.addMessage('ai', 'Choose a product first and I will show the available options.');
            return;
        }

        let msg = "Here are the options for this product:\n";
        this.parameters_data.forEach(field => {
            if (field.hidden) return;
            const control = this.orderForm.get(`field_${field.fieldid}`);
            const val = control?.value;
            const opts = this.option_data[field.fieldid] || field.optionsvalue;

            if (opts && opts.length) {
                const selectedName = opts.find((o: any) => o.optionid == val)?.optionname || val;
                msg += `- ${field.fieldname}: ${val ? 'Selected ' + selectedName : 'Not selected yet'} (${opts.length} choices)\n`;
            } else if ([7, 8, 11, 31, 9, 10, 12, 32].includes(field.fieldtypeid)) {
                const dimVal = field.fieldtypeid === this.widthField?.fieldtypeid ? this.orderForm.get('width')?.value : this.orderForm.get('drop')?.value;
                msg += `- ${field.fieldname}: ${dimVal || 'Not entered yet'}\n`;
            }
        });
        this.addMessage('ai', msg);
    }

    startGuidedOptions() {
        if (!this.parameters_data.length) {
            const currentProductId = this.product_id ?? this.getNumericProductId(this.lastProductDetails);
            const currentProductName = this.selectedProductName || this.getProductName(this.lastProductDetails);

            if (currentProductId !== null) {
                this.loadProduct(currentProductId, currentProductName);
                return;
            }

            if (this.selectedProductName) {
                this.searchProducts(this.selectedProductName, true);
                return;
            }

            this.addMessage('ai', 'Choose a product first and then I can guide you step by step.');
            return;
        }
        this.rebuildGuidedFields(false);
        this.guidedIndex = 0;
        this.askNextOption();
    }

    private reorderGuidedFields(fields: any[]): any[] {
        const materialOrSub = (f: any) =>
            (f.fieldtypeid === 5 || f.fieldtypeid === 21) ||
            f.fieldtypeid === 20;
        const isWidthDrop = (f: any) => this.isWidthField(f) || this.isDropField(f);
        const hasMaterialOrSub = fields.some(materialOrSub);
        const hasWidthDrop = fields.some(isWidthDrop);
        if (!hasMaterialOrSub || !hasWidthDrop) return fields;

        const ordered: any[] = [];
        let inserted = false;
        const widthDropFields = fields.filter(isWidthDrop);
        fields.forEach((f: any) => {
            if (isWidthDrop(f)) return;
            ordered.push(f);
            if (!inserted && materialOrSub(f)) {
                ordered.push(...widthDropFields);
                inserted = true;
            }
        });
        return inserted ? ordered : [...ordered, ...widthDropFields];
    }

    private isWidthField(field: any): boolean {
        return !!(this.widthField && field.fieldid === this.widthField.fieldid);
    }

    private isDropField(field: any): boolean {
        return !!(this.dropField && field.fieldid === this.dropField.fieldid);
    }

    private getMinMaxHint(field: any): string {
        const unitLabel = this.getCurrentUnitLabel();
        const formatValue = (value: number) => unitLabel ? `${value} ${unitLabel}` : `${value}`;

        if (this.isWidthField(field)) {
            const parts = [];
            if (this.min_width != null) parts.push(`min ${formatValue(this.min_width)}`);
            if (this.max_width != null) parts.push(`max ${formatValue(this.max_width)}`);
            return parts.length ? ` (${parts.join(', ')})` : '';
        }
        if (this.isDropField(field)) {
            const parts = [];
            if (this.min_drop != null) parts.push(`min ${formatValue(this.min_drop)}`);
            if (this.max_drop != null) parts.push(`max ${formatValue(this.max_drop)}`);
            return parts.length ? ` (${parts.join(', ')})` : '';
        }
        
        if (field.fieldtypeid === 6 && field.numeric_setcondition == 1) {
            const parts = [];
            if (field.numeric_minvalue != null) parts.push(`min ${field.numeric_minvalue}`);
            if (field.numeric_maxvalue != null) parts.push(`max ${field.numeric_maxvalue}`);
            return parts.length ? ` (${parts.join(', ')})` : '';
        }
        
        return '';
    }

    private getCurrentUnitLabel(): string {
        const selected = this.unitOption?.find(
            (opt: { optionid: any }) => `${opt.optionid}` === `${this.unittype}`
        );
        const label = selected?.optionname || this.unittypename || '';
        return label === 'Inches' ? 'inch' : label;
    }

    private getDimensionType(field: any): 'width' | 'drop' | null {
        if (this.isWidthField(field)) return 'width';
        if (this.isDropField(field)) return 'drop';
        return null;
    }

    private getDimensionValidationMessage(field: any, value: number): string | null {
        const type = this.getDimensionType(field);
        if (!type) {
            return null;
        }

        const total = this.getDimensionTotal(type, value);
        if (total === null) {
            return 'Please enter a valid number.';
        }

        const min = type === 'width' ? this.min_width : this.min_drop;
        const max = type === 'width' ? this.max_width : this.max_drop;

        if ((min !== null && total < min) || (max !== null && total > max)) {
            const hint = this.getMinMaxHint(field);
            return `That size is outside the allowed range. Please enter a value${hint}.`;
        }

        return null;
    }

    private hasMandatoryRequirement(field: any): boolean {
        const mandatory = field?.mandatory;
        return mandatory === 1 || mandatory === '1' || mandatory === true;
    }

    private isFieldMandatory(field: any): boolean {
        return this.hasMandatoryRequirement(field);
    }

    private isMaterialSelectionField(field: any): boolean {
        return [5, 20, 21].includes(Number(field?.fieldtypeid));
    }

    private isMultiSelectField(field: any): boolean {
        return Number(field?.fieldtypeid) === 3 && Number(field?.selection) === 1;
    }

    private normalizeSelectedOptionIds(value: any): any[] {
        if (Array.isArray(value)) {
            return value.filter((item: any) => item !== null && item !== undefined && `${item}` !== '');
        }
        if (value === null || value === undefined || value === '') {
            return [];
        }
        return String(value)
            .split(',')
            .map(item => item.trim())
            .filter(item => item !== '')
            .map(item => {
                const numeric = Number(item);
                return Number.isFinite(numeric) ? numeric : item;
            });
    }

    private getInitialFieldControlValue(field: any): any {
        const isWidthOrDrop = [7, 8, 11, 31, 9, 10, 12, 32].includes(Number(field?.fieldtypeid));
        if (isWidthOrDrop) {
            return '';
        }
        if (this.isMultiSelectField(field)) {
            const rawValue = field?.value !== undefined && field?.value !== null && field?.value !== ''
                ? field.value
                : field?.optiondefault;
            return this.normalizeSelectedOptionIds(rawValue);
        }
        return field?.value || '';
    }

    private getSelectedOptionsForField(field: any): any[] {
        if (!field) {
            return [];
        }

        const options = this.option_data[field.fieldid] || field.optionsvalue || [];
        const controlValue = this.orderForm.get(`field_${field.fieldid}`)?.value;

        if (Array.isArray(controlValue)) {
            return options.filter((option: any) =>
                controlValue.some((selected: any) => `${selected}` === `${option.optionid}`)
            );
        }

        if (controlValue === null || controlValue === undefined || controlValue === '') {
            return [];
        }

        const selectedOption = options.find((option: any) => `${option.optionid}` === `${controlValue}`);
        return selectedOption ? [selectedOption] : [];
    }

    isPromptOptionSelected(field: any, option: any): boolean {
        return this.getSelectedOptionsForField(field)
            .some((selectedOption: any) => `${selectedOption?.optionid}` === `${option?.optionid}`);
    }

    isModalMultiSelect(): boolean {
        return this.isMultiSelectField(this.modalField);
    }

    canFinishGuidedMultiSelect(field: any): boolean {
        if (!this.isMultiSelectField(field)) {
            return true;
        }
        return this.getSelectedOptionsForField(field).length > 0 || !this.isFieldMandatory(field);
    }

    private buildGuidedPromptText(field: any, options: any[]): string {
        const top = options.slice(0, 8);
        const isMultiSelect = this.isMultiSelectField(field);
        let msg = isMultiSelect
            ? `Please choose one or more options for ${field.fieldname}:\n`
            : `Please choose ${field.fieldname}:\n`;

        top.forEach((option: any, index: number) => {
            msg += `${index + 1}. ${option.optionname}\n`;
        });

        if (options.length > top.length) {
            msg += isMultiSelect
                ? `...and ${options.length - top.length} more. Reply with numbers or names, separate multiple choices with commas, or tap "Show all".`
                : `...and ${options.length - top.length} more. Reply with a number or a name, or tap "Show all".`;
        } else {
            msg += isMultiSelect
                ? 'Reply with numbers or names. You can separate multiple choices with commas.'
                : 'Reply with a number or a name.';
        }

        if (isMultiSelect) {
            msg += '\nTap options to toggle them, then tap "Done" when finished.';
        }

        return msg;
    }

    private buildGuidedSuggestionItems(options: any[], isMaterial: boolean): any[] {
        return options.map((option: any) => ({
            label: option.optionname,
            value: option.optionname,
            optionid: option.optionid,
            ...(isMaterial ? { image: this.getOptionImageUrl(option) } : {})
        }));
    }

    private isMultiSelectCompletionCommand(value: string): boolean {
        const normalized = value.trim().toLowerCase();
        return ['done', 'finish', 'finished', 'continue', 'next', "that's all", 'thats all'].includes(normalized);
    }

    private parseMultiSelectMatches(options: any[], value: string): { matches: any[]; unmatched: string[] } {
        const parts = value
            .split(',')
            .map(part => part.trim())
            .filter(part => part.length > 0);

        if (!parts.length) {
            return { matches: [], unmatched: [] };
        }

        const matches: any[] = [];
        const unmatched: string[] = [];
        const seen = new Set<string>();

        parts.forEach(part => {
            let match: any | undefined;
            if (/^\d+$/.test(part)) {
                const index = Number(part) - 1;
                match = index >= 0 && index < options.length ? options[index] : this.findOptionByName(options, part);
            } else {
                match = this.findOptionByName(options, part);
            }

            if (!match) {
                unmatched.push(part);
                return;
            }

            const key = `${match.optionid}`;
            if (!seen.has(key)) {
                seen.add(key);
                matches.push(match);
            }
        });

        return { matches, unmatched };
    }

    private toggleSelectedOptionIds(currentValue: any, optionIds: any[]): any[] {
        const nextValue = [...this.normalizeSelectedOptionIds(currentValue)];

        optionIds.forEach(optionId => {
            const existingIndex = nextValue.findIndex(current => `${current}` === `${optionId}`);
            if (existingIndex >= 0) {
                nextValue.splice(existingIndex, 1);
                return;
            }

            const numericValue = Number(optionId);
            nextValue.push(Number.isFinite(numericValue) ? numericValue : optionId);
        });

        return nextValue;
    }

    private applyMultiSelectSelection(field: any, optionsToToggle: any[], announceChange: boolean): Observable<void> {
        const control = this.orderForm.get(`field_${field.fieldid}`);
        if (!control) {
            return of(void 0);
        }

        const nextValue = this.toggleSelectedOptionIds(
            control.value,
            optionsToToggle.map((option: any) => option.optionid)
        );

        control.setValue(nextValue, { emitEvent: false });
        control.updateValueAndValidity({ emitEvent: false });
        control.markAsDirty();

        if (nextValue.length > 0) {
            this.userConfiguredFields.add(Number(field.fieldid));
        } else {
            this.userConfiguredFields.delete(Number(field.fieldid));
        }

        return this.applyFieldValue(this.getCurrentRouteParams(), field, nextValue, false).pipe(
            tap(() => {
                if (announceChange) {
                    const selectedNames = this.getSelectedOptionsForField(field)
                        .map((option: any) => option.optionname)
                        .filter(Boolean)
                        .join(', ');
                    this.addMessage(
                        'system',
                        selectedNames ? `${field.fieldname} updated: ${selectedNames}.` : `${field.fieldname} cleared.`
                    );
                }

                if (this.guidedIndex < 0) {
                    this.queueLivePriceRefresh();
                }

                this.cd.markForCheck();
            })
        );
    }

    getOptionImageUrl(option: any): string {
        if (option?.optionimage && option.optionimage.trim()) {
            return this.apiUrl + '/api/public' + option.optionimage;
        }
        return '';
    }

    private isAlwaysRequiredGuidedField(field: any): boolean {
        return this.isMaterialSelectionField(field) || Number(field?.fieldtypeid) === 34;
    }

    private isFieldSkippable(field: any): boolean {
        if (this.isAlwaysRequiredGuidedField(field)) {
            return false;
        }

        return !this.hasMandatoryRequirement(field);
    }

    private getPromptActions(field: any): any {
        return {
            allowSkip: this.isFieldSkippable(field),
            allowBack: this.findPreviousGuidedIndex(this.guidedIndex) >= 0,
            allowDone: this.isMultiSelectField(field)
        };
    }

    private getClearedFieldValue(field: any): any {
        const control = this.orderForm.get(`field_${field.fieldid}`);
        if (Array.isArray(control?.value) || (Number(field?.fieldtypeid) === 3 && Number(field?.selection) === 1)) {
            return [];
        }
        return '';
    }

    private clearGuidedFieldSelection(field: any): Observable<void> {
        const control = this.orderForm.get(`field_${field.fieldid}`);
        const clearedValue = this.getClearedFieldValue(field);

        if (control) {
            control.setValue(clearedValue, { emitEvent: false });
            control.markAsPristine();
            control.markAsUntouched();
            control.updateValueAndValidity({ emitEvent: false });
        }

        this.userConfiguredFields.delete(Number(field?.fieldid));

        if (this.widthField && field.fieldid === this.widthField.fieldid) {
            this.orderForm.patchValue({ width: 0, widthfraction: 0 }, { emitEvent: false });
        }

        if (this.dropField && field.fieldid === this.dropField.fieldid) {
            this.orderForm.patchValue({ drop: 0, dropfraction: 0 }, { emitEvent: false });
        }

        return this.applyFieldValue(this.getCurrentRouteParams(), field, clearedValue, false);
    }

    private findPreviousGuidedIndex(fromIndex: number): number {
        for (let idx = fromIndex - 1; idx >= 0; idx -= 1) {
            const field = this.guidedFields[idx];
            if (field && !field.hidden) {
                return idx;
            }
        }
        return -1;
    }

    skipCurrentGuidedField() {
        if (this.guidedIndex < 0 || this.guidedIndex >= this.guidedFields.length) {
            this.addMessage('ai', 'There is nothing to skip right now.');
            return;
        }

        const field = this.guidedFields[this.guidedIndex];
        if (!this.isFieldSkippable(field)) {
            this.addMessage('ai', `${field.fieldname} needs to be chosen before continuing.`);
            return;
        }

        this.disableSuggestionsAt(this.currentPromptMessageIndex);
        this.clearGuidedFieldSelection(field)
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.guidedIndex += 1;
                this.askNextOption();
            });
    }

    goBackGuidedField() {
        if (this.guidedIndex < 0 || this.guidedIndex >= this.guidedFields.length) {
            this.addMessage('ai', 'There is no active step to go back to right now.');
            return;
        }

        const previousIndex = this.findPreviousGuidedIndex(this.guidedIndex);
        if (previousIndex < 0) {
            this.addMessage('ai', 'You are already at the first step.');
            return;
        }

        const previousField = this.guidedFields[previousIndex];
        this.disableSuggestionsAt(this.currentPromptMessageIndex);
        this.clearGuidedFieldSelection(previousField)
            .pipe(takeUntil(this.destroy$))
            .subscribe(() => {
                this.guidedIndex = previousIndex;
                this.askNextOption();
            });
    }

    finishCurrentMultiSelect() {
        if (this.guidedIndex < 0 || this.guidedIndex >= this.guidedFields.length) {
            this.closeOptionModal();
            return;
        }

        const field = this.guidedFields[this.guidedIndex];
        if (!this.isMultiSelectField(field)) {
            this.closeOptionModal();
            return;
        }

        if (!this.canFinishGuidedMultiSelect(field)) {
            this.addMessage('ai', `Please choose at least one option for ${field.fieldname} before continuing.`);
            return;
        }

        this.disableSuggestionsAt(this.currentPromptMessageIndex);
        this.closeOptionModal();
        this.advanceGuided(field);
    }

    askNextOption() {
        if (this.guidedIndex < 0 || this.guidedIndex >= this.guidedFields.length) {
            this.guidedIndex = -1;
            this.currentPromptMessageIndex = null;
            this.addMessage('system', 'Everything looks complete. I am calculating the price now...');
            this.calculatePrice();
            return;
        }

        const field = this.guidedFields[this.guidedIndex];
        if (!this.shouldIncludeInGuided(field)) {
            this.guidedIndex += 1;
            this.askNextOption();
            return;
        }
        const opts = this.option_data[field.fieldid] || field.optionsvalue || [];
        const isNumeric = [7, 8, 11, 31, 9, 10, 12, 32, 14, 6].includes(field.fieldtypeid);
        const isText = [18, 29].includes(field.fieldtypeid);
        if (isNumeric && opts.length === 0) {
            const label = field.fieldname || (field.fieldtypeid === this.widthField?.fieldtypeid ? 'Width' : 'Drop');
            const dimensionType = this.getDimensionType(field);
            const unitLabel = dimensionType ? this.getCurrentUnitLabel() : '';
            const hint = this.getMinMaxHint(field);
            const inputLabel = unitLabel ? `${label} (${unitLabel})` : `${label} (number)`;
            const idx = this.addMessage('ai', `Please enter ${inputLabel}${hint}.`, this.getPromptActions(field));
            this.currentPromptMessageIndex = idx;
            return;
        }
        if (isText && opts.length === 0) {
            const label = field.fieldname || 'value';
            const idx = this.addMessage('ai', `Please enter ${label}.`, this.getPromptActions(field));
            this.currentPromptMessageIndex = idx;
            return;
        }
        const isMaterial = this.isMaterialSelectionField(field);
        const top = opts.slice(0, 8);
        const suggestions = this.buildGuidedSuggestionItems(top, isMaterial);
        const allowModal = opts.length > top.length;
        const modalItems = this.buildGuidedSuggestionItems(opts, isMaterial);
        const idx = this.addMessage('ai', this.buildGuidedPromptText(field, opts), {
            suggestions,
            showAll: allowModal,
            isMaterial,
            field,
            modalTitle: field.fieldname || 'Options',
            modalSubtitle: this.isMultiSelectField(field) ? 'Choose one or more options' : 'Choose an option',
            modalItems,
            ...this.getPromptActions(field)
        });
        this.currentPromptMessageIndex = idx;
    }

    private findOptionByName(options: any[], search: string): any | undefined {
        const lower = search.trim().toLowerCase();
        if (!lower) return undefined;

        return options.find((option: any) => String(option?.optionname || '').toLowerCase() === lower)
            ?? options.find((option: any) => String(option?.optionname || '').toLowerCase().startsWith(lower))
            ?? options.find((option: any) => String(option?.optionname || '').toLowerCase().includes(lower));
    }

    trySelectOption(search: string) {
        if (this.guidedIndex >= 0 && this.guidedIndex < this.guidedFields.length) {
            const field = this.guidedFields[this.guidedIndex];
            const opts = this.option_data[field.fieldid] || field.optionsvalue || [];
            const trimmed = search.trim();
            const isNumeric = [7, 8, 11, 31, 9, 10, 12, 32, 14, 6].includes(field.fieldtypeid);
            const isText = [18, 29].includes(field.fieldtypeid);
            const isMultiSelect = this.isMultiSelectField(field);
            let match: any | undefined;

            if (isNumeric && opts.length === 0) {
                const val = Number(trimmed);
                if (Number.isFinite(val)) {
                    const control = this.orderForm.get(`field_${field.fieldid}`);
                    const dimensionError = this.getDimensionValidationMessage(field, val);
                    if (dimensionError) {
                        this.addMessage('ai', dimensionError);
                        return;
                    }
                    if (control) {
                        control.setValue(val, { emitEvent: false });
                        control.updateValueAndValidity({ emitEvent: false });
                        if (control.invalid) {
                            const hint = this.getMinMaxHint(field);
                            this.addMessage('ai', `That size is outside the allowed range. Please enter a value${hint}.`);
                            return;
                        }
                        control.markAsDirty();
                    }
                    this.userConfiguredFields.add(Number(field.fieldid));
                    if (this.widthField && field.fieldid === this.widthField.fieldid) {
                        this.handleWidthChange(val);
                    } else if (this.dropField && field.fieldid === this.dropField.fieldid) {
                        this.handleDropChange(val);
                    } else {
                        this.updateFieldValues(field, val, 'guidedNumber');
                    }
                    this.disableSuggestionsAt(this.currentPromptMessageIndex);
                    this.advanceGuided(field);
                    return;
                }
                this.addMessage('ai', 'Please enter a valid number.');
                return;
            }

            if (isText && opts.length === 0) {
                const control = this.orderForm.get(`field_${field.fieldid}`);
                if (control) {
                    control.setValue(trimmed);
                    control.updateValueAndValidity();
                    if (control.invalid) {
                        this.addMessage('ai', 'Please enter a valid value.');
                        return;
                    }
                    control.markAsDirty();
                }
                this.userConfiguredFields.add(Number(field.fieldid));
                this.updateFieldValues(field, trimmed, 'guidedText');
                this.disableSuggestionsAt(this.currentPromptMessageIndex);
                this.advanceGuided(field);
                return;
            }

            if (isMultiSelect && this.isMultiSelectCompletionCommand(trimmed)) {
                this.finishCurrentMultiSelect();
                return;
            }

            if (isMultiSelect) {
                const { matches, unmatched } = this.parseMultiSelectMatches(opts, trimmed);
                if (matches.length > 0) {
                    this.applyMultiSelectSelection(field, matches, false)
                        .pipe(takeUntil(this.destroy$))
                        .subscribe(() => {
                            if (unmatched.length > 0) {
                                this.addMessage('ai', `I couldn't match ${unmatched.map(item => `"${item}"`).join(', ')}.`);
                            }
                        });
                    return;
                }

                this.addMessage(
                    'ai',
                    `I couldn't match "${search}". Please choose options shown, separate multiple choices with commas, or tap "Done" when finished.`
                );
                return;
            }

            if (/^\d+$/.test(trimmed)) {
                const idx = Number(trimmed) - 1;
                match = idx >= 0 && idx < opts.length ? opts[idx] : this.findOptionByName(opts, trimmed);
            } else {
                match = this.findOptionByName(opts, trimmed);
            }

            if (match) {
                this.handleOptionSelection(field, match.optionid, match)
                    .pipe(takeUntil(this.destroy$))
                    .subscribe(() => {
                        this.disableSuggestionsAt(this.currentPromptMessageIndex);
                        this.advanceGuided(field);
                    });
                return;
            }
            this.addMessage('ai', `I couldn't match "${search}". Please choose one of the options shown, or tap "Show all".`);
            return;
        }

        let found = false;

        for (const fieldId in this.option_data) {
            const opts = this.option_data[fieldId];
            const match = this.findOptionByName(opts, search);

            if (match) {
                const field = this.parameters_data.find(f => f.fieldid == fieldId);
                if (field) {
                    this.addMessage('user', `Select ${match.optionname} for ${field.fieldname}`);
                    this.handleOptionSelection(field, match.optionid, match)
                        .pipe(takeUntil(this.destroy$))
                        .subscribe();
                    found = true;
                    break;
                }
            }
        }

        if (!found) {
            this.addMessage('ai', `I could not find an option called "${search}".`);
        }
    }

    private advanceGuided(field: any) {
        const idx = this.guidedFields.findIndex(f =>
            f.fieldid === field.fieldid && f.allparentFieldId === field.allparentFieldId
        );
        if (idx >= 0) {
            this.guidedIndex = idx + 1;
        } else {
            this.guidedIndex += 1;
        }
        if (this.guidedIndex >= 0 && this.guidedIndex < this.guidedFields.length) {
            this.queueLivePriceRefresh();
        }
        this.askNextOption();
    }

    handleOptionSelection(field: any, val: any, optionObj: any): Observable<void> {
        const control = this.orderForm.get(`field_${field.fieldid}`);
        if (!control) return of(void 0);

        if (this.isMultiSelectField(field)) {
            return this.applyMultiSelectSelection(field, [optionObj], this.guidedIndex < 0);
        }

        control.setValue(val, { emitEvent: false });
        this.userConfiguredFields.add(Number(field.fieldid));
        this.addMessage('system', `${field.fieldname} set to ${optionObj.optionname}.`);
        return this.applyFieldValue(this.getCurrentRouteParams(), field, val, false, optionObj).pipe(
            tap(() => {
                if (this.guidedIndex < 0) {
                    this.queueLivePriceRefresh();
                }
            })
        );
    }

    private refreshTopLevelOptions(params: any): Observable<any> {
        return this.apiService.filterbasedlist({ ...params, product_id: this.product_id }, '', '', '', this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType).pipe(
            switchMap((filterData: any) => {
                if (!filterData?.[0]?.data?.optionarray) return of([]);
                const filterresponseData = filterData[0].data;
                const requests: Observable<any>[] = [];

                this.parameters_data.forEach(field => {
                    if ([3, 5, 20, 21].includes(field.fieldtypeid)) {
                        let matrial = 0;
                        let filter = '';
                        if (field.fieldtypeid === 3) {
                            filter = filterresponseData.optionarray[field.fieldid];
                        } else if (field.fieldtypeid === 5) {
                            matrial = 1;
                            filter = filterresponseData.coloridsarray;
                        } else if (field.fieldtypeid === 20) {
                            matrial = 2;
                            filter = filterresponseData.coloridsarray;
                        } else if (field.fieldtypeid === 21) {
                            filter = filterresponseData.coloridsarray;
                        }

                        requests.push(
                            this.apiService.getOptionlist(params, 1, field.fieldtypeid, matrial, field.fieldid, filter, this.recipeid)
                                .pipe(map(res => ({ fieldId: field.fieldid, data: res })))
                        );
                    }
                });
                return requests.length ? forkJoin(requests) : of([]);
            }),
            tap((responses: any[]) => {
                responses.forEach(r => {
                    const options = r.data?.[0]?.data?.[0]?.optionsvalue || [];
                    const filtered = Array.isArray(options)
                        ? options.filter((opt: any) => opt.availableForEcommerce !== 0)
                        : [];
                    const field = this.parameters_data.find(f => f.fieldid === r.fieldId);
                    if (!field) return;

                    if (filtered.length === 0) {
                        field.hidden = true;
                        delete this.option_data[r.fieldId];
                        return;
                    }
                    field.hidden = false;
                    this.ensureFieldControl(field);
                    this.option_data[r.fieldId] = filtered;
                });
                if (this.guidedIndex >= 0) {
                    this.rebuildGuidedFields(true);
                }
            }),
            catchError(err => {
                console.error('refreshTopLevelOptions failed', err);
                return of(null);
            })
        );
    }

    private removeSelectedOptionData(fields: any[]): void {
        const fieldIds = new Set(fields.map(field => Number(field?.fieldid)).filter((fieldId: number) => Number.isFinite(fieldId)));
        if (!fieldIds.size) return;
        this.selected_option_data = this.selected_option_data.filter(option => !fieldIds.has(Number(option.fieldid)));
    }

    private clearExistingSubfields(parentFieldId: number, parentPath?: string): void {
        const parent = parentPath
            ? this.parameters_data.find(f => f.fieldid == parentFieldId && f.allparentFieldId === parentPath)
            : this.parameters_data.find(f => f.fieldid == parentFieldId);
        if (!parent) return;

        const path = parent.allparentFieldId || String(parent.fieldid);

        // Find descendants
        const fieldsToRemove = this.parameters_data.filter(f =>
            f.allparentFieldId && String(f.allparentFieldId).startsWith(`${path},`)
        );

        if (fieldsToRemove.length === 0) return;

        // Remove from selected_option_data
        const removeFieldIds = new Set(fieldsToRemove.map(f => f.fieldid));
        this.selected_option_data = this.selected_option_data.filter(o => !removeFieldIds.has(o.fieldid));
        fieldsToRemove.forEach(field => this.userConfiguredFields.delete(Number(field?.fieldid)));

        // Remove from parameters_data and Form
        this.parameters_data = this.parameters_data.filter(f =>
            !fieldsToRemove.some(r => r.fieldid === f.fieldid && r.allparentFieldId === f.allparentFieldId)
        );
        if (this.guidedFields.length) {
            this.guidedFields = this.guidedFields.filter(f =>
                !fieldsToRemove.some(r => r.fieldid === f.fieldid && r.allparentFieldId === f.allparentFieldId)
            );
        }
        this.cleanNestedStructure(parentFieldId, fieldsToRemove, !parentPath);
        fieldsToRemove.forEach(f => {
            if (this.orderForm.contains(`field_${f.fieldid}`)) {
                this.orderForm.removeControl(`field_${f.fieldid}`);
            }
            delete this.option_data[f.fieldid];
        });
    }

    private cleanNestedStructure(parentFieldId: number, fieldsToRemove: any[], isMainField: boolean): void {
        const fieldsToRemoveSet = new Set(fieldsToRemove.map(f => Number(f.fieldid)));

        if (isMainField) {
            const mainField = this.parameters_data.find(f => f.fieldid === parentFieldId);
            if (mainField?.subchild) {
                mainField.subchild = mainField.subchild.filter((child: any) => !fieldsToRemoveSet.has(Number(child.fieldid)));
            }
            return;
        }

        const cleanSubchild = (field: any) => {
            if (!field?.subchild) return;

            field.subchild = field.subchild.filter((child: any) => !fieldsToRemoveSet.has(Number(child.fieldid)));
            field.subchild.forEach(cleanSubchild);
        };

        this.parameters_data.forEach(cleanSubchild);
    }

    private cleanSubchild(fields: any[]): any[] {
        return (fields || []).map(field => ({
            ...field,
            subchild: field?.subchild?.length ? this.cleanSubchild(field.subchild) : []
        }));
    }

    processSelectedOption(params: any, parentField: any, option: any): Observable<any> {
        if (!option?.subdatacount || option.subdatacount <= 0) return of(null);

        const parentLevel = parentField.level || 1;
        if (parentLevel >= this.MAX_NESTING_LEVEL) return of(null);

        return this.apiService.sublist(
            params,
            parentLevel + 1,
            parentField.fieldtypeid,
            option.fieldoptionlinkid,
            option.optionid,
            parentField.masterparentfieldid,
            this.supplier_id,
            this.recipeid
        ).pipe(
            takeUntil(this.destroy$),
            switchMap((subFieldResponse: any) => {
                const sublist = subFieldResponse?.[0]?.data;
                if (!Array.isArray(sublist)) {
                    this.addMessage('system', `Sublist empty for ${parentField.fieldname} -> ${option.optionname}.`);
                    return of(null);
                }

                const relevant = sublist.filter((subfield: any) =>
                    [3, 5, 20, 21, 18, 6].includes(subfield.fieldtypeid)
                );
                if (relevant.length === 0) {
                    this.addMessage('system', `No subfields for ${parentField.fieldname} -> ${option.optionname}.`);
                    return of(null);
                }

                return from(relevant).pipe(
                    mergeMap((subfield: any) => this.processSubfield(params, subfield, parentField, parentLevel + 1)),
                    toArray()
                );
            }),
            catchError((err: any) => {
                console.error("Error processing sub-options", err);
                return of(null);
            })
        );
    }

    processSubfield(params: any, subfield: any, parentField: any, level: any): Observable<any> {
        const apiChildren = subfield.subchild;
        const subfieldForState = { ...subfield, subchild: [] as any[] };

        subfieldForState.parentFieldId = parentField.fieldid;
        subfieldForState.level = level;
        subfieldForState.masterparentfieldid = parentField.masterparentfieldid || parentField.fieldid;
        subfieldForState.allparentFieldId = parentField.allparentFieldId
            ? `${parentField.allparentFieldId},${subfieldForState.fieldid}`
            : `${parentField.fieldid},${subfieldForState.fieldid}`;

        const alreadyExistsFlat = this.parameters_data.some(
            f => Number(f.fieldid) === Number(subfieldForState.fieldid) && f.allparentFieldId === subfieldForState.allparentFieldId
        );
        if (alreadyExistsFlat) return of(null);

        const parentIndex = this.parameters_data.findIndex(
            f => Number(f.fieldid) === Number(parentField.fieldid) && f.allparentFieldId === parentField.allparentFieldId
        );
        if (parentIndex !== -1) {
            this.parameters_data.splice(parentIndex + 1, 0, subfieldForState);
        } else {
            this.parameters_data.push(subfieldForState);
        }

        if (!parentField.subchild) parentField.subchild = [];
        const alreadyExistsNested = parentField.subchild.some(
            (f: any) => Number(f.fieldid) === Number(subfieldForState.fieldid) && f.allparentFieldId === subfieldForState.allparentFieldId
        );
        if (!alreadyExistsNested) parentField.subchild.push(subfieldForState);

        this.addSubfieldFormControlSafe(subfieldForState);
        if (this.guidedIndex >= 0 && !subfieldForState.hidden) {
            const parentIdx = this.guidedFields.findIndex(
                f => Number(f.fieldid) === Number(parentField.fieldid) && f.allparentFieldId === parentField.allparentFieldId
            );
            const alreadyInGuided = this.guidedFields.some(
                f => Number(f.fieldid) === Number(subfieldForState.fieldid) && f.allparentFieldId === subfieldForState.allparentFieldId
            );
            if (!alreadyInGuided) {
                if (parentIdx >= 0) {
                    this.guidedFields.splice(parentIdx + 1, 0, subfieldForState);
                    if (this.guidedIndex > parentIdx) {
                        this.guidedIndex += 1;
                    }
                } else {
                    this.guidedFields.push(subfieldForState);
                }
            }
        }

        const children$: Observable<any> = (Array.isArray(apiChildren) && apiChildren.length > 0)
            ? from(apiChildren).pipe(
                concatMap((child: any) => this.processSubfield(params, child, subfieldForState, level + 1)),
                toArray()
            )
            : of(null);

        const options$: Observable<any> = subfieldForState.field_has_sub_option
            ? this.loadSubfieldOptions(params, subfieldForState)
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

    loadSubfieldOptions(params: any, subfield: any): Observable<any> {
        return this.apiService.filterbasedlist({ ...params, product_id: this.product_id }, '', String(subfield.fieldtypeid), String(subfield.fieldid), this.pricegroup, this.colorid, this.fabricid, this.unittype, this.fabricFieldType).pipe(
            takeUntil(this.destroy$),
            switchMap((filterData: any) => {
                if (!filterData?.[0]?.data?.optionarray) return of(null);
                const filterresponseData = filterData[0].data;

                if ([3, 5, 20, 21].includes(subfield.fieldtypeid)) {
                    let matrial = 0;
                    let filter = '';

                    if (subfield.fieldtypeid === 3) {
                        matrial = 0;
                        filter = filterresponseData.optionarray[subfield.fieldid];
                    } else if (subfield.fieldtypeid === 5 || subfield.fieldtypeid === 20 || subfield.fieldtypeid === 21) {
                        matrial = 2;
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
                        map((optionData: any) => {
                            const options = optionData?.[0]?.data?.[0]?.optionsvalue || [];
                            const filtered = Array.isArray(options)
                                ? options.filter((opt: any) =>
                                    opt.availableForEcommerce === undefined || opt.availableForEcommerce === 1
                                )
                                : [];

                            if (filtered.length === 0) {
                                this.removeFieldSafely(subfield.fieldid, subfield.allparentFieldId);
                                return null;
                            }

                            this.option_data[subfield.fieldid] = filtered;
                            const control = this.orderForm.get(`field_${subfield.fieldid}`);
                            if (control) {
                                let valueToSet: any;
                                if (subfield.fieldtypeid === 3 && subfield.selection == 1) {
                                    valueToSet = subfield.optiondefault
                                        ? subfield.optiondefault.toString().split(',').filter((val: string) => val !== '').map(Number)
                                        : [];
                                } else if (subfield.fieldtypeid === 5 && subfield.level == 2) {
                                    valueToSet = +params.color_id || '';
                                } else {
                                    valueToSet = (subfield.optiondefault !== undefined && subfield.optiondefault !== null && subfield.optiondefault !== '')
                                        ? Number(subfield.optiondefault)
                                        : '';
                                }
                                control.setValue(valueToSet, { emitEvent: false });
                                if (valueToSet !== null && valueToSet !== '' && valueToSet !== undefined) {
                                    setTimeout(() => {
                                        this.applyFieldValue(params, subfield, valueToSet, true)
                                            .pipe(takeUntil(this.destroy$))
                                            .subscribe();
                                    }, 0);
                                }
                            }
                            return filtered;
                        }),
                        catchError(err => {
                            console.error('Error loading subfield options:', err);
                            this.removeFieldSafely(subfield.fieldid, subfield.allparentFieldId);
                            return of(null);
                        })
                    );
                }

                return of(null);
            }),
            catchError(err => {
                console.error('Error fetching subfield filter data:', err);
                this.removeFieldSafely(subfield.fieldid, subfield.allparentFieldId);
                return of(null);
            })
        );
    }

    private addSubfieldFormControlSafe(subfield: any): void {
        const controlName = `field_${subfield.fieldid}`;
        if (this.orderForm.get(controlName)) return;
        const validators = this.hasMandatoryRequirement(subfield) ? [Validators.required] : [];
        this.orderForm.addControl(controlName, this.fb.control(this.getInitialFieldControlValue(subfield), validators));
    }

    private removeFieldSafely(fieldId: number, fieldPath?: string): void {
        if (!fieldPath) {
            const field = this.parameters_data.find(f => f.fieldid === fieldId);
            if (!field) return;
            fieldPath = field.allparentFieldId || fieldId.toString();
        }

        this.parameters_data = this.parameters_data.filter(
            f => !(f.fieldid === fieldId && f.allparentFieldId === fieldPath)
        );
        if (this.guidedFields.length) {
            this.guidedFields = this.guidedFields.filter(
                f => !(f.fieldid === fieldId && f.allparentFieldId === fieldPath)
            );
        }

        const controlName = `field_${fieldId}`;
        if (this.orderForm.contains(controlName)) {
            this.orderForm.removeControl(controlName);
        }

        if (this.option_data[fieldId]) {
            delete this.option_data[fieldId];
        }

        this.cleanNestedStructure(fieldId, [{ fieldid: fieldId }], !fieldPath || fieldPath === fieldId.toString());
    }

    private applyFieldValue(params: any, field: any, value: any, isInitial: boolean = false, selectedOption?: any): Observable<void> {
        if (!field) return of(void 0);

        this.removeSelectedOptionData([field]);

        if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
            this.updateFieldValues(field, null, 'valueChangedToEmpty');
            this.clearExistingSubfields(field.fieldid, field.allparentFieldId);
            return of(void 0);
        }

        this.clearExistingSubfields(field.fieldid, field.allparentFieldId);

        const options = this.option_data[field.fieldid] || field.optionsvalue;
        if (!options || options.length === 0) {
            this.updateFieldValues(field, value, 'restChange');
            return of(void 0);
        }

        if (Array.isArray(value)) {
            const selectedOptions = options.filter((opt: any) => value.includes(opt.optionid));
            if (selectedOptions.length === 0) {
                this.updateFieldValues(field, null, 'arrayValueChangedToEmpty');
                return of(void 0);
            }

            return from(selectedOptions).pipe(
                mergeMap((opt: any) => this.processSelectedOption(params, field, opt)),
                toArray(),
                tap(() => {
                    this.updateFieldValues(field, selectedOptions, 'Array.isArrayOptions');
                }),
                map(() => void 0)
            );
        }

        const resolvedOption = selectedOption || options.find((opt: any) => `${opt.optionid}` === `${value}`);
        if (!resolvedOption) return of(void 0);

        let refreshMinMaxAfterSelection: boolean | null = null;

        if (field.fieldtypeid === 34) {
            this.handleUnitTypeChange(value, false);
            refreshMinMaxAfterSelection = true;
        }
        if (field.fieldtypeid === 13) {
            this.pricegroup = value;
        }
        if (field.fieldtypeid === 17) {
            this.supplier_id = Number(value);
        }
            if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
                this.fabricid = value;
                this.colorid = 0;
            }
        if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
            this.colorid = value;
        }

        const shouldUpdatePriceGroup = (field.fieldtypeid === 5 && field.level == 1 && resolvedOption.pricegroupid) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 1);
        let preSublist$ = of(null);

            if (shouldUpdatePriceGroup) {
                this.pricegroup = resolvedOption.pricegroupid;
                if (this.priceGroupField) {
                    const pgControl = this.orderForm.get(`field_${this.priceGroupField.fieldid}`);
                    if (pgControl) {
                        pgControl.setValue(this.pricegroup, { emitEvent: false });
                        const selectedPg = (this.priceGroupOption || []).find((opt: any) => `${opt.optionid}` === `${this.pricegroup}`);
                        if (selectedPg) this.updateFieldValues(this.priceGroupField, selectedPg, 'pricegrouponColor');
                        this.hideField(this.priceGroupField);
                    }
                }
                preSublist$ = this.apiService.filterbasedlist(
                    { ...params, product_id: this.product_id },
                    '',
                    String(field.fieldtypeid),
                    String(field.fieldid),
                    this.pricegroup,
                    this.colorid,
                    this.fabricid,
                    this.unittype,
                    this.fabricFieldType
                ).pipe(
                    tap((filterData: any) => {
                        this.supplier_id = filterData?.[0]?.data?.selectsupplierid ?? this.supplier_id;
                        if (this.supplierField) {
                            const spControl = this.orderForm.get(`field_${this.supplierField.fieldid}`);
                            if (spControl) {
                                spControl.setValue(Number(this.supplier_id), { emitEvent: false });
                                const selectedSp = (this.supplierOption || []).find((opt: any) => `${opt.optionid}` === `${this.supplier_id}`);
                                if (selectedSp) this.updateFieldValues(this.supplierField, selectedSp, 'suppieronColor');
                                this.hideField(this.supplierField);
                            }
                        }
                        if (this.qtyField) {
                            const qtyControl = this.orderForm.get(`field_${this.qtyField.fieldid}`);
                            if (qtyControl) {
                                qtyControl.setValue(1, { emitEvent: false });
                                this.updateFieldValues(this.qtyField, 1, 'autoQty');
                                this.hideField(this.qtyField);
                            }
                        }
                    })
                );
            }

        return preSublist$
            .pipe(
                switchMap(() => this.processSelectedOption(params, field, resolvedOption)),
                tap(() => {
                    if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
                        this.updateFieldValues(field, resolvedOption, 'updatefabric');
                        refreshMinMaxAfterSelection = false;
                    } else if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
                        this.updateFieldValues(field, resolvedOption, 'updatecolor');
                        refreshMinMaxAfterSelection = true;
                    } else if ([34, 13, 17].includes(field.fieldtypeid)) {
                        this.updateFieldValues(field, resolvedOption, 'updatebasic');
                    } else if (!shouldUpdatePriceGroup) {
                        this.updateFieldValues(field, resolvedOption, 'restOption');
                    }
                }),
                switchMap(() => refreshMinMaxAfterSelection === null
                    ? of(void 0)
                    : this.waitForMinMaxUpdate(refreshMinMaxAfterSelection)
                ),
                map(() => void 0)
            );
    }

    private hideField(field: any) {
        if (!field) return;
        field.hidden = true;
        if (this.guidedFields.length) {
            this.guidedFields = this.guidedFields.filter(f =>
                !(f.fieldid === field.fieldid && f.allparentFieldId === field.allparentFieldId)
            );
        }
    }

    // CORE LOGIC: Replicated from OrderformComponent "updateFieldValues"
    updateFieldValues(field: any, selectedOption: any, source: string = ''): void {
        const targetField = this.parameters_data.find(
            f => f.fieldid === field.fieldid && f.allparentFieldId === field.allparentFieldId
        ) || field;
        const control = this.orderForm.get(`field_${targetField.fieldid}`);
        const currentValue = control ? control.value : null;

        const resetDefaults = () => {
            targetField.id = targetField.fieldid ?? '';
            targetField.labelname = targetField.fieldname ?? '';
            targetField.type = targetField.fieldtypeid ?? '';
            targetField.valuename = '';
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

        if (selectedOption) {
            const processOption = (opt: any) => {
                if (!opt || typeof opt !== 'object' || opt.optionid == null) return;
                const transformedOption = {
                    optionvalue: Number(opt.optionid),
                    fieldtypeid: field.fieldtypeid,
                    optionqty: field.optionquantity || 1,
                    fieldoptionlinkid: opt.fieldoptionlinkid,
                    fieldid: field.fieldid
                };

                const index = this.selected_option_data.findIndex(
                    o => o.fieldoptionlinkid === transformedOption.fieldoptionlinkid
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
            } else if (selectedOption && selectedOption.optionname) {
                targetField.labelname = targetField.fieldname ?? '';
                targetField.valueid = selectedOption?.fieldoptionlinkid ? String(selectedOption.fieldoptionlinkid) : '';
                targetField.optionid = String(selectedOption.optionid);
                if ([17, 13, 34].includes(field.fieldtypeid)) {
                    targetField.value = String(selectedOption.optionid);
                    targetField.valuename = String(selectedOption.optionname);
                } else {
                    targetField.value = String(selectedOption.optionname);
                }
                targetField.optionvalue = [selectedOption];
                targetField.optionquantity = '1';
            } else {
                targetField.value = String(selectedOption) ?? '';
            }
        }

        const selectedUnitOption = this.unitOption?.find(
            (opt: { optionid: any }) => `${opt.optionid}` === `${this.unittype}`
        );
        const unitName =
            (this.unitOption && selectedUnitOption?.optionname) || this.unittypename || 'unit';

        if (this.widthField && [7, 8, 11, 31, 34].includes(targetField.fieldtypeid)) {
            let fractionValue = 0;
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
            let fractionValue = 0;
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
    }

    private getMissingMandatoryFields(): string[] {
        const fields = this.parameters_data.filter(field => {
            if (!this.isFieldMandatory(field) || field?.hidden) return false;
            const isWidthDrop = this.isWidthField(field) || this.isDropField(field);
            if (!isWidthDrop && field.showfieldecomonjob !== undefined && Number(field.showfieldecomonjob) !== 1) {
                return false;
            }
            if ([13, 14, 17, 34].includes(Number(field.fieldtypeid))) {
                return false;
            }
            return true;
        });

        const missing = fields.filter(field => {
            const control = this.orderForm.get(`field_${field.fieldid}`);
            if (!control) return true;
            if (control.invalid) return true;
            const value = control.value;
            if (Array.isArray(value)) return value.length === 0;
            if (typeof value === 'string') return value.trim() === '';
            return value === null || value === undefined || value === '';
        });

        return [...new Set(missing.map(field => field.fieldname || 'Required field'))];
    }

    private applyRuleResults(rulesResponse: any): void {
        const results = rulesResponse?.ruleresults;
        if (!Array.isArray(results) || results.length === 0) {
            return;
        }

        results.forEach((ruleObj: any) => {
            const fieldid = Number(Object.keys(ruleObj || {})[0]);
            const ruleArray = ruleObj?.[fieldid];
            if (!Array.isArray(ruleArray)) return;

            ruleArray.forEach((rule: any) => {
                const { optionid, optionvalue } = rule || {};
                const control = this.orderForm.get(`field_${fieldid}`);
                const field = this.parameters_data.find(f => Number(f.fieldid) === fieldid);

                if (!control || !field) return;

                if (optionid && optionvalue && this.option_data[field.fieldid]) {
                    const numericOptionId = Number(optionid);
                    const options = this.option_data[field.fieldid] || field.optionsvalue || [];
                    const selectedOption = options.find((opt: any) => Number(opt.optionid) === numericOptionId);

                    if (selectedOption) {
                        control.setValue(numericOptionId, { emitEvent: false });
                        this.updateFieldValues(field, selectedOption, 'rules update select');
                        this.userConfiguredFields.add(Number(field.fieldid));

                        // Sync the same state variables that applyFieldValue normally sets,
                        // since rules bypass applyFieldValue entirely.
                        if (field.fieldtypeid === 34) {
                            this.handleUnitTypeChange(numericOptionId, false);
                        } else if (field.fieldtypeid === 13) {
                            this.pricegroup = numericOptionId;
                        } else if (field.fieldtypeid === 17) {
                            this.supplier_id = numericOptionId;
                        } else if ((field.fieldtypeid === 5 && field.level == 1) || (field.fieldtypeid === 21 && field.level == 1)) {
                            this.fabricid = numericOptionId;
                            this.colorid = 0;
                            if (selectedOption.pricegroupid) this.pricegroup = selectedOption.pricegroupid;
                        } else if ((field.fieldtypeid === 5 && field.level == 2) || field.fieldtypeid === 20 || (field.fieldtypeid === 21 && field.level == 2)) {
                            this.colorid = numericOptionId;
                        }
                    }
                } else if (optionvalue && optionid !== 0) {
                    control.setValue(optionvalue, { emitEvent: false });
                    this.updateFieldValues(field, optionvalue, 'rules update text');
                    this.userConfiguredFields.add(Number(field.fieldid));
                }
            });
        });

        this.rulesorderitem = this.orderitemdata(true);
    }

    private humanizePriceKey(key: string): string {
        return key
            .replace(/_/g, ' ')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/\b\w/g, char => char.toUpperCase());
    }

    private isPrimitivePriceValue(value: any): boolean {
        return ['string', 'number', 'boolean'].includes(typeof value);
    }

    private isNumericLike(value: any): boolean {
        if (typeof value === 'number') return Number.isFinite(value);
        if (typeof value !== 'string') return false;
        const trimmed = value.trim();
        return trimmed !== '' && !Number.isNaN(Number(trimmed));
    }

    private formatPriceMetricValue(key: string, value: any): string {
        if (value === null || value === undefined || value === '') {
            return 'N/A';
        }

        const normalizedKey = key.toLowerCase();
        if (normalizedKey.includes('percent') || normalizedKey.includes('percentage')) {
            return `${value}%`;
        }

        if (typeof value === 'boolean') {
            return value ? 'Yes' : 'No';
        }

        if (this.isNumericLike(value) && !normalizedKey.includes('qty') && !normalizedKey.includes('quantity')) {
            return this.formatCurrencyValue(value);
        }

        return `${value}`;
    }

    private buildPriceBreakdown(fullPriceObject: any): string {
        if (!fullPriceObject || typeof fullPriceObject !== 'object') {
            return '';
        }

        const selectedKeys = ['grossprice', 'netprice', 'vatprice'];
        const selectedEntries = selectedKeys
            .map(key => [key, fullPriceObject[key]] as const)
            .filter(([, value]) => value !== null && value !== undefined && value !== '');

        if (!selectedEntries.length) {
            return '';
        }

        const lines = selectedEntries.map(([key, value]) =>
            `- ${this.humanizePriceKey(key)}: ${this.formatPriceMetricValue(key, value)}`
        );

        return lines.join('\n');
    }

    private getPricingRequestContext() {
        return {
            pricingParams: this.getCurrentRouteParams(),
            width: Number(this.orderForm.get('width')?.value) || Number(this.orderForm.get(`field_${this.widthField?.fieldid}`)?.value) || 0,
            drop: Number(this.orderForm.get('drop')?.value) || Number(this.orderForm.get(`field_${this.dropField?.fieldid}`)?.value) || 0,
            pricingFabricId: this.productCategory === 2 ? '' : this.fabricid,
            pricingColorId: this.productCategory === 2 ? '' : this.colorid
        };
    }

    private requestPriceQuote(): Observable<any> {
        const { pricingParams, width, drop, pricingFabricId, pricingColorId } = this.getPricingRequestContext();

        return this.apiService.getVat(pricingParams).pipe(
            switchMap(vatRes => {
                const vatPercentage = vatRes?.data || 0;

                this.vatpercentage = vatPercentage;
                this.rulesorderitem = this.orderitemdata(true);

                const fetchPrice = (rulesRes?: any, formulaRes?: any) => {
                    const ctx = this.getPricingRequestContext();
                    return this.apiService.getPrice(
                        ctx.pricingParams,
                        ctx.width,
                        ctx.drop,
                        this.unittype,
                        this.supplier_id,
                        this.widthField?.fieldtypeid ?? '',
                        this.dropField?.fieldtypeid ?? '',
                        this.pricegroup,
                        vatPercentage,
                        this.selected_option_data,
                        ctx.pricingFabricId,
                        ctx.pricingColorId,
                        this.netpricecomesfrom,
                        this.costpricecomesfrom,
                        formulaRes?.productionmaterialcostprice,
                        formulaRes?.productionmaterialnetprice,
                        formulaRes?.productionmaterialnetpricewithdiscount,
                        this.fabricFieldType
                    );
                };

                if (this.rulescount > 0) {
                    return this.apiService.calculateRules(
                        pricingParams,
                        width,
                        drop,
                        this.unittype,
                        this.supplier_id,
                        this.widthField?.fieldtypeid ?? '',
                        this.dropField?.fieldtypeid ?? '',
                        this.pricegroup,
                        vatPercentage,
                        this.selected_option_data,
                        pricingFabricId,
                        pricingColorId,
                        this.rulesorderitem,
                        0,
                        this.fabricFieldType,
                        this.recipeid
                    ).pipe(
                        tap((rulesResponse: any) => this.applyRuleResults(rulesResponse)),
                        switchMap((rulesResponse: any) => {
                            if (this.formulacount > 0) {
                                const updatedCtx = this.getPricingRequestContext();
                                return this.apiService.calculateRules(
                                    updatedCtx.pricingParams,
                                    updatedCtx.width,
                                    updatedCtx.drop,
                                    this.unittype,
                                    this.supplier_id,
                                    this.widthField?.fieldtypeid ?? '',
                                    this.dropField?.fieldtypeid ?? '',
                                    this.pricegroup,
                                    vatPercentage,
                                    this.selected_option_data,
                                    updatedCtx.pricingFabricId,
                                    updatedCtx.pricingColorId,
                                    this.rulesorderitem,
                                    1,
                                    this.fabricFieldType,
                                    this.recipeid
                                ).pipe(
                                    switchMap((formulaResponse: any) => fetchPrice(rulesResponse, formulaResponse))
                                );
                            }

                            return fetchPrice(rulesResponse);
                        })
                    );
                }

                if (this.formulacount > 0) {
                    const ctxForm = this.getPricingRequestContext();
                    return this.apiService.calculateRules(
                        ctxForm.pricingParams,
                        ctxForm.width,
                        ctxForm.drop,
                        this.unittype,
                        this.supplier_id,
                        this.widthField?.fieldtypeid ?? '',
                        this.dropField?.fieldtypeid ?? '',
                        this.pricegroup,
                        vatPercentage,
                        this.selected_option_data,
                        ctxForm.pricingFabricId,
                        ctxForm.pricingColorId,
                        this.rulesorderitem,
                        1,
                        this.fabricFieldType,
                        this.recipeid
                    ).pipe(
                        switchMap((formulaResponse: any) => fetchPrice(undefined, formulaResponse))
                    );
                }

                return fetchPrice();
            })
        );
    }

    private applyPriceResult(priceRes: any, statusMessage: string = 'Live price is up to date.'): boolean {
        const gross = priceRes?.fullpriceobject?.grossprice;
        if (gross !== undefined && gross !== null) {
            if (Number(gross) <= 0) {
                this.pricedata = null;
                this.grossPrice = null;
                this.setLivePriceStatus('Complete all required selections to see live pricing.');
                return false;
            }
            this.pricedata = priceRes.fullpriceobject;
            this.grossPrice = `${Number(gross).toFixed(2)}`;
            this.setLivePriceStatus(statusMessage);
            return true;
        }

        return false;
    }

    private refreshLivePrice(): Observable<void> {
        if (!this.product_id) {
            this.clearPricingState('Choose a product to see live pricing.');
            return of(void 0);
        }

        const missingFields = this.getMissingMandatoryFields();
        if (missingFields.length > 0) {
            this.clearPricingState(this.buildPendingPriceMessage(missingFields));
            return of(void 0);
        }

        this.isPriceRefreshing = true;
        this.setLivePriceStatus('Updating live price...');

        return this.requestPriceQuote().pipe(
            tap(priceRes => {
                if (!this.applyPriceResult(priceRes)) {
                    this.clearPricingState('Live price unavailable for the current selections.');
                }
            }),
            catchError(error => {
                console.error('Error refreshing live price in chat:', error);
                this.clearPricingState('Live price unavailable right now.');
                return of(null);
            }),
            finalize(() => {
                this.isPriceRefreshing = false;
                this.cd.markForCheck();
            }),
            map(() => void 0)
        );
    }

    calculatePrice() {
        if (!this.product_id) {
            this.clearPricingState('Choose a product to see live pricing.');
            this.addMessage('ai', 'Choose a product first and then I can prepare a price.');
            return;
        }

        const missingFields = this.getMissingMandatoryFields();
        if (missingFields.length > 0) {
            this.clearPricingState(this.buildPendingPriceMessage(missingFields));
            this.addMessage('ai', `I still need a few required details before I can price this: ${missingFields.join(', ')}.`);
            return;
        }

        this.isLoading = true;
        this.setLivePriceStatus('Calculating quote...');
        this.addMessage('system', 'Calculating the quote...');

        this.requestPriceQuote().pipe(
            catchError(error => {
                console.error('Error calculating price in chat:', error);
                return of(null);
            }),
            finalize(() => this.isLoading = false)
        ).subscribe(priceRes => {
            if (this.applyPriceResult(priceRes)) {
                const breakdown = this.buildPriceBreakdown(priceRes.fullpriceobject);
                this.addMessage(
                    'ai',
                    breakdown || `Your price is ${this.currencySymbol}${Number(priceRes.fullpriceobject.grossprice).toFixed(2)}.`
                );
            } else {
                this.clearPricingState('Live price unavailable right now.');
                this.addMessage('ai', 'I could not calculate a price with the current selections.');
            }
        });
    }

    private handleWidthChange(value: any): void {
        let fractionValue = 0;
        if (this.showFractions) {
            fractionValue = Number(this.orderForm.get('widthfraction')?.value) || 0;
        }
        const totalWidth = Number(value) + fractionValue;
        if (this.widthField) {
            this.updateFieldValues(this.widthField, value, 'Totalwidth');
        }
        this.orderForm.patchValue({ width: totalWidth }, { emitEvent: false });
    }

    private handleDropChange(value: any): void {
        let fractionValue = 0;
        if (this.showFractions) {
            fractionValue = Number(this.orderForm.get('dropfraction')?.value) || 0;
        }
        const totalDrop = Number(value) + fractionValue;
        if (this.dropField) {
            this.updateFieldValues(this.dropField, value, 'TotalDrop');
        }
        this.orderForm.patchValue({ drop: totalDrop }, { emitEvent: false });
    }

    private handleUnitTypeChange(value: any, refreshMinMax: boolean = true): void {
        const unitValue = typeof value === 'string' ? parseInt(value, 10) : value;
        const prevWidthFraction = Number(this.orderForm.get('widthfraction')?.value) || 0;
        const prevDropFraction = Number(this.orderForm.get('dropfraction')?.value) || 0;

        this.unittype = unitValue;
        this.showFractions = (unitValue === 4);
        if (refreshMinMax) {
            this.updateMinMaxValidators(true);
        }

        if (unitValue !== 4) {
            if (prevWidthFraction) {
                const widthControl = this.orderForm.get(`field_${this.widthField?.fieldid}`);
                if (widthControl) {
                    widthControl.setValue(Math.max(0, (Number(widthControl.value) || 0) - prevWidthFraction), { emitEvent: false });
                }
            }
            if (prevDropFraction) {
                const dropControl = this.orderForm.get(`field_${this.dropField?.fieldid}`);
                if (dropControl) {
                    dropControl.setValue(Math.max(0, (Number(dropControl.value) || 0) - prevDropFraction), { emitEvent: false });
                }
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

        this.apiService.getFractionData(this.getCurrentRouteParams(), unitValue).pipe(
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
        });
    }

    private toNullableNumber(value: any): number | null {
        if (value === null || value === undefined) {
            return null;
        }

        if (typeof value === 'string' && value.trim() === '') {
            return null;
        }

        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }

    private getDimensionFractionValue(type: 'width' | 'drop'): number {
        if (!this.showFractions) {
            return 0;
        }

        const controlName = type === 'width' ? 'widthfraction' : 'dropfraction';
        return this.toNullableNumber(this.orderForm.get(controlName)?.value) ?? 0;
    }

    private getDimensionTotal(type: 'width' | 'drop', rawValue: any): number | null {
        const baseValue = this.toNullableNumber(rawValue);
        if (baseValue === null) {
            return null;
        }

        return baseValue + this.getDimensionFractionValue(type);
    }

    private createDimensionRangeValidator(type: 'width' | 'drop'): ValidatorFn {
        return (control: AbstractControl): ValidationErrors | null => {
            const total = this.getDimensionTotal(type, control.value);
            if (total === null) {
                return null;
            }

            const min = type === 'width' ? this.min_width : this.min_drop;
            const max = type === 'width' ? this.max_width : this.max_drop;

            if (min !== null && total < min) {
                return { min: { min, actual: total } };
            }

            if (max !== null && total > max) {
                return { max: { max, actual: total } };
            }

            return null;
        };
    }

    private applyDimensionValidators(): void {
        this.applyDimensionValidatorsForField(this.widthField, 'width');
        this.applyDimensionValidatorsForField(this.dropField, 'drop');
    }

    private applyDimensionValidatorsForField(field: any, type: 'width' | 'drop'): void {
        if (!field) {
            return;
        }

        const control = this.orderForm.get(`field_${field.fieldid}`);
        if (!control) {
            return;
        }

        const validators: ValidatorFn[] = [];
        if (this.hasMandatoryRequirement(field)) {
            validators.push(Validators.required);
        }
        validators.push(this.createDimensionRangeValidator(type));

        control.setValidators(validators);
        control.updateValueAndValidity({ emitEvent: false });
    }

    private updateDimensionControlValidity(type: 'width' | 'drop'): void {
        const field = type === 'width' ? this.widthField : this.dropField;
        if (!field) {
            return;
        }

        this.orderForm.get(`field_${field.fieldid}`)?.updateValueAndValidity({ emitEvent: false });
    }

    private waitForMinMaxUpdate(color: boolean): Observable<void> {
        return new Observable<void>((subscriber) => {
            this.updateMinMaxValidators(color, () => {
                subscriber.next();
                subscriber.complete();
            });
        });
    }

    private updateMinMaxValidators(color: boolean, onComplete?: () => void): void {
        this.min_width = null;
        this.max_width = null;
        this.min_drop = null;
        this.max_drop = null;
        const requestVersion = ++this.minMaxRequestVersion;
        const colorid = color ? String(this.colorid || this.routeParams?.color_id || '') : '';
        const pricegroup = Number(this.pricegroup || this.routeParams?.pricing_group || 0);
        this.apiService.getminandmax(this.getCurrentRouteParams(), colorid, this.unittype, pricegroup, this.fabricFieldType)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (minmaxdata) => {
                    if (requestVersion !== this.minMaxRequestVersion) {
                        onComplete?.();
                        return;
                    }
                    const data = minmaxdata?.data;
                    this.min_width = this.toNullableNumber(data?.widthminmax?.min);
                    this.min_drop = this.toNullableNumber(data?.dropminmax?.min);
                    this.max_width = this.toNullableNumber(data?.widthminmax?.max);
                    this.max_drop = this.toNullableNumber(data?.dropminmax?.max);
                    this.applyDimensionValidators();
                    onComplete?.();
                },
                error: () => {
                    onComplete?.();
                }
            });
    }

    private orderitemdata(isForRulesCalculation: boolean = false): any[] {
        return this.parameters_data.map(t => {
            const isSpecialType = isForRulesCalculation && [34, 17, 13].includes(+t.fieldtypeid);
            let valueint = isSpecialType ? t.valuename || null : t.value || null;
            const i: any = {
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
                globaledit: false,
                numberfraction: t.numberfraction || null,
                numberfractiontext: t.numberfractiontext || null,
                fieldlevel: t.fieldlevel,
                mandatory: t.mandatory,
                fieldInformation: t.fieldInformation || null,
                ruleoverride: t.ruleoverride,
                optiondefault: t.optiondefault || t.optionid || null,
                optionsvalue: t.optionvalue || [],
                editruleoverride: t.editruleoverride === 1 ? 1 : 0,
                fieldtypeid: t.fieldtypeid,
                fieldid: t.fieldid,
                fieldname: t.fieldname
            };
            if (isForRulesCalculation) {
                i.quantity = t.optionquantity || null;
                i.fractionValue = 0;
            }
            i.subchild = this.cleanSubchild(i.subchild);
            return i;
        });
    }
}
