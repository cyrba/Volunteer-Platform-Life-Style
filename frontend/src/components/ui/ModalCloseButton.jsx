function ModalCloseButton({
    buttonRef,
    className = 'modal-close',
    onClick,
}) {
    return (
        <button
            ref={buttonRef}
            className={className}
            type="button"
            aria-label="Закрыть"
            onClick={onClick}
        >
            <img src="images/cross.svg" alt="" />
        </button>
    );
}

export default ModalCloseButton;
