import { NgModule } from '@angular/core';
import { ExtraOptions, RouterModule, Routes } from '@angular/router';
import { NotFoundComponent } from './not-found/not-found.component';
import { ProductListingComponent } from './product-listing/product-listing.component';
import { QuickQuoteComponent } from './quick-quote/quick-quote.component';

const routes: Routes = [
  { path: 'quick-quote', component: QuickQuoteComponent },
  { path: 'products/:product', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-grouping/:group', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-grouping', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-listing/:product_id/:product/:cart_productid', component: ProductListingComponent },
  { path: 'product-listing/:product_id/:product', component: ProductListingComponent },
  { path: 'visualizer/product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/product/:product_id/:product/:fabric/:fabric_id/:color_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/product/:product_id/:fabric_id/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/product/:product_id/:fabric_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/:product_id/:product/:fabric/:fabric_id/:color_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/:product_id/:fabric_id/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'visualizer/:product_id/:fabric_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'product/:product_id/:product/:fabric/:fabric_id/:color_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'product/:product_id/:fabric_id/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'product/:product_id/:fabric_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: 'chat', loadComponent: () => import('./components/ai-chat/ai-chat.component').then(m => m.AiChatComponent) },
  { path: '', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: ':product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: ':product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: ':product_id/:product/:fabric/:fabric_id/:color_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: ':product_id/:fabric_id/:cart_productid', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: ':product_id/:fabric_id', loadComponent: () => import('./orderform/orderform.component').then(m => m.OrderformComponent) },
  { path: '404', component: NotFoundComponent },
  { path: '**', redirectTo: '404' }
];

const routerOptions: ExtraOptions = {
  scrollPositionRestoration: 'enabled',
  anchorScrolling: 'enabled'
};

@NgModule({
  imports: [RouterModule.forRoot(routes, routerOptions)],
  exports: [RouterModule]
})
export class AppRoutingModule {}
