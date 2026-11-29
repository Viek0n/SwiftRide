package com.mircroservice.trip_service.infrastructure.scheduler;

import java.time.Instant;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import java.util.Map;

import com.mircroservice.trip_service.domain.repositories.TripOfferRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@RequiredArgsConstructor
@Slf4j
public class OfferExpirationWorker {

    private final TripOfferRepository tripOfferRepo;
    private final RabbitTemplate rabbitTemplate;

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
            rabbitTemplate.convertAndSend("matching.exchange", "offer.expired", Map.of(
                "tripId", offer.getTripId(), "offerId", offer.getId(), "driverId", offer.getDriverId()));
        }
    }
}
