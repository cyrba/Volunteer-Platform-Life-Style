import { test, expect } from '@playwright/test';

import {
    getStagingEvents,
    gotoReady,
    loginAsUser,
    waitForAuthenticatedHeader,
} from '../helpers/stagingAuth.js';
import { pickUniqueEvent } from '../helpers/stagingEvents.js';

test('каталог: поиск, пагинация и карточка завершённого мероприятия', async ({
    page,
    context,
}) => {
    await loginAsUser(page);

    const events = await getStagingEvents(context);
    const activeEvent = pickUniqueEvent(
        events,
        event => String(event.status || '').toUpperCase() === 'ACTIVE'
    );
    const completedEvent =
        pickUniqueEvent(
            events,
            event => String(event.status || '').toUpperCase() === 'COMPLETED'
        ) || pickUniqueEvent(events);

    expect(activeEvent, 'На staging должно быть хотя бы одно мероприятие').toBeTruthy();

    await gotoReady(page, '/events/');

    const cards = page.locator('.event-card2');
    const searchInput = page.locator('#searchInput');

    await expect(searchInput).toBeVisible();
    await waitForAuthenticatedHeader(page);
    await expect(cards.first()).toBeVisible();
    await expect(page.locator('.events-title')).toHaveText(
        'Мероприятия для волонтеров'
    );

    await test.step('пагинация каталога', async () => {
        const totalPages = Math.max(1, Math.ceil(events.length / 8));

        if (totalPages > 1) {
            const firstPageId = await cards.first().getAttribute('data-event-id');

            await expect(page.locator('#nextPage')).toBeVisible();
            await expect(page.locator('.page-number')).toHaveCount(totalPages);

            await page.locator('#nextPage').click();
            await expect(page.locator('.page-number.active')).toHaveText('2');
            expect(await cards.first().getAttribute('data-event-id')).not.toBe(
                firstPageId
            );

            await page.locator('#prevPage').click();
            await expect(page.locator('.page-number.active')).toHaveText('1');
        } else {
            await expect(page.locator('.page-number')).toHaveCount(1);
        }
    });

    await test.step('поиск и просмотр карточки мероприятия', async () => {
        await searchInput.fill(activeEvent.title);

        const card = page
            .locator('.event-card2', { hasText: activeEvent.title })
            .first();

        await expect(card).toBeVisible();
        await card.locator('.card-btn').click();

        const modal = page.locator('.event-modal');

        await expect(modal).toBeVisible();
        await expect(page.locator('#viewTitle')).toHaveValue(activeEvent.title);
        await expect(page.locator('#viewDescription')).toHaveValue(
            activeEvent.description || ''
        );
        await expect(page.locator('#viewDate')).toHaveValue(
            String(activeEvent.dateTime || '').split('T')[0]
        );
        await expect(page.locator('#viewTime')).toHaveValue(
            String(activeEvent.dateTime || '').split('T')[1]?.slice(0, 5) || ''
        );
        await expect(page.locator('#viewLocation')).toHaveValue(
            activeEvent.location || ''
        );
        await expect(page.locator('#viewParticipantsCount')).toContainText(
            String(activeEvent.currentParticipants ?? 0)
        );
        await expect(page.locator('#viewParticipantsCount')).toContainText(
            String(activeEvent.maxParticipants ?? '—')
        );

        await page.locator('.modal-close').click();
        await expect(modal).toHaveCount(0);
    });

    await test.step('пустой результат поиска и сброс фильтра', async () => {
        await searchInput.fill(`no-such-event-${Date.now()}`);
        await expect(cards).toHaveCount(0);

        await searchInput.fill('');
        await expect(cards.first()).toBeVisible();
    });

    if (completedEvent) {
        await test.step('завершённое мероприятие нельзя выбрать для записи', async () => {
            await searchInput.fill(completedEvent.title);

            const card = page
                .locator('.event-card2', { hasText: completedEvent.title })
                .first();

            await expect(card).toBeVisible();
            await card.locator('.card-btn').click();

            const modal = page.locator('.event-modal');
            const joinButton = page.locator('#joinEventBtn');

            await expect(modal).toBeVisible();
            await expect(page.locator('#viewTitle')).toHaveValue(
                completedEvent.title
            );
            await expect(joinButton).toContainText(/Запись закрыта/);
            await expect(joinButton).toBeDisabled();

            await page.locator('.modal-close').click();
            await expect(modal).toHaveCount(0);
        });
    }
});
