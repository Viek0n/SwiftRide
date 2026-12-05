package com.mircroservice.trip_service.api;

public class TripRoute {
    public static final String BASE = "api/trips";

    public static final String GET = "/{tripId}";
    public static final String MY_HISTORY = "/me/history";
    public static final String MY_OFFERS = "/me/offers";
    public static final String MY_OFFERS_WAIT = "/me/offers/wait";

    public static final String RIDER_ACCEPT = "/{tripId}/rider-accept";
    public static final String RIDER_REJECT = "/{tripId}/rider-reject";
    public static final String DRIVER_ACCEPT = "/{tripId}/driver-accept";
    public static final String DRIVER_REJECT = "/{tripId}/driver-reject";
    
    public static final String MATCH_FOUND = "/{tripId}/offer";
    public static final String MATCH_FAIL = "/{tripId}/failed";
    public static final String DRIVER_CANCEL = "/{tripId}/driver-cancel";
    public static final String RIDER_CANCEL = "/{tripId}/rider-cancel";
    public static final String PICKEDUP = "/{tripId}/pickedup";
    public static final String COMPLETE = "/{tripId}/complete";

    

    public TripRoute(){
        
    }
}
