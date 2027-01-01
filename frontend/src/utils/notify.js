import { trapFocus } from './focusTrap.js';

let activeDialogCleanup = null;

function closeActiveDialog() {
    if (!activeDialogCleanup) return;

    const cleanup = activeDialogCleanup;
    activeDialogCleanup = null;
    cleanup();
}

export function showNotice({
    text,
    eventTitle = '',
    timeLabel = '',
    onClose
} = {}) {
    closeActiveDialog();

    const previouslyFocused = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'notice-overlay';

    const card = document.createElement('div');
    card.className = 'notice-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');

    const message = document.createElement('p');
    message.className = 'notice-text';
    message.id = 'notice-message';
    message.textContent = text || '';
    card.setAttribute('aria-labelledby', 'notice-message');

    if (eventTitle) {
        message.appendChild(document.createElement('br'));
        message.appendChild(
            document.createTextNode(`«${eventTitle}»`)
        );
    }

    const footer = document.createElement('div');
    footer.className = 'notice-footer';

    const okButton = document.createElement('button');
    okButton.type = 'button';
    okButton.className = 'notice-ok';
    okButton.textContent = 'OK';
    footer.appendChild(okButton);

    if (timeLabel) {
        const time = document.createElement('span');
        time.className = 'notice-time';

        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');

        time.textContent = `${timeLabel}: ${hh}:${mm}`;
        footer.appendChild(time);
    }

    card.appendChild(message);
    card.appendChild(footer);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    function close() {
        document.removeEventListener('keydown', onKeyDown);

        if (activeDialogCleanup === close) {
            activeDialogCleanup = null;
        }

        overlay.remove();

        if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
            previouslyFocused.focus();
        }

        if (typeof onClose === 'function') {
            onClose();
        }
    }

    function onKeyDown(event) {
        if (event.key === 'Tab') {
            trapFocus(event, card);
            return;
        }

        if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault();
            close();
        }
    }

    okButton.addEventListener('click', close);

    overlay.addEventListener('click', event => {
        if (event.target === overlay) close();
    });

    activeDialogCleanup = close;
    document.addEventListener('keydown', onKeyDown);
    okButton.focus();
}


export function showConfirm({
    text,
    eventTitle = ''
} = {}) {
    closeActiveDialog();

    return new Promise(resolve => {
        const previouslyFocused = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'notice-overlay';

        const card = document.createElement('div');
        card.className = 'notice-card';
        card.setAttribute('role', 'alertdialog');
        card.setAttribute('aria-modal', 'true');

        const message = document.createElement('p');
        message.className = 'notice-text';
        message.id = 'confirm-message';
        message.textContent = text || '';
        card.setAttribute('aria-labelledby', 'confirm-message');

        if (eventTitle) {
            message.appendChild(document.createElement('br'));
            message.appendChild(
                document.createTextNode(`«${eventTitle}»`)
            );
        }

        const footer = document.createElement('div');
        footer.className = 'notice-footer';

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'notice-ok';
        cancelButton.textContent = 'Отмена';

        const confirmButton = document.createElement('button');
        confirmButton.type = 'button';
        confirmButton.className = 'notice-ok';
        confirmButton.textContent = 'Подтвердить';

        footer.appendChild(cancelButton);
        footer.appendChild(confirmButton);

        card.appendChild(message);
        card.appendChild(footer);
        overlay.appendChild(card);
        document.body.appendChild(overlay);

        let closed = false;

        function cleanup() {
            close(false);
        }

        function close(result) {
            if (closed) return;
            closed = true;

            document.removeEventListener('keydown', onKeyDown);

            if (activeDialogCleanup === cleanup) {
                activeDialogCleanup = null;
            }

            overlay.remove();

            if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
                previouslyFocused.focus();
            }

            resolve(result);
        }

        function onKeyDown(event) {
            if (event.key === 'Tab') {
                trapFocus(event, card);
                return;
            }

            if (event.key === 'Escape') {
                event.preventDefault();
                close(false);
            }

            if (event.key === 'Enter') {
                event.preventDefault();
                close(true);
            }
        }

        cancelButton.addEventListener('click', () => close(false));
        confirmButton.addEventListener('click', () => close(true));

        overlay.addEventListener('click', event => {
            if (event.target === overlay) close(false);
        });

        activeDialogCleanup = cleanup;
        document.addEventListener('keydown', onKeyDown);
        cancelButton.focus();
    });
}
