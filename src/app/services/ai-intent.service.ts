import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type AiIntentName =
  | 'unknown'
  | 'product_search'
  | 'product_details'
  | 'guided_quote'
  | 'price_quote'
  | 'select_options'
  | 'product_question';

export interface AiIntentFieldSelection {
  fieldName?: string;
  optionName: string;
}

export interface AiIntentFieldContext {
  fieldName: string;
  required: boolean;
  acceptsFreeText: boolean;
  acceptsNumber: boolean;
  options: string[];
}

export interface AiIntentContext {
  currentProductName?: string | null;
  currentGuidedFieldName?: string | null;
  currentUnitLabel?: string | null;
  availableUnits?: string[];
  configuredValues: Array<{ label: string; value: string }>;
  availableFields: AiIntentFieldContext[];
}

export interface AiIntentResult {
  source: 'proxy' | 'groq' | 'fallback';
  intent: AiIntentName;
  confidence: number;
  productQuery: string;
  question: string;
  dimensions: {
    width: number | null;
    drop: number | null;
    unit: string | null;
  };
  fieldSelections: AiIntentFieldSelection[];
  optionHints: string[];
  wantsPrice: boolean;
  wantsGuided: boolean;
  wantsDetails: boolean;
  wantsOptionsList: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AiIntentService {
  private readonly proxyUrl = `${environment.aiIntentProxyUrl || ''}`.trim();
  private readonly groqApiKey = `${(environment as any).GROQ_API_KEY || ''}`.trim();
  private readonly groqModel = `${(environment as any).GROQ_MODEL || 'llama-3.1-8b-instant'}`.trim();
  private readonly groqUrl = 'https://api.groq.com/openai/v1/chat/completions';

  constructor(private http: HttpClient) {}

  interpretMessage(message: string, context: AiIntentContext): Observable<AiIntentResult> {
    const fallback = this.buildFallbackIntent(message, context);

    if (this.groqApiKey) {
      return this.callGroqDirect(message, context, fallback);
    }

    if (!this.proxyUrl) {
      return of(fallback);
    }

    return this.http.post<any>(this.proxyUrl, {
      message,
      context
    }).pipe(
      map(response => this.normalizeRemoteIntent(response, fallback, 'proxy', message, context)),
      catchError((error) => {
        console.error('AI intent proxy failed:', error);
        return of(fallback);
      })
    );
  }

  private callGroqDirect(message: string, context: AiIntentContext, fallback: AiIntentResult): Observable<AiIntentResult> {
    const headers = new HttpHeaders({
      Authorization: `Bearer ${this.groqApiKey}`,
      'Content-Type': 'application/json'
    });

    return this.http.post<any>(this.groqUrl, {
      model: this.groqModel,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: [
            'You are an intent extractor for a window blinds ecommerce quote assistant.',
            'Extract the shopping intent from the customer message and the context provided.',
            'Return ONLY valid JSON. No markdown. No explanation. No code blocks.',
            '',
            'JSON Schema:',
            '{"intent":"product_search|product_details|guided_quote|price_quote|select_options|product_question|unknown","confidence":0.0,"productQuery":"","question":"","dimensions":{"width":null,"drop":null,"unit":null},"fieldSelections":[{"fieldName":"","optionName":""}],"optionHints":[],"wantsPrice":false,"wantsGuided":false,"wantsDetails":false,"wantsOptionsList":false}',
            '',
            'STRICT RULES:',
            '- productQuery: ONLY the product type/name (e.g. "roller blind", "blackout roller blinds"). NEVER put dimensions, colours, sizes, measurements, or price words in productQuery.',
            '- dimensions.width and dimensions.drop: copy the EXACT numbers the user typed — never convert units (e.g. "100m x 200m" → width:100, drop:200, unit:"m"; "500cm x 500cm" → width:500, drop:500, unit:"cm"; "1200 x 1500" → width:1200, drop:1500, unit:null).',
            '- dimensions.unit: set to "mm", "cm", "m", "in", or "ft" if the user stated units. Otherwise null. NEVER change the unit or normalise the values.',
            '- fieldSelections: when a colour/fabric/finish is mentioned AND matches an option in context.availableFields, use [{"fieldName":"Colour","optionName":"White"}]. Only use real field names from context.availableFields.',
            '- optionHints: colour or option values mentioned that you cannot match to a specific field name.',
            '- Never use generic field names like product, size, dimension, width, drop, question, price.',
            '- wantsPrice: true when user asks for price, cost, quote, "how much", or total.',
            '- wantsGuided: true when user wants step-by-step or guided help.',
            '- wantsDetails: true when user wants product info, description, or summary.',
            '',
            'INTENT VALUES:',
            '- product_search: user wants to find or load a product',
            '- product_details: user wants info/summary about a product without ordering',
            '- price_quote: user wants a price or quote calculation',
            '- select_options: user is specifying options/dimensions for an already loaded product',
            '- guided_quote: user wants step-by-step guided configuration',
            '- product_question: user is asking a specific question about a product',
            '- unknown: none of the above',
            '',
            'EXAMPLES:',
            'Message: "need price for roller blind 500cm x 500cm white"',
            'Result: {"intent":"price_quote","confidence":0.92,"productQuery":"roller blind","question":"","dimensions":{"width":500,"drop":500,"unit":"cm"},"fieldSelections":[{"fieldName":"Colour","optionName":"White"}],"optionHints":["White"],"wantsPrice":true,"wantsGuided":false,"wantsDetails":false,"wantsOptionsList":false}',
            '',
            'Message: "I need blackout roller blinds 1200 x 1500 in white"',
            'Result: {"intent":"product_search","confidence":0.95,"productQuery":"blackout roller blinds","question":"","dimensions":{"width":1200,"drop":1500,"unit":null},"fieldSelections":[],"optionHints":["White"],"wantsPrice":false,"wantsGuided":false,"wantsDetails":false,"wantsOptionsList":false}',
            '',
            'Message: "tell me about wooden venetian blinds"',
            'Result: {"intent":"product_details","confidence":0.9,"productQuery":"wooden venetian blinds","question":"tell me about wooden venetian blinds","dimensions":{"width":null,"drop":null,"unit":null},"fieldSelections":[],"optionHints":[],"wantsPrice":false,"wantsGuided":false,"wantsDetails":true,"wantsOptionsList":false}',
            '',
            'Message: "roller blind 900mm x 1600mm grey" (product already loaded)',
            'Result: {"intent":"select_options","confidence":0.9,"productQuery":"","question":"","dimensions":{"width":900,"drop":1600,"unit":"mm"},"fieldSelections":[{"fieldName":"Colour","optionName":"Grey"}],"optionHints":["Grey"],"wantsPrice":false,"wantsGuided":false,"wantsDetails":false,"wantsOptionsList":false}',
            '',
            'Message: "price for roller blind 100m x 200m in white"',
            'Result: {"intent":"price_quote","confidence":0.93,"productQuery":"roller blind","question":"","dimensions":{"width":100,"drop":200,"unit":"m"},"fieldSelections":[{"fieldName":"Colour","optionName":"White"}],"optionHints":["White"],"wantsPrice":true,"wantsGuided":false,"wantsDetails":false,"wantsOptionsList":false}'
          ].join('\n')
        },
        {
          role: 'user',
          content: JSON.stringify({ message, context })
        }
      ]
    }, { headers }).pipe(
      map(response => this.normalizeRemoteIntent(response, fallback, 'groq', message, context)),
      catchError((error) => {
        console.error('Direct Groq intent request failed:', error);
        return of(fallback);
      })
    );
  }

  private normalizeRemoteIntent(
    response: any,
    fallback: AiIntentResult,
    source: 'proxy' | 'groq',
    message: string,
    context: AiIntentContext
  ): AiIntentResult {
    const payload = this.extractProxyPayload(response);
    const parsed = this.parseJsonLikePayload(payload);

    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }

    const rawSelections = this.normalizeFieldSelections(parsed.fieldSelections || parsed.field_selections);
    const productHint = this.extractProductHint(rawSelections);
    const sanitizedSelections = this.sanitizeFieldSelections(rawSelections, context);
    const sanitizedHints = this.sanitizeOptionHints(
      this.normalizeStringArray(parsed.optionHints || parsed.option_hints),
      sanitizedSelections
    );
    const productQuery = this.sanitizeProductQuery(
      this.normalizeText(parsed.productQuery || parsed.product_query || productHint || fallback.productQuery),
      sanitizedSelections,
      sanitizedHints
    ) || this.extractProductQuery(message, message.toLowerCase().trim(), context) || productHint || fallback.productQuery;

    return {
      ...fallback,
      source,
      intent: this.normalizeIntentName(parsed.intent, fallback.intent),
      confidence: this.normalizeConfidence(parsed.confidence, fallback.confidence),
      productQuery,
      question: this.normalizeText(parsed.question || fallback.question),
      dimensions: {
        width: this.normalizeNullableNumber(parsed?.dimensions?.width ?? parsed?.width, fallback.dimensions.width),
        drop: this.normalizeNullableNumber(parsed?.dimensions?.drop ?? parsed?.drop, fallback.dimensions.drop),
        unit: this.normalizeDimensionUnit(parsed?.dimensions?.unit ?? parsed?.unit, fallback.dimensions.unit)
      },
      fieldSelections: sanitizedSelections.length ? sanitizedSelections : fallback.fieldSelections,
      optionHints: sanitizedHints.length ? sanitizedHints : fallback.optionHints,
      wantsPrice: this.normalizeBoolean(parsed.wantsPrice ?? parsed.wants_price, fallback.wantsPrice),
      wantsGuided: this.normalizeBoolean(parsed.wantsGuided ?? parsed.wants_guided, fallback.wantsGuided),
      wantsDetails: this.normalizeBoolean(parsed.wantsDetails ?? parsed.wants_details, fallback.wantsDetails),
      wantsOptionsList: this.normalizeBoolean(parsed.wantsOptionsList ?? parsed.wants_options_list, fallback.wantsOptionsList)
    };
  }

  private extractProxyPayload(response: any): any {
    if (response?.choices?.[0]?.message?.content) {
      return response.choices[0].message.content;
    }

    if (response?.output_text) {
      return response.output_text;
    }

    if (response?.result) {
      return response.result;
    }

    if (response?.data) {
      return response.data;
    }

    return response;
  }

  private parseJsonLikePayload(value: any): any {
    if (value && typeof value === 'object') {
      return value;
    }

    if (typeof value !== 'string') {
      return null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      const start = trimmed.indexOf('{');
      const end = trimmed.lastIndexOf('}');
      if (start === -1 || end === -1 || end <= start) {
        return null;
      }

      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
  }

  private buildFallbackIntent(message: string, context: AiIntentContext): AiIntentResult {
    const lower = message.toLowerCase().trim();
    const dimensions = this.extractDimensions(message);
    const fieldSelections = this.extractKnownFieldSelections(lower, context);
    const optionHints = this.extractOptionHints(message, context, fieldSelections);
    const productQuery = this.extractProductQuery(message, lower, context);
    const wantsPrice = /\b(price|quote|cost|how much|budget|cheap|cheapest|estimate)\b/i.test(message);
    const wantsGuided = /\b(step by step|guide me|help me choose|walk me through|guided quote)\b/i.test(message);
    const wantsDetails = /\b(tell me about|details|more details|describe|summary|overview|difference)\b/i.test(message);
    const wantsOptionsList = /\b(options|choices|show options|available options)\b/i.test(message);
    const question = this.extractQuestion(message, lower, context);
    const hasProductLoaded = !!context.currentProductName;
    const hasSelections = fieldSelections.length > 0 || optionHints.length > 0;
    const hasDimensions = dimensions.width !== null || dimensions.drop !== null;

    let intent: AiIntentName = 'unknown';

    if (question) {
      intent = 'product_question';
    } else if (wantsDetails) {
      intent = 'product_details';
    } else if (wantsPrice) {
      intent = 'price_quote';
    } else if (wantsGuided) {
      intent = 'guided_quote';
    } else if (hasSelections || hasDimensions) {
      intent = hasProductLoaded ? 'select_options' : 'product_search';
    } else if (productQuery) {
      intent = 'product_search';
    }

    const confidence = this.calculateFallbackConfidence({
      intent,
      hasProductLoaded,
      productQuery,
      question,
      fieldSelectionCount: fieldSelections.length,
      optionHintCount: optionHints.length,
      hasDimensions,
      wantsPrice,
      wantsGuided,
      wantsDetails,
      wantsOptionsList
    });

    return {
      source: 'fallback',
      intent,
      confidence,
      productQuery,
      question,
      dimensions,
      fieldSelections,
      optionHints,
      wantsPrice,
      wantsGuided,
      wantsDetails,
      wantsOptionsList
    };
  }

  private extractDimensions(message: string): { width: number | null; drop: number | null; unit: string | null } {
    const match = message.match(/(\d+(?:\.\d+)?)\s*(mm|cm|m|inches|inch|in|ft|feet)?\s*(?:x|by)\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|inches|inch|in|ft|feet)?/i);
    if (!match) {
      return { width: null, drop: null, unit: null };
    }

    const firstUnit = this.normalizeDimensionUnit(match[2], null);
    const secondUnit = this.normalizeDimensionUnit(match[4], null);

    return {
      width: this.normalizeNullableNumber(match[1], null),
      drop: this.normalizeNullableNumber(match[3], null),
      unit: firstUnit || secondUnit || this.extractTrailingUnit(message)
    };
  }

  private extractProductQuery(message: string, lower: string, context: AiIntentContext): string {
    if (context.currentProductName && !/\b(load|find|search|show me|tell me about|details for|another|different)\b/i.test(message)) {
      return '';
    }

    const directPatterns = [
      /(?:i need|i want|i would like|i'd like|looking for|search for|find|quote me for|price me for|show me)\s+(.+)/i,
      /(?:tell me about|show me details for|show details for|details for|more about)\s+(.+)/i
    ];

    for (const pattern of directPatterns) {
      const match = message.match(pattern);
      if (match?.[1]) {
        return this.cleanProductPhrase(match[1]);
      }
    }

    if (context.currentProductName) {
      return '';
    }

    const cleaned = this.cleanProductPhrase(message);
    if (cleaned && cleaned.split(/\s+/).length >= 2) {
      return cleaned;
    }

    if (/\bblinds?\b/i.test(lower)) {
      return cleaned || message.trim();
    }

    return '';
  }

  private cleanProductPhrase(value: string): string {
    return value
      .replace(/\bfor\s+\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\s*(?:x|by)\s*\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\b/ig, ' ')
      .replace(/\b\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\s*(?:x|by)\s*\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\b/ig, ' ')
      .replace(/\b(?:show price|get price|price|quote|details|guide me|step by step|cost|estimate|need price|what is the price)\b/ig, ' ')
      .replace(/[.,!?]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private extractQuestion(message: string, lower: string, context: AiIntentContext): string {
    if (lower.startsWith('ask ')) {
      return message.substring(4).trim();
    }

    if (!context.currentProductName && !/\b(details|tell me about|difference)\b/i.test(message)) {
      return '';
    }

    if (message.includes('?')) {
      return message.trim();
    }

    if (/\b(starting price|minimum price|free sample|description|summary|overview|difference)\b/i.test(message)) {
      return message.trim();
    }

    return '';
  }

  private extractKnownFieldSelections(lowerMessage: string, context: AiIntentContext): AiIntentFieldSelection[] {
    const matches: AiIntentFieldSelection[] = [];

    context.availableFields.forEach(field => {
      const matchedOption = this.findBestOptionMatch(lowerMessage, field.options);
      if (!matchedOption) {
        return;
      }

      matches.push({
        fieldName: field.fieldName,
        optionName: matchedOption
      });
    });

    return this.dedupeFieldSelections(matches);
  }

  private extractOptionHints(
    message: string,
    context: AiIntentContext,
    fieldSelections: AiIntentFieldSelection[]
  ): string[] {
    const hints = new Set<string>();
    const lowerMessage = message.toLowerCase();
    const selectedOptions = new Set(fieldSelections.map(item => item.optionName.toLowerCase()));

    context.availableFields.forEach(field => {
      field.options.forEach(optionName => {
        const normalizedOption = optionName.toLowerCase();
        if (selectedOptions.has(normalizedOption)) {
          return;
        }
        if (this.messageIncludesOption(lowerMessage, normalizedOption)) {
          hints.add(optionName);
        }
      });
    });

    return Array.from(hints);
  }

  private findBestOptionMatch(lowerMessage: string, optionNames: string[]): string | null {
    const sorted = [...optionNames].sort((a, b) => b.length - a.length);
    const exact = sorted.find(optionName =>
      this.messageIncludesOption(lowerMessage, optionName.toLowerCase())
    );

    return exact || null;
  }

  private messageIncludesOption(lowerMessage: string, lowerOption: string): boolean {
    if (!lowerOption.trim()) {
      return false;
    }

    const escaped = lowerOption.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(lowerMessage);
  }

  private calculateFallbackConfidence(input: {
    intent: AiIntentName;
    hasProductLoaded: boolean;
    productQuery: string;
    question: string;
    fieldSelectionCount: number;
    optionHintCount: number;
    hasDimensions: boolean;
    wantsPrice: boolean;
    wantsGuided: boolean;
    wantsDetails: boolean;
    wantsOptionsList: boolean;
  }): number {
    if (input.intent === 'unknown') {
      return 0.2;
    }

    let score = 0.45;

    if (input.productQuery) score += 0.16;
    if (input.question) score += 0.16;
    if (input.hasDimensions) score += 0.14;
    if (input.fieldSelectionCount > 0) score += Math.min(0.18, input.fieldSelectionCount * 0.08);
    if (input.optionHintCount > 0) score += Math.min(0.12, input.optionHintCount * 0.04);
    if (input.wantsPrice || input.wantsGuided || input.wantsDetails || input.wantsOptionsList) score += 0.08;
    if (input.hasProductLoaded) score += 0.06;

    return Math.min(0.96, Number(score.toFixed(2)));
  }

  private normalizeFieldSelections(value: any): AiIntentFieldSelection[] {
    if (!Array.isArray(value)) {
      return [];
    }

    return this.dedupeFieldSelections(
      value
        .map((item: any) => ({
          fieldName: this.normalizeText(item?.fieldName || item?.field_name),
          optionName: this.normalizeText(item?.optionName || item?.option_name || item?.value)
        }))
        .filter((item: AiIntentFieldSelection) => !!item.optionName)
    );
  }

  private dedupeFieldSelections(value: AiIntentFieldSelection[]): AiIntentFieldSelection[] {
    const seen = new Set<string>();

    return value.filter(item => {
      const key = `${(item.fieldName || '').toLowerCase()}|${item.optionName.toLowerCase()}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  private normalizeStringArray(value: any): string[] {
    if (!Array.isArray(value)) {
      return [];
    }

    const seen = new Set<string>();

    return value
      .map(item => this.normalizeText(item))
      .filter(item => !!item)
      .filter(item => {
        const key = item.toLowerCase();
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
  }

  private normalizeText(value: any): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private extractTrailingUnit(message: string): string | null {
    const match = message.match(/\b(mm|cm|m|inches|inch|ft|feet)\b/i);
    return this.normalizeDimensionUnit(match?.[1], null);
  }

  private normalizeDimensionUnit(value: any, fallback: string | null): string | null {
    const normalized = this.normalizeLookupValue(this.normalizeText(value));
    if (!normalized) {
      return fallback;
    }

    if (['mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres'].includes(normalized)) return 'mm';
    if (['cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres'].includes(normalized)) return 'cm';
    if (['m', 'meter', 'meters', 'metre', 'metres'].includes(normalized)) return 'm';
    if (['in', 'inch', 'inches'].includes(normalized)) return 'in';
    if (['ft', 'foot', 'feet'].includes(normalized)) return 'ft';

    return fallback;
  }

  private normalizeLookupValue(value: string): string {
    return `${value || ''}`
      .toLowerCase()
      .replace(/\bcolours?\b/g, 'color')
      .replace(/\bcolou?r\b/g, 'color')
      .replace(/\bblinds\b/g, 'blind')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private extractProductHint(selections: AiIntentFieldSelection[]): string {
    const productSelection = selections.find(selection => {
      const normalizedField = this.normalizeLookupValue(selection.fieldName || '');
      return ['product', 'product name', 'item', 'category', 'type'].includes(normalizedField);
    });

    return this.cleanProductPhrase(productSelection?.optionName || '');
  }

  private sanitizeFieldSelections(selections: AiIntentFieldSelection[], context: AiIntentContext): AiIntentFieldSelection[] {
    const knownFieldNames = new Set(
      (context.availableFields || [])
        .map(field => this.normalizeLookupValue(field.fieldName))
        .filter(fieldName => !!fieldName)
    );

    return this.dedupeFieldSelections(
      selections.filter(selection => {
        const optionName = this.normalizeText(selection.optionName);
        if (!optionName || this.looksLikeDimensionValue(optionName)) {
          return false;
        }

        const normalizedField = this.normalizeLookupValue(selection.fieldName || '');
        if (!normalizedField) {
          return true;
        }

        if (['product', 'product name', 'item', 'category', 'type', 'size', 'dimension', 'dimensions', 'width', 'drop', 'question', 'price'].includes(normalizedField)) {
          return false;
        }

        if (!knownFieldNames.size) {
          return true;
        }

        return knownFieldNames.has(normalizedField)
          || normalizedField === 'color'
          || normalizedField === 'material'
          || normalizedField === 'fabric'
          || normalizedField === 'finish'
          || normalizedField === 'unit';
      }).map(selection => ({
        fieldName: this.normalizeText(selection.fieldName),
        optionName: this.normalizeText(selection.optionName)
      }))
    );
  }

  private sanitizeOptionHints(optionHints: string[], fieldSelections: AiIntentFieldSelection[]): string[] {
    const selectedOptions = new Set(fieldSelections.map(selection => this.normalizeLookupValue(selection.optionName)));
    const seen = new Set<string>();

    return optionHints.filter(optionHint => {
      const normalized = this.normalizeLookupValue(optionHint);
      if (!normalized || this.looksLikeDimensionValue(optionHint) || selectedOptions.has(normalized) || seen.has(normalized)) {
        return false;
      }

      seen.add(normalized);
      return true;
    });
  }

  private sanitizeProductQuery(
    productQuery: string,
    fieldSelections: AiIntentFieldSelection[],
    optionHints: string[]
  ): string {
    let cleaned = this.cleanProductPhrase(productQuery || '');

    fieldSelections.forEach(selection => {
      const normalizedField = this.normalizeLookupValue(selection.fieldName || '');
      if (['color', 'material', 'fabric', 'finish', 'unit'].includes(normalizedField)) {
        cleaned = this.removePhrase(cleaned, selection.optionName);
      }
    });

    optionHints.forEach(optionHint => {
      cleaned = this.removePhrase(cleaned, optionHint);
    });

    return cleaned
      .replace(/\b(?:need|want|looking for|looking|for|with|and|please|price|quote|cost|show me)\b/ig, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private removePhrase(value: string, phrase: string): string {
    const normalizedPhrase = this.normalizeText(phrase);
    if (!normalizedPhrase) {
      return value;
    }

    const escaped = normalizedPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return value.replace(new RegExp(`\\b${escaped}\\b`, 'ig'), ' ').replace(/\s+/g, ' ').trim();
  }

  private looksLikeDimensionValue(value: string): boolean {
    return /\b\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\s*(?:x|by)\s*\d+(?:\.\d+)?\s*(mm|cm|m|inches|inch|in|ft|feet)?\b/i.test(value)
      || ['size', 'dimension', 'dimensions', 'width', 'drop'].includes(this.normalizeLookupValue(value));
  }

  private normalizeNullableNumber(value: any, fallback: number | null): number | null {
    if (value === null || value === undefined || value === '') {
      return fallback;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private normalizeIntentName(value: any, fallback: AiIntentName): AiIntentName {
    const normalized = this.normalizeText(value).toLowerCase();

    if (!normalized) {
      return fallback;
    }

    if (['product_search', 'search_product', 'search'].includes(normalized)) return 'product_search';
    if (['product_details', 'details', 'product_detail'].includes(normalized)) return 'product_details';
    if (['guided_quote', 'guided', 'guide'].includes(normalized)) return 'guided_quote';
    if (['price_quote', 'price', 'quote'].includes(normalized)) return 'price_quote';
    if (['select_options', 'option_selection', 'options'].includes(normalized)) return 'select_options';
    if (['product_question', 'question', 'ask'].includes(normalized)) return 'product_question';

    return fallback;
  }

  private normalizeConfidence(value: any, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    if (parsed > 1) {
      return Math.max(0, Math.min(1, parsed / 100));
    }

    return Math.max(0, Math.min(1, parsed));
  }

  private normalizeBoolean(value: any, fallback: boolean): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      if (value.toLowerCase() === 'true') return true;
      if (value.toLowerCase() === 'false') return false;
    }

    return fallback;
  }

  answerQuestion(question: string, productContext: any): Observable<string> {
    if (!this.groqApiKey) {
      return of('');
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${this.groqApiKey}`,
      'Content-Type': 'application/json'
    });

    const name = productContext?.name || 'this product';
    const minPrice = productContext?.minimum_price != null ? `${productContext.minimum_price}` : 'not available';
    const description = productContext?.description || 'no description available';
    const freeSample = productContext?.has_free_sample
      ? `Yes, sample price: ${productContext.free_sample_price ?? 'N/A'}`
      : 'No';

    const productSummary = [
      `Product: ${name}`,
      `Starting price: ${minPrice}`,
      `Description: ${description}`,
      `Free sample: ${freeSample}`
    ].join('\n');

    return this.http.post<any>(this.groqUrl, {
      model: this.groqModel,
      temperature: 0.3,
      messages: [
        {
          role: 'system',
          content: [
            'You are a helpful assistant for a window blinds ecommerce store.',
            'Answer the customer question using only the product context provided.',
            'Do not invent features, prices, or details not in the context.',
            'Keep your answer concise — 1 to 3 sentences.',
            'If the answer is not in the context, say you do not have that information.'
          ].join('\n')
        },
        {
          role: 'user',
          content: `Product context:\n${productSummary}\n\nCustomer question: ${question}`
        }
      ]
    }, { headers }).pipe(
      map(response => {
        const content = response?.choices?.[0]?.message?.content;
        return typeof content === 'string' ? content.trim() : '';
      }),
      catchError(() => of(''))
    );
  }
}
