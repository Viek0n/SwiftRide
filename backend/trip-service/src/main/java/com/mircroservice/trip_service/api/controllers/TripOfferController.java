package com.mircroservice.trip_service.api.controllers;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.mircroservice.trip_service.api.exceptions.OfferExpiredException;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;
import com.mircroservice.trip_service.api.TripRoute;

@RestController
@RequestMapping(TripRoute.BASE)
public class TripOfferController {
    private final TripOfferRepository offerRepository;

    public TripOfferController(
            TripOfferRepository offerRepository) {
        this.offerRepository = offerRepository;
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

    @PostMapping(TripRoute.DRIVER_REJECT)
    public ResponseEntity<TripOffer> reject(
            @PathVariable String tripId,
            @RequestHeader(value = "X-Driver-Id", required = false) String headerDriverId,
            @RequestParam(value = "driverId", required = false) String paramDriverId
        ) {
        String driverId = resolveDriverId(headerDriverId, paramDriverId);
        TripOffer offer = offerRepository.findByTripId(tripId)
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

        if (!offer.isPending()) {
            throw new IllegalStateException(
                "Offer is not pending");
        }

        //RabbitMQ - trip.rejected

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
        TripOffer offer = offerRepository.findByTripId(tripId)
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

        if (!offer.isPending()) {
            throw new IllegalStateException(
                "Offer is not pending");
        }

        
        // Accept offer.
        offer.accept();
        offerRepository.save(offer);

        //rabbitMQ - trip.accepted
        
        return ResponseEntity.ok(offerRepository.findById(offer.getId()).orElse(offer));
    }

    private String resolveDriverId(String headerDriverId, String paramDriverId) {
        String driverId = headerDriverId != null ? headerDriverId : paramDriverId;
        if (driverId == null || driverId.isBlank()) {
            throw new IllegalArgumentException("Authenticated driver id is required");
        }
        return driverId;
    }
}
