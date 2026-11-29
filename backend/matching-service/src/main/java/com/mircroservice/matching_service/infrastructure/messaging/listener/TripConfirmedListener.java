package com.mircroservice.matching_service.infrastructure.messaging.listener;

import java.util.Map;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import com.mircroservice.matching_service.application.usecases.matching.MatchingRiderWithDriver;
import com.mircroservice.matching_service.domain.value_objects.Position;

@Component
public class TripConfirmedListener {
    private final MatchingRiderWithDriver matchingUseCase;

    public TripConfirmedListener(
            MatchingRiderWithDriver matchingUseCase) {
        this.matchingUseCase = matchingUseCase;
    }

    @RabbitListener(queues = "matching.trip.confirmed")
    public void onTripConfirmed(Map<String, Object> event) {
        try {
            String tripId = (String) event.get("tripId");
            Object fromValue = event.get("from");
            Position position;
            if (fromValue instanceof Map<?, ?> from) {
                position = new Position(
                        ((Number) from.get("latitude")).doubleValue(),
                        ((Number) from.get("longitude")).doubleValue());
            } else {
                position = new Position(0.0, 0.0);
            }
            matchingUseCase.execute(position, tripId);
        } catch (Exception exception) {
            throw new IllegalStateException("Could not process TripConfirmed event", exception);
        }
    }
}
