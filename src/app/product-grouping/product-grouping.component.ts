import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subject } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import { ApiService } from '../services/api.service';

interface GroupedProductCard {
  id: number;
  productName: string;
  piCategory: number;
  categoryLabel: string;
  canOpen: boolean;
  routeCommands: any[];
}

interface ProductGroupSection {
  name: string;
  routeSegment: string;
  products: GroupedProductCard[];
}

@Component({
  selector: 'app-product-grouping',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './product-grouping.component.html',
  styleUrls: ['./product-grouping.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductGroupingComponent implements OnInit, OnDestroy {
  private readonly destroy$ = new Subject<void>();
  private readonly apiContext = {
    api_url: environment.apiUrl,
    api_key: environment.apiKey,
    api_name: environment.apiName
  };

  isLoading = false;
  errorMessage: string | null = null;
  requestedGroup: string | null = null;
  selectedGroupName: string | null = null;
  noGroupMatch = false;

  allGroups: ProductGroupSection[] = [];
  visibleGroups: ProductGroupSection[] = [];

  constructor(
    private route: ActivatedRoute,
    private apiService: ApiService,
    private cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      this.requestedGroup = this.cleanText(params.get('group'));
      this.applyGroupSelection();
      this.cd.markForCheck();
    });

    this.loadProductGroups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get totalProductCount(): number {
    return this.allGroups.reduce((total, group) => total + group.products.length, 0);
  }

  trackByGroupName(_: number, group: ProductGroupSection): string {
    return group.name;
  }

  trackByProductId(index: number, product: GroupedProductCard): string {
    return `${product.id || 0}-${product.productName}-${index}`;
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
      error: (error) => {
        console.error('Failed to load product groups', error);
        this.errorMessage = 'Unable to load product groups right now.';
        this.allGroups = [];
        this.visibleGroups = [];
        this.noGroupMatch = false;
        this.cd.markForCheck();
      }
    });
  }

  private mapGroupSections(result: any): ProductGroupSection[] {
    if (!result || typeof result !== 'object') {
      return [];
    }

    return Object.entries(result)
      .map(([groupName, products]) => ({
        name: this.cleanText(groupName),
        routeSegment: this.cleanText(groupName),
        products: this.toArray(products).map((product) => this.mapProductCard(product))
          .filter((product) => !!product.productName)
      }))
      .filter((group) => !!group.name && group.products.length > 0);
  }

  private mapProductCard(product: any): GroupedProductCard {
    const id = this.toNumber(product?.id);
    const productName = this.cleanText(product?.product_name) || `Product ${id || ''}`.trim();

    return {
      id,
      productName,
      piCategory: this.toNumber(product?.pi_category),
      categoryLabel: this.resolveCategoryLabel(product?.pi_category),
      canOpen: id > 0,
      routeCommands: id > 0 ? ['/product-listing', id, this.toRouteSlug(productName)] : []
    };
  }

  private applyGroupSelection(): void {
    if (!this.allGroups.length) {
      this.visibleGroups = [];
      this.selectedGroupName = null;
      this.noGroupMatch = false;
      return;
    }

    if (!this.requestedGroup) {
      this.visibleGroups = this.allGroups;
      this.selectedGroupName = null;
      this.noGroupMatch = false;
      return;
    }

    const requestedGroup = this.requestedGroup;
    const selectedGroup = this.allGroups.find((group) => this.groupMatches(requestedGroup, group.name));

    if (!selectedGroup) {
      this.visibleGroups = [];
      this.selectedGroupName = null;
      this.noGroupMatch = true;
      return;
    }

    this.visibleGroups = [selectedGroup];
    this.selectedGroupName = selectedGroup.name;
    this.noGroupMatch = false;
  }

  private groupMatches(requestedGroup: string, actualGroup: string): boolean {
    return this.normalizeForMatch(requestedGroup) === this.normalizeForMatch(actualGroup);
  }

  private resolveCategoryLabel(category: any): string {
    const categoryId = this.toNumber(category);

    if (categoryId === 3) {
      return 'Fabric blinds';
    }

    if (categoryId === 4) {
      return 'Slatted blinds';
    }

    return categoryId > 0 ? `Category ${categoryId}` : 'Grouped product';
  }

  private normalizeForMatch(value: string): string {
    return this.cleanText(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private toRouteSlug(value: string): string {
    return this.normalizeForMatch(value) || 'product';
  }

  private cleanText(value: any): string {
    return String(value ?? '').trim();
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

  private toNumber(value: any): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
}
