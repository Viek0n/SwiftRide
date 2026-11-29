package com.mircroservice.matching_service.application.service;

import java.util.ArrayList;
import java.util.Optional;
import java.util.Map;
import java.util.UUID;
import java.time.Instant;

import org.springframework.stereotype.Service;
import lombok.extern.slf4j.Slf4j;

import com.mircroservice.matching_service.domain.constants.MatchingConstant;
import com.mircroservice.matching_service.domain.entities.ActiveDriver;
import com.mircroservice.matching_service.domain.entities.MatchingSession;
import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;
import com.mircroservice.matching_service.domain.repositories.MatchingOutboxRepository;
import com.mircroservice.matching_service.domain.repositories.MatchingSessionRepository;
import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingOutboxDocument;

import lombok.AllArgsConstructor;

@AllArgsConstructor 
@Service 
@Slf4j
public class MatchingWorkflowService {
    private final ActiveDriverRepository activeDriverRepository;
    private final MatchingSessionRepository sessionRepository;
    private final MatchingOutboxRepository outboxRepository;

    public void tryNextDriver(String sessionId) {

        MatchingSession session = sessionRepository
            .findById(sessionId)
            .orElseThrow();

        if (session.getAttempt() >= session.getMaxAttempts()) {
            expireSession(session);
            return;
        }

        Optional<ActiveDriver> result =
            activeDriverRepository.findNearestAvailableDriver(
                session.getRiderPosition(),
                new ArrayList<>(session.getExcludedDriverIds())
            );

        if (result.isEmpty()) {
            // Keep searching until matchingExpiresAt. A driver may become
            // available while this session is still active.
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

        if (!sessionRepository.startWaitingIfSearching(
                session.getId(), driver.getUserId(), offerId, null)) {
            activeDriverRepository.releaseDriverIfReservedForTrip(driver.getUserId(), session.getTripId());
            return;
        }

        saveOutboxEvent(
            "DriverFound",
            session.getId(),
            Map.of(
                "eventId", UUID.randomUUID().toString(),
                "offerId", offerId,
                "tripId", session.getTripId(),
                "driverId", driver.getUserId(),
                "attempt", session.getAttempt(),
                "occurredAt", Instant.now().toString()
            )
        );
    }

    public void expireSession(MatchingSession session) {
        if (!sessionRepository.markFailedIfActive(session.getId())) return;
        if (session.getCurrentDriverId() != null) {
            activeDriverRepository.releaseDriverIfReservedForTrip(
                    session.getCurrentDriverId(), session.getTripId());
        }
        saveOutboxEvent("MatchingFailed", session.getId(), Map.of(
                "eventId", UUID.randomUUID().toString(), "tripId", session.getTripId(),
                "reason", "Matching session expired", "failedAt", Instant.now().toString()));
    }

    public void expireOffer(MatchingSession session) {
        String offerId = session.getCurrentOfferId();
        String driverId = session.getCurrentDriverId();
        if (offerId == null) return;

        if (!sessionRepository.markSearchingIfWaiting(offerId)) return;

        if (driverId != null) {
            activeDriverRepository.releaseDriverIfReservedForTrip(
                    driverId, session.getTripId());
        }

        tryNextDriver(session.getId());
    }

    private void saveOutboxEvent(
            String eventType,
            String aggregateId,
            Map<String, Object> payload) {
        MatchingOutboxDocument event = MatchingOutboxDocument.builder()
                .id(UUID.randomUUID().toString())
                .aggregateType("MatchingSession")
                .aggregateId(aggregateId)
                .eventType(eventType)
                .payload(payload)
                .status("PENDING")
                .createdAt(Instant.now())
                .retryCount(0)
                .build();

        outboxRepository.save(event);
        log.info(
                "Saved matching outbox event: eventType={}, aggregateId={}, outboxId={}",
                eventType,
                aggregateId,
                event.getId());
    }
}
