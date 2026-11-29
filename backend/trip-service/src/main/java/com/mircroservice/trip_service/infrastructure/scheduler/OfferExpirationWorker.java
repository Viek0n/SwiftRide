package com.mircroservice.trip_service.infrastructure.scheduler;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.mircroservice.trip_service.domain.repositories.OutboxRepository;
import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;
import com.mircroservice.trip_service.infrastructure.documents.OutboxDocument;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@RequiredArgsConstructor
@Slf4j
public class OfferExpirationWorker {

    private final TripOfferRepository tripOfferRepo;
    private final OutboxRepository outboxRepository;

    @Scheduled(fixedDelay = 1000)
    public void checkExpiredOffers() {

        var expiredOffer =
            tripOfferRepo.findExpiredOffers(Instant.now());

        for (var offer : expiredOffer) {

            String offerId = offer.getId();

            if (offerId == null) {
                continue;
            }

            boolean updated =
                tripOfferRepo.markExpiredIfPending(offerId);

            if (!updated) {
                continue;
            }

            log.info(
                "Offer expired. Session: {}, Offer: {}",
                offer.getId(),
                offerId
            );
            outboxRepository.save(OutboxDocument.builder()
                .id(UUID.randomUUID().toString())
                .aggregateType("TripOffer")
                .aggregateId(offer.getId())
                .eventType("OfferExpired")
                .payload(Map.of(
                    "eventId", UUID.randomUUID().toString(),
                    "tripId", offer.getTripId(),
                    "offerId", offer.getId(),
                    "driverId", offer.getDriverId()))
                .status("PENDING")
                .createdAt(Instant.now())
                .retryCount(0)
                .build());
        }
    }
}
