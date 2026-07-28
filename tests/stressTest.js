import { loginUser } from './scenarios/loginUser.js';

export const options = {
    scenarios: {
        stress_scenario: {
            executor: 'ramping-vus',
            exec: 'loginUserTest',
            startVUs: 0,
            stages: [
                { duration: '30s', target: 10 },
                { duration: '30s', target: 25 },
                { duration: '30s', target: 50 },
                { duration: '30s', target: 75 },
                { duration: '1m', target: 75 },
                { duration: '30s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<8000'],  // Stress test-এ বেশি tolerant
        http_req_failed: ['rate<0.10'],
    },
};

export function loginUserTest() {
    loginUser();
}