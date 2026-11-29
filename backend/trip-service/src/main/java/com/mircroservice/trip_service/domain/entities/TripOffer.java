package com.mircroservice.trip_service.domain.entities;

import java.time.Instant;
import java.time.LocalDateTime;

import com.mircroservice.trip_service.domain.constants.TripOfferConstant;
import com.mircroservice.trip_service.domain.enums.TripOfferStatus;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter 
@Setter     
@NoArgsConstructor 
@AllArgsConstructor 
public class TripOffer {
    private String id;
    private String tripId;
    private String driverId;

    private TripOfferStatus status;

    private Instant createdAt;
    private Instant expiresAt;

    public TripOffer(
        String tripId,
        String driverId
    ) {
        this.tripId = tripId;
        this.driverId = driverId;
        this.status = TripOfferStatus.PENDING;
        this.createdAt = Instant.now();
        this.expiresAt = createdAt.plus(TripOfferConstant.OFFER_LIVE_DURATION);
    }

    public boolean isExpired(){
        return Instant.now().isAfter(this.expiresAt);
    }

    public boolean isPending(){
        return this.status == TripOfferStatus.PENDING;
    }
    
    public void accept() {
        if (status != TripOfferStatus.PENDING) {
            throw new IllegalStateException(
                "Offer is no longer pending"
            );
        }

        status = TripOfferStatus.ACCEPTED;
    }

    public void reject() {
        if (status != TripOfferStatus.PENDING) {
            throw new IllegalStateException(
                "Offer is no longer pending"
            );
        }

        status = TripOfferStatus.REJECTED;
    }

    public void expire() {
        if (status != TripOfferStatus.PENDING) {
            throw new IllegalStateException(
                "Offer is no longer pending"
            );
        }

        status = TripOfferStatus.EXPIRED;
    }

}