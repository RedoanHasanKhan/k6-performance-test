import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL, ENDPOINTS } from '../../config/config.js';

export function searchUser() {

    // Step 1: Visit homepage
    const homeResponse = http.get(
        `${BASE_URL}${ENDPOINTS.HOME}`
    );

    console.log(`Homepage Status: ${homeResponse.status}`);

    sleep(2);


    // Step 2: Perform search with a keyword
    const searchKeyword = 'air conditioner';
    const encodedKeyword = encodeURIComponent(searchKeyword);

    const searchResponse = http.get(
        `${BASE_URL}${ENDPOINTS.SEARCH}/${encodedKeyword}`
    );

    console.log(`Search Status: ${searchResponse.status}`);

    sleep(2);


    // Step 3: View a product (from search results)
    const productResponse = http.get(
        `${BASE_URL}${ENDPOINTS.PRODUCT}`
    );

    console.log(`Product Status: ${productResponse.status}`);

    sleep(3);
}