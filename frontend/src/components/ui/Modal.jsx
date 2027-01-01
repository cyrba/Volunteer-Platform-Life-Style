import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useModalLifecycle } from '../../utils/useModalLifecycle.js';

function Modal({
    onClose,
    labelledBy,
    overlayClassName = '',
    dialogClassName = '',
    initialFocusRef,
    closeOnOverlay = true,
    children,
}) {
    const dialogRef = useRef(null);

    useModalLifecycle(onClose, initialFocusRef, dialogRef);

    useEffect(() => {
        const html = document.documentElement;
        const body = document.body;
        const scrollX = window.scrollX ?? window.pageXOffset;
        const scrollY = window.scrollY ?? window.pageYOffset;
        const scrollbarWidth = window.innerWidth - html.clientWidth;

        const previousHtmlStyles = {
            overflow: html.style.overflow,
            overscrollBehavior: html.style.overscrollBehavior,
            scrollBehavior: html.style.scrollBehavior,
        };
        const previousBodyStyles = {
            overflow: body.style.overflow,
            overscrollBehavior: body.style.overscrollBehavior,
            position: body.style.position,
            top: body.style.top,
            left: body.style.left,
            right: body.style.right,
            width: body.style.width,
            boxSizing: body.style.boxSizing,
            paddingRight: body.style.paddingRight,
        };

        html.style.overflow = 'hidden';
        html.style.overscrollBehavior = 'none';
        body.style.overflow = 'hidden';
        body.style.overscrollBehavior = 'none';
        body.style.position = 'fixed';
        body.style.top = `-${scrollY}px`;
        body.style.left = '0';
        body.style.right = '0';
        body.style.width = '100%';
        body.style.boxSizing = 'border-box';

        if (scrollbarWidth > 0) {
            body.style.paddingRight = `${scrollbarWidth}px`;
        }

        return () => {
            html.style.overflow = previousHtmlStyles.overflow;
            html.style.overscrollBehavior =
                previousHtmlStyles.overscrollBehavior;
            html.style.scrollBehavior = 'auto';

            body.style.overflow = previousBodyStyles.overflow;
            body.style.overscrollBehavior =
                previousBodyStyles.overscrollBehavior;
            body.style.position = previousBodyStyles.position;
            body.style.top = previousBodyStyles.top;
            body.style.left = previousBodyStyles.left;
            body.style.right = previousBodyStyles.right;
            body.style.width = previousBodyStyles.width;
            body.style.boxSizing = previousBodyStyles.boxSizing;
            body.style.paddingRight = previousBodyStyles.paddingRight;

            window.scrollTo(scrollX, scrollY);
            html.style.scrollBehavior = previousHtmlStyles.scrollBehavior;
        };
    }, []);

    function handleOverlayClick() {
        if (closeOnOverlay) {
            onClose?.();
        }
    }

    return createPortal(
        <div className={overlayClassName} onClick={handleOverlayClick}>
            <div
                ref={dialogRef}
                className={dialogClassName}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                onClick={event => event.stopPropagation()}
            >
                {children}
            </div>
        </div>,
        document.body
    );
}

export default Modal;
