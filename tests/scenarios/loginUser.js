import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL, ENDPOINTS, REQUEST_TIMEOUT, DEFAULT_USER } from '../../config/config.js';

function buildLoginPayloads() {
    return [
        {
            Email: DEFAULT_USER.phoneOrEmail,
            Password: DEFAULT_USER.password,
            RememberMe: 'false',
        },
        {
            email: DEFAULT_USER.phoneOrEmail,
            password: DEFAULT_USER.password,
            rememberMe: 'false',
        },
        {
            PhoneOrEmail: DEFAULT_USER.phoneOrEmail,
            Password: DEFAULT_USER.password,
            RememberMe: 'false',
        },
    ];
}

export function loginUser() {
    const loginPageResponse = http.get(`${BASE_URL}${ENDPOINTS.LOGIN}?returnUrl=%2F`, {
        tags: { step: 'login_page' },
        timeout: REQUEST_TIMEOUT,
    });

    sleep(1);

    const payloads = buildLoginPayloads();
    let loginResponse = null;

    for (const payload of payloads) {
        loginResponse = http.post(`${BASE_URL}${ENDPOINTS.LOGIN}?returnUrl=%2F`, payload, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            tags: { step: 'login_submit' },
            timeout: REQUEST_TIMEOUT,
        });

        if (loginResponse.status < 400) {
            break;
        }
    }

    const homeResponse = http.get(`${BASE_URL}${ENDPOINTS.HOME}`, {
        tags: { step: 'home_page' },
        timeout: REQUEST_TIMEOUT,
    });

    const searchResponse = http.get(`${BASE_URL}${ENDPOINTS.SEARCH}`, {
        tags: { step: 'search_page' },
        timeout: REQUEST_TIMEOUT,
    });

    const categoryResponse = http.get(`${BASE_URL}${ENDPOINTS.CATEGORY}`, {
        tags: { step: 'category_page' },
        timeout: REQUEST_TIMEOUT,
    });

    const cartResponse = http.get(`${BASE_URL}${ENDPOINTS.CART}`, {
        tags: { step: 'cart_page' },
        timeout: REQUEST_TIMEOUT,
    });

    sleep(1);

    console.log(
        `login_page=${loginPageResponse.status} | login_submit=${loginResponse?.status || 'n/a'} | home=${homeResponse.status} | search=${searchResponse.status} | category=${categoryResponse.status} | cart=${cartResponse.status}`
    );
}