import { loginUser } from './scenarios/loginUser.js';

export const options = {
    scenarios: {
        spike_scenario: {
            executor: 'ramping-vus',
            exec: 'loginUserTest',
            startVUs: 0,
            stages: [
                { duration: '10s', target: 5 },
                { duration: '10s', target: 100 },
                { duration: '1m', target: 100 },
                { duration: '10s', target: 5 },
                { duration: '30s', target: 5 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<10000'],
        http_req_failed: ['rate<0.15'],
    },
};

export function loginUserTest() {
    loginUser();
}