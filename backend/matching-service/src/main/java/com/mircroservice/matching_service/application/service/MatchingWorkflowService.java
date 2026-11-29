package com.mircroservice.matching_service.application.service;

import java.util.ArrayList;
import java.util.Optional;
import java.util.Map;
import java.util.UUID;
import java.time.Instant;

import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Service;

import com.mircroservice.matching_service.domain.constants.MatchingConstant;
import com.mircroservice.matching_service.domain.entities.ActiveDriver;
import com.mircroservice.matching_service.domain.entities.MatchingSession;
import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;
import com.mircroservice.matching_service.domain.repositories.MatchingSessionRepository;

import lombok.AllArgsConstructor;

@AllArgsConstructor 
@Service 
public class MatchingWorkflowService {
    private final ActiveDriverRepository activeDriverRepository;
    private final MatchingSessionRepository sessionRepository;
    private final RabbitTemplate rabbitTemplate;

    public void tryNextDriver(String sessionId) {

        MatchingSession session = sessionRepository
            .findById(sessionId)
            .orElseThrow();

        if (session.getAttempt() >= MatchingConstant.MAX_MATCHING_ATTEMPT) {
            failMatching(session);
            return;
        }

        Optional<ActiveDriver> result =
            activeDriverRepository.findNearestAvailableDriver(
                session.getRiderPosition(),
                new ArrayList<>(session.getExcludedDriverIds())
            );

        if (result.isEmpty()) {
            failMatching(session);
            return;
        }

        ActiveDriver driver = result.get();

        String offerId = UUID.randomUUID().toString();

        boolean reserved = activeDriverRepository.tryReserveDriver(
            driver.getUserId(),
            session.getTripId()
        );

        if (!reserved) {
            session.excludeCurrentDriver();
            sessionRepository.save(session);

            tryNextDriver(sessionId);
            return;
        }

        Instant offerExpiresAt = Instant.now().plus(MatchingConstant.OFFER_LIVE_DURATION);
        if (!sessionRepository.startWaitingIfSearching(
                session.getId(), driver.getUserId(), offerId, offerExpiresAt)) {
            activeDriverRepository.releaseDriverIfReservedForTrip(driver.getUserId(), session.getTripId());
            return;
        }

        rabbitTemplate.convertAndSend(
            "matching.exchange",
            "matching.driverfound",
            Map.of(
                "eventId", UUID.randomUUID().toString(),
                "offerId", offerId,
                "tripId", session.getTripId(),
                "driverId", driver.getUserId(),
                "attempt", session.getAttempt(),
                "expiresAt", offerExpiresAt.toString(),
                "occurredAt", Instant.now().toString()
            )
        );
    }

    private void failMatching(MatchingSession session) {
        if (!sessionRepository.markFailedIfActive(session.getId())) return;
        rabbitTemplate.convertAndSend(
                "matching.exchange",
                "matching.failed",
                Map.of(
                        "eventId", UUID.randomUUID().toString(),
                        "tripId", session.getTripId(),
                        "reason", "No available driver or matching limit reached",
                        "failedAt", Instant.now().toString()));
    }

    public void expireSession(MatchingSession session) {
        if (!sessionRepository.markFailedIfActive(session.getId())) return;
        if (session.getCurrentDriverId() != null) {
            activeDriverRepository.releaseDriverIfReservedForTrip(
                    session.getCurrentDriverId(), session.getTripId());
        }
        rabbitTemplate.convertAndSend("matching.exchange", "matching.failed", Map.of(
                "eventId", UUID.randomUUID().toString(), "tripId", session.getTripId(),
                "reason", "Matching session expired", "failedAt", Instant.now().toString()));
    }
}
