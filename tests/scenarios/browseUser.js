import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL, ENDPOINTS } from '../../config/config.js';

export function browseUser() {

  
    const homeResponse = http.get(
        `${BASE_URL}${ENDPOINTS.HOME}`
    );

    console.log(`Homepage Status: ${homeResponse.status}`);

    sleep(2);


    
    const categoryResponse = http.get(
        `${BASE_URL}${ENDPOINTS.CATEGORY}`
    );

    console.log(`Category Status: ${categoryResponse.status}`);

    sleep(2);


    
    const productResponse = http.get(
        `${BASE_URL}${ENDPOINTS.PRODUCT}`
    );

    console.log(`Product Status: ${productResponse.status}`);

    sleep(3);
}