import { NgModule } from '@angular/core';
import { ExtraOptions, RouterModule, Routes } from '@angular/router';
import { NotFoundComponent } from './not-found/not-found.component';
import { OrderformComponent } from './orderform/orderform.component';
import { ProductListingComponent } from './product-listing/product-listing.component';
import { QuickQuoteComponent } from './quick-quote/quick-quote.component';

const routes: Routes = [
  { path: 'quick-quote', component: QuickQuoteComponent },
  { path: 'products/:product', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-grouping/:group', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-grouping', loadComponent: () => import('./product-grouping/product-grouping.component').then(m => m.ProductGroupingComponent) },
  { path: 'product-listing/:product_id/:product/:cart_productid', component: ProductListingComponent },
  { path: 'product-listing/:product_id/:product', component: ProductListingComponent },
  { path: 'visualizer/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', component: OrderformComponent },
  { path: 'visualizer/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', component: OrderformComponent },
  { path: 'visualizer/:product_id/:fabric_id/:cart_productid', component: OrderformComponent },
  { path: 'visualizer/:product_id/:fabric_id', component: OrderformComponent },
  { path: 'product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', component: OrderformComponent },
  { path: 'product/:product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', component: OrderformComponent },
  { path: 'product/:product_id/:fabric_id/:cart_productid', component: OrderformComponent },
  { path: 'product/:product_id/:fabric_id', component: OrderformComponent },
  { path: 'chat', loadComponent: () => import('./components/ai-chat/ai-chat.component').then(m => m.AiChatComponent) },
  { path: '', component: OrderformComponent },
  { path: ':product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier/:cart_productid', component: OrderformComponent },
  { path: ':product_id/:product/:fabric/:fabric_id/:color_id/:pricing_group/:supplier', component: OrderformComponent },
  { path: ':product_id/:fabric_id/:cart_productid', component: OrderformComponent },
  { path: ':product_id/:fabric_id', component: OrderformComponent },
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
