- All API route have been provided in the api folder in each service(there can be missing route, add if needed)
- The frontend demo have a map that can show position but still cant draw route get from backend.
Backend:
- trip-service have a scheduler for checking expired offer.
- matching-service have a scheduler to pick a matchingSession that is SEARCHING to run(priority the oldest session) (only 1 scheduler working at the same time)
Frontend:
- The driver will be using long polling to ask for an offer with the exact driverID and is PENDING while in MATCHING state. Driver will also use long polling after trip completion for the bill of a exact tripId with SUCCEEDED status(for completion screen).
- The rider will also use long polling to watch the trip state with the exact tripId and if trip state is COMPLETED it will change show "Preparing bill" and long polling for a bill with exact tripId, userId and is PENDING.
Flow:
1. The user create trip after selecte destination and then trip is created as REQUESTED state and call matching service for fare and route
1.1. reject case : the REQUESTED trip is deleted
1.2. accpect case: the trip change to MATCHING and publish a trip.accepted event to rabbitMQ with tripID

2. Matching-service consume the trip.accepted event then create a matchingSession in SEARCHING state and start matchingWorkflow
2.1. matching exceed MATCHING_LIVE_DURATION / reach MAX_MATCHING_ATTEMPT case: mark the matchingSession as FAILED and publish a matching.failed event to rabbitMQ with tripID -> trip-service consume the event and start marking the trip as MATCHINGFAILED
2.2. found an active driver: matchingWorkflow then tryReserveDriver(change active-driver activeStage to MATCH_FOUND with Atomic update of MongoDB) if fail then retry to find another driver, if success then add the driver to the excludeDriverIds, update matchingSession to WAITING_FOR_DRIVER and publish a matching.driverfound to rabbitMQ with driverId and tripId -> trip-service consume the event and create a tripOffer for that driver and mark it as PENDING.
2.2.1. driver-reject case: mark offer as REJECTED and publish a offer.rejected rabbitMQ event with tripId -> matching-service consume offer.rejected event to release the driver(change activeStage to ONLINE), mark matchingSession as SEARCHING and increase attempt(with Atomic update of MongoDB).
2.2.2. expire case: mark offer as EXPIRED and publish a offer.expired rabbitMQ event with tripId -> matching-service consume offer.expired event to release the driver(change activeStage to ONLINE), mark matchingSession as SEARCHING and increased attempt(with Atomic update of MongoDB)..
2.2.3. driver-accept case: mark offer as ACCEPTED, change the trip status to PICKUP and publish a offer.accepted event with driverId -> matching-service consume offer.accepted event, change matchingSession to MATCHED and change the active-driver to IN_MATCH

3. if the driver press pickedUp the rider then change trip state to IN_PROGRESS

4. if the driver complete then change trip state to COMPLETED and publish a trip.completed event to rabbitMQ -> payment-service consume the trip.completed event then create a bill with status PENDING.
4.1. if payment is success then publish a pay.done to rabbitMQ -> trip-service consume the pay.done event to change trip to PAID