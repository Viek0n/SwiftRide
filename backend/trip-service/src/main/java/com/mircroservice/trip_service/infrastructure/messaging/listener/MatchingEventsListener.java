package com.mircroservice.trip_service.infrastructure.messaging.listener;

import java.util.Map;
import java.time.Instant;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.mircroservice.trip_service.infrastructure.services.TripService;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;

import lombok.AllArgsConstructor;

@AllArgsConstructor 
@Component
public class MatchingEventsListener {
    private static final Logger log = LoggerFactory.getLogger(MatchingEventsListener.class);

    private final TripService tripService;
    private final TripOfferRepository offerRepository;

    @RabbitListener(queues = "trip.matching.failed")
    public void onMatchingFailed(Map<String, Object> event) {
        try {
            tripService.markMatchingFailed((String) event.get("tripId"));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process MatchingFailed event", exception);
        }
    }

    @RabbitListener(queues = "trip.driver.found")
    public void onDriverFound(Map<String, Object> event) {
        try {
            String tripId = (String) event.get("tripId");
            String driverId = (String) event.get("driverId");
            String offerId = (String) event.get("offerId");
            if (offerRepository.findByTripIdAndDriverId(tripId, driverId).isPresent()) {
                return;
            }
            TripOffer offer = new TripOffer(tripId, driverId);
            offer.setId(offerId);
            if (event.get("expiresAt") instanceof String expiresAt) {
                offer.setExpiresAt(Instant.parse(expiresAt));
            }
            offerRepository.save(offer);
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process DriverFound event", exception);
        }
    }

    @RabbitListener(queues = "trip.payment.succeed")
    public void onPaymentSucceeded(Map<String, Object> event) {
        Object tripIdValue = event.get("tripId");
        if (!(tripIdValue instanceof String tripId) || tripId.isBlank()) {
            throw new IllegalArgumentException("payment.succeed event is missing tripId");
        }

        log.info("Processing payment.succeed for trip {}", tripId);
        // Trip.markPaid() is idempotent for PAID trips. Do not swallow other
        // IllegalStateExceptions: they indicate a real state or data problem.
        tripService.markPaid(tripId);
        log.info("Trip {} transitioned to PAID", tripId);
    }
}
