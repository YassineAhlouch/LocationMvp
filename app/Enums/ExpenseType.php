<?php

namespace App\Enums;

enum ExpenseType: string
{
    case Insurance = 'insurance';
    case Maintenance = 'maintenance';
    case Repair = 'repair';
    case Tax = 'tax';
    case OilChange = 'oil_change';
    case Tires = 'tires';
    case Inspection = 'inspection';
    case Parts = 'parts';
    case Fuel = 'fuel';
    case Washing = 'washing';
    case Registration = 'registration';
    case Parking = 'parking';
    case Towing = 'towing';
    case Transport = 'transport';
    case CustomerCompensation = 'customer_compensation';
    case Fines = 'fines';
    case Other = 'other';

    /**
     * Renewal expenses carry a coverage period, so their due date is the
     * expiry that the ledger (and the car document sync) depends on.
     */
    public function requiresDueDate(): bool
    {
        return match ($this) {
            self::Insurance, self::Inspection, self::Registration, self::Tax => true,
            default => false,
        };
    }
}
