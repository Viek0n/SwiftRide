package com.mircroservice.trip_service.api.controllers;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import com.mircroservice.trip_service.api.exceptions.OfferExpiredException;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;
import com.mircroservice.trip_service.api.TripRoute;
import com.mircroservice.trip_service.infrastructure.services.TripService;
import com.mircroservice.trip_service.api.security.AuthenticatedUser;

@RestController
@RequestMapping(TripRoute.BASE)
public class TripOfferController {
    private final TripOfferRepository offerRepository;
    private final RabbitTemplate rabbitTemplate;
    private final TripService tripService;

    public TripOfferController(
            TripOfferRepository offerRepository,
            RabbitTemplate rabbitTemplate,
            TripService tripService) {
        this.offerRepository = offerRepository;
        this.rabbitTemplate = rabbitTemplate;
        this.tripService = tripService;
    }

    @GetMapping("/me/offers")
    public List<TripOffer> getMyOffers(
            @RequestHeader(value = "X-Driver-Id", required = false) String headerDriverId,
            @RequestParam(value = "driverId", required = false) String paramDriverId) {
        String driverId = resolveDriverId(headerDriverId, paramDriverId);
        return offerRepository.getAllBydDriverId(driverId).stream()
                .filter(TripOffer::isPending)
                .toList();
    }

    @GetMapping("/me/offers/wait")
    public ResponseEntity<List<TripOffer>> waitForOffer(
            @RequestHeader(value = "X-Driver-Id", required = false) String headerDriverId,
            @RequestParam(value = "driverId", required = false) String paramDriverId) {
        String driverId = resolveDriverId(headerDriverId, paramDriverId);
        long deadline = System.currentTimeMillis() + 25_000L;
        while (System.currentTimeMillis() < deadline) {
            List<TripOffer> pending = offerRepository.getAllBydDriverId(driverId).stream()
                    .filter(TripOffer::isPending).toList();
            if (!pending.isEmpty()) return ResponseEntity.ok(pending);
            try { Thread.sleep(500L); }
            catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping(TripRoute.DRIVER_REJECT)
    public ResponseEntity<TripOffer> reject(
            @PathVariable String tripId,
            @RequestHeader(value = "X-Driver-Id", required = false) String headerDriverId,
            @RequestParam(value = "driverId", required = false) String paramDriverId
        ) {
        String driverId = resolveDriverId(headerDriverId, paramDriverId);
        TripOffer offer = offerRepository.findByTripIdAndDriverId(tripId, driverId)
                .orElseThrow(() -> new IllegalArgumentException("Offer not found"));

        // Validate ownership
        if (!offer.getDriverId().equals(driverId)) {
            throw new IllegalArgumentException(
                "Offer does not belong to this driver");
        }

        // Validate offer
        if (offer.isExpired()) {
            throw new OfferExpiredException(offer.getId());
        }

        if (!offerRepository.markRejectedIfPending(offer.getId())) {
            throw new IllegalStateException("Offer is no longer pending");
        }

        rabbitTemplate.convertAndSend("matching.exchange", "offer.rejected", Map.of(
            "eventId", UUID.randomUUID().toString(), "tripId", tripId,
            "offerId", offer.getId(), "driverId", driverId));

        // Continue matching.
        return ResponseEntity.ok(offerRepository.findById(offer.getId()).orElse(offer));
    }

    @PostMapping(TripRoute.DRIVER_ACCEPT)
    public ResponseEntity<TripOffer> accept(
        @PathVariable String tripId,
        @RequestHeader(value = "X-Driver-Id", required = false) String headerDriverId,
        @RequestParam(value = "driverId", required = false) String paramDriverId
    ) {
        String driverId = resolveDriverId(headerDriverId, paramDriverId);
        TripOffer offer = offerRepository.findByTripIdAndDriverId(tripId, driverId)
                .orElseThrow(() -> new IllegalArgumentException("Offer not found"));;

        // Validate ownership
        if (!offer.getDriverId().equals(driverId)) {
            throw new IllegalArgumentException(
                "Offer does not belong to this driver");
        }

        // Validate offer
        if (offer.isExpired()) {
            throw new OfferExpiredException(offer.getId());
        }

        if (!offerRepository.markAcceptedIfPending(offer.getId())) {
            throw new IllegalStateException("Offer is no longer pending");
        }

        tripService.assignAcceptedDriver(tripId, driverId);

        rabbitTemplate.convertAndSend("matching.exchange", "offer.accepted", Map.of(
            "eventId", UUID.randomUUID().toString(), "tripId", tripId,
            "offerId", offer.getId(), "driverId", driverId));
        
        return ResponseEntity.ok(offerRepository.findById(offer.getId()).orElse(offer));
    }

    private String resolveDriverId(String headerDriverId, String paramDriverId) {
        try {
            String authenticatedDriverId = AuthenticatedUser.getUserId();
            String requestedDriverId = headerDriverId != null ? headerDriverId : paramDriverId;
            if (requestedDriverId != null && !requestedDriverId.equals(authenticatedDriverId)) {
                throw new org.springframework.security.access.AccessDeniedException("Driver identity does not match token");
            }
            return authenticatedDriverId;
        } catch (IllegalStateException ignored) {
            // Retain the explicit identity fallback for local development and existing tests.
        }
        String driverId = headerDriverId != null ? headerDriverId : paramDriverId;
        if (driverId == null || driverId.isBlank()) {
            throw new IllegalArgumentException("Authenticated driver id is required");
        }
        return driverId;
    }
}
