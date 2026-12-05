package com.mircroservice.trip_service.infrastructure.services;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.mircroservice.trip_service.domain.entities.Trip;
import com.mircroservice.trip_service.domain.enums.TripStatus;
import com.mircroservice.trip_service.domain.repositories.OutboxRepository;
import com.mircroservice.trip_service.domain.repositories.TripRepository;
import com.mircroservice.trip_service.infrastructure.clients.MatchingServiceClient;

class TripHistoryServiceTests {
    @Test
    void loadsCompletedAndPaidTripsForTheRequestedDriver() {
        TripRepository trips = mock(TripRepository.class);
        TripService service = new TripService(
                trips,
                mock(MatchingServiceClient.class),
                mock(OutboxRepository.class));
        List<Trip> history = List.of(mock(Trip.class), mock(Trip.class));
        List<TripStatus> historyStatuses = List.of(TripStatus.COMPLETE, TripStatus.PAID);
        when(trips.findByDriverIdAndStatusIn("driver-1", historyStatuses)).thenReturn(history);

        assertSame(history, service.getTripHistoryForDriver("driver-1"));

        verify(trips).findByDriverIdAndStatusIn("driver-1", historyStatuses);
    }
}
