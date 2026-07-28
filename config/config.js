export const BASE_URL = 'https://www.othoba.com';

export const ENDPOINTS = {
    HOME: '/',
    ABOUT_US: '/about-us',
    SEARCH: '/ts/search/Beauty?t=t&q=Beauty',
    CATEGORY: '/health-beauty',
    PRODUCT: '/laikou-whitening-sunscreen-spf50-pa-2g-beauty-glazed-525325',
    CART: '/cart',
    LOGIN: '/login',
    LOGOUT: '/logout',
};

export const REQUEST_TIMEOUT = '15s';

export const DEFAULT_USER = {
    phoneOrEmail: __ENV.OTHOBA_USERNAME || 'demo@example.com',
    password: __ENV.OTHOBA_PASSWORD || 'demo1234',
};