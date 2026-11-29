package com.mircroservice.trip_service.infrastructure.documents;

import java.time.Instant;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.index.CompoundIndex;

import com.mircroservice.trip_service.domain.enums.TripOfferStatus;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter 
@Setter
@NoArgsConstructor
@Document("trip_offers")
@CompoundIndex(name = "trip_driver_unique", def = "{'tripId': 1, 'driverId': 1}", unique = true)
public class TripOfferDocument {
    @Id
    private String id;

    private String tripId;
    private String driverId;
    
    private TripOfferStatus status;

    private Instant createdAt;
    private Instant expiresAt;
}
