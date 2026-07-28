import { loginToLogoutJourney } from './scenarios/othobaLoginLogoutJourney.js';

export const options = {
    scenarios: {
        spike_scenario: {
            executor: 'ramping-vus',
            exec: 'spikeTestFlow',
            startVUs: 1,
            stages: [
                { duration: '5s', target: 3 },
                { duration: '8s', target: 10 },
                { duration: '8s', target: 15 },
                { duration: '5s', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<12000'],
        http_req_failed: ['rate<0.30'],
    },
};

export function spikeTestFlow() {
    loginToLogoutJourney();
}

export default function() {
    spikeTestFlow();
}
