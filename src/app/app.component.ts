import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, Inject } from '@angular/core';
import { environment } from '../environments/environment';
import { LoadingService } from './services/loading.service';

@Component({
  selector: 'app-root',
  template: `
    <!-- Global topbar progress (toggle via environment.loaderMode) -->
    <ng-container *ngIf="loaderEnabled && loaderMode === 'topbar' && (loading.visible$ | async) as isVisible">
      <ng-container *ngIf="loading.progress$ | async as progress">
        <div class="topbar-progress" [class.visible]="isVisible" aria-hidden="true">
          <mat-progress-bar
            mode="determinate"
            color="primary"
            [value]="progress || 0">
          </mat-progress-bar>
          <div class="visually-hidden">Loading... {{ progress || 0 }} percent</div>
        </div>
      </ng-container>
    </ng-container>
    <router-outlet></router-outlet>
  `,
  styleUrls: ['./app.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent {
  title = 'visualization';
  loaderMode: 'overlay' | 'topbar' = environment.loaderMode;
  loaderEnabled = environment.loaderEnabled;

  constructor(
    @Inject(LoadingService) public loading: LoadingService,
    @Inject(DOCUMENT) private documentRef: Document
  ) {
    this.addApiResourceHints(environment.apiUrl);
  }

  private addApiResourceHints(apiUrl: string): void {
    const origin = this.getUrlOrigin(apiUrl);
    if (!origin) { return; }

    this.addResourceHint('dns-prefetch', `//${new URL(origin).host}`);
    this.addResourceHint('preconnect', origin);
  }

  private getUrlOrigin(value: string): string {
    const rawUrl = String(value || '').trim();
    if (!rawUrl) { return ''; }

    try {
      return new URL(rawUrl, this.documentRef.location.origin).origin;
    } catch {
      return '';
    }
  }

  private addResourceHint(rel: 'dns-prefetch' | 'preconnect', href: string): void {
    const head = this.documentRef.head;
    const exists = Array.from(head.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`))
      .some((link) => link.getAttribute('href') === href);
    if (exists) { return; }

    const link = this.documentRef.createElement('link');
    link.rel = rel;
    link.href = href;
    head.appendChild(link);
  }
}
