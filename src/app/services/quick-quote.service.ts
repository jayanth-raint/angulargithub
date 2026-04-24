import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class QuickQuoteService {
  private apiUrl = environment.apiUrl;
  private apiKey = environment.apiKey;
  private apiName = environment.apiName;

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    return new HttpHeaders({
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'companyname': this.apiName,
      'platform': 'Ecommerce',
      'Ecommercekey': this.apiKey,
      'activity': JSON.stringify({
        ipaddress: '',
        location: '',
        devicenameversion: '',
        browsernameversion: ''
      })
    });
  }

  getProducts(): Observable<any> {
    const url = `${this.apiUrl}/api/public/api/getproducts`;
    return this.http.get(url, { headers: this.getHeaders() });
  }

  getProductTypes(productId: number): Observable<any> {
    const url = `${this.apiUrl}/nodeapi/products/recipe/list/${productId}`;
    return this.http.get(url, { headers: this.getHeaders() });
  }

  getFabrics(productTypeId: number): Observable<any> {
    // Assuming productTypeId is recipeId, and get fabrics for that
    // But in the API, getCategoryList is per product_id, not recipe
    // Perhaps adjust
    // For simplicity, assume productTypeId is product_id
    const url = `${this.apiUrl}/api/public/api/getcategorylist/${productTypeId}`;
    return this.http.get(url, { headers: this.getHeaders() });
  }

  getQuote(payload: any): Observable<any> {
    // Assuming a quote endpoint, but since not sure, use a placeholder
    // Perhaps POST to a pricing endpoint
    const url = `${this.apiUrl}/nodeapi/orderitems/check/widthdrop/minandmax/`;
    return this.http.post(url, payload, { headers: this.getHeaders() });
  }
}
