package com.mircroservice.matching_service.infrastructure.messaging.listener;

import java.util.Map;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import com.mircroservice.matching_service.application.service.MatchingWorkflowService;
import com.mircroservice.matching_service.domain.enumerators.ActiveStage;
import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;
import com.mircroservice.matching_service.domain.repositories.MatchingSessionRepository;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class OfferEventsListener {
    private final MatchingSessionRepository sessions;
    private final ActiveDriverRepository drivers;
    private final MatchingWorkflowService workflow;

    @RabbitListener(queues = "matching.offer.rejected")
    public void onRejected(Map<String, Object> event) { retry(event); }

    @RabbitListener(queues = "matching.offer.expired")
    public void onExpired(Map<String, Object> event) { retry(event); }

    @RabbitListener(queues = "matching.offer.accepted")
    public void onAccepted(Map<String, Object> event) {
        try {
            String offerId = (String) event.get("offerId");
            var session = sessions.findByCurrentOfferId(offerId).orElse(null);
            if (session == null || !sessions.markMatchedIfWaiting(offerId)) return;
            String driverId = (String) event.get("driverId");
            drivers.transitionStatusIf(driverId, ActiveStage.MATCH_FOUND, ActiveStage.IN_MATCH);
        } catch (Exception ex) {
            throw new IllegalStateException("Could not process accepted offer", ex);
        }
    }

    private void retry(Map<String, Object> event) {
        try {
            String offerId = (String) event.get("offerId");
            var session = sessions.findByCurrentOfferId(offerId).orElse(null);
            if (session == null || !sessions.markSearchingIfWaiting(offerId)) return;
            String driverId = (String) event.get("driverId");
            drivers.releaseDriverIfReservedForTrip(driverId, session.getTripId());
            workflow.tryNextDriver(session.getId());
        } catch (Exception ex) {
            throw new IllegalStateException("Could not process offer retry", ex);
        }
    }
}
