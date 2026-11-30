package com.mircroservice.matching_service.infrastructure.messaging.listener;

import java.util.Map;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;
import com.mircroservice.matching_service.infrastructure.messaging.config.RabbitMQConfiguration;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class TripCompletedListener {
    private final ActiveDriverRepository drivers;

    @RabbitListener(queues = RabbitMQConfiguration.TRIP_COMPLETED_QUEUE)
    public void onTripCompleted(Map<String, Object> event) {
        String driverId = (String) event.get("driverId");
        String tripId = (String) event.get("tripId");
        if (driverId == null || tripId == null) {
            throw new IllegalArgumentException("TripCompleted event must contain driverId and tripId");
        }

        drivers.releaseDriverAfterTrip(driverId, tripId);
    }
}
