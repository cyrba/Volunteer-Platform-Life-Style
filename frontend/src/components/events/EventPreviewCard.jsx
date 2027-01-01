function EventPreviewCard({
    heading,
    closeButton,
    photoSrc,
    photoAlt = '',
    photoClassName,
    photoId,
    photoRef,
    photoStyle,
    photoWrapRef,
    photoDraggable,
    photoFetchPriority,
    photoDecoding = 'async',
    onPhotoLoad,
    onPhotoPointerDown,
    onPhotoPointerMove,
    onPhotoPointerUp,
    onPhotoPointerCancel,
    date,
    dateId,
    title,
    titleId,
    description,
    descriptionId,
    location,
    locationId,
    actionLabel,
    actionId,
    actionDisabled = false,
    actionBusy = false,
    onAction,
    children,
}) {
    return (
        <div className="modal-preview">
            {closeButton}

            <h4>{heading}</h4>

            <div className="event-card3">
                <div className="card-image-wrap" ref={photoWrapRef}>
                    <img
                        ref={photoRef}
                        src={photoSrc}
                        alt={photoAlt}
                        className={photoClassName}
                        id={photoId}
                        style={photoStyle}
                        decoding={photoDecoding}
                        fetchPriority={photoFetchPriority}
                        draggable={photoDraggable}
                        onLoad={onPhotoLoad}
                        onPointerDown={onPhotoPointerDown}
                        onPointerMove={onPhotoPointerMove}
                        onPointerUp={onPhotoPointerUp}
                        onPointerCancel={onPhotoPointerCancel}
                    />
                </div>

                <div className="card-content">
                    <span className="card-date2" id={dateId}>
                        {date}
                    </span>

                    <h3 className="card-title" id={titleId}>
                        {title}
                    </h3>

                    <p className="card-text" id={descriptionId}>
                        {description}
                    </p>

                    <div className="card-separator" aria-hidden="true" />

                    <div className="card-geo">
                        <img
                            src="images/geolock.svg"
                            alt=""
                            className="geo-icon"
                        />
                        <span id={locationId}>{location}</span>
                    </div>

                    <button
                        className="card-btn"
                        type="button"
                        id={actionId}
                        disabled={actionDisabled}
                        onClick={onAction}
                    >
                        {actionBusy ? 'Сохраняем...' : actionLabel}
                    </button>
                </div>
            </div>

            {children}
        </div>
    );
}

export default EventPreviewCard;
