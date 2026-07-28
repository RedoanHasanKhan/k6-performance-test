import { loginToLogoutJourney } from './scenarios/othobaLoginLogoutJourney.js';

export const options = {
    scenarios: {
        stress_scenario: {
            executor: 'ramping-vus',
            exec: 'stressTestFlow',
            startVUs: 2,
            stages: [
                { duration: '10s', target: 5 },
                { duration: '15s', target: 10 },
                { duration: '10s', target: 15 },
                { duration: '10s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<9000'],
        http_req_failed: ['rate<0.25'],
    },
};

export function stressTestFlow() {
    loginToLogoutJourney();
}

export default function() {
    stressTestFlow();
}
