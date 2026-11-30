package com.mircroservice.trip_service.api.controllers;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.mircroservice.trip_service.domain.entities.TripOffer;
import com.mircroservice.trip_service.api.TripRoute;
import com.mircroservice.trip_service.infrastructure.services.TripOfferService;
import com.mircroservice.trip_service.api.security.AuthenticatedUser;

@RestController
@RequestMapping(TripRoute.BASE)
public class TripOfferController {
    private final TripOfferService tripOfferService;

    public TripOfferController(TripOfferService tripOfferService) {
        this.tripOfferService = tripOfferService;
    }

    @GetMapping(TripRoute.MY_OFFERS)
    public List<TripOffer> getMyOffers() {
        return tripOfferService.getMyOffers(AuthenticatedUser.getUserId());
    }

    @GetMapping(TripRoute.MY_OFFERS_WAIT)
    public ResponseEntity<List<TripOffer>> waitForOffer() {
        return tripOfferService.waitForOffer(AuthenticatedUser.getUserId());
    }

    @PostMapping(TripRoute.DRIVER_REJECT)
    public ResponseEntity<TripOffer> reject(@PathVariable String tripId) {
        return ResponseEntity.ok(tripOfferService.reject(tripId, AuthenticatedUser.getUserId()));
    }

    @PostMapping(TripRoute.DRIVER_ACCEPT)
    public ResponseEntity<TripOffer> accept(@PathVariable String tripId) {
        return ResponseEntity.ok(tripOfferService.accept(tripId, AuthenticatedUser.getUserId()));
    }

}
