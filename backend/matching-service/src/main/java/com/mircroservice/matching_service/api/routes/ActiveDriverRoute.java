package com.mircroservice.matching_service.api.routes;

public class ActiveDriverRoute {
    public static final String BASE = "api/active-drivers";
    public static final String LOCATION = "/{driverId}";
    public static final String START_MATCHING = "/{driverId}/matching";
    public static final String STOP_MATCHING = "/{driverId}/matching/stop";

    public ActiveDriverRoute(){
        
    }
}
