package com.mircroservice.trip_service.domain.entities;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.time.Instant;

import org.junit.jupiter.api.Test;

import com.mircroservice.trip_service.domain.enums.TripStatus;
import com.mircroservice.trip_service.domain.value_objects.Position;
import com.mircroservice.trip_service.domain.value_objects.TripRoute;

class TripTest {
    @Test
    void ignoresLateMatchingFailureAfterTripIsCancelled() {
        Trip trip = new Trip(
                "trip-1",
                new Position(10.0, 106.0),
                new Position(10.1, 106.1),
                "rider-1",
                new TripRoute(1_000, 120, null),
                BigDecimal.valueOf(25_000),
                Instant.now());
        trip.startMatching("driver-1");
        trip.cancel();

        trip.markMatchingFailed();

        assertEquals(TripStatus.CANCELLED, trip.getStatus());
        assertNull(trip.getDriverId());
    }
}
