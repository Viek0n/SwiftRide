package com.mircroservice.matching_service.infrastructure.messaging.publisher;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.mircroservice.matching_service.domain.repositories.MatchingOutboxRepository;
import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingOutboxDocument;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@RequiredArgsConstructor
@Slf4j
public class MatchingOutboxPublisher {
    private final MatchingOutboxRepository outboxRepository;
    private final RabbitTemplate rabbitTemplate;

    @Scheduled(fixedDelay = 1000)
    public void publishPendingEvents() {
        List<MatchingOutboxDocument> events =
                outboxRepository.findTop100ByStatusOrderByCreatedAtAsc("PENDING");

        for (MatchingOutboxDocument event : events) {
            try {
                log.info(
                        "Publishing matching outbox event: eventType={}, aggregateId={}, outboxId={}, status={}",
                        event.getEventType(),
                        event.getAggregateId(),
                        event.getId(),
                        event.getStatus());
                publish(event);
            } catch (Exception exception) {
                log.error(
                        "Failed to publish matching outbox event: eventType={}, aggregateId={}, outboxId={}",
                        event.getEventType(),
                        event.getAggregateId(),
                        event.getId(),
                        exception);
                event.setRetryCount(event.getRetryCount() == null
                        ? 1
                        : event.getRetryCount() + 1);
                outboxRepository.save(event);
            }
        }
    }

    private void publish(MatchingOutboxDocument event) throws Exception {
        CorrelationData correlation = new CorrelationData(UUID.randomUUID().toString());

        rabbitTemplate.convertAndSend(
                "matching.exchange",
                getRoutingKey(event.getEventType()),
                event.getPayload(),
                correlation);

        CorrelationData.Confirm confirm = correlation.getFuture()
                .get(10, TimeUnit.SECONDS);
        if (!confirm.isAck()) {
            throw new IllegalStateException("RabbitMQ did not confirm message: " + confirm.getReason());
        }

        event.setStatus("PUBLISHED");
        event.setPublishedAt(Instant.now());
        outboxRepository.save(event);
        log.info(
                "Published matching outbox event: eventType={}, aggregateId={}, outboxId={}",
                event.getEventType(),
                event.getAggregateId(),
                event.getId());
    }

    private String getRoutingKey(String eventType) {
        return switch (eventType) {
            case "DriverFound" -> "matching.driverfound";
            case "MatchingFailed" -> "matching.failed";
            default -> throw new IllegalArgumentException("Unknown event type: " + eventType);
        };
    }
}
