package com.mircroservice.trip_service.infrastructure.services;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.mircroservice.trip_service.api.security.AuthenticatedUser;
import com.mircroservice.trip_service.application.dto.TripCreateRequest;
import com.mircroservice.trip_service.domain.entities.Trip;
import com.mircroservice.trip_service.domain.repositories.OutboxRepository;
import com.mircroservice.trip_service.domain.repositories.TripRepository;
import com.mircroservice.trip_service.domain.enums.TripStatus;
import com.mircroservice.trip_service.domain.value_objects.TripRoute;
import com.mircroservice.trip_service.infrastructure.clients.MatchingServiceClient;
import com.mircroservice.trip_service.infrastructure.documents.OutboxDocument;

@Service
public class TripService {
    private static final long LONG_POLL_TIMEOUT_MILLIS = 25_000L;
    private static final long LONG_POLL_INTERVAL_MILLIS = 500L;
    private final TripRepository tripRepository;
    private final MatchingServiceClient matchingService;
    private final OutboxRepository outboxRepository;

    public TripService(TripRepository tripRepository, MatchingServiceClient matchingService, OutboxRepository outboxRepository) {
        this.tripRepository = tripRepository;
        this.matchingService = matchingService;
        this.outboxRepository = outboxRepository;
    }

    public Trip createTrip(TripCreateRequest request) {
        var routeResponse = matchingService.getRoute(request.from(), request.to());
        var fareResponse = matchingService.calculateFare(request.from(), request.to());
        String riderId = AuthenticatedUser.getUserId();
        
        var route = new TripRoute(
            routeResponse.distanceMeters(),
            routeResponse.durationSeconds(),
            new TripRoute.Geometry(
                routeResponse.geometry().type(),
                routeResponse.geometry().coordinates()
            )
        );
        var trip = new Trip(
            new ObjectId().toHexString(),
            request.from(),
            request.to(),
            riderId,
            route,
            fareResponse.totalFare(),
            Instant.now()
        );
        return tripRepository.save(trip);
    }

    public Trip getTrip(String tripId) {
        return tripRepository.findById(tripId)
            .orElseThrow(() -> new TripNotFoundException(tripId));
    }

    public Optional<Trip> getActiveTripForCurrentDriver() {
        return tripRepository.findActiveByDriverId(AuthenticatedUser.getUserId());
    }

    public List<Trip> getTripHistoryForDriver(String driverId) {
        return tripRepository.findByDriverIdAndStatusIn(
                driverId, List.of(TripStatus.COMPLETE, TripStatus.PAID));
    }

    public Trip getTripForCurrentUser(String tripId) {
        Trip trip = getTrip(tripId);
        String userId = AuthenticatedUser.getUserId();
        if (!userId.equals(trip.getRiderId()) && !userId.equals(trip.getDriverId())) {
            throw new org.springframework.security.access.AccessDeniedException("User does not own this trip");
        }
        return trip;
    }

    public Trip waitForTripChange(String tripId, String previousStatus) {
        return waitForChange(() -> getTripForCurrentUser(tripId),
                trip -> previousStatus == null || !previousStatus.equals(trip.getStatus().name()));
    }

    private Trip waitForChange(Supplier<Trip> loader, java.util.function.Predicate<Trip> changed) {
        long deadline = System.currentTimeMillis() + LONG_POLL_TIMEOUT_MILLIS;
        Trip current;
        do {
            current = loader.get();
            if (changed.test(current)) return current;
            try {
                Thread.sleep(LONG_POLL_INTERVAL_MILLIS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return current;
            }
        } while (System.currentTimeMillis() < deadline);
        return null;
    }

    public List<Trip> getTripsForRider() {
        return tripRepository.findByRiderId(AuthenticatedUser.getUserId());
    }

    public void rejectTrip(String tripId) {
        Trip trip = getTrip(tripId);
        String riderId = AuthenticatedUser.getUserId();
        if (!riderId.equals(trip.getRiderId())) {
            throw new IllegalArgumentException("Rider does not own this trip");
        }
        if (trip.getStatus() != TripStatus.REQUESTED) {
            throw new IllegalStateException("Trip is no longer requested");
        }
        tripRepository.deleteById(tripId);
    }

    public Trip assignDriver(String tripId, String driverId) {
        driverId = resolveDriverId(driverId);
        var trip = getTrip(tripId);
        trip.requireMatchingDriver(driverId);
        matchingService.accept(tripId, driverId);
        matchingService.confirm(tripId, driverId);
        trip.assignDriver(driverId);
        return tripRepository.save(trip);
    }

    @Transactional
    public Trip confirmTrip(String tripId) {

    Trip trip = tripRepository.findById(tripId)
            .orElseThrow(() ->
                    new IllegalArgumentException("Trip not found")
            );

    if (!AuthenticatedUser.getUserId().equals(trip.getRiderId())) {
        throw new org.springframework.security.access.AccessDeniedException("Rider does not own this trip");
    }

    if (trip.getStatus() == TripStatus.MATCHING) return trip;

    trip.startMatching();

    Trip savedTrip = tripRepository.save(trip);

    Map<String, Object> payload = Map.of(
            "eventId", UUID.randomUUID().toString(),
            "tripId", savedTrip.getId(),
            "price", savedTrip.getPrice(),
            "distance", savedTrip.getDistance(),
            "from", savedTrip.getFrom(),
            "to", savedTrip.getTo(),
            "occurredAt", Instant.now().toString()
    );

    OutboxDocument event = OutboxDocument.builder()
            .id(UUID.randomUUID().toString())
            .aggregateType("Trip")
            .aggregateId(savedTrip.getId())
            .eventType("TripConfirmed")
            .payload(payload)
            .status("PENDING")
            .createdAt(Instant.now())
            .retryCount(0)
            .build();

    outboxRepository.save(event);

    return savedTrip;
}

    public Trip rejectDriver(String tripId, String driverId) {
        driverId = resolveDriverId(driverId);
        var trip = getTrip(tripId);
        trip.requireMatchingDriver(driverId);
        matchingService.decline(tripId, driverId);

        Optional<MatchingServiceClient.MatchResult> nextMatch = matchingService.match(
            trip.getId(),
            trip.getRiderId(),
            trip.getFrom()
        );
        if (nextMatch.isEmpty()) {
            trip.markMatchingFailed();
        } else {
            trip.updateMatchingDriver(nextMatch.get().driverId());
        }
        return tripRepository.save(trip);
    }

    public Trip completeTrip(String tripId, String driverId) {
        driverId = resolveDriverId(driverId);
        var trip = getTrip(tripId);
        if (trip.getStatus() == TripStatus.COMPLETE || trip.getStatus() == TripStatus.PAID) return trip;
        trip.complete(driverId);
        Trip savedTrip = tripRepository.save(trip);

        Map<String, Object> payload = Map.of(
                "eventId", UUID.randomUUID().toString(),
                "tripId", savedTrip.getId(),
                "riderId", savedTrip.getRiderId(),
                "driverId", savedTrip.getDriverId(),
                "amount", savedTrip.getPrice().longValue(),
                "currency", "VND",
                "quoteId", "",
                "occurredAt", Instant.now().toString()
        );
        outboxRepository.save(OutboxDocument.builder()
                .id(UUID.randomUUID().toString())
                .aggregateType("Trip")
                .aggregateId(savedTrip.getId())
                .eventType("TripCompleted")
                .payload(payload)
                .status("PENDING")
                .createdAt(Instant.now())
                .retryCount(0)
                .build());
        return savedTrip;
    }

    public Trip pickedUp(String tripId, String driverId) {
        driverId = resolveDriverId(driverId);
        Trip trip = getTrip(tripId);
        if (trip.getStatus() == TripStatus.INPROGRESS && driverId.equals(trip.getDriverId())) return trip;
        trip.pickedUp(driverId);
        return tripRepository.save(trip);
    }

    public Trip cancelTrip(String tripId) {
        var trip = getTrip(tripId);
        String actor = AuthenticatedUser.getUserId();
        if (!actor.equals(trip.getRiderId()) && !actor.equals(trip.getDriverId())) {
            throw new org.springframework.security.access.AccessDeniedException("User is not assigned to this trip");
        }
        if (trip.getStatus() == TripStatus.MATCHING && trip.getDriverId() != null) {
            matchingService.decline(tripId, trip.getDriverId());
        }
        trip.cancel();
        return tripRepository.save(trip);
    }

    public Trip cancelTripByRider(String tripId) {
        var trip = getTrip(tripId);
        String riderId = AuthenticatedUser.getUserId();
        if (!riderId.equals(trip.getRiderId())) {
            throw new org.springframework.security.access.AccessDeniedException("Rider does not own this trip");
        }
        if (trip.getStatus() == TripStatus.CANCELLED) {
            return trip;
        }
        if (trip.getStatus() == TripStatus.MATCHING && trip.getDriverId() != null) {
            matchingService.decline(tripId, trip.getDriverId());
        }
        trip.cancel();
        return tripRepository.save(trip);
    }

    public Trip cancelTripByDriver(String tripId) {
        var trip = getTrip(tripId);
        String driverId = AuthenticatedUser.getUserId();
        if (!driverId.equals(trip.getDriverId())) {
            throw new org.springframework.security.access.AccessDeniedException("Driver is not assigned to this trip");
        }
        if (trip.getStatus() == TripStatus.CANCELLED) {
            return trip;
        }
        trip.cancel();
        return tripRepository.save(trip);
    }

    public Trip markMatchingFailed(String tripId) {
        var trip = getTrip(tripId);
        trip.markMatchingFailed();
        return tripRepository.save(trip);
    }

    public Trip markPaid(String tripId) {
        Trip trip = getTrip(tripId);
        trip.markPaid();
        return tripRepository.save(trip);
    }

    private String resolveDriverId(String requestedDriverId) {
        try {
            String authenticated = AuthenticatedUser.getUserId();
            if (requestedDriverId != null && !authenticated.equals(requestedDriverId)) {
                throw new org.springframework.security.access.AccessDeniedException("Driver identity does not match token");
            }
            return authenticated;
        } catch (IllegalStateException ignored) {
            return requestedDriverId;
        }
    }
}
