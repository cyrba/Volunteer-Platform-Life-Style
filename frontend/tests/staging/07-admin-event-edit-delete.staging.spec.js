import { test, expect } from '@playwright/test';

import {
    answerConfirm,
    closeNotice,
    expectNotice,
    getStagingEvents,
    gotoReady,
    loginAsOrganizer,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import {
    buildEventPayload,
    createEventViaApi,
    deleteEventQuietly,
    deleteEventsByTitleQuietly,
} from '../helpers/stagingEvents.js';

test('редактирование и удаление мероприятия через админ-панель', async ({
    page,
    context,
}) => {
    await loginAsOrganizer(page);

    const payload = buildEventPayload({
        prefix: 'E2E staging edit',
    });
    const updated = {
        title: `${payload.title} обновлено`,
        description: `${payload.description} (изменено)`,
        location: 'Томск, НТБ ТПУ, ауд. 208А',
        maxParticipants: '25',
        durationHours: '1.5',
        time: '14:15',
    };

    let fixtureId = null;
    let fixturePhotoPath = '';
    let deleted = false;

    try {
        const created = await createEventViaApi(context, payload);

        fixtureId = created.id;
        fixturePhotoPath = created.photoPath;

        await gotoReady(page, '/admin/');

        await waitForAuthenticatedHeader(page);
        const searchInput = page.locator('#searchInput');

        await searchInput.fill(payload.title);

        const adminCard = page.locator(
            `.event-card2[data-event-id="${fixtureId}"]`
        );

        await expect(adminCard).toBeVisible();
        await adminCard.locator('.card-edit-btn').click();

        const modal = page.locator('.event-modal');

        await expect(modal).toBeVisible();
        await expect(page.locator('#modalTitle')).toHaveText(
            'Редактировать мероприятие'
        );
        await expect(page.locator('#title')).toHaveValue(payload.title);
        await expect(page.locator('#description')).toHaveValue(
            payload.description
        );
        await expect(page.locator('#location')).toHaveValue(
            payload.location
        );
        await expect(page.locator('#date')).toHaveValue(payload.date);
        await expect(page.locator('#time')).toHaveValue(payload.time);
        await expect(page.locator('#maxParticipants')).toHaveValue(
            payload.maxParticipants
        );
        await expect(page.locator('#deleteEventBtn')).toBeVisible();
        await expect(page.locator('#modalSubmit')).toContainText(
            'Сохранить изменения'
        );

        await test.step('редактирование полей мероприятия', async () => {
            await page.locator('#title').fill(updated.title);
            await page.locator('#description').fill(updated.description);
            await page.locator('#location').fill(updated.location);
            await page
                .locator('#maxParticipants')
                .fill(updated.maxParticipants);
            await page.locator('#durationHours').fill(updated.durationHours);
            await page.locator('#time').fill(updated.time);

            await page.locator('#modalSubmit').click();

            await expectNotice(page, 'Изменения успешно сохранены!', {
                timeout: 30000,
            });
            await expect(modal).toHaveCount(0);
            await closeNotice(page);
        });

        const eventsAfterEdit = await getStagingEvents(context);
        const savedEvent = eventsAfterEdit.find(
            event => Number(event.id) === Number(fixtureId)
        );

        expect(savedEvent, 'Отредактированное мероприятие не найдено').toBeTruthy();
        expect(savedEvent.title).toBe(updated.title);
        expect(savedEvent.description).toBe(updated.description);
        expect(savedEvent.location).toBe(updated.location);
        expect(Number(savedEvent.maxParticipants)).toBe(
            Number(updated.maxParticipants)
        );
        expect(Number(savedEvent.durationHours)).toBe(
            Number(updated.durationHours)
        );
        expect(String(savedEvent.dateTime || '')).toContain(
            `${payload.date}T${updated.time}`
        );
        expect(savedEvent.photoPath).toBe(fixturePhotoPath);

        await test.step('обновлённое мероприятие видно в админке и каталоге', async () => {
            await searchInput.fill(updated.title);

            const updatedAdminCard = page.locator(
                `.event-card2[data-event-id="${fixtureId}"]`
            );

            await expect(updatedAdminCard).toBeVisible();
            await expect(updatedAdminCard).toContainText(updated.title);

            await gotoReady(page, '/events/');
            await waitForAuthenticatedHeader(page);
            await page.locator('#searchInput').fill(updated.title);

            const publicCard = page
                .locator('.event-card2', { hasText: updated.title })
                .first();

            await expect(publicCard).toBeVisible();
            await expect(publicCard).toContainText(updated.description);
            await expect(publicCard).toContainText(updated.location);

            await publicCard.locator('.card-btn').click();

            await expect(page.locator('.event-modal')).toBeVisible();
            await expect(page.locator('#viewTitle')).toHaveValue(
                updated.title
            );
            await expect(page.locator('#viewDescription')).toHaveValue(
                updated.description
            );
            await expect(page.locator('#viewLocation')).toHaveValue(
                updated.location
            );

            await page.locator('.modal-close').click();
            await expect(page.locator('.event-modal')).toHaveCount(0);
        });

        await test.step('отмена подтверждения и удаление мероприятия', async () => {
            await gotoReady(page, '/admin/');
            await waitForAuthenticatedHeader(page);
            await searchInput.fill(updated.title);

            const cardToDelete = page.locator(
                `.event-card2[data-event-id="${fixtureId}"]`
            );

            await expect(cardToDelete).toBeVisible();
            await cardToDelete.locator('.card-edit-btn').click();

            await expect(modal).toBeVisible();
            await expect(page.locator('#modalTitle')).toHaveText(
                'Редактировать мероприятие'
            );

            const deleteButton = page.locator('#deleteEventBtn');

            await expect(deleteButton).toBeVisible();

            await deleteButton.click();
            await expectNotice(
                page,
                'Вы действительно хотите удалить это мероприятие?'
            );
            await answerConfirm(page, 'Отмена');

            await expect(modal).toBeVisible();

            const eventsAfterCancel = await getStagingEvents(context);

            expect(
                eventsAfterCancel.some(
                    event => Number(event.id) === Number(fixtureId)
                )
            ).toBeTruthy();

            await deleteButton.click();
            await expectNotice(
                page,
                'Вы действительно хотите удалить это мероприятие?'
            );
            await answerConfirm(page, 'Подтвердить');

            await expectNotice(page, 'Мероприятие успешно удалено!', {
                timeout: 15000,
            });
            await expect(modal).toHaveCount(0);
            await closeNotice(page);

            deleted = true;

            await expect(cardToDelete).toHaveCount(0);

            const eventsAfterDelete = await getStagingEvents(context);

            expect(
                eventsAfterDelete.some(
                    event => Number(event.id) === Number(fixtureId)
                )
            ).toBeFalsy();
        });
    } finally {
        if (fixtureId && !deleted) {
            await deleteEventQuietly(context, fixtureId);
            await deleteEventsByTitleQuietly(context, updated.title);
        }
    }
});
