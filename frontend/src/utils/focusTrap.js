const FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'object',
    'embed',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusableElements(container) {
    if (!container) return [];

    return Array.from(
        container.querySelectorAll(FOCUSABLE_SELECTOR)
    ).filter(element => {
        if (element.hasAttribute('hidden') || element.closest('[hidden]')) {
            return false;
        }

        if (element.getAttribute('aria-hidden') === 'true') {
            return false;
        }

        if (element.tabIndex < 0) {
            return false;
        }

        const style = window.getComputedStyle(element);

        return style.display !== 'none' && style.visibility !== 'hidden';
    });
}

export function trapFocus(event, container) {
    if (event.key !== 'Tab' || !container) return;

    const focusable = getFocusableElements(container);

    if (focusable.length === 0) {
        event.preventDefault();
        container.focus?.();
        return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
        }
        return;
    }

    if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
    }
}
