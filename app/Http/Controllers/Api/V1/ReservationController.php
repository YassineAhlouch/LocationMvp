<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Reservations\ActivateReservationAction;
use App\Actions\Reservations\CancelReservationAction;
use App\Actions\Reservations\CompleteReservationAction;
use App\Actions\Reservations\ConfirmReservationAction;
use App\Actions\Reservations\CreateReservationAction;
use App\Actions\Reservations\ExtendReservationAction;
use App\Actions\Reservations\NoShowReservationAction;
use App\Actions\Reservations\UpdateReservationAction;
use App\Exceptions\PermissionDeniedException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Reservations\ActivateReservationRequest;
use App\Http\Requests\Reservations\AvailabilityCheckRequest;
use App\Http\Requests\Reservations\CalendarReservationRequest;
use App\Http\Requests\Reservations\CancelReservationRequest;
use App\Http\Requests\Reservations\CarAvailabilityRequest;
use App\Http\Requests\Reservations\ClientAvailabilityRequest;
use App\Http\Requests\Reservations\CompleteReservationRequest;
use App\Http\Requests\Reservations\ConfirmReservationRequest;
use App\Http\Requests\Reservations\ExtendReservationRequest;
use App\Http\Requests\Reservations\IndexReservationRequest;
use App\Http\Requests\Reservations\NoShowReservationRequest;
use App\Http\Requests\Reservations\StoreReservationRequest;
use App\Http\Requests\Reservations\UpdateReservationRequest;
use App\Http\Resources\AgencyResource;
use App\Http\Resources\ClientResource;
use App\Http\Resources\PaymentResource;
use App\Http\Resources\ReservationCalendarResource;
use App\Http\Resources\ReservationChangeResource;
use App\Http\Resources\ReservationResource;
use App\Models\Car;
use App\Models\Reservation;
use App\Services\Reservations\AvailabilityService;
use App\Services\Reservations\ReservationContractService;
use App\Services\Reservations\ReservationQueryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Thin HTTP layer: one method per use-case, actions injected per call.
 * All business rules live in the action layer; this class only translates
 * HTTP ↔ domain.
 */
class ReservationController extends Controller
{
    public function __construct(
        private readonly ReservationQueryService $queries,
        private readonly AvailabilityService $availability,
        private readonly ReservationContractService $contracts,
    ) {}

    public function index(IndexReservationRequest $request): AnonymousResourceCollection
    {
        return ReservationResource::collection($this->queries->paginate($request->validated()));
    }

    /**
     * Calendar feed: every reservation whose rental window overlaps the
     * optional [from, to] bounds. The full record is fetched lazily when an
     * event is opened for editing, so only a small projection ships here.
     */
    public function calendar(CalendarReservationRequest $request): AnonymousResourceCollection
    {
        return ReservationCalendarResource::collection($this->queries->calendar($request->validated()));
    }

    /**
     * Availability probe for the booking form: is this car free in the window?
     */
    public function availability(AvailabilityCheckRequest $request): JsonResponse
    {
        $car = Car::query()->findOrFail($request->validated('car_id'));

        $conflicts = $this->availability->conflicts(
            $car,
            Carbon::parse($request->validated('pickup_datetime')),
            Carbon::parse($request->validated('expected_return_datetime')),
        );

        return response()->json([
            'available' => $conflicts->isEmpty(),
            'conflicts' => $this->availability->present($conflicts),
        ]);
    }

    /**
     * Bulk availability probe for the booking form: which cars are already
     * held for the requested window. Same override rule as the single-car
     * probe (half-open windows, blocking statuses only), but one round-trip
     * for the whole fleet instead of one request per car.
     */
    public function carAvailability(CarAvailabilityRequest $request): JsonResponse
    {
        $conflicts = $this->availability->conflictsByCar(
            Carbon::parse($request->validated('pickup_datetime')),
            Carbon::parse($request->validated('expected_return_datetime')),
            $request->validated('except_reservation_id'),
        );

        return response()->json([
            'unavailable_car_ids' => $conflicts->keys()->map(fn ($carId) => (int) $carId)->values(),
            'conflicts' => $conflicts
                ->map(fn (Collection $reservations) => $this->availability->present($reservations))
                ->all(),
        ]);
    }

    /**
     * Advisory probe for the booking form: does this client already have a
     * reservation overlapping the requested window? The result is a warning
     * only — the reservation engine deliberately does not reject it.
     */
    public function clientAvailability(ClientAvailabilityRequest $request): JsonResponse
    {
        $clientIds = collect([
            $request->validated('client_id'),
            $request->validated('secondary_client_id'),
        ])->filter()->unique()->values()->all();

        $conflicts = $this->availability->clientConflicts(
            $clientIds,
            Carbon::parse($request->validated('pickup_datetime')),
            Carbon::parse($request->validated('expected_return_datetime')),
            $request->validated('except_reservation_id'),
        );

        return response()->json([
            'has_conflicts' => $conflicts->isNotEmpty(),
            'conflicts' => $this->availability->present($conflicts),
        ]);
    }

    public function store(StoreReservationRequest $request, CreateReservationAction $action): JsonResponse
    {
        // An initial payment is a ledger write: accept it only when the same
        // permission the dedicated payments endpoint enforces is granted.
        if (($request->has('payment') || $request->has('payments'))
            && ! $request->user()->hasPermission('payments.create')) {
            throw new PermissionDeniedException('payments.create');
        }

        $reservation = $action->handle($request->validated(), $request->user());

        return (new ReservationResource($reservation))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Reservation $reservation): ReservationResource
    {
        $reservation->load([
            'car.brand',
            'car.model',
            'primaryClient',
            'secondaryClient',
            'extras',
            'changes.createdBy',
            'inspections.photos',
            'inspections.inspector',
            'createdBy',
            'approvedBy',
        ]);

        return new ReservationResource($reservation);
    }

    public function update(
        UpdateReservationRequest $request,
        Reservation $reservation,
        UpdateReservationAction $action,
    ): ReservationResource {
        return new ReservationResource(
            $action->handle($reservation, $request->validated(), $request->user()),
        );
    }

    public function changes(Reservation $reservation): AnonymousResourceCollection
    {
        return ReservationChangeResource::collection(
            $reservation->changes()->with('createdBy')->get(),
        );
    }

    /**
     * Printable rental contract/invoice payload: the reservation, the agency
     * letterhead, the renter identities, the payment ledger and the mileage
     * policy arithmetic the document needs.
     */
    public function contract(Request $request, Reservation $reservation): JsonResponse
    {
        $reservation->load([
            'car.brand',
            'car.model',
            'car.category',
            'primaryClient',
            'secondaryClient',
            'extras',
            'createdBy',
            'approvedBy',
        ]);

        $agency = $request->user()->agency;
        $payments = $reservation->payments()->with('createdBy')->orderBy('payment_date')->get();

        return response()->json([
            'reservation' => (new ReservationResource($reservation))->resolve(),
            'agency' => $agency !== null ? (new AgencyResource($agency))->resolve() : null,
            'car' => $this->contractCar($reservation),
            'primary_client' => $reservation->primaryClient !== null
                ? (new ClientResource($reservation->primaryClient))->resolve()
                : null,
            'secondary_client' => $reservation->secondaryClient !== null
                ? (new ClientResource($reservation->secondaryClient))->resolve()
                : null,
            'payments' => PaymentResource::collection($payments)->resolve(),
            'mileage' => $this->contracts->mileageSummary($reservation, $agency),
        ]);
    }

    public function confirm(
        Reservation $reservation,
        ConfirmReservationRequest $request,
        ConfirmReservationAction $action,
    ): ReservationResource {
        return new ReservationResource(
            $action->handle($reservation, $request->validated('reason'), $request->user()),
        );
    }

    public function activate(
        Reservation $reservation,
        ActivateReservationRequest $request,
        ActivateReservationAction $action,
    ): ReservationResource {
        $data = $request->validated();
        $data['inspection'] = $this->inspectionPayload($request);

        return new ReservationResource($action->handle(
            $reservation,
            $request->user(),
            $data['pickup_mileage'] ?? null,
            $data['pickup_fuel_level'] ?? null,
            $data['inspection'],
        ));
    }

    public function complete(
        Reservation $reservation,
        CompleteReservationRequest $request,
        CompleteReservationAction $action,
    ): ReservationResource {
        $data = $request->validated();
        $data['inspection'] = $this->inspectionPayload($request);

        return new ReservationResource(
            $action->handle($reservation, $request->user(), $data),
        );
    }

    public function cancel(
        Reservation $reservation,
        CancelReservationRequest $request,
        CancelReservationAction $action,
    ): ReservationResource {
        return new ReservationResource(
            $action->handle($reservation, $request->validated('reason'), $request->user()),
        );
    }

    public function noShow(
        Reservation $reservation,
        NoShowReservationRequest $request,
        NoShowReservationAction $action,
    ): ReservationResource {
        return new ReservationResource(
            $action->handle($reservation, $request->validated('reason'), $request->user()),
        );
    }

    public function extend(
        Reservation $reservation,
        ExtendReservationRequest $request,
        ExtendReservationAction $action,
    ): ReservationResource {
        return new ReservationResource($action->handle(
            $reservation,
            Carbon::parse($request->validated('expected_return_datetime')),
            $request->validated('reason'),
            $request->user(),
        ));
    }

    /**
     * Vehicle identity + specifications for the contract's "Informations du
     * véhicule" block. Null only in the degenerate case of a reservation whose
     * car has been hard-deleted.
     *
     * @return array<string, mixed>|null
     */
    private function contractCar(Reservation $reservation): ?array
    {
        $car = $reservation->car;

        if ($car === null) {
            return null;
        }

        return [
            'id' => $car->id,
            'registration_number' => $car->registration_number,
            'brand' => $car->brand?->name,
            'model' => $car->model?->name,
            'category' => $car->category?->name,
            'year' => $car->year,
            'color' => $car->color,
            'transmission_type' => $car->transmission_type?->value,
            'fuel_type' => $car->fuel_type?->value,
        ];
    }

    /**
     * Optional car inspection submitted with a transition (activate = pickup,
     * complete = return). The validated array already merges the input and file
     * bags, so each photo keeps both its area label and the uploaded file.
     *
     * @return array<string, mixed>
     */
    private function inspectionPayload(Request $request): array
    {
        $inspection = $request->validated('inspection');

        return is_array($inspection) ? $inspection : [];
    }
}
