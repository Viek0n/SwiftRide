# SwiftRide — Backend and Frontend Integration

## 1. Project Overview

We have an existing SwiftRide project consisting of multiple Spring Boot microservices and frontend applications.

The backend contains:
- `eureka-server`
- `matching-service`
- `trip-service`
- `payment-service`

The frontend contains:
- Rider App
- Driver App

The project uses:
- Java and Spring Boot
- MongoDB Atlas
- RabbitMQ for asynchronous communication between microservices
- Eureka for service discovery
- React for the frontend
- MapLibre for map rendering

**IMPORTANT: Before implementing anything, inspect the entire existing project structure and understand the current architecture.**

All existing API routes are documented in the `api` folder inside each service. Some routes may be missing. Reuse existing routes whenever possible and add new ones only when necessary.

Do not blindly replace existing implementations. Follow the current project architecture, naming conventions, package structure, DTOs, domain models, repositories, and coding style.

---

# 2. General Requirements

1. Make the frontend communicate with the actual backend instead of using mock data.
2. Preserve the existing demo UI and design as much as possible.
3. Reuse existing components and API clients where appropriate.
4. Do not introduce unnecessary microservices or technologies.
5. Use RabbitMQ for asynchronous communication between backend services.
6. Use long polling for frontend updates instead of WebSocket.
7. Use MongoDB atomic updates for concurrency-sensitive state transitions.
8. Make RabbitMQ consumers idempotent because messages may be delivered more than once.
9. Validate authenticated user identity and resource ownership on every relevant API.
10. Handle errors, timeouts, retries, and browser refreshes properly.
11. Do not leave placeholder implementations, fake responses, or hardcoded demo data in the actual application flow.

---

# 3. Backend Architecture

## 3.1 Trip Service

Responsibilities:
- Create and manage trips.
- Calculate and store route and fare information returned by Matching Service.
- Manage trip offers.
- Handle trip state transitions.
- Check expired offers using a scheduler.
- Publish and consume RabbitMQ events.
- Provide long-polling APIs for the Rider and Driver Apps.

The Trip Service already has a scheduler for checking expired offers. Inspect and reuse it rather than creating another unnecessary scheduler.

## 3.2 Matching Service

Responsibilities:
- Find available drivers.
- Reserve drivers using atomic MongoDB updates.
- Manage matching sessions.
- Execute the matching workflow.
- Handle driver acceptance, rejection, and offer expiration events.
- Release drivers when appropriate.

The Matching Service has a scheduler that picks matching sessions with status `SEARCHING`.

Requirements for this scheduler:
- Process the oldest `SEARCHING` session first.
- Only one scheduler execution should process a matching session at a time.
- Prevent multiple scheduler instances from processing the same session.
- Use atomic MongoDB updates or a reliable claim/lease mechanism.
- Do not block the scheduler while waiting for a driver to respond.
- Recover stale sessions or abandoned driver reservations when necessary.

If the application runs multiple Matching Service instances, ensure the single-worker requirement is enforced across instances, not just within one JVM.

## 3.3 Payment Service

Responsibilities:
- Consume trip completion events.
- Create bills.
- Manage payment processing.
- Publish payment success events.
- Provide long-polling APIs for Rider and Driver Apps.

Payment Service is the source of truth for bills and payment statuses.

---

# 4. Trip State Machine

Implement and validate the following trip lifecycle:

`REQUESTED → MATCHING → PICKUP → IN_PROGRESS → COMPLETED → PAID`

Additional failure state:
- `MATCHING_FAILED`

Every state transition must validate the expected previous state.

For example:
- Only `REQUESTED` can transition to `MATCHING`.
- Only `MATCHING` can transition to `PICKUP`.
- Only `PICKUP` can transition to `IN_PROGRESS`.
- Only `IN_PROGRESS` can transition to `COMPLETED`.
- Only `COMPLETED` can transition to `PAID`.

Prevent duplicate API requests or RabbitMQ events from causing invalid transitions.

---

# 5. Complete Business Workflow

## Step 1: Rider Creates a Trip

When the rider selects a destination and requests a trip:

1. Rider App sends the pickup and destination coordinates to Trip Service.
2. Trip Service calls Matching Service to calculate:
   - Route geometry
   - Distance
   - Estimated duration
   - Estimated fare
3. Trip Service stores the trip with status `REQUESTED`.
4. Return the created trip, including route geometry and fare, to Rider App.
5. Rider App displays the route on the existing MapLibre map.
6. Rider can accept or reject the trip request.

### Step 1.1: Rider Rejects

- Delete the `REQUESTED` trip as currently intended.
- Do not publish a matching event.

### Step 1.2: Rider Accepts

- Conditionally update trip status from `REQUESTED` to `MATCHING`.
- Publish a `trip.accepted` RabbitMQ event containing `tripId`.
- Only publish the event if the status transition succeeds.
- Prevent duplicate confirmation requests from publishing duplicate matching events.

---

## Step 2: Matching Service Processes the Trip

Matching Service consumes `trip.accepted`.

1. Find an existing matching session by `tripId`.
2. If one already exists, do not create another.
3. Otherwise, create a matching session with status `SEARCHING`.
4. The scheduler selects the oldest `SEARCHING` session and starts its matching workflow.

### Step 2.1: Matching Fails

Matching fails when:
- `MATCHING_LIVE_DURATION` is exceeded.
- `MAX_MATCHING_ATTEMPT` is reached.

Then:

1. Atomically change matching session status to `FAILED`.
2. Publish `matching.failed` with `tripId`.
3. Trip Service consumes the event.
4. Trip Service changes the trip status to `MATCHING_FAILED`.
5. Rider App detects the new status through long polling and displays a failure screen.

Do not process the same failed session again.

### Step 2.2: Find and Reserve a Driver

Matching workflow:

1. Find the nearest available driver.
2. Attempt to reserve the driver by atomically changing:

   `ONLINE → MATCH_FOUND`

3. If reservation fails, find another driver.
4. If reservation succeeds:
   - Add the driver ID to `excludeDriverIds`.
   - Update the matching session to `WAITING_FOR_DRIVER`.
   - Save the current driver ID and offer ID.
   - Publish `matching.driverfound` containing:
     - `tripId`
     - `offerId`
     - `driverId`

Trip Service consumes `matching.driverfound`:

1. Validate the event.
2. Create a trip offer for the exact driver.
3. Set offer status to `PENDING`.
4. Ensure duplicate events cannot create duplicate offers.

Use a unique offer ID and an appropriate unique database constraint.

### Step 2.2.1: Driver Rejects an Offer

Driver App sends a rejection request.

Trip Service:

1. Verify the authenticated driver owns the offer.
2. Atomically change offer status from `PENDING` to `REJECTED`.
3. Publish `offer.rejected` containing:
   - `tripId`
   - `offerId`
   - `driverId`

Matching Service consumes the event:

1. Validate that it refers to the current offer.
2. Release the driver by changing `MATCH_FOUND → ONLINE`.
3. Atomically transition matching session from `WAITING_FOR_DRIVER → SEARCHING`.
4. Increment the attempt counter.
5. Allow the scheduler to process the session again.

### Step 2.2.2: Offer Expires

Trip Service's existing expiration scheduler:

1. Find expired offers with status `PENDING`.
2. Atomically change them to `EXPIRED`.
3. Publish `offer.expired` containing:
   - `tripId`
   - `offerId`
   - `driverId`

Matching Service consumes the event:

1. Validate the exact offer ID.
2. Release the driver.
3. Atomically change the matching session from `WAITING_FOR_DRIVER` to `SEARCHING`.
4. Increment the attempt counter.
5. Allow the scheduler to retry matching.

**Important concurrency requirement:**

Driver acceptance, rejection, and expiration may happen at nearly the same time.

Use conditional MongoDB updates so that only one transition succeeds.

For example, expiration must only update an offer when:

- Offer ID matches.
- Status is `PENDING`.
- Expiration time has passed.

If the offer is already accepted, expiration must not modify it.

Only publish the corresponding event if the database transition actually succeeds.

### Step 2.2.3: Driver Accepts an Offer

Trip Service:

1. Verify that the authenticated driver owns the exact pending offer.
2. Atomically change offer status from `PENDING` to `ACCEPTED`.
3. Change trip status from `MATCHING` to `PICKUP`.
4. Publish `offer.accepted` containing:
   - `tripId`
   - `offerId`
   - `driverId`

Matching Service consumes `offer.accepted`:

1. Verify the event corresponds to the current offer.
2. Change matching session from `WAITING_FOR_DRIVER` to `MATCHED`.
3. Change driver active stage from `MATCH_FOUND` to `IN_MATCH`.

Prevent duplicate acceptance events from changing driver state incorrectly.

---

## Step 3: Driver Picks Up the Rider

When the driver presses the Picked Up button:

1. Driver App calls the appropriate Trip Service API.
2. Trip Service validates that the driver is assigned to the trip.
3. Trip Service changes trip status:

   `PICKUP → IN_PROGRESS`

4. Rider App detects the status change through long polling.
5. Rider App updates the screen to the active trip/tracking screen.

Do not allow another driver or an unrelated user to update the trip.

---

## Step 4: Driver Completes the Trip

When the driver presses Complete:

1. Driver App calls the Trip Service completion API.
2. Trip Service verifies the authenticated driver is assigned to the trip.
3. Trip Service changes status:

   `IN_PROGRESS → COMPLETED`

4. Trip Service publishes `trip.completed` containing `tripId`.
5. Payment Service consumes the event.
6. Payment Service calculates and creates a bill.
7. The bill starts with status `PENDING`.

Ensure only one bill can exist for a trip. Add a unique index on `tripId`.

### Step 4.1: Rider Pays Successfully

1. Rider App displays the bill and allows payment.
2. Payment Service processes payment.
3. After successful payment, Payment Service changes bill status to `SUCCEEDED`.
4. Payment Service publishes `pay.done` containing:
   - `tripId`
   - `paymentId`
   - `status: SUCCEEDED`
5. Trip Service consumes `pay.done`.
6. Trip Service validates the payment event and changes trip status:

   `COMPLETED → PAID`

Payment failure must not mark the trip as `PAID`.

---

# 6. Long Polling Requirements

Do not use WebSocket or Server-Sent Events. Use HTTP long polling.

Long-polling requests should:
- Wait for a relevant state change.
- Have a configurable timeout, approximately 25 seconds.
- Return `204 No Content` if nothing changes.
- Return the updated resource when a change occurs.
- Be safe to retry.
- Support cancellation when the user leaves the screen.
- Authenticate and verify resource ownership.
- Avoid excessive database polling.
- Handle browser refresh and reconnection.

## 6.1 Driver: Wait for an Offer

Driver App should wait for a pending offer assigned to the exact authenticated driver ID.

Requirements:
- Only return offers belonging to the requesting driver.
- Only return offers with status `PENDING`.
- Do not return another driver's offers.
- Return the offer ID, trip ID, expiration time, pickup information, and any necessary trip information.
- After receiving an offer, stop waiting and display the offer screen.
- After responding to the offer, resume waiting if the driver remains eligible.

The driver should only wait for offers while in the appropriate matching/online workflow.

## 6.2 Driver: Wait for Payment Completion

After the trip is completed, the Driver App should long poll for the payment result of the exact `tripId`.

Requirements:
- Verify that the authenticated driver is assigned to the trip.
- Wait until payment status becomes `SUCCEEDED`.
- Return the payment/earnings summary needed for the driver's completion screen.
- Do not expose the rider's sensitive payment details.

## 6.3 Rider: Wait for Trip Status

Rider App should long poll for the exact `tripId`.

Requirements:
- Verify that the authenticated rider owns the trip.
- Return updated trip information when the status changes.
- Support all relevant trip statuses.
- When status becomes `COMPLETED`, show a "Preparing bill..." screen and begin waiting for the bill.

## 6.4 Rider: Wait for Bill Creation

Rider App should long poll for a bill associated with the exact:
- `tripId`
- Authenticated `userId`

Requirements:
- Return the bill when it exists with status `PENDING`.
- Verify bill ownership.
- Return the information needed to display the payment screen.
- Do not return another rider's bill.

The Rider App should not assume the bill exists immediately after trip completion because RabbitMQ processing is asynchronous.

---

# 7. Frontend Requirements

Inspect both existing frontend applications and preserve the current UI design.

## 7.1 Rider App

Implement the following:

1. Display the existing MapLibre map.
2. Allow the rider to select pickup and destination locations.
3. Call the existing backend API to create a trip.
4. Draw the actual route returned by Trip Service on the map.
5. Display route distance, duration, and estimated fare.
6. Allow rider to accept or reject the trip.
7. After acceptance, long poll trip status.
8. Display a finding-driver screen while status is `MATCHING`.
9. Display driver information and trip tracking when a driver is found.
10. Update the screen when trip status becomes `IN_PROGRESS`.
11. When status becomes `COMPLETED`, show "Preparing bill...".
12. Long poll Payment Service until the bill becomes available with status `PENDING`.
13. Display the payment screen.
14. After payment succeeds, reflect the updated payment/trip status.
15. Support trip history using the authenticated rider's own trips only.

The screen should be derived from the latest backend trip state rather than manually maintained in multiple unrelated state variables.

## 7.2 Driver App

Implement the following:

1. Preserve the existing driver map and demo design.
2. Display the driver's current location.
3. Allow the driver to go online and enter the matching workflow.
4. Long poll for pending offers assigned to the authenticated driver.
5. Display offer details, pickup information, and expiration countdown.
6. Allow the driver to accept or reject an offer.
7. After acceptance, show the trip and rider location.
8. Provide a Picked Up action.
9. Provide a Complete Trip action.
10. After completion, show an appropriate waiting/completion screen.
11. Long poll Payment Service until payment status becomes `SUCCEEDED`.
12. Display the driver's completion/earnings summary.

Do not allow drivers to modify trips that are not assigned to them.

---

# 8. MapLibre Route Rendering

The current frontend demo can display map positions but cannot yet draw the route returned by the backend.

Implement this using the existing route response.

Requirements:

- Use the route geometry returned by Trip Service.
- Use GeoJSON `LineString` as the route source.
- Draw the route using MapLibre's GeoJSON source and line layer.
- Ensure coordinate order is `[longitude, latitude]`.
- Fit the map bounds to show the entire route.
- Display pickup and destination markers.
- Update or remove the previous route when the selected trip changes.
- Handle missing or invalid route geometry gracefully.

Do not calculate an independent route in the frontend when the backend already provides one.

---

# 9. Concurrency, Idempotency, and Reliability

This section is particularly important.

Inspect the existing implementation and address the following:

1. Duplicate `trip.accepted` events must not create multiple matching sessions.
2. Duplicate `matching.driverfound` events must not create multiple offers.
3. Duplicate rejection or expiration events must not release a driver multiple times or modify a newer offer.
4. Acceptance and expiration must not both succeed for the same offer.
5. Two matching scheduler executions must not claim the same session.
6. A driver must not be reserved by two matching sessions simultaneously.
7. A duplicate `trip.completed` event must not create multiple bills.
8. A duplicate `pay.done` event must not cause invalid trip transitions.
9. Old events must not affect newer offers.
10. Failed or interrupted workflows must have a recovery mechanism.

Use:
- Atomic MongoDB updates.
- Unique indexes where appropriate.
- Expected-state conditional updates.
- Idempotent RabbitMQ consumers.
- Appropriate message acknowledgment, retry, and dead-letter queue handling.

If an operation updates MongoDB and then publishes an event, consider the possibility of a crash between these operations. Implement a reliable event publishing mechanism where necessary. Do not assume a database transaction automatically includes RabbitMQ publishing.

---

# 10. API and Documentation

Inspect every `api` folder in every backend service.

Before adding routes:
1. Identify existing endpoints.
2. Identify missing endpoints.
3. Reuse existing endpoints if they already satisfy the requirements.
4. Add missing routes only when necessary.
5. Update API documentation to reflect any new or changed endpoints.

Keep REST responsibilities clear:
- REST commands perform actions.
- Long polling retrieves asynchronous state changes.
- RabbitMQ communicates between backend services.

Use appropriate HTTP status codes and consistent response DTOs.

---

# 11. Implementation Process

Follow these phases rather than attempting an uncontrolled rewrite.

### Phase 1: Repository inspection
- Inspect all backend services.
- Inspect all API folders.
- Inspect all frontend applications.
- Understand existing entities, DTOs, enums, repositories, RabbitMQ configuration, schedulers, and API clients.
- Identify what already works and what is missing.

### Phase 2: Backend domain and workflow
- Verify trip state transitions.
- Verify matching session state transitions.
- Verify offer state transitions.
- Implement missing atomic updates.
- Implement scheduler concurrency protection.
- Implement event idempotency.

### Phase 3: RabbitMQ integration
- Verify exchanges, queues, and routing keys.
- Implement missing event publishers and consumers.
- Verify event payload consistency.
- Handle duplicate delivery and failure recovery.

### Phase 4: Long polling
- Implement the required long-polling endpoints.
- Implement timeout and retry behavior.
- Implement authentication and ownership checks.
- Test multiple clients waiting for the same trip.
- Test cancellation and reconnection.

### Phase 5: Rider App integration
- Connect trip creation and confirmation.
- Render backend route geometry on MapLibre.
- Implement trip-status long polling.
- Implement bill long polling and payment screen.

### Phase 6: Driver App integration
- Connect online/matching workflow.
- Implement offer long polling.
- Implement accept/reject actions.
- Connect pickup and completion actions.
- Implement payment-result long polling.

### Phase 7: Testing
Test the entire workflow from trip creation to payment completion.

Include:
- Successful trip.
- Rider rejection.
- No available drivers.
- Maximum matching attempts.
- Matching timeout.
- Driver rejection.
- Offer expiration.
- Driver acceptance.
- Acceptance vs expiration race.
- Duplicate RabbitMQ events.
- Scheduler concurrency.
- Payment creation delay.
- Payment failure.
- Duplicate payment events.
- Browser refresh during matching.
- Browser refresh during an active trip.
- Long-poll timeout and reconnection.
- Unauthorized access to another user's trip, offer, or bill.

---

# 12. Final Requirements

Do not stop after implementing isolated APIs.

The goal is to make the existing SwiftRide frontend and backend work together through the complete trip lifecycle:

`CREATE TRIP → CONFIRM → MATCH DRIVER → ACCEPT OFFER → PICKUP → IN PROGRESS → COMPLETE → CREATE BILL → PAY → PAID`

At the end:

1. Summarize what was already implemented.
2. Summarize what you changed.
3. List newly added or modified API routes.
4. List RabbitMQ events and their payloads.
5. List database indexes and atomic updates added.
6. Explain the scheduler and long-polling implementation.
7. Report tests performed and their results.
8. Identify any remaining issues or limitations.

Do not claim something is implemented or tested if it was not actually completed and verified.