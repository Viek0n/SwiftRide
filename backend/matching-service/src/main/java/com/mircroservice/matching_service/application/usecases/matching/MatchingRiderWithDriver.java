package com.mircroservice.matching_service.application.usecases.matching;

import org.springframework.stereotype.Service;
import org.springframework.dao.DuplicateKeyException;

import com.mircroservice.matching_service.application.service.MatchingWorkflowService;
import com.mircroservice.matching_service.domain.constants.MatchingConstant;
import com.mircroservice.matching_service.domain.entities.MatchingSession;
import com.mircroservice.matching_service.domain.enumerators.MatchingStatus;
import com.mircroservice.matching_service.domain.repositories.MatchingSessionRepository;
import com.mircroservice.matching_service.domain.value_objects.Position;

import lombok.AllArgsConstructor;

@AllArgsConstructor 
@Service
public class MatchingRiderWithDriver {

    private final MatchingSessionRepository sessionRepository;
    private final MatchingWorkflowService workflowService;

    public void execute(Position riderPosition, String tripId) {
        var existing = sessionRepository.findByTripId(tripId);
        if (existing.isPresent()) {
            if (existing.get().getStatus() == MatchingStatus.SEARCHING) {
                workflowService.tryNextDriver(existing.get().getId());
            }
            return;
        }

        MatchingSession session = new MatchingSession(
            tripId,
            riderPosition,
            MatchingConstant.MAX_MATCHING_ATTEMPT
        );

        MatchingSession savedSession;
        try {
            savedSession = sessionRepository.save(session);
        } catch (DuplicateKeyException duplicate) {
            return;
        }

        workflowService.tryNextDriver(savedSession.getId());
    }
}
