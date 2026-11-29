package com.mircroservice.matching_service.infrastructure.scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Instant;

import com.mircroservice.matching_service.application.service.MatchingWorkflowService;
import com.mircroservice.matching_service.domain.repositories.MatchingSessionRepository;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class MatchingSessionWorker {
    private final MatchingSessionRepository sessions;
    private final MatchingWorkflowService workflow;

    @Scheduled(fixedDelay = 1000)
    public void processOldestSearchingSession() {
        sessions.findExpiredSessions(Instant.now()).forEach(workflow::expireSession);
        sessions.findSearchingSessions().stream().findFirst()
                .ifPresent(session -> workflow.tryNextDriver(session.getId()));
    }
}
