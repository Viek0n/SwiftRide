package com.mircroservice.trip_service.infrastructure.services;

import java.util.List;
import java.util.Map;
import java.time.Instant;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

import com.mircroservice.trip_service.api.exceptions.OfferExpiredException;
import com.mircroservice.trip_service.domain.entities.Trip;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.domain.enums.TripStatus;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;
import com.mircroservice.trip_service.domain.repositories.TripRepository;
import com.mircroservice.trip_service.domain.repositories.OutboxRepository;
import com.mircroservice.trip_service.infrastructure.documents.OutboxDocument;

@Service
public class TripOfferService {
    private static final long OFFER_WAIT_TIMEOUT_MILLIS = 25_000L;
    private static final long OFFER_WAIT_INTERVAL_MILLIS = 500L;

    private final TripOfferRepository offerRepository;
    private final TripRepository tripRepository;
    private final OutboxRepository outboxRepository;

    public TripOfferService(
            TripOfferRepository offerRepository,
            TripRepository tripRepository,
            OutboxRepository outboxRepository) {
        this.offerRepository = offerRepository;
        this.tripRepository = tripRepository;
        this.outboxRepository = outboxRepository;
    }

    public List<TripOffer> getMyOffers(String driverId) {
        return offerRepository.getAllBydDriverId(driverId).stream()
                .filter(TripOffer::isPending)
                .toList();
    }

    public ResponseEntity<List<TripOffer>> waitForOffer(String driverId) {
        long deadline = System.currentTimeMillis() + OFFER_WAIT_TIMEOUT_MILLIS;
        while (System.currentTimeMillis() < deadline) {
            List<TripOffer> pending = getMyOffers(driverId);
            if (!pending.isEmpty()) return ResponseEntity.ok(pending);
            try {
                Thread.sleep(OFFER_WAIT_INTERVAL_MILLIS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return ResponseEntity.noContent().build();
    }

    public TripOffer reject(String tripId, String driverId) {
        TripOffer offer = getPendingOffer(tripId, driverId);
        if (!offerRepository.markRejectedIfPending(offer.getId())) {
            throw new IllegalStateException("Offer is no longer pending");
        }

        saveOutboxEvent("OfferRejected", offer.getId(), Map.of(
                "eventId", UUID.randomUUID().toString(),
                "tripId", tripId,
                "offerId", offer.getId(),
                "driverId", driverId));

        return offerRepository.findById(offer.getId()).orElse(offer);
    }

    public TripOffer accept(String tripId, String driverId) {
        TripOffer offer = getPendingOffer(tripId, driverId);
        if (!offerRepository.markAcceptedIfPending(offer.getId())) {
            throw new IllegalStateException("Offer is no longer pending");
        }

        assignAcceptedDriver(tripId, driverId);

        saveOutboxEvent("OfferAccepted", offer.getId(), Map.of(
                "eventId", UUID.randomUUID().toString(),
                "tripId", tripId,
                "offerId", offer.getId(),
                "driverId", driverId));

        return offerRepository.findById(offer.getId()).orElse(offer);
    }

    public Trip assignAcceptedDriver(String tripId, String driverId) {
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new TripNotFoundException(tripId));
        if (trip.getStatus() == TripStatus.PICKUP
                && driverId.equals(trip.getDriverId())) {
            return trip;
        }
        trip.assignDriver(driverId);
        return tripRepository.save(trip);
    }

    private TripOffer getPendingOffer(String tripId, String driverId) {
        TripOffer offer = offerRepository.findByTripIdAndDriverId(tripId, driverId)
                .orElseThrow(() -> new IllegalArgumentException("Offer not found"));

        if (!offer.getDriverId().equals(driverId)) {
            throw new IllegalArgumentException("Offer does not belong to this driver");
        }
        if (offer.isExpired()) {
            throw new OfferExpiredException(offer.getId());
        }
        return offer;
    }

    private void saveOutboxEvent(String eventType, String aggregateId, Map<String, Object> payload) {
        outboxRepository.save(OutboxDocument.builder()
                .id(UUID.randomUUID().toString())
                .aggregateType("TripOffer")
                .aggregateId(aggregateId)
                .eventType(eventType)
                .payload(payload)
                .status("PENDING")
                .createdAt(Instant.now())
                .retryCount(0)
                .build());
    }
}
