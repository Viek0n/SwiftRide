package com.mircroservice.trip_service.infrastructure.repositories;

import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.mircroservice.trip_service.infrastructure.documents.TripOfferDocument;

public interface SpringDataTripOfferRepository
    extends MongoRepository<TripOfferDocument, String> {
    List<TripOfferDocument> findByTripId(String tripId);

    Optional<TripOfferDocument> findByTripIdAndDriverId(String tripId, String driverId);
}
