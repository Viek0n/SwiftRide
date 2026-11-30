package com.mircroservice.matching_service.infrastructure.messaging.listener;

import static org.mockito.Mockito.verify;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;

@ExtendWith(MockitoExtension.class)
class TripCompletedListenerTest {
    @Mock
    private ActiveDriverRepository drivers;

    @InjectMocks
    private TripCompletedListener listener;

    @Test
    void releasesDriverReservedForCompletedTrip() {
        listener.onTripCompleted(Map.of("driverId", "driver-1", "tripId", "trip-1"));

        verify(drivers).releaseDriverAfterTrip("driver-1", "trip-1");
    }
}
