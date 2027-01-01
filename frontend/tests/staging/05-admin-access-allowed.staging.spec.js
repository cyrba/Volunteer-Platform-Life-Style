import { test, expect } from '@playwright/test';

import {
    apiFetch,
    getCurrentProfile,
    getStagingEvents,
    gotoReady,
    loginAsOrganizer,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import { pickUniqueEvent } from '../helpers/stagingEvents.js';

test('вход через ТПУ и доступ к админ-панели', async ({ page, context }) => {
    await loginAsOrganizer(page);

    const profile = await getCurrentProfile(context);

    expect(profile.id).toBeTruthy();

    const adminAccess = await apiFetch(context, '/api/auth/admin-access');

    expect([200, 204]).toContain(adminAccess.status());

    await gotoReady(page, '/admin/');

    await waitForAuthenticatedHeader(page);
    await expect(page.locator('.all-events')).toBeVisible();
    await expect(page.locator('.events-title')).toHaveText(
        'Мероприятия для волонтеров'
    );
    await expect(page.locator('.create-event-btn')).toBeVisible();
    await expect(page.locator('#searchInput')).toBeVisible();
    await expect(page.locator('.event-card2').first()).toBeVisible();

    const events = await getStagingEvents(context);
    const uniqueEvent = pickUniqueEvent(events);

    if (uniqueEvent) {
        await page.locator('#searchInput').fill(uniqueEvent.title);
        await expect(
            page.locator(
                `.event-card2[data-event-id="${uniqueEvent.id}"]`
            )
        ).toBeVisible();
    }

    expect(new URL(page.url()).pathname).toBe('/admin/');
});
