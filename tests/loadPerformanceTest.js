import { loginToLogoutJourney } from './scenarios/othobaLoginLogoutJourney.js';

export const options = {
    scenarios: {
        load_scenario: {
            executor: 'ramping-vus',
            exec: 'loadTestFlow',
            startVUs: 1,
            stages: [
                { duration: '10s', target: 3 },
                { duration: '15s', target: 5 },
                { duration: '10s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<6000'],
        http_req_failed: ['rate<0.20'],
    },
};

export function loadTestFlow() {
    loginToLogoutJourney();
}

export default function() {
    loadTestFlow();
}
