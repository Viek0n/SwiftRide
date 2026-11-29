package com.mircroservice.trip_service.application.dto;

import com.mircroservice.trip_service.domain.enums.TripOfferStatus;

public record TripOfferResponse(
    String offerId,
    String tripId,
    String driverId,
    TripOfferStatus status
) {}
