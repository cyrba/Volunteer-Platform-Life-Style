import { test, expect } from '@playwright/test';

import {
    SITE_ORIGIN,
    apiFetch,
    gotoReady,
    loginAsUser,
} from '../helpers/stagingAuth.js';

test('волонтёр не получает доступ к админ-панели', async ({
    page,
    context,
}) => {
    await loginAsUser(page);

    const adminAccess = await apiFetch(context, '/api/auth/admin-access');

    expect(adminAccess.status()).toBe(403);

    await gotoReady(page, '/admin/');

    await page.waitForURL(
        url =>
            url.origin === SITE_ORIGIN &&
            (url.pathname === '/' || url.pathname === '/index.html'),
        { timeout: 15000, waitUntil: 'commit' }
    );

    await expect(page.locator('.create-event-btn')).toHaveCount(0);
    await expect(page.locator('.event-card2')).toHaveCount(0);
    await expect(page.locator('.btn-profile')).toContainText('Профиль');

    const meResponse = await apiFetch(context, '/api/auth/me');

    expect(meResponse.status()).toBe(200);
});
