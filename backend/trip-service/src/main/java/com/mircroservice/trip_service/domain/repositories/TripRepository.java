package com.mircroservice.trip_service.domain.repositories;

import java.util.List;
import java.util.Optional;

import com.mircroservice.trip_service.domain.entities.Trip;
import com.mircroservice.trip_service.domain.enums.TripStatus;

public interface TripRepository {
    Trip save(Trip trip);
    Optional<Trip> findById(String id);
    List<Trip> findByRiderId(String riderId);
    List<Trip> findByDriverIdAndStatusIn(String driverId, List<TripStatus> statuses);
    Optional<Trip> findActiveByDriverId(String driverId);
    void deleteById(String id);
}