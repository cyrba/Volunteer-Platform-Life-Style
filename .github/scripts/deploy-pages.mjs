import { appendFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
const runId = process.env.GITHUB_RUN_ID;
const apiUrl = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const fallbackPageUrl = owner && repo ? `https://${owner}.github.io/${repo}/` : '';

const artifactName = 'github-pages';
const maxAttempts = 3;
const deploymentTimeoutMs = 3 * 60 * 1000;

function log(...args) {
    console.log(...args);
}

function setOutput(name, value) {
    if (process.env.GITHUB_OUTPUT) {
        appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
    }
}

async function request(url, options = {}) {
    let response;
    try {
        response = await fetch(url, {
            ...options,
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'volunteer-platform-pages-deployer',
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                ...(options.headers || {}),
            },
        });
    } catch (error) {
        throw new Error(`GitHub API request failed: ${error.message}`);
    }

    const text = await response.text();
    let data = text;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        // Keep the raw response for diagnostics.
    }

    if (!response.ok) {
        const details = typeof data === 'string' ? data : JSON.stringify(data);
        const error = new Error(
            `GitHub API ${options.method || 'GET'} ${url} failed with ${response.status}: ${details}`,
        );
        error.status = response.status;
        throw error;
    }

    return data;
}

async function findArtifact() {
    for (let page = 1; page <= 5; page += 1) {
        const data = await request(
            `${apiUrl}/repos/${owner}/${repo}/actions/runs/${runId}/artifacts?per_page=100&page=${page}`,
        );
        const artifacts = Array.isArray(data?.artifacts) ? data.artifacts : [];
        const artifact = artifacts.find((item) => item.name === artifactName && !item.expired);
        if (artifact) {
            return artifact;
        }
        if (artifacts.length < 100) {
            break;
        }
    }
    throw new Error(`Artifact "${artifactName}" was not found for workflow run ${runId}`);
}

async function getOidcToken() {
    const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
    const bearerToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
    if (!requestUrl || !bearerToken) {
        throw new Error('OIDC token is unavailable. Ensure the job has "id-token: write" permission.');
    }

    const response = await fetch(requestUrl, {
        headers: {
            Authorization: `Bearer ${bearerToken}`,
            Accept: 'application/json; api-version=2.0',
        },
    });
    if (!response.ok) {
        throw new Error(`Failed to request OIDC token: ${response.status} ${await response.text()}`);
    }
    const data = await response.json();
    if (!data?.value) {
        throw new Error('OIDC token response did not contain a token');
    }
    return data.value;
}

function getBuildVersion() {
    const sha = (process.env.GITHUB_SHA || '').trim();
    if (!/^[0-9a-f]{40}$/i.test(sha)) {
        throw new Error(`Invalid GITHUB_SHA for Pages deployment: "${sha}"`);
    }
    return sha;
}

const temporaryStatuses = new Set(['unknown_status', 'not_found', 'deployment_attempt_error']);
const permanentErrorStatuses = new Set(['deployment_content_failed']);
const retryableErrorStatuses = new Set(['deployment_failed', 'deployment_cancelled', 'deployment_lost']);

async function cancelDeployment(deploymentId) {
    try {
        await request(
            `${apiUrl}/repos/${owner}/${repo}/pages/deployments/${deploymentId}/cancel`,
            { method: 'POST' },
        );
        log(`Cancelled timed out Pages deployment ${deploymentId}`);
    } catch (error) {
        log(`Could not cancel Pages deployment ${deploymentId}: ${error.message}`);
    }
}

async function deployAttempt(attempt, artifact) {
    const oidcToken = await getOidcToken();
    const buildVersion = getBuildVersion();

    log(`Creating Pages deployment attempt ${attempt} for artifact ${artifact.id}`);
    const deployment = await request(`${apiUrl}/repos/${owner}/${repo}/pages/deployments`, {
        method: 'POST',
        body: JSON.stringify({
            artifact_id: artifact.id,
            pages_build_version: buildVersion,
            oidc_token: oidcToken,
        }),
    });

    const deploymentId = deployment?.id || deployment?.status_url?.split('/').pop() || buildVersion;
    const pageUrl = deployment?.page_url || fallbackPageUrl;
    log(`Created Pages deployment ${deploymentId}`);

    const startedAt = Date.now();
    let interval = 5000;

    while (true) {
        await new Promise((resolve) => setTimeout(resolve, interval));
        const statusResponse = await request(
            `${apiUrl}/repos/${owner}/${repo}/pages/deployments/${deploymentId}`,
        );
        const status = statusResponse?.status;

        if (status === 'succeed') {
            return statusResponse.page_url || pageUrl || fallbackPageUrl;
        }

        if (permanentErrorStatuses.has(status)) {
            const error = new Error(`Pages deployment ${deploymentId} failed permanently: ${status}`);
            error.permanent = true;
            throw error;
        }

        if (retryableErrorStatuses.has(status)) {
            throw new Error(`Pages deployment ${deploymentId} failed with status: ${status}`);
        }

        if (temporaryStatuses.has(status)) {
            log(`Deployment ${deploymentId} reported temporary status: ${status}`);
        } else {
            log(`Deployment ${deploymentId} status: ${status}`);
        }

        if (Date.now() - startedAt >= deploymentTimeoutMs) {
            await cancelDeployment(deploymentId);
            throw new Error(
                `Pages deployment ${deploymentId} timed out after ${deploymentTimeoutMs / 1000} seconds`,
            );
        }

        interval = Math.min(Math.round(interval * 1.5), 15000);
    }
}

async function main() {
    if (!token || !owner || !repo || !runId) {
        throw new Error('Required GitHub Actions environment variables are missing');
    }

    const artifact = await findArtifact();
    log(`Found Pages artifact ${artifact.id} (${artifact.size} bytes)`);

    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
            const pageUrl = await deployAttempt(attempt, artifact);
            log(`Pages deployment succeeded: ${pageUrl}`);
            setOutput('page_url', pageUrl);
            setOutput('deployed', 'true');
            return;
        } catch (error) {
            lastError = error;
            console.error(`Pages deployment attempt ${attempt} failed: ${error.message}`);
            if (error.permanent || attempt === maxAttempts) {
                throw error;
            }
            const delayMs = 15000 * attempt;
            log(`Retrying Pages deployment in ${delayMs / 1000} seconds...`);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }

    throw lastError;
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
