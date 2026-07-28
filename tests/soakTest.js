import { loginUser } from './scenarios/loginUser.js';

export const options = {
    scenarios: {
        soak_scenario: {
            executor: 'ramping-vus',
            exec: 'loginUserTest',
            startVUs: 0,
            stages: [
                { duration: '20s', target: 30 },
                { duration: '2m', target: 30 },
                { duration: '20s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<5000'],
        http_req_failed: ['rate<0.05'],
    },
};

export function loginUserTest() {
    loginUser();
}