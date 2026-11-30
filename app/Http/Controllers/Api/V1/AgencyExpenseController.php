<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Expenses\IndexAgencyExpenseRequest;
use App\Http\Requests\Expenses\StoreAgencyExpenseRequest;
use App\Http\Requests\Expenses\UpdateAgencyExpenseRequest;
use App\Http\Resources\AgencyExpenseResource;
use App\Models\AgencyExpense;
use App\Services\Activity\LogsActivity;
use App\Services\Expenses\AgencyExpenseQueryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AgencyExpenseController extends Controller
{
    use LogsActivity;

    public function __construct(
        private readonly AgencyExpenseQueryService $expenses,
    ) {}

    public function index(IndexAgencyExpenseRequest $request): AnonymousResourceCollection
    {
        return AgencyExpenseResource::collection($this->expenses->paginate($request->validated()));
    }

    public function store(StoreAgencyExpenseRequest $request): JsonResponse
    {
        $expense = AgencyExpense::create(array_merge($request->validated(), [
            'agency_id' => $request->user()->agency_id,
            'created_by' => $request->user()->id,
        ]));

        // create() carries only the attributes passed in — refresh so the
        // response reflects the DB default (status=pending, recurrence=none).
        $expense->refresh();

        $this->loadRelations($expense);

        $this->logActivity(
            'expenses',
            'created',
            $expense,
            $request->user(),
            'Agency expense created',
            null,
            $this->auditValues($expense),
        );

        return (new AgencyExpenseResource($expense))->response()->setStatusCode(201);
    }

    public function show(AgencyExpense $agencyExpense): AgencyExpenseResource
    {
        $this->loadRelations($agencyExpense);

        return new AgencyExpenseResource($agencyExpense);
    }

    public function update(UpdateAgencyExpenseRequest $request, AgencyExpense $agencyExpense): AgencyExpenseResource
    {
        $keys = array_keys($request->validated());
        $old = collect($keys)->mapWithKeys(fn (string $key) => [$key => $agencyExpense->getAttribute($key)])->all();

        $agencyExpense->fill($request->validated());
        $agencyExpense->save();

        $this->loadRelations($agencyExpense);

        $this->logActivity(
            'expenses',
            'updated',
            $agencyExpense,
            $request->user(),
            'Agency expense updated',
            $old,
            collect($keys)->mapWithKeys(fn (string $key) => [$key => $agencyExpense->getAttribute($key)])->all(),
        );

        return new AgencyExpenseResource($agencyExpense);
    }

    private function loadRelations(AgencyExpense $expense): void
    {
        $expense->load('createdBy:id,first_name,last_name');
    }

    /**
     * @return array<string, mixed>
     */
    private function auditValues(AgencyExpense $expense): array
    {
        return collect($expense->toArray())->except(['created_at', 'updated_at'])->all();
    }
}
