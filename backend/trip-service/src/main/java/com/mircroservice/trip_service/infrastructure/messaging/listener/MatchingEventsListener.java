package com.mircroservice.trip_service.infrastructure.messaging.listener;

import java.util.Map;
import java.time.Instant;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mircroservice.trip_service.infrastructure.services.TripService;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;

import lombok.AllArgsConstructor;

@AllArgsConstructor 
@Component
public class MatchingEventsListener {
    private final TripService tripService;
    private final ObjectMapper objectMapper;
    private final TripOfferRepository offerRepository;

    @RabbitListener(queues = "trip.matching.failed")
    public void onMatchingFailed(String payload) {
        try {
            Map<?, ?> event = objectMapper.readValue(payload, Map.class);
            tripService.markMatchingFailed((String) event.get("tripId"));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process MatchingFailed event", exception);
        }
    }

    @RabbitListener(queues = "trip.driver.accepted")
    public void onDriverAccepted(String payload) {
        try {
            Map<?, ?> event = objectMapper.readValue(payload, Map.class);
            tripService.assignAcceptedDriver(
                    (String) event.get("tripId"),
                    (String) event.get("driverId"));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process DriverAccepted event", exception);
        }
    }

    @RabbitListener(queues = "trip.driver.found")
    public void onDriverFound(String payload) {
        try {
            Map<?, ?> event = objectMapper.readValue(payload, Map.class);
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

    @RabbitListener(queues = "trip.payment.settled")
    public void onPaymentSettled(String payload) {
        try {
            Map<?, ?> event = objectMapper.readValue(payload, Map.class);
            String tripId = (String) event.get("tripId");
            tripService.markPaid(tripId);
        } catch (IllegalStateException ignored) {
            // Duplicate payment events are harmless once the trip is already PAID.
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process PaymentSettled event", exception);
        }
    }
}
