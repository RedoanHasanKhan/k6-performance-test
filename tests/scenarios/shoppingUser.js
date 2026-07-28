import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL, ENDPOINTS } from '../../config/config.js';

export function shoppingUser() {

    // Step 1: Visit homepage
    const homeResponse = http.get(
        `${BASE_URL}${ENDPOINTS.HOME}`
    );
    console.log(`Homepage Status: ${homeResponse.status}`);
    sleep(2);


    // Step 2: Browse category
    const categoryResponse = http.get(
        `${BASE_URL}${ENDPOINTS.CATEGORY}`
    );
    console.log(`Category Status: ${categoryResponse.status}`);
    sleep(2);


    // Step 3: View product detail
    const productResponse = http.get(
        `${BASE_URL}${ENDPOINTS.PRODUCT}`
    );
    console.log(`Product Status: ${productResponse.status}`);
    sleep(2);


    // Step 4: Visit cart page
    const cartResponse = http.get(
        `${BASE_URL}${ENDPOINTS.CART}`
    );
    console.log(`Cart Status: ${cartResponse.status}`);
    sleep(3);
}