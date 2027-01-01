import { test, expect } from '@playwright/test';

import {
    apiFetch,
    closeNotice,
    expectNotice,
    getCurrentProfile,
    getStagingEvents,
    gotoReady,
    loginAsUser,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import { pickEventForCriticalPath } from '../helpers/stagingEvents.js';

test('вход через ТПУ → каталог → запись → личный кабинет → отмена', async ({
    page,
    context,
}) => {
    await test.step('вход через OAuth ТПУ', async () => {
        await loginAsUser(page);

        await gotoReady(page, '/lk/');

        await expect(page.locator('.profile-name')).toBeVisible();
    });

    const profile = await getCurrentProfile(context);

    expect(profile.id).toBeTruthy();
    expect(profile.myEvents).toBeDefined();

    const events = await getStagingEvents(context);
    const event = pickEventForCriticalPath(events, profile);

    expect(
        event,
        'На staging нет доступного активного мероприятия со свободными местами, на которое тестовый пользователь ещё не записан'
    ).toBeTruthy();

    let joining = false;

    try {
        await test.step('личный кабинет открывается под тестовым пользователем', async () => {
            await gotoReady(page, '/lk/');

            await expect(page.locator('.profile-card')).toBeVisible();
            await expect(page.locator('.profile-name')).toBeVisible();

            if (profile.email) {
                await expect(page.locator('.profile-info')).toContainText(
                    profile.email
                );
            }
        });

        await test.step('каталог: поиск мероприятия, карточка и запись', async () => {
            await gotoReady(page, '/events/');

            const searchInput = page.locator('#searchInput');

            await expect(searchInput).toBeVisible();
            await waitForAuthenticatedHeader(page);
            await searchInput.fill(event.title);

            const card = page
                .locator('.event-card2', { hasText: event.title })
                .first();

            await expect(card).toBeVisible();
            await card.locator('.card-btn').click();

            await expect(page.locator('.event-modal')).toBeVisible();
            await expect(page.locator('#viewTitle')).toHaveValue(event.title);

            const joinButton = page.locator('#joinEventBtn');

            await expect(joinButton).toBeEnabled();
            await expect(joinButton).toContainText(/Записаться/);
            await joinButton.click();
            joining = true;

            await expect(joinButton).toContainText(/Отменить запись/, {
                timeout: 15000,
            });

            const successNotice = await expectNotice(
                page,
                'Вы успешно записались на мероприятие:'
            );

            await expect(successNotice.locator('.notice-text')).toContainText(
                event.title
            );
            await closeNotice(page);

            await page.locator('.modal-close').click();
            await expect(page.locator('.event-modal')).toHaveCount(0);
        });

        await test.step('личный кабинет: мероприятие появилось в «Моих мероприятиях»', async () => {
            await gotoReady(page, '/lk/');

            const myCard = page
                .locator('.my-event-item', { hasText: event.title })
                .first();

            await expect(myCard).toBeVisible();
            await expect(myCard.locator('.my-event-status')).toContainText(
                'Активно'
            );

            await myCard.locator('.card-btn').click();
            await expect(page.locator('.event-modal')).toBeVisible();

            const cancelButton = page.locator('#joinEventBtn');

            await expect(cancelButton).toContainText(/Отменить запись/);
            await expect(page.locator('#viewTitle')).toHaveValue(event.title);
        });

        await test.step('личный кабинет: отмена записи', async () => {
            const cancelButton = page.locator('#joinEventBtn');

            await cancelButton.click();
            joining = false;

            await expect(cancelButton).toContainText(/Записаться/, {
                timeout: 15000,
            });

            const successNotice = await expectNotice(
                page,
                'Вы отменили запись на мероприятие:'
            );

            await expect(
                successNotice.locator('.notice-text')
            ).toContainText(event.title);
            await closeNotice(page);

            await page.locator('.modal-close').click();
            await expect(page.locator('.event-modal')).toHaveCount(0);
            await expect(
                page.locator('.my-event-item', { hasText: event.title })
            ).toHaveCount(0);
        });

        await test.step('API подтверждает, что запись отменена', async () => {
            const updatedProfile = await getCurrentProfile(context);

            expect(
                (updatedProfile.myEvents || []).some(
                    item => Number(item.id) === Number(event.id)
                )
            ).toBe(false);
        });
    } finally {
        // Если тест упал после записи, возвращаем стенду исходное состояние.
        if (joining) {
            await apiFetch(context, `/api/events/${event.id}/join`, {
                method: 'DELETE',
            }).catch(() => {});
        }
    }
});
