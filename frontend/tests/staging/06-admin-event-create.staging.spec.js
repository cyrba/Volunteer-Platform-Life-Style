import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { test, expect } from '@playwright/test';

import {
    apiFetch,
    closeNotice,
    expectNotice,
    gotoReady,
    loginAsOrganizer,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import {
    buildEventPayload,
    deleteEventQuietly,
    deleteEventsByTitleQuietly,
    findEventByTitle,
    getEventPhotoUrl,
} from '../helpers/stagingEvents.js';

const PHOTO_FIXTURE_PATH = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'images',
    'about.jpg'
);

test('создание мероприятия с фотографией и публикация в каталоге', async ({
    page,
    context,
}) => {
    await loginAsOrganizer(page);

    const payload = buildEventPayload({
        prefix: 'E2E staging create',
    });

    let createdId = null;

    try {
        await gotoReady(page, '/admin/');

        await waitForAuthenticatedHeader(page);
        await page.locator('.create-event-btn').click();

        const modal = page.locator('.event-modal');

        await expect(modal).toBeVisible();
        await expect(page.locator('#modalTitle')).toHaveText(
            'Добавить мероприятие'
        );

        await page.locator('#title').fill(payload.title);
        await page.locator('#description').fill(payload.description);
        await page.locator('#date').fill(payload.date);
        await page.locator('#time').fill(payload.time);
        await page.locator('#durationHours').fill(payload.durationHours);
        await page
            .locator('#maxParticipants')
            .fill(payload.maxParticipants);
        await page.locator('#location').fill(payload.location);

        await expect(page.locator('#previewTitle')).toHaveText(
            payload.title
        );
        await expect(page.locator('#previewDescription')).toHaveText(
            payload.description
        );
        await expect(page.locator('#previewLocation')).toHaveText(
            payload.location
        );

        await test.step('без фотографии мероприятие не создаётся', async () => {
            await page.locator('#modalSubmit').click();

            await expectNotice(
                page,
                'Пожалуйста, добавьте фотографию мероприятия!'
            );
            await closeNotice(page);
            await expect(modal).toBeVisible();
        });

        await test.step('загрузка фото и создание мероприятия', async () => {
            await page.locator('#photo').setInputFiles(PHOTO_FIXTURE_PATH);

            await expect(page.locator('#previewPhoto')).toHaveAttribute(
                'src',
                /^blob:/
            );

            await page.locator('#modalSubmit').click();

            await expectNotice(
                page,
                'Мероприятие успешно создано!',
                { timeout: 30000 }
            );
            await expect(modal).toHaveCount(0);
            await closeNotice(page);
        });

        const created = await findEventByTitle(context, payload.title);

        expect(
            created,
            'Созданное через админку мероприятие не найдено в API staging'
        ).toBeTruthy();

        createdId = created.id;

        expect(created.description).toBe(payload.description);
        expect(created.location).toBe(payload.location);
        expect(Number(created.durationHours)).toBe(
            Number(payload.durationHours)
        );
        expect(Number(created.maxParticipants)).toBe(
            Number(payload.maxParticipants)
        );
        expect(Number(created.currentParticipants ?? 0)).toBe(0);
        expect(String(created.status || '').toUpperCase()).toBe('ACTIVE');
        expect(String(created.dateTime || '')).toContain(
            `${payload.date}T${payload.time}`
        );
        expect(created.photoPath).toBeTruthy();

        const photoResponse = await apiFetch(
            context,
            getEventPhotoUrl(created.photoPath)
        );

        expect(photoResponse.status()).toBe(200);
        expect(photoResponse.headers()['content-type'] || '').toContain(
            'image'
        );

        await test.step('мероприятие видно в админ-панели', async () => {
            await page.locator('#searchInput').fill(payload.title);

            const adminCard = page.locator(
                `.event-card2[data-event-id="${created.id}"]`
            );

            await expect(adminCard).toBeVisible();
            await expect(adminCard).toContainText(payload.title);
        });

        await test.step('мероприятие опубликовано в каталоге', async () => {
            await gotoReady(page, '/events/');
            await waitForAuthenticatedHeader(page);

            await page.locator('#searchInput').fill(payload.title);

            const publicCard = page
                .locator('.event-card2', { hasText: payload.title })
                .first();

            await expect(publicCard).toBeVisible();
            await expect(publicCard).toContainText(payload.location);

            await publicCard.locator('.card-btn').click();

            await expect(page.locator('.event-modal')).toBeVisible();
            await expect(page.locator('#viewTitle')).toHaveValue(
                payload.title
            );
            await expect(page.locator('#viewDescription')).toHaveValue(
                payload.description
            );
            await expect(page.locator('#viewLocation')).toHaveValue(
                payload.location
            );
            await expect(page.locator('#viewParticipantsCount')).toContainText(
                '0'
            );
            await expect(page.locator('#viewParticipantsCount')).toContainText(
                String(payload.maxParticipants)
            );

            const joinButton = page.locator('#joinEventBtn');

            await expect(joinButton).toBeEnabled();
            await expect(joinButton).toContainText(/Записаться/);

            await page.locator('.modal-close').click();
            await expect(page.locator('.event-modal')).toHaveCount(0);
        });
    } finally {
        if (createdId) {
            await deleteEventQuietly(context, createdId);
        } else {
            await deleteEventsByTitleQuietly(context, payload.title);
        }
    }
});
