import { test, expect } from '@playwright/test';

import {
    SITE_URL,
    answerConfirm,
    apiFetch,
    expectNotice,
    getCurrentProfile,
    gotoReady,
    loginAsOrganizer,
    loginAsUser,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import {
    buildEventPayload,
    createEventViaApi,
    deleteEventQuietly,
} from '../helpers/stagingEvents.js';

test('список участников мероприятия: просмотр и снятие записи', async ({
    page,
    context,
    browser,
}) => {
    await loginAsOrganizer(page);

    const payload = buildEventPayload({
        prefix: 'E2E staging participants',
    });
    const created = await createEventViaApi(context, payload);
    const eventId = created.id;

    let userContext = null;
    let participantJoined = false;

    try {
        userContext = await browser.newContext({ baseURL: SITE_URL });

        const userPage = await userContext.newPage();

        await loginAsUser(userPage);

        const userProfile = await getCurrentProfile(userContext);
        const joinResponse = await apiFetch(
            userContext,
            `/api/events/${eventId}/join`,
            { method: 'POST' }
        );

        expect(joinResponse.status(), await joinResponse.text()).toBe(200);
        participantJoined = true;

        const profileAfterJoin = await getCurrentProfile(userContext);

        expect(
            (profileAfterJoin.myEvents || []).some(
                item => Number(item.id) === Number(eventId)
            )
        ).toBeTruthy();

        await gotoReady(page, '/admin/');
        await waitForAuthenticatedHeader(page);
        await page.locator('#searchInput').fill(payload.title);

        const adminCard = page.locator(
            `.event-card2[data-event-id="${eventId}"]`
        );

        await expect(adminCard).toBeVisible();
        await adminCard.locator('.card-edit-btn').click();

        const modal = page.locator('.event-modal');

        await expect(modal).toBeVisible();
        await page.locator('#listEventBtn').click();

        const participantsView = page.locator('.participants-view');

        await expect(participantsView).toBeVisible();
        await expect(page.locator('#participantsCount')).toContainText(
            `Записано участников: 1 из ${payload.maxParticipants}`
        );

        const row = page
            .locator('.participants-table tbody tr')
            .filter({ hasText: userProfile.email });

        await expect(row).toBeVisible();
        await expect(row).toContainText(userProfile.name);
        await expect(row).toContainText(userProfile.surname);

        await row.locator('.participant-delete-btn').click();
        await expectNotice(
            page,
            'Вы действительно хотите удалить участника из мероприятия?'
        );
        await answerConfirm(page, 'Подтвердить');

        await expect(page.locator('#participantsCount')).toContainText(
            `Записано участников: 0 из ${payload.maxParticipants}`
        );
        await expect(page.locator('#participantsEmpty')).toBeVisible();
        await expect(row).toHaveCount(0);

        participantJoined = false;

        const profileAfterRemove = await getCurrentProfile(userContext);

        expect(
            (profileAfterRemove.myEvents || []).some(
                item => Number(item.id) === Number(eventId)
            )
        ).toBeFalsy();

        await page.locator('#participantsClose').click();
        await expect(modal).toHaveCount(0);
    } finally {
        if (participantJoined && userContext) {
            await apiFetch(userContext, `/api/events/${eventId}/join`, {
                method: 'DELETE',
            }).catch(() => {});
        }

        await deleteEventQuietly(context, eventId);

        if (userContext) {
            await userContext.close();
        }
    }
});
