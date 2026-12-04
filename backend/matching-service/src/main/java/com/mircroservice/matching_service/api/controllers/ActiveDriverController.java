package com.mircroservice.matching_service.api.controllers;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.mircroservice.matching_service.api.routes.ActiveDriverRoute;
import com.mircroservice.matching_service.api.security.AuthenticatedUser;
import com.mircroservice.matching_service.application.usecases.matching.FindActiveDriverUseCase;
import com.mircroservice.matching_service.application.usecases.matching.DriverLocationUpdateUseCase;
import com.mircroservice.matching_service.application.usecases.matching.DriverStartMatchingUseCase;
import com.mircroservice.matching_service.application.usecases.matching.DriverStopMatchingUseCase;
import com.mircroservice.matching_service.domain.entities.ActiveDriver;
import com.mircroservice.matching_service.domain.value_objects.Position;

import lombok.AllArgsConstructor;

@RestController  
@AllArgsConstructor 
@RequestMapping(ActiveDriverRoute.BASE)
public class ActiveDriverController {
    private final FindActiveDriverUseCase findActiveDriver;
    private final DriverLocationUpdateUseCase locationUpdate;
    private final DriverStartMatchingUseCase startMatching;
    private final DriverStopMatchingUseCase stopMatching;

    @GetMapping(ActiveDriverRoute.LOCATION)
    public ResponseEntity<ActiveDriver> getActiveDriver() {
        return ResponseEntity.of(findActiveDriver.execute(AuthenticatedUser.getUserId()));
    }

    @PutMapping(ActiveDriverRoute.LOCATION)
    public ResponseEntity<ActiveDriver> updateLocation(
        @RequestBody Position position
    ) {
        return ResponseEntity.ok(locationUpdate.execute(AuthenticatedUser.getUserId(), position));
    }

    @PutMapping(ActiveDriverRoute.START_MATCHING)
    public ResponseEntity<Boolean> startMatching() {
        return ResponseEntity.ok(startMatching.execute(AuthenticatedUser.getUserId()));
    }

    @PutMapping(ActiveDriverRoute.STOP_MATCHING)
    public ResponseEntity<Boolean> stopMatching() {
        return ResponseEntity.ok(stopMatching.execute(AuthenticatedUser.getUserId()));
    }

}
