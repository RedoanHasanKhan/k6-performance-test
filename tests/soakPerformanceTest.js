import { loginToLogoutJourney } from './scenarios/othobaLoginLogoutJourney.js';

export const options = {
    scenarios: {
        soak_scenario: {
            executor: 'ramping-vus',
            exec: 'soakTestFlow',
            startVUs: 2,
            stages: [
                { duration: '5s', target: 2 },
                { duration: '20s', target: 3 },
                { duration: '5s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<8000'],
        http_req_failed: ['rate<0.20'],
    },
};

export function soakTestFlow() {
    loginToLogoutJourney();
}

export default function() {
    soakTestFlow();
}
