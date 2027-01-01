import { test, expect } from '@playwright/test';

import {
    SITE_ORIGIN,
    answerConfirm,
    apiFetch,
    closeNotice,
    expectNotice,
    getCurrentProfile,
    gotoReady,
    loginAsUser,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';

test('личный кабинет: профиль, баллы, валидация редактирования и выход', async ({
    page,
    context,
}) => {
    await loginAsUser(page);

    const profile = await getCurrentProfile(context);

    await gotoReady(page, '/lk/');

    await expect(page.locator('.lk-banner-title')).toHaveText(
        'Личный кабинет'
    );
    await waitForAuthenticatedHeader(page);
    await expect(page.locator('.profile-card')).toBeVisible();
    await expect(page.locator('.profile-name')).toContainText(profile.name);
    await expect(page.locator('.profile-name')).toContainText(profile.surname);
    await expect(page.locator('.profile-info')).toContainText(profile.email);

    if (profile.school) {
        await expect(page.locator('.profile-study')).toContainText(
            profile.school
        );
    }

    if (profile.groupUser) {
        await expect(page.locator('.profile-study')).toContainText(
            profile.groupUser
        );
    }

    await expect(page.locator('.volunteer-points')).toContainText(
        'Сумма баллов'
    );
    await expect(
        page.locator('.volunteer-points .my-events-points')
    ).toContainText(String(Number(profile.totalPoints) || 0));

    await test.step('мои мероприятия отображаются в личном кабинете', async () => {
        const myEvents = profile.myEvents || [];

        if (myEvents.length > 0) {
            await expect(page.locator('.my-event-item')).toHaveCount(
                myEvents.length
            );
            await expect(page.locator('.my-event-item').first()).toBeVisible();
            await expect(page.locator('.my-event-status').first()).toContainText(
                /Активно|Идёт|Завершено/
            );
        } else {
            await expect(page.locator('.my-events-empty')).toBeVisible();
        }
    });

    await test.step('редактирование профиля: валидация без сохранения', async () => {
        await page.locator('.profile-edit').click();

        const modal = page.locator('.profile-modal');

        await expect(modal).toBeVisible();
        await expect(page.locator('#pfName')).toHaveValue(profile.name || '');
        await expect(page.locator('#pfSurname')).toHaveValue(
            profile.surname || ''
        );
        await expect(page.locator('#pfEmail')).toHaveValue(profile.email || '');
        await expect(page.locator('#pfEmail')).toBeDisabled();
        await expect(page.locator('#pfRegDate')).toBeDisabled();

        await page.locator('#pfPhone').fill('123');
        await page.locator('.profile-save-btn').click();

        await expectNotice(page, 'Введите российский номер телефона');
        await closeNotice(page);

        await expect(modal).toBeVisible();
        await page.locator('.profile-modal-close').click();
        await expect(modal).toHaveCount(0);
    });

    await test.step('выход из аккаунта', async () => {
        await page.locator('.lk-banner-exit').click();
        await answerConfirm(page, 'Подтвердить');

        await page.waitForURL(
            url =>
                url.origin === SITE_ORIGIN &&
                (url.pathname === '/' || url.pathname === '/index.html'),
            { timeout: 15000, waitUntil: 'commit' }
        );

        await expect(page.locator('.btn-profile')).toContainText(/Войти/);

        const meResponse = await apiFetch(context, '/api/auth/me');

        expect(meResponse.status()).toBe(401);
    });
});
