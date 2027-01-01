import { useEffect, useRef } from 'react';

import { getFocusableElements, trapFocus } from './focusTrap.js';

export function useModalLifecycle(onClose, initialFocusRef, dialogRef) {
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const previouslyFocused = document.activeElement;
        const dialog = dialogRef?.current;

        const initialFocus =
            initialFocusRef?.current ||
            getFocusableElements(dialog)[0] ||
            dialog;

        initialFocus?.focus?.();

        function handleKeyDown(event) {
            if (document.querySelector('.notice-overlay')) {
                return;
            }

            if (event.key === 'Escape') {
                if (event.defaultPrevented) return;

                event.preventDefault();
                onCloseRef.current?.();
                return;
            }

            trapFocus(event, dialog);
        }

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);

            if (
                previouslyFocused instanceof HTMLElement &&
                previouslyFocused.isConnected &&
                !document.querySelector('.notice-overlay')
            ) {
                previouslyFocused.focus();
            }
        };
    }, [initialFocusRef, dialogRef]);
}
