import { loginUser } from './scenarios/loginUser.js';

export const options = {
    scenarios: {
        load_scenario: {
            executor: 'ramping-vus',
            exec: 'loginUserTest',
            startVUs: 0,
            stages: [
                { duration: '30s', target: 10 },
                { duration: '3m', target: 10 },
                { duration: '30s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<3000'],
        http_req_failed: ['rate<0.05'],
    },
};

export function loginUserTest() {
    loginUser();
}